import {beforeEach, describe, expect, it} from 'vitest';
import {createRecord, performAction} from '../../src/backend/domain.mjs';
import {fixture, owner, renter, scope, revise, billing} from './fixture.mjs';

describe('Bàn giao và các kỳ hóa đơn của một lượt thuê', () => {
  let store;
  beforeEach(() => { store = fixture(); });
  const act = (name, input, user = owner) => store.transaction(() => performAction(store, user, name, input));
  const handover = { ...scope, type: 'move_in', contractId: 'c1', condition: 'Đã kiểm tra phòng',
    date: '2026-11-20', electricReading: 1522, waterReading: 132 };
  const confirmed = { ...handover, id: 'first', date: '2026-01-01', electricReading: 1000, waterReading: 100,
    status: 'confirmed', landlordConfirmedAt: '2026-01-01', tenantAcceptedAt: '2026-01-02' };
  const previous = () => store.put('readings', { ...scope, id: 'm0', period: '2026-09', confirmed: true,
    electricOld: 1350, electricNew: 1442, waterOld: 120, waterNew: 126 });
  const renewal = (effectiveDate='2026-11-01') => act('contract-renew', {
    id:'c1', endDate:'2026-12-31', rent:3600000, effectiveDate,
  });
  const conflict = fn => expect(fn).toThrow(expect.objectContaining({status:409}));

  it('UC50 · hồ sơ cũ đã nhận phòng không được tạo thêm biên bản dù thiếu mốc trên hợp đồng', () => {
    store.put('handovers', confirmed);
    conflict(() => createRecord(store, owner, 'handovers', handover));
    expect(store.list('handovers')).toEqual([confirmed]);
  });

  it('UC50 · kiểm tra lại khi thuê xác nhận kể cả biên bản đã có sẵn trước khi nâng cấp', () => {
    store.put('handovers', confirmed);
    store.put('handovers', {...handover, id:'pending', status:'confirmed', landlordConfirmedAt:'2026-11-20'});
    conflict(() => act('handover-confirm', {id:'pending'}, renter));
    expect(store.get('contracts','c1').openingReadings).toBeUndefined();
    expect(store.get('handovers','pending').tenantAcceptedAt).toBeUndefined();
  });

  it('UC50 · không cho ghi mốc đầu mới trái với chỉ số đã chốt kể cả khi chưa có biên bản', () => {
    store.put('handovers', {...handover, id:'pending', status:'confirmed', landlordConfirmedAt:'2026-11-20'});
    conflict(() => act('handover-confirm', {id:'pending'}, renter));
    expect(store.get('contracts','c1').openingReadings).toBeUndefined();
  });

  it('UC50 · chủ không thể gửi biên bản trùng nếu một nháp khác vừa được xác nhận', () => {
    store.put('handovers',{...handover,id:'pending',status:'draft'});
    store.put('handovers',confirmed);
    conflict(() => act('handover-confirm',{id:'pending'}));
    expect(store.get('handovers','pending').status).toBe('draft');
  });

  it('UC50 · khi thay công tơ trong kỳ, kiểm tra mốc mở của đồng hồ cũ', () => {
    revise(store,'readings','m1',{electricOld:0,electricNew:22,
      meterBreakdown:[{utility:'electric',oldOpening:1442,oldClosing:1500,newOpening:0}]});
    store.put('invoices',{...scope,id:'draft',status:'draft',period:billing.period,
      electricMethod:'meter',waterMethod:'meter',electricOld:0,waterOld:126});
    const row=createRecord(store,owner,'handovers',{...handover,electricReading:1442,waterReading:126});
    act('handover-confirm',{id:row.id});
    act('handover-confirm',{id:row.id},renter);
    expect(store.get('contracts','c1').openingReadings.electric).toBe(1442);
  });

  it('UC32 · nháp cũ vẫn đối chiếu theo lần nhận đầu nếu dữ liệu cũ có hai biên bản đã xác nhận', () => {
    previous();
    const draft=act('invoice-draft',billing);
    store.put('handovers',confirmed);
    store.put('handovers',{...handover,id:'later',status:'confirmed',tenantAcceptedAt:'2026-11-21',landlordConfirmedAt:'2026-11-20'});
    revise(store,'contracts','c1',{openingReadings:{handoverId:'later',date:handover.date,electric:1522,water:132}});
    const preview=act('invoice-preview',{id:draft.id});
    expect(preview).toMatchObject({electricOld:1442,waterOld:126,total:draft.total});
    expect(act('invoice-issue',{id:draft.id,previewToken:preview.previewToken}).total).toBe(draft.total);
    expect(store.get('contracts','c1').openingReadings.handoverId).toBe('later');
    expect(store.get('readings','m1').confirmed).toBe(true);
  });

  it.each(['invoice-preview','invoice-draft','invoice-issue'])('UC52 · %s bị chặn sau tháng trả phòng', name => {
    act('contract-end',{id:'c1',endDate:'2026-10-31',reason:'Trả phòng sớm'});
    conflict(() => act(name,billing));
    expect(store.list('invoices')).toHaveLength(0);
  });

  it('UC52 · giữ tháng cuối, chặn cả nháp có trước khi đổi lịch và sau khi đóng', () => {
    const draft=act('invoice-draft',billing);
    const {moveOutId}=act('contract-end',{id:'c1',endDate:'2026-11-01',reason:'Trả phòng sớm'});
    expect(act('invoice-preview',{id:draft.id}).total).toBe(draft.total);
    act('handover-reschedule',{id:moveOutId,date:'2026-10-31',reason:'Thay đổi ngày'});
    conflict(() => act('invoice-issue',{id:draft.id}));
    revise(store,'contracts','c1',{status:'ended',endedAt:'2026-12-02'});
    conflict(() => act('invoice-issue',{id:draft.id}));
    expect(store.get('invoices',draft.id)).toEqual(draft);
  });

  it('UC21 · giá mới có hiệu lực buộc đối chiếu lại nháp và bản xem trước cũ', () => {
    const draft=act('invoice-draft',billing);
    const old=act('invoice-preview',{id:draft.id});
    renewal();
    for (const name of ['invoice-preview','invoice-draft','invoice-issue'])
      conflict(() => act(name,{id:draft.id,rent:draft.rent,previewToken:old.previewToken}));
    expect(store.get('invoices',draft.id)).toEqual(draft);
    const current={id:draft.id,rent:3600000};
    const preview=act('invoice-preview',current);
    expect(preview.total).toBe(old.total+100000);
    expect(act('invoice-issue',{...current,previewToken:preview.previewToken}).rent).toBe(3600000);
  });

  it('UC21 · nháp từ bản cũ thiếu thông tin giá gốc vẫn được bảo vệ', () => {
    const draft=act('invoice-draft',billing);
    delete draft.rentBasis;
    store.put('invoices',draft);
    renewal();
    conflict(() => act('invoice-issue',{id:draft.id}));
  });

  it('UC21 · phụ lục giữa tháng yêu cầu thỏa thuận lại, không bỏ qua giá cũ', () => {
    const draft=act('invoice-draft',billing);
    renewal('2026-11-13');
    conflict(() => act('invoice-issue',{id:draft.id}));
    expect(act('invoice-issue',{id:draft.id,rent:3550000}).rent).toBe(3550000);
  });

  it('UC21 · vẫn giữ giá nhập riêng khi phụ lục chỉ có hiệu lực kỳ sau', () => {
    const draft=act('invoice-draft',{...billing,rent:3430000});
    renewal('2026-12-01');
    expect(act('invoice-issue',{id:draft.id}).rent).toBe(3430000);
  });
});
