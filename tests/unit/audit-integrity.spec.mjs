import {describe,expect,it} from 'vitest';
import sharp from 'sharp';
import {providerImage} from '../../src/cloudflare/provider-image.mjs';
import {performAction,updateRecord} from '../../src/backend/domain.mjs';
import {billing,fixture,owner,renter,revise,scope} from './fixture.mjs';

const meter='tests/fixtures/meter-synthetic.png';
describe('UC28 · bản sao gửi API',()=>{
  it.each(['jpeg','png','webp'])('bỏ thông tin cá nhân khỏi %s và giữ ảnh gốc',async format=>{
    const source=await sharp(meter).withExif({IFD0:{Artist:'Sample Owner'}}).toFormat(format).toBuffer();
    const sent=providerImage(source);
    expect(sent.mime).toBe('image/'+format);
    expect(sent.bytes.includes('Sample Owner')).toBe(false);
    expect(source.includes('Sample Owner')).toBe(true);
    expect(await sharp(sent.bytes).metadata()).toMatchObject({width:1000,height:400});
    expect(providerImage(await sharp(meter).resize(1,1).toFormat(format).toBuffer())).toBeNull();
    expect(providerImage(source.subarray(0,-20))).toBeNull();
  });
  it('JPEG lũy tiến giữ được ảnh và loại dữ liệu sau dấu kết thúc',async()=>{
    const source=await sharp(meter).jpeg({progressive:true}).toBuffer();
    const input=Buffer.concat([source,Buffer.from('private tail')]);
    const out=providerImage(input);
    expect(out.bytes.includes('private tail')).toBe(false);
    expect((await sharp(out.bytes).raw().toBuffer()).equals(await sharp(source).raw().toBuffer())).toBe(true);
  });
  it('không gửi ảnh bị cắt cụt, ảnh sai cấu trúc hoặc vượt giới hạn',async()=>{
    const jpeg=await sharp(meter).jpeg().toBuffer();
    const png=await sharp(meter).png().toBuffer();
    const webp=await sharp(meter).webp().toBuffer();
    for(const invalid of [null,'',Buffer.alloc(5*1024*1024+1),Buffer.from('bad'),Buffer.from([255,216,255,217]),
      jpeg.subarray(0,5),jpeg.subarray(0,-1),png.subarray(0,12),webp.subarray(0,16)]){
      expect(providerImage(invalid)).toBeNull();
    }
    const truncated=Buffer.from(jpeg);truncated.writeUInt16BE(1,4);
    expect(providerImage(truncated)).toBeNull();
    const tooWide=Buffer.from(png);tooWide.writeUInt32BE(9000,16);
    expect(providerImage(tooWide)).toBeNull();
    const animated=Buffer.from(png);animated.write('acTL',37,'ascii');
    expect(providerImage(animated)).toBeNull();
    const malformed=Buffer.from(webp);malformed.write('ANIM',12,'ascii');
    expect(providerImage(malformed)).toBeNull();
  });
  it('WebP không mất kênh trong suốt và đọc được VP8L',async()=>{
    const bytes=await sharp({create:{width:1000,height:400,channels:4,background:{r:10,g:25,b:50,alpha:.5}}})
      .webp({lossless:true}).toBuffer();
    expect((await sharp(bytes).metadata()).hasAlpha).toBe(true);
    const image=providerImage(bytes);
    expect(image.width).toBe(1000);
    expect((await sharp(image.bytes).metadata()).hasAlpha).toBe(true);
  });
});

function setup(){
  const store=fixture();
  const act=(name,input,user=owner)=>store.transaction(()=>performAction(store,user,name,input));
  const finish=extra=>act('reading-finalize',{id:'m1',...extra});
  const patch=changes=>updateRecord(store,owner,'readings','m1',changes);
  return {store,act,finish,patch};
}

describe('Chốt kỳ và quyết toán đúng bản đã xem',()=>{
  it.each(['electric','water'])('UC27 · thiếu ảnh %s, số 0 thật chỉ được chốt sau đối chiếu',key=>{
    const {store,finish,patch}=setup();
    const other=key==='electric'?'water':'electric';
    const value=store.get('readings','m1')[key+'Old'];
    revise(store,'readings','m1',{confirmed:false,reviewedUtilities:[other],[key+'New']:value});
    expect(()=>finish()).toThrow(/Chưa xác minh/);
    const draft=patch({[key+'New']:value,expectedVersion:0});
    expect(draft.manualUtilities).toEqual([key]);
    expect(draft.reviewedUtilities).toEqual([other]);
    expect(()=>patch({[key+'New']:value+5,expectedVersion:0})).toThrow(/đã thay đổi/);
    expect(()=>finish({expectedVersion:0,confirmAnomaly:true})).toThrow(/đã thay đổi/);
    expect(finish({expectedVersion:draft.reviewVersion}).confirmed).toBe(true);
  });
  it('UC27 · miễn điều kiện chỉ số khi thu cố định, không bỏ qua ảnh đang chờ của tiện ích tính theo đồng hồ',()=>{
    const {store,finish}=setup();
    revise(store,'readings','m1',{confirmed:false,reviewedUtilities:['electric']});
    store.put('settings',{...scope,id:'s',waterMethod:'fixed',waterFixedFee:65000});
    for(const utility of ['water','electric']){
      store.put('meterSubmissions',{...scope,...billing,id:utility,utility,status:'pending'});
    }
    expect(()=>finish()).toThrow(/Ảnh điện/);
    revise(store,'meterSubmissions','electric',{status:'rejected'});
    expect(finish().confirmed).toBe(true);
  });
  it('UC41 · không chấp nhận khoản bị bỏ sót hoặc tiền hoàn thuộc phiên cũ',()=>{
    const {store,act}=setup();
    const {moveOutId}=act('contract-end',{id:'c1',endDate:'2026-11-30',reason:'Đã thống nhất'});
    const damage={damageId:'door',amount:270000,label:'Vỡ kính',reason:'Biên bản bàn giao'};
    revise(store,'handovers',moveOutId,{status:'confirmed',tenantAcceptedAt:'2026-11-30',inspectionPending:false,damages:[damage]});
    store.put('invoices',{...scope,id:'last',period:'2026-11',contractId:'c1',finalInvoice:true,status:'issued',total:0,paid:0});
    const create=deductions=>act('deposit-settlement-create',{contractId:'c1',deductions});
    expect(()=>create([])).toThrow(/chưa được xử lý/);
    expect(()=>create([{...damage,amount:0}])).toThrow(/miễn/);
    const plan=create([{...damage,amount:0,waiverReason:'Thống nhất miễn'}]);
    const respond=(decision,expectedVersion)=>act('deposit-settlement-respond',{id:plan.id,decision,expectedVersion,note:'Cần xem lại'},renter);
    respond('dispute',plan.reviewVersion);
    const revision=act('deposit-settlement-revise',{id:plan.id,expectedVersion:plan.reviewVersion,deductions:[{...damage,amount:0,waiverReason:'Đã đồng ý miễn'}]});
    expect(()=>respond('accept',plan.reviewVersion)).toThrow(/đã thay đổi/);
    expect(()=>respond('dispute',plan.reviewVersion)).toThrow(/đã thay đổi/);
    respond('accept',revision.reviewVersion);
    const refund=expectedVersion=>act('deposit-settlement-refund',{id:plan.id,expectedVersion});
    expect(()=>refund(plan.reviewVersion)).toThrow(/đã thay đổi/);
    expect(refund(revision.reviewVersion).status).toBe('refunded');
    expect(act('tenancy-close',{id:'c1'}).status).toBe('ended');
  });
  it('UC39 · chỉ hủy được sau khi xử lý báo chuyển',()=>{
    const {act}=setup();
    const bill=act('invoice-issue',billing);
    const report=act('payment-report-transfer',{invoiceId:bill.id},renter);
    const cancel=()=>act('invoice-cancel',{id:bill.id,reason:'Đã đối soát'});
    expect(cancel).toThrow(/đối soát/);
    act('payment-reject-transfer',{id:report.id,reason:'Chưa nhận tiền'});
    expect(cancel().status).toBe('cancelled');
  });
  it('UC42 · sửa ngày thu sau đóng được nhưng không được hồi sinh nợ',()=>{
    const {act,store}=setup();
    const bill=act('invoice-issue',billing);
    const receipt=act('payment-record',{invoiceId:bill.id,amount:bill.total,method:'cash',date:'2026-11-06'});
    revise(store,'contracts','c1',{status:'ended'});
    const correct=amount=>act('payment-correct',{id:receipt.id,amount,date:'2026-11-07',reason:'Đối chiếu nhật ký',
      requestId:'correct-after-close',expectedTotal:bill.total,expectedPaid:bill.total,expectedRevision:0});
    expect(()=>correct(bill.total-50000)).toThrow(/truy thu/);
    expect(store.get('invoices',bill.id).paid).toBe(bill.total);
    expect(correct(bill.total).date).toBe('2026-11-07');
  });
});
