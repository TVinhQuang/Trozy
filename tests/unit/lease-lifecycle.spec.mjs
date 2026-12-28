import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyDueContracts, createRecord, generateReminders, performAction } from '../../src/backend/domain.mjs';
import { occupancyAction } from '../../src/backend/occupancy.mjs';
import { privacyAction } from '../../src/backend/privacy-requests.mjs';
import { contractExcerpt, proposedFields, readPaperContract } from '../../src/backend/paper-contract.mjs';
import { fixture, owner, renter, revise, scope } from './fixture.mjs';

describe('Vòng đời thuê, biểu mẫu hợp đồng và nhắc hạn', () => {
  let store;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-01T05:00:00Z'));
    store = fixture();
  });
  afterEach(() => vi.useRealTimers());
  const handover = () => store.put('handovers', { ...scope, id: 'ho', contractId: 'c1', type: 'move_in', date: '2026-11-01',
    status: 'draft', condition: 'Trong tình trạng tốt', electricReading: 1442, waterReading: 126 });
  const confirm = actor => performAction(store, actor, 'handover-confirm', { id: 'ho' });
  it('Rút đề nghị gia hạn rồi gửi lại, chủ lập phụ lục và người thuê chỉ xác nhận phiên bản mới', () => {
    const input = {roomId:'r1',contractId:'c1',category:'renew',title:'Đề nghị gia hạn',body:'Xin thuê thêm ba tháng.',requestedDate:'2027-03-31'};
    const submit = () => createRecord(store,renter,'tickets',input);
    const first = submit(), cancel = () => performAction(store,renter,'contract-request-cancel',{id:first.id});
    expect(submit().id).toBe(first.id);
    expect(cancel()).toMatchObject({status:'resolved',cancelledAt:expect.any(String)});
    expect(cancel().messages).toHaveLength(2);
    expect(() => performAction(store,owner,'ticket-transition',{id:first.id,status:'open'})).toThrow(/đã rút/);
    const next = submit();
    expect(next.id).not.toBe(first.id);
    const renewed = performAction(store,owner,'contract-renew',{id:'c1',endDate:input.requestedDate,rent:3700000,
      effectiveDate:'2027-01-01',terms:'Giá thuê thay đổi từ tháng một.'});
    expect(renewed).toMatchObject({version:2,acceptedVersion:null,versions:[{version:1,rent:3500000}],
      addenda:[{effectiveDate:'2027-01-01',previousRent:3500000,rent:3700000}]});
    expect(store.get('tickets',next.id).status).toBe('resolved');
    expect(() => performAction(store,renter,'contract-accept',{id:'c1',version:1})).toThrow(/đổi phiên bản/);
    expect(performAction(store,renter,'contract-accept',{id:'c1',version:2}).acceptedVersion).toBe(2);
  });
  it('Đổi lịch bàn giao và chỉnh hư hỏng giữ đúng chứng cứ, chi phí và lịch hẹn đã thỏa thuận', () => {
    handover();
    revise(store,'contracts','c1',{status:'terminating'});
    revise(store,'handovers','ho',{type:'move_out',status:'confirmed',landlordConfirmedAt:'2026-10-31'});
    const action = (name,details) => performAction(store,owner,name,{id:'ho',...details});
    const moved = action('handover-reschedule',{date:'2026-11-06',reason:'Người thuê đổi ngày bàn giao'});
    expect(moved).toMatchObject({status:'draft',landlordConfirmedAt:null,scheduleHistory:[{from:'2026-11-01',to:'2026-11-06'}]});
    expect(store.get('contracts','c1').agreedEndDate).toBe('2026-11-06');
    store.put('files',{id:'photo',owner_id:owner.id,room_id:'r1',property_id:'p1'});
    const entry = {label:'Vỡ lavabo',reason:'Lavabo có vết nứt mới',amount:350000,evidenceFileId:'photo'};
    const first = action('handover-damage',{damages:[entry]}).damages[0];
    expect(first).toMatchObject(entry);
    const amended = {...first,amount:275000};
    expect(() => action('handover-damage',{damages:[amended,amended]})).toThrow(/lặp/);
    expect(store.get('handovers','ho').damages).toEqual([first]);
    expect(action('handover-damage',{damages:[amended]}).damages).toEqual([amended]);
    expect(store.list('transactions')).toHaveLength(0);
  });
  function scheduleMoveIn() {
    revise(store, 'rooms', 'r1', { capacity: 2, status: 'vacant' });
    revise(store, 'tenants', 't1', { status: 'pending', memberProfiles: [{ id: 'guest', name: 'Bình', status: 'pending' }] });
    revise(store, 'contracts', 'c1', { status: 'draft', startDate: '2026-11-03' });
    return performAction(store, owner, 'contract-activate', { id: 'c1' });
  }
  it('Hợp đồng có ngày bắt đầu tương lai chỉ nhận phòng đúng hạn, chạy lại lịch giữ nguyên thông báo', () => {
    expect(scheduleMoveIn()).toMatchObject({ status: 'scheduled', roomCode: '101', tenantName: 'An' });
    applyDueContracts(store, owner);
    expect(store.get('rooms', 'r1').status).toBe('vacant');
    expect(store.get('contracts', 'c1').status).toBe('scheduled');
    vi.setSystemTime(new Date('2026-11-03T05:00:00Z'));
    applyDueContracts(store, owner);
    expect(store.get('contracts', 'c1').status).toBe('active');
    expect(store.get('rooms', 'r1').status).toBe('occupied');
    expect(store.get('tenants', 't1')).toMatchObject({ status: 'active', moveInDate: '2026-11-03',
      memberProfiles: [{ id: 'guest', status: 'active', moveInDate: '2026-11-03' }] });
    const notices = store.list('notifications');
    applyDueContracts(store, owner);
    expect(store.list('notifications')).toEqual(notices);
  });
  it('Sức chứa giảm trước ngày nhận phòng đưa hợp đồng về nháp và báo cho chủ trọ', () => {
    scheduleMoveIn();
    revise(store, 'rooms', 'r1', { capacity: 1 });
    vi.setSystemTime(new Date('2026-11-03T05:00:00Z'));
    applyDueContracts(store, owner);
    expect(store.get('contracts', 'c1')).toMatchObject({ status: 'draft', activationIssue: expect.stringMatching(/sức chứa/),
      draftHistory: [expect.objectContaining({ status: 'scheduled' })] });
    expect(store.get('rooms', 'r1').status).toBe('vacant');
    expect(store.get('tenants', 't1').status).toBe('pending');
    expect(store.list('notifications')).toContainEqual(expect.objectContaining({ recipientUserId: owner.id, body: expect.stringMatching(/sức chứa/) }));
  });
  it('UC20 · hủy được đến hết ngày trước ngày thuê, sau đó phải làm thủ tục trả phòng', () => {
    scheduleMoveIn();
    const cancel = () => performAction(store, owner, 'contract-cancel', { id: 'c1', reason: 'Người thuê đổi ý' });
    vi.setSystemTime(new Date('2026-11-03T05:00:00Z'));
    expect(cancel).toThrow(/thủ tục trả phòng/);
    // 23:30 on 2 November in Vietnam.
    vi.setSystemTime(new Date('2026-11-02T16:30:00Z'));
    expect(cancel()).toMatchObject({ status: 'cancelled', cancelReason: 'Người thuê đổi ý', cancelRefund: 0, cancelKept: 0 });
    expect(store.list('deposits')).toEqual([]);
    expect(store.list('transactions')).toEqual([]);
    vi.setSystemTime(new Date('2026-11-03T05:00:00Z'));
    applyDueContracts(store, owner);
    expect(store.get('contracts', 'c1').status).toBe('cancelled');
    expect(store.get('rooms', 'r1').status).toBe('vacant');
    expect(store.get('tenants', 't1').status).toBe('pending');
    store.put('handovers', { ...scope, id: 'ho', contractId: 'c1', type: 'move_in', date: '2026-11-03', status: 'draft', condition: 'Tốt' });
    expect(() => confirm(owner)).toThrow(/đã hủy/);
  });
  it('UC50 · cần cả hai bên xác nhận để lấy chỉ số mở đầu', () => {
    handover();
    expect(() => confirm(renter)).toThrow(/Chủ trọ cần xác nhận/);
    confirm(owner);
    expect(store.get('contracts', 'c1').openingReadings).toBeUndefined();
    confirm(renter);
    expect(store.get('contracts', 'c1').openingReadings).toEqual({ handoverId: 'ho', date: '2026-11-01', electric: 1442, water: 126 });
    expect(() => confirm(renter)).toThrow(expect.objectContaining({ status: 409 }));
  });
  it('UC50/51 · phản hồi sai hiện trạng đưa biên bản về nháp và lưu lý do', () => {
    handover();
    confirm(owner);
    const reply = performAction(store, renter, 'handover-feedback', { id: 'ho', reason: 'Thiếu thông tin chìa khóa' });
    expect(reply).toMatchObject({ status: 'draft', inspectionPending: true, feedback: [{ reason: 'Thiếu thông tin chìa khóa' }] });
    expect(() => confirm(owner)).toThrow(/hiện trạng/);
  });
  it('UC17 · xem trước, đặt lịch rồi hủy chuyển phòng, giữ lượt thuê ban đầu', () => {
    revise(store, 'rooms', 'r1', { capacity: 2 });
    store.put('rooms', { ...store.get('rooms', 'r1'), id: 'r2', code: '102', status: 'vacant' });
    const transfer = { tenantId: 't1', roomId: 'r2', people: ['t1'], date: '2026-11-04', terms: 'Đã đồng ý chuyển phòng' };
    const preview = occupancyAction(store, owner, 'preview', transfer);
    expect(preview.destination.id).toBe('r2');
    const booked = occupancyAction(store, owner, 'confirm', { ...transfer, revision: preview.revision });
    expect(booked.status).toBe('scheduled');
    expect(occupancyAction(store, owner, 'cancel', { id: booked.id }).status).toBe('cancelled');
    expect(store.get('tenants', 't1').roomId).toBe('r1');
  });
  it('UC23/54 · nhắc hạn hợp đồng ở đúng biên ba ngày, không nhắc sớm', () => {
    revise(store, 'contracts', 'c1', { endDate: '2026-11-05' });
    generateReminders(store, owner);
    expect(store.list('notifications')).toHaveLength(0);
    vi.setSystemTime(new Date('2026-11-02T05:00:00Z'));
    generateReminders(store, owner);
    generateReminders(store, owner);
    expect(store.list('notifications')).toEqual([expect.objectContaining({ kind: 'contract', automatic: true, tenantId: 't1' })]);
  });
  it('UC38/54 · quá hạn chuyển trạng thái nhắc, hóa đơn trả đủ gỡ nhắc', () => {
    store.put('invoices', { ...scope, id: 'a', status: 'issued', total: 125000, paid: 0, dueDate: '2026-11-02' });
    generateReminders(store, owner);
    expect(store.get('notifications', 'rem_invoice_a').phase).toBe('upcoming');
    vi.setSystemTime(new Date('2026-11-03T05:00:00Z'));
    generateReminders(store, owner);
    expect(store.get('notifications', 'rem_invoice_a').phase).toBe('overdue');
    revise(store, 'invoices', 'a', { paid: 125000 });
    generateReminders(store, owner);
    expect(store.get('notifications', 'rem_invoice_a')).toBeUndefined();
  });
  it('UC16 · đọc bản giấy chỉ đề xuất số tiền, ngày và đúng người đang chọn', async () => {
    const snippet = contractExcerpt({ geminiConsent: true, source: 'paper-contract', fileName: 'contract.png',
      contractText: 'Hợp đồng thuê\nPhòng: 101\nBên thuê: An\nGiá thuê: 3.500.000 đồng' });
    const provider = { llmJson: async () => ({ data: { isRentalContract: true, room: '101', name: 'An', rent: '3.500.000 đồng', startDate: '1/11/2026' } }) };
    const lines = await readPaperContract(snippet, 'contracts', provider);
    expect(proposedFields(store, store.get('rooms', 'r1'), 'contracts', lines)).toEqual({
      roomId: 'r1', tenantId: 't1', rent: '3500000', startDate: '2026-11-01',
    });
    expect(store.list('contracts')).toHaveLength(1);
  });
  it.each([['Ngày bắt đầu: 31/02/2026'], ['Giá thuê: 1.000.000', 'Giá thuê: 1.500.000']])(
    'UC16 · bác ngày hoặc dữ liệu mâu thuẫn (%s)', (...lines) => {
      expect(proposedFields(store, store.get('rooms', 'r1'), 'contracts', lines)).toEqual({});
    });
  it.each([[true, 'partial'], [false, 'retained']])('UC67 · xử lý yêu cầu khi đã tất toán = %s', (settled, status) => {
    revise(store, 'contracts', 'c1', { status: 'ended' });
    revise(store, 'tenants', 't1', { status: 'left', email: 'sample@example.test', moveOutDate: '2026-10-01' });
    const request = privacyAction(store, renter, 'submit', { fields: ['email', 'invoices'] });
    const preview = privacyAction(store, owner, 'preview', { id: request.id, settled, neededFields: [] });
    expect(store.get('tenants', 't1').email).toBe('sample@example.test');
    const fields = settled ? ['email'] : [];
    const result = privacyAction(store, owner, 'confirm', { id: request.id, previewId: preview.previewId, confirmed: true, fields });
    expect(result).toMatchObject({ status, deletedFields: fields });
    expect(store.get('tenants', 't1').email).toBe(settled ? '' : 'sample@example.test');
  });
  it('UC67 · yêu cầu ủy quyền cho thành viên đã rời phòng, phải xem lại khi thông tin liên hệ thay đổi', () => {
    const member = {id:'former',name:'Khách cũ',status:'left',moveOutDate:'2026-09-01',phone:'0900000001'};
    revise(store,'tenants','t1',{phone:'0900000002',memberProfiles:[member]});
    const act = (name,input) => privacyAction(store,owner,name,input);
    const request = act('submit',{source:'delegate',requesterName:'Người đại diện',tenantId:'t1',personId:member.id,
      propertyId:'p1',fields:['phone']});
    const check = {id:request.id,identityChecked:true,settled:true,neededFields:[]};
    expect(() => act('preview',check)).toThrow(/ủy quyền/);
    const preview = () => act('preview',{...check,authorityChecked:true});
    const approve = previewId => act('confirm',{id:request.id,previewId,confirmed:true,fields:['phone']});
    const old = preview();
    revise(store,'tenants','t1',{memberProfiles:[{...member,phone:'0900000003'}]});
    expect(() => approve(old.previewId)).toThrow(/đã đổi/);
    expect(store.get('tenants','t1').memberProfiles[0].phone).toBe('0900000003');
    const latest = preview();
    expect(approve(latest.previewId).status).toBe('complete');
    expect(approve(latest.previewId).deletedFields).toEqual(['phone']);
    expect(store.get('tenants','t1')).toMatchObject({phone:'0900000002',memberProfiles:[{id:'former',phone:''}]});
    const delivered = act('delivered',{id:request.id});
    expect(act('delivered',{id:request.id}).deliveredAt).toBe(delivered.deliveredAt);
  });
  it('UC36 · tự xác định ngân hàng và ngăn mã BIN không khớp', () => {
    const input = { propertyId: 'p1', electricRate: 3500, waterRate: 15000, billingDay: 5, bankName: 'Vietcombank',
      bankOwner: 'CHU THU', bankAccount: '000001' };
    expect(() => createRecord(store, owner, 'settings', { ...input, bankBin: '12345' })).toThrow(/BIN/);
    expect(() => createRecord(store, owner, 'settings', {...input,bankBin:'970422'})).toThrow(/BIN/);
    expect(() => createRecord(store, owner, 'settings', {...input,bankAccount:'123-45'})).toThrow(/tài khoản/);
    expect(createRecord(store, owner, 'settings', input)).toMatchObject({bankBin:'970436',bankAccount:'000001'});
  });
});
