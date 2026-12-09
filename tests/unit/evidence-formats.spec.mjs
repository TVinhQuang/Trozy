import { describe, expect, it } from 'vitest';
import { imageLayoutEvidence } from '../../src/shared/meter-layout-evidence.mjs';
import { isSupportedRasterFormat, rasterMimeFromBytes } from '../../src/shared/raster-image.mjs';
import { canReadFile, prepareUpload } from '../../src/backend/files.mjs';
import { cleanInterruptedUploads } from '../../src/cloudflare/files.mjs';
import { ready } from '../fixtures/meter-readout.mjs';
import { openTestD1 } from '../fixtures/cloudflare-d1.mjs';
import { fixture, owner, renter, scope } from './fixture.mjs';

describe('Bằng chứng ảnh và quyền mở tệp', () => {
  const meter = ready({mode:'auto',utility:'electric'});
  const printed = {...meter.layoutEvidence,method:'printed-decimal',cells:[],separatorTexts:['13010.4','13 010.4']};
  const observations = [{text:'13010.4'},{text:'13 010.4'},{text:'1301.04'}];
  function checkPrinted(evidence, indices) {
    return imageLayoutEvidence(evidence,meter.config,meter.reading,'electric',{observations,selectedObservationIndices:indices});
  }
  it('Dấu thập phân in trên mặt số cần hai quan sát độc lập cùng giá trị và vị trí', () => {
    expect(checkPrinted(printed,[0,1])).toEqual(printed);
    expect(checkPrinted(printed,[1,1])).toBeNull();
    expect(checkPrinted(printed,[0,2])).toBeNull();
    expect(checkPrinted({...printed,separatorTexts:['1301.04','1301.04']},[0,2])).toBeNull();
    expect(checkPrinted({...printed,method:'unknown'},[0,1])).toBeNull();
  });
  it('Ô số màu đỏ chỉ xác định phần thập phân khi phần nguyên đủ rõ', () => {
    const evidence = structuredClone(meter.layoutEvidence);
    expect(checkPrinted(evidence,[])).toEqual(evidence);
    evidence.cells[0].redShare = .05;
    expect(checkPrinted(evidence,[])).toBeNull();
    evidence.cells[0].index = 1;
    expect(checkPrinted(evidence,[])).toBeNull();
  });
  it.each(['VP8 ','VP8L','VP8X'])('Nhận dạng WebP %s trong một đoạn bộ đệm dù tên tệp có đuôi JPG', header => {
    const bytes = Uint8Array.from(Buffer.from('prefixRIFF0000WEBP'+header+'tail')).subarray(6,22);
    expect(rasterMimeFromBytes(bytes)).toBe('image/webp');
    expect(rasterMimeFromBytes(bytes.subarray(1))).toBeNull();
    expect(isSupportedRasterFormat('webp')).toBe(true);
    const upload = prepareUpload(fixture(),renter,{name:'dong-ho.jpg',type:'image/jpeg',roomId:'r1'},bytes);
    expect(upload).toMatchObject({name:'dong-ho.jpg',type:'image/webp',roomId:'r1',tenantId:'t1',propertyId:'p1'});
  });
  it('Phân biệt JPEG, đầu tệp chưa đủ và định dạng ngoài danh sách', () => {
    expect(rasterMimeFromBytes(Uint8Array.of(255,216,255))).toBe('image/jpeg');
    expect(rasterMimeFromBytes(Uint8Array.of(255,216))).toBeNull();
    expect(rasterMimeFromBytes('image/jpeg')).toBeNull();
    expect(isSupportedRasterFormat('svg')).toBe(false);
  });
  it('Ảnh đính trong yêu cầu, tin nhắn và biên bản chỉ mở được từ hồ sơ mà người thuê được xem', () => {
    const store = fixture();
    store.put('tickets',{...scope,id:'ticket',messages:[{fileId:'message'}]});
    store.put('issues',{...scope,id:'issue',imageFileIds:['photo']});
    store.put('handovers',{...scope,id:'handover',status:'confirmed',items:[{evidenceFileId:'inventory'}],damages:[{evidenceFileId:'damage'}]});
    store.put('documents',{...scope,id:'doc',visibility:'landlord',fileId:'private'});
    const file = id => ({id,owner_id:owner.id,uploader_id:owner.id});
    for (const id of ['photo','message','inventory','damage']) expect(canReadFile(store,renter,file(id)),id).toBe(true);
    expect(canReadFile(store,renter,file('private'))).toBe(false);
    expect(canReadFile(store,owner,file('private'))).toBe(true);
  });
  it('Chủ nhà tải tệp gắn đúng hồ sơ, từ chối cơ sở khác hoặc tệp rỗng', () => {
    const store = fixture();
    store.put('properties',{ownerId:owner.id,id:'p2',name:'Cơ sở thứ hai'});
    const upload = (fields,data) => prepareUpload(store,owner,{name:'bien-ban.txt',type:'text/plain',...fields},data);
    expect(upload({tenantId:'t1',data:'YQ=='})).toMatchObject({tenantId:'t1',propertyId:'p1',bytes:Buffer.from('a')});
    expect(() => upload({tenantId:'t1',propertyId:'p2'},Buffer.from('a'))).toThrow(/phạm vi/);
    expect(() => upload({roomId:'missing'},Buffer.from('a'))).toThrow(/quyền/);
    expect(() => upload({},Buffer.alloc(0))).toThrow(/nội dung/);
    expect(() => upload({data:'?'})).toThrow(/không hợp lệ/);
  });
  it('Dọn lần tải bị gián đoạn hơn một giờ, giữ tệp mới và tệp hoàn tất trong cả D1 và KV', async () => {
    const {sql,db} = openTestD1();
    try {
      sql.prepare("INSERT INTO users(id,name,email,password_hash,role,created_at) VALUES('owner','T','owner@example.test','unused','landlord',?)").run(new Date().toISOString());
      const put = sql.prepare("INSERT INTO files(id,owner_id,uploader_id,name,type,content_hash,size,purpose,created_at,state) VALUES(?,'owner','owner','sample.txt','text/plain','sample',1,'attachment',?,?)");
      const files = new Map();
      for (const [key, age, state] of [['old',120,'pending'],['fresh',15,'pending'],['ready',120,'ready']]) {
        put.run(key,new Date(Date.now()-age*60_000).toISOString(),state);
        files.set(key,Buffer.from('a'));
      }
      const env = {DB:db,FILES:{delete:async key => files.delete(key)}};
      await cleanInterruptedUploads(env);
      await cleanInterruptedUploads(env);
      expect([...files.keys()]).toEqual(['fresh','ready']);
      expect(sql.prepare('SELECT id FROM files ORDER BY id').all().map(r => r.id)).toEqual(['fresh','ready']);
    } finally { sql.close(); }
  });
});
