import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest, openRouteApp } from '../fixtures/route-test-app.mjs';
import { note } from '../fixtures/manual-meter-fixture.mjs';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';

describe.each(['Node', 'Worker'])('Các luồng qua bộ xử lý yêu cầu %s', runtime => {
  const email = 'qa@example.test', password = 'test-password';
  let app, cookie;
  beforeEach(() => {
    vi.stubEnv('SMTP_HOST', '');
    vi.stubEnv('TROZY_AI_ENABLED', 'false');
    vi.stubGlobal('fetch', vi.fn(() => { throw new Error('Unexpected external request'); }));
    app = openRouteApp(runtime);
    cookie = undefined;
  });
  afterEach(async () => { try { await app.close(); } finally { vi.unstubAllEnvs(); vi.unstubAllGlobals(); } });

  async function call(path, method = 'GET', input, status = 200) {
    const response = await apiRequest(app, path, { method, json: input, cookie });
    const body = await response.json();
    expect(response.status, path + ' ' + (body.error || '')).toBe(status);
    return body;
  }
  async function login(pass = password, account = email) {
    const res = await apiRequest(app, '/auth/login', { method: 'POST', json: { email:account, password: pass } });
    expect(res.status).toBe(200);
    cookie = res.headers.get('set-cookie').split(';')[0];
  }
  async function register() {
    await call('/auth/register', 'POST', { email, password, name: 'Chủ thử', phone: '0900000123', role: 'landlord', consent: true }, 201);
    const token = app.lastCode(email, 'verify');
    await call('/auth/verify-email', 'POST', { token });
    await login();
  }
  async function setupProperty() {
    await register();
    return (await call('/properties', 'POST', { name: 'Nhà thử', address: '12 đường thử' }, 201)).id;
  }
  const room = (propertyId, code) => ({ propertyId, code, area: 20, capacity: 4, price: 2500000 });

  async function activeLease(tenantDetails = {}) {
    const propertyId = await setupProperty();
    const { id:roomId } = await call('/rooms', 'POST', room(propertyId, '201'), 201);
    const { id:tenantId } = await call('/tenants', 'POST', {propertyId,roomId,name:'Khách thử',...tenantDetails}, 201);
    const year = new Date().getUTCFullYear();
    const input = { propertyId,roomId,tenantId, startDate:(year-1)+'-01-01',endDate:(year+1)+'-12-31',
      rent:2500000,deposit:2000000,terms:'Hai bên đã đồng ý.' };
    const draft = await call('/contracts', 'POST', input, 201);
    const lease = await call('/actions/contract-activate', 'POST', {id:draft.id});
    expect(lease.status).toBe('active');
    return { propertyId, roomId, tenantId, lease };
  }
  async function registerTenant(account) {
    await call('/auth/register','POST',{name:'Người thuê thử',email:account,phone:'0900000789',password,role:'tenant',consent:true},201);
    await call('/auth/verify-email','POST',{token:app.lastCode(account,'verify')});
    await login(password,account);
  }
  async function linkedLease() {
    const tenancy = await activeLease(), landlord = cookie;
    const {inviteCode} = await call('/actions/invite-tenant','POST',{id:tenancy.tenantId});
    await registerTenant('tenant@example.test');
    expect(await call('/auth/link-tenant','POST',{inviteCode})).toMatchObject({status:'linked'});
    return {...tenancy,landlord,renter:cookie};
  }

  it('Mã đặt lại chỉ dùng một lần, sau đổi mật khẩu phải đăng nhập lại', async () => {
    await register();
    await call('/auth/forgot-password', 'POST', { email });
    const otp = app.lastCode(email, 'reset');
    await call('/auth/verify-reset-otp', 'POST', { email, otp: 'invalid' }, 400);
    const { resetToken } = await call('/auth/verify-reset-otp', 'POST', { email, otp });
    await call('/auth/verify-reset-otp', 'POST', { email, otp }, 400);
    const next = { token: resetToken, password: 'new-password', confirmation: 'new-password' };
    await call('/auth/reset-password', 'POST', next);
    await call('/auth/reset-password', 'POST', next, 400);
    await call('/auth/me', 'GET', undefined, 401);
    await call('/auth/login', 'POST', { email, password }, 401);
    await login(next.password);
    expect((await call('/auth/me')).user.email).toBe(email);
  });

  it('UC30/31/32/60 · ngừng xe và lập hóa đơn nối tiếp qua hai tài khoản', async () => {
    const { propertyId, roomId, tenantId, landlord, renter } = await linkedLease();
    const month = new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Ho_Chi_Minh'}).slice(0,7);
    const [year, number] = month.split('-').map(Number);
    const next = new Date(Date.UTC(year,number,1)).toISOString().slice(0,7);
    const bike = await call('/vehicles','POST',{plate:'59-U1 12345',type:'motorbike'},201);
    expect(bike.status).toBe('pending');
    cookie = landlord;
    const config = { propertyId, electricRate:3500, waterRate:15000, billingDay:5, electricMethod:'fixed', waterMethod:'fixed' };
    const settings = (await call('/settings')).records.find(row => row.propertyId === propertyId);
    if (settings) await call('/settings/'+settings.id,'PATCH',config);
    else await call('/settings','POST',config,201);
    await call('/vehicles/'+bike.id,'PATCH',{status:'active',fee:25000});
    const service = await call('/services','POST',{propertyId, name:'Vệ sinh', unit:'room', rate:80000, roomIds:[roomId], effectiveFrom:month+'-01'},201);
    await call('/services/'+service.id,'PATCH',{rate:90000,effectiveFrom:next+'-01'});
    const draft = await call('/actions/invoice-draft','POST',{roomId,period:month});
    expect(draft.serviceFee).toBe(105000);
    const discount = await call('/charges','POST',{propertyId,roomId,tenantId,period:month,type:'deduction',
      reason:'Giảm phí vệ sinh',notes:'Theo biên bản QA',amount:5000},201);
    cookie = renter;
    expect((await call('/services')).records.some(row => row.id === service.id)).toBe(true);
    for (let attempt=0; attempt<2; attempt++) await call('/vehicles/'+bike.id,'DELETE');
    cookie = landlord;
    expect((await call('/invoices/'+draft.id)).serviceFee).toBe(100000);
    await call('/charges/'+discount.id,'PATCH',{amount:7000,notes:'Đã đối chiếu'});
    const revised = await call('/invoices/'+draft.id);
    expect(revised.serviceFee).toBe(98000);
    expect(revised.total).toBe(draft.total - 7000);
    const bill = await call('/actions/invoice-issue','POST',{id:draft.id});
    expect(bill.serviceItems).toContainEqual(expect.objectContaining({amount:-7000,notes:'Đã đối chiếu'}));
    await call('/charges/'+discount.id,'PATCH',{amount:10000},409);
    const future = await call('/actions/invoice-preview','POST',{roomId,period:next});
    expect(future.serviceFee).toBe(90000);
    cookie = renter;
    expect((await call('/invoices/'+bill.id)).total).toBe(bill.total);
  });

  it('Xem trước báo đúng dòng trùng, nhập lỗi giữa tệp hoàn tác toàn bộ rồi nhập lại được', async () => {
    const propertyId = await setupProperty();
    const one = room(propertyId, '101'), two = room(propertyId, '102');
    const batch = { propertyId, collection: 'rooms', rows: [one, one, two] };
    const preview = await call('/import/preview', 'POST', batch);
    expect(preview.valid).toEqual([0, 2]);
    expect(preview.errors.map(e => e.row)).toEqual([3]);
    expect((await call('/rooms')).records).toEqual([]);
    const failed = await apiRequest(app, '/import', { method: 'POST', json: batch, cookie });
    expect(failed.status).toBeGreaterThanOrEqual(400);
    expect(failed.status).toBeLessThan(500);
    expect((await failed.json()).error).toMatch(/Dòng 2/);
    expect((await call('/rooms')).records).toEqual([]);
    const result = await call('/import', 'POST', { ...batch, rows: [one, two] });
    expect(result.count).toBe(2);
    expect((await call('/bootstrap')).data.rooms.map(r => r.code).sort()).toEqual(['101','102']);
  });

  it('Sửa rồi xóa phòng trống, tệp xuất phản ánh đúng lần xem trước', async () => {
    const propertyId = await setupProperty();
    const record = await call('/rooms', 'POST', room(propertyId, '103'), 201);
    await call('/rooms/' + record.id, 'PATCH', { price: 2800000 });
    const params = { propertyId, operation: 'export', collections: ['rooms'] };
    const { counts, revision } = await call('/export/preview', 'POST', params);
    expect(counts.rooms).toBe(1);
    const file = await call('/export/download', 'POST', { ...params, revision });
    expect(file.data.rooms).toEqual([expect.objectContaining({ id: record.id, price: 2800000 })]);
    await call('/rooms/' + record.id, 'DELETE');
    await call('/export/download', 'POST', { ...params, revision }, 409);
    expect((await call('/export/preview', 'POST', params)).counts.rooms).toBe(0);
  });

  it('999 bản ghi tải ngay, đủ 1.000 bản ghi tạo tác vụ và tải được đúng ảnh chụp dữ liệu', async () => {
    const propertyId = await setupProperty();
    app.seedRooms((await call('/auth/me')).user.id,propertyId,999);
    const download = async (collections,status) => {
      const input = {propertyId,collections,operation:'export'};
      const {revision,counts} = await call('/export/preview','POST',input);
      expect(counts.rooms).toBe(999);
      return call('/export/download','POST',{...input,revision},status);
    };
    const direct = await download(['rooms'],200);
    expect(direct.data.rooms).toHaveLength(999);
    const queued = await download(['rooms','properties'],202);
    expect(queued.status).toBe('queued');
    if (runtime === 'Worker') await app.dispatch();
    await vi.waitFor(async () => {
      const jobs = await call('/export/jobs?propertyId='+propertyId);
      expect(jobs).toContainEqual({jobId:queued.jobId,status:'ready',operation:'export'});
    });
    const file = await call('/export/files/'+queued.jobId);
    expect(file.data.rooms).toEqual(direct.data.rooms);
    expect(file.data.properties).toEqual([expect.objectContaining({id:propertyId})]);
  });

  it('Tệp đính kèm giữ nguyên nội dung UTF-8 và xuất hiện trong nhật ký tải của đúng cơ sở', async () => {
    const propertyId = await setupProperty(), content = 'Biên bản bàn giao thử';
    const file = await call('/files', 'POST', { propertyId, name: 'Bàn giao.txt', type: 'text/plain',
      data: Buffer.from(content).toString('base64') }, 201);
    const download = await apiRequest(app, '/files/' + file.id, { cookie });
    expect(download.status).toBe(200);
    expect(download.headers.get('content-disposition')).toContain('attachment');
    expect(await download.text()).toBe(content);
    const log = await call('/access-log?propertyId=' + propertyId + '&action=download');
    expect(log.records).toContainEqual(expect.objectContaining({ recordId: file.id, outcome: 'success' }));
  });

  it('Đổi email có bước xác minh, hủy yêu cầu làm liên kết cũ mất hiệu lực', async () => {
    await register();
    const target = 'updated@example.test';
    await call('/auth/profile', 'PATCH', {email:target});
    const cancelled = app.lastCode(target,'change-email');
    await call('/auth/profile', 'PATCH', {cancelEmailChange:true});
    await call('/auth/verify-email', 'POST', {token:cancelled}, 400);
    const prefs = {invoices:false,contracts:true};
    const pending = await call('/auth/profile', 'PATCH', {email:target,name:'Tên cập nhật',notificationPreferences:prefs});
    expect(pending.user).toMatchObject({email,name:'Tên cập nhật',notificationPreferences:prefs});
    await call('/auth/verify-email', 'POST', {token:app.lastCode(target,'change-email')});
    expect((await call('/auth/me')).user.email).toBe(target);
    await call('/auth/login','POST',{email,password},401);
    expect((await call('/auth/login','POST',{email:target,password})).user.email).toBe(target);
  });

  it('Đổi mật khẩu cấp phiên mới, thu hồi cả hai phiên trước đó', async () => {
    await register();
    const first = cookie;
    await login();
    const second = cookie;
    const response = await apiRequest(app,'/auth/change-password',{cookie,method:'POST',
      json:{currentPassword:password,password:'updated-pass',confirmation:'updated-pass'}});
    expect(response.status).toBe(200);
    cookie = response.headers.get('set-cookie').split(';')[0];
    for (const old of [first,second]) expect((await apiRequest(app,'/auth/me',{cookie:old})).status).toBe(401);
    expect((await call('/auth/me')).user.email).toBe(email);
    await call('/auth/logout','POST',{});
    await call('/auth/me','GET',undefined,401);
  });

  it('Tìm phòng trống theo cơ sở, lưu đúng nguồn và xóa được lịch sử trợ lý', async () => {
    const propertyId = await setupProperty();
    const visible = await call('/rooms','POST',room(propertyId,'101'),201);
    const other = await call('/properties','POST',{name:'Nhà thứ hai',address:'Đường số hai'},201);
    await call('/rooms','POST',room(other.id,'999'),201);
    const {result} = await call('/extensions/B01','POST',{propertyId,question:'Có những phòng trống nào?'});
    expect(result.answer).toContain('101');
    expect(result.answer).not.toContain('999');
    expect(result.sources.map(s => s.id)).toEqual([visible.id]);
    const issue = await call('/extensions/B04','POST',{roomId:visible.id,description:'Ổ cắm phòng 101 bốc khói và có tia lửa.'});
    expect(issue.result).toMatchObject({category:'Điện',priority:'urgent',requiresConfirmation:true});
    const history = await call('/ai/history?feature=B01');
    expect(history.entries.map(entry => entry.result.answer)).toEqual([result.answer]);
    await call('/ai/history/clear','POST',{});
    expect((await call('/ai/history')).entries).toEqual([]);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('Lưu thành viên, sửa hồ sơ đã che CCCD và phát hiện trùng mà không tạo bản ghi thừa', async () => {
    const propertyId = await setupProperty();
    const {id:roomId} = await call('/rooms','POST',room(propertyId,'201'),201);
    const member = {name:'Bình thử',identityNumber:'000000001234',phone:'0900000999'};
    const tenant = await call('/tenants','POST',{propertyId,roomId,name:'An thử',memberProfiles:[member]},201);
    const [masked] = tenant.memberProfiles;
    expect(masked.identityNumber).not.toBe(member.identityNumber);
    const updated = await call('/tenants/'+tenant.id,'PATCH',{memberProfiles:[{...masked,name:'Bình mới'}]});
    expect(updated.memberProfiles[0]).toMatchObject({id:masked.id,name:'Bình mới',identityNumber:masked.identityNumber});
    await call('/tenants','POST',{propertyId,roomId,name:'Tên trùng',identityNumber:member.identityNumber},409);
    await call('/tenants','POST',{propertyId,roomId,name:'Chung số',phone:member.phone},409);
    await call('/tenants','POST',{propertyId,roomId,name:'Chung số',phone:member.phone,confirmSeparate:true},201);
    expect((await call('/tenants')).records).toHaveLength(2);
  });

  it('Từ chỉ số đã chốt đến hóa đơn, gửi lại cùng yêu cầu thu tiền chỉ ghi một khoản', async () => {
    const {propertyId,roomId,tenantId} = await activeLease();
    const period = new Date().toISOString().slice(0,7);
    const reading = await call('/readings','POST',{propertyId,roomId,period,electricOld:0,electricNew:15,
      waterOld:0,waterNew:2,confirmed:false},201);
    await call('/actions/reading-finalize','POST',{id:reading.id,confirmAnomaly:true});
    const config = {propertyId,electricRate:3000,waterRate:10000,billingDay:5,effectiveFrom:period+'-01'};
    const settings = (await call('/settings')).records.find(row => row.propertyId === propertyId);
    if (settings) await call('/settings/'+settings.id,'PATCH',config);
    else await call('/settings','POST',config,201);
    const input = {propertyId,roomId,tenantId,period,rent:2500000,electricRate:3000,waterRate:10000};
    await call('/actions/invoice-preview','POST',{...input,electricRate:1},409);
    const preview = await call('/actions/invoice-preview','POST',input);
    expect(preview.total).toBe(2565000);
    const draft = await call('/actions/invoice-draft','POST',input);
    const invoice = await call('/actions/invoice-issue','POST',{id:draft.id});
    expect(invoice).toMatchObject({status:'issued',total:preview.total});
    const payment = {invoiceId:invoice.id,amount:65000,method:'cash',requestId:'receipt-unit-001'};
    await call('/actions/payment-record','POST',payment);
    await call('/actions/payment-record','POST',payment);
    expect((await call('/payments')).records).toHaveLength(1);
    expect((await call('/invoices/'+invoice.id)).paid).toBe(65000);
    await call('/actions/reading-unlock','POST',{id:reading.id,reason:'Kiểm tra sau phát hành'},409);
    const [receipt] = (await call('/payments')).records;
    for (const path of ['/invoices/'+invoice.id,'/payments/'+receipt.id]) {
      const pdf = await apiRequest(app,path+'/pdf?preview=1',{cookie});
      expect(pdf.status).toBe(200);
      expect(pdf.headers.get('content-type')).toContain('application/pdf');
      expect(Buffer.from(await pdf.arrayBuffer()).subarray(0,5).toString()).toBe('%PDF-');
    }
  });

  it('Liên kết cần đối chiếu email, chủ duyệt rồi người thuê mới xem được hợp đồng', async () => {
    const {tenantId,lease} = await activeLease({email:'profile@example.test'}), landlord = cookie;
    const {inviteCode} = await call('/actions/invite-tenant','POST',{id:tenantId});
    await registerTenant('new-tenant@example.test');
    const renter = cookie;
    expect(await call('/auth/link-tenant','POST',{inviteCode})).toMatchObject({status:'pending'});
    expect(await call('/auth/tenant-link-requests')).toMatchObject({status:'pending'});
    expect(await call('/auth/link-tenant','POST',{inviteCode})).toMatchObject({status:'pending'});
    expect((await call('/contracts')).records).toEqual([]);
    cookie = landlord;
    const {requests:[pending]} = await call('/auth/tenant-link-requests');
    expect(pending).toMatchObject({tenantId,requestedEmail:'new-tenant@example.test'});
    expect(await call('/auth/tenant-link-requests','POST',{id:pending.id,decision:'approve'})).toMatchObject({status:'approved'});
    const before = await call('/contracts/'+lease.id+'/confirmation');
    expect(before.acceptedAt).toBeNull();
    await call('/contracts/missing/confirmation','GET',undefined,404);
    cookie = renter;
    await call('/contracts/'+lease.id+'/confirmation','GET',undefined,403);
    expect(await call('/auth/tenant-link-requests')).toMatchObject({status:'approved'});
    const current = await call('/contracts/'+lease.id);
    const accepted = await call('/actions/contract-accept','POST',{id:lease.id,version:current.version});
    cookie = landlord;
    expect(await call('/contracts/'+lease.id+'/confirmation')).toMatchObject({acceptedAt:accepted.acceptedAt,version:current.version});
    const pdf = await apiRequest(app,'/contracts/'+lease.id+'/pdf?version='+current.version,{cookie});
    expect(pdf.status).toBe(200);
    expect(Buffer.from(await pdf.arrayBuffer()).subarray(0,5).toString()).toBe('%PDF-');
    if (runtime === 'Worker') {
      const view = await call('/contracts/'+lease.id+'/pdf?definition=1&version='+current.version);
      expect(view.definition.info.title).toBe('Hợp đồng thuê phòng');
      expect(view.filename).toContain('-v'+current.version+'.pdf');
    }
    cookie = renter;
    const own = await call('/export');
    expect(own.data.contracts.map(c => c.id)).toEqual([lease.id]);
    expect(own.data.transactions).toEqual([]);
  });

  it('Người thuê báo sửa, chủ ghi chi phí một lần qua hai lượt xử lý và người thuê đánh giá', async () => {
    const {propertyId,roomId,landlord,renter} = await linkedLease();
    const before = (await call('/tenant/updates')).revision;
    const report = {roomId,propertyId,title:'Vòi nước bị rò',category:'Nước',description:'Vòi ở bếp rỉ nước liên tục.',submissionId:'tap-1'};
    const issue = await call('/issues','POST',report,201);
    expect((await call('/tenant/updates')).revision).not.toBe(before);
    cookie = landlord;
    await call('/tenant/updates','GET',undefined,403);
    const classified = await call('/issues/retry-classification','POST',{id:issue.id});
    expect(classified.classificationProposal).toMatchObject({category:'Nước',requiresConfirmation:true});
    const proof = await call('/files','POST',{roomId,propertyId,name:'bien-ban.txt',type:'text/plain',data:Buffer.from('Biên bản sửa chữa').toString('base64')},201);
    const action = (status,extra={}) => call('/actions/issue-transition','POST',{id:issue.id,status,...extra});
    await action('progress',{category:'Nước',priority:'normal'});
    const damageCharge = {amount:40000,reason:'Hư hỏng vòi nước',notes:'Hai bên đã thống nhất',evidenceFileId:proof.id};
    const resolved = await action('resolved',{cost:90000,recordExpense:true,resolution:'Đã thay gioăng cao su',damageCharge});
    cookie = renter;
    await action('progress',{reason:'Vòi vẫn nhỏ giọt'});
    cookie = landlord;
    const revised = await action('resolved',{cost:90000,recordExpense:true,resolution:'Đã siết chặt van',damageCharge:{...damageCharge,amount:30000}});
    expect(revised.damageChargeId).toBe(resolved.damageChargeId);
    expect((await call('/charges')).records).toEqual([expect.objectContaining({amount:30000,evidenceFileId:proof.id,sourceId:issue.id})]);
    expect((await call('/transactions')).records.filter(r => r.amount===90000)).toHaveLength(1);
    const sent = await call('/actions/notification-send','POST',{propertyId,scope:'rooms',roomIds:[roomId],
      title:'Kiểm tra vòi nước',body:'Vui lòng xác nhận vòi đã hết rò rỉ.',kind:'maintenance'});
    cookie = renter;
    const done = await action('closed',{rating:5,comment:'Vòi đã dùng tốt'});
    expect(done).toMatchObject({status:'closed',rating:5,cost:90000});
    const read = await call('/actions/notification-read','POST',{id:sent.notification.id});
    expect(read.readBy).toContain((await call('/auth/me')).user.id);
  });

  it('Yêu cầu gửi lại thư khi đăng ký tài khoản thuê thay thế liên kết chưa dùng', async () => {
    const account = 'resend@example.test';
    await call('/auth/register','POST',{email:account,phone:'0900000789',password,role:'tenant',name:'Người thuê mới',consent:true},201);
    const old = app.lastCode(account,'verify');
    await call('/auth/resend-registration','POST',{email:account});
    const fresh = app.lastCode(account,'verify');
    expect(fresh).not.toBe(old);
    await call('/auth/verify-email','POST',{token:old},400);
    await call('/auth/verify-email','POST',{token:fresh});
    await login(password,account);
    expect((await call('/auth/me')).user.email).toBe(account);
  });

  it('Người thuê gửi ảnh đồng hồ, chủ mở ảnh trước khi duyệt chỉ số và giữ kỳ ở trạng thái nháp', async () => {
    const {roomId,landlord,renter} = await linkedLease();
    const bytes = readFileSync(new URL('../fixtures/meter-synthetic.png',import.meta.url));
    const upload = await call('/files','POST',{roomId,name:'meter.png',type:'image/png',purpose:'meter',data:bytes.toString('base64')},201);
    const period = new Date().toISOString().slice(0,7);
    const sent = await call('/meter/submissions','POST',{roomId,period,utility:'water',photos:[{fileId:upload.id}]},202);
    const path = '/meter/submissions/'+sent.id;
    expect(sent.status).toBe('pending');
    cookie = landlord;
    expect((await call('/meter/submissions')).records.map(s => s.id)).toContain(sent.id);
    const before = (await call('/meter/updates')).revision;
    const photo = await apiRequest(app,path+'/image/'+upload.id,{cookie});
    expect(photo.status).toBe(200);
    expect(photo.headers.get('content-type')).toBe('image/png');
    if (runtime === 'Node') {
      const layout = {roomId,utility:'water',digits:6,decimals:1,meterType:'mechanical',confirmed:true};
      expect((await call('/meter/profile','PUT',layout)).profile.version).toBe(1);
      expect((await call('/meter/profile?roomId='+roomId+'&utility=water')).profile.decimals).toBe(1);
      await call(path+'/locate','POST',{fileId:upload.id,version:1},503);
    } else {
      expect((await call(path+'/automatic?fileId='+upload.id)).proposal).toBeNull();
    }
    const {submission,reading} = await call(path+'/review','POST',{version:1,decision:'approve',selectedFileId:upload.id,
      value:30,imageChecked:true,note});
    expect(submission).toMatchObject({verificationSource:'manual',status:'approved',version:2});
    expect(reading).toMatchObject({roomId,waterNew:30,confirmed:false});
    expect((await call('/meter/updates')).revision).not.toBe(before);
    cookie = renter;
    expect((await call('/invoices')).records).toEqual([]);
  });
  it('Chủ nhà tự ghi nhận ảnh phòng trống, từ chối ảnh mờ rồi thay ảnh và duyệt cho cùng kỳ', async () => {
    const propertyId = await setupProperty();
    const {id:roomId} = await call('/rooms','POST',room(propertyId,'301'),201);
    const period = new Date().toISOString().slice(0,7);
    const bytes = readFileSync(new URL('../fixtures/meter-synthetic.png',import.meta.url));
    const blurred = await sharp(bytes).blur(8).png().toBuffer();
    const upload = image => call('/files','POST',{roomId,name:'cong-to.png',type:'image/png',purpose:'meter',data:image.toString('base64')},201);
    const create = async fileId => call('/meter/owner-evidence','POST',{roomId,utility:'electric',period,
      photos:[{fileId,guideBox:{left:.1,top:.2,width:.7,height:.4}}]},201);
    const review = (id,change) => call('/meter/submissions/'+id+'/review','POST',{version:1,note,...change});
    const first = await create((await upload(blurred)).id);
    const rejected = await review(first.id,{decision:'reject',note:'Ảnh mờ, cần chụp lại mặt công tơ.'});
    expect(rejected.submission).toMatchObject({status:'rejected',version:2});
    expect((await call('/readings')).records).toEqual([]);
    const file = await upload(bytes), next = await create(file.id);
    const done = await review(next.id,{selectedFileId:file.id,decision:'approve',value:120,imageChecked:true});
    expect(done.submission).toMatchObject({status:'approved',source:'owner',verificationSource:'manual'});
    expect(done.reading).toMatchObject({roomId,period,electricNew:120,confirmed:false});
  });

  if (runtime === 'Worker') {
    it('Tải biên bản dạng nhị phân rồi tải lại đủ byte cùng tên tiếng Việt', async () => {
      const propertyId = await setupProperty(), bytes = Buffer.from('Biên bản thử • 2026');
      const name = 'Biên bản.txt';
      const uploaded = await app.request(new Request('https://trozy.example.test/api/files',{method:'POST',body:bytes,
        headers:{cookie,'Content-Type':'application/octet-stream','X-Trozy-Upload':encodeURIComponent(JSON.stringify({propertyId,name,type:'text/plain'}))}}));
      expect(uploaded.status).toBe(201);
      const {id} = await uploaded.json();
      const download = await apiRequest(app,'/files/'+id,{cookie});
      expect(download.status).toBe(200);
      expect(decodeURIComponent(download.headers.get('content-disposition'))).toContain(name);
      expect(Buffer.from(await download.arrayBuffer())).toEqual(bytes);
    });
    it('Tác vụ định kỳ gửi đúng một thư có đính kèm cho người thuê đã bật email', async () => {
      const {roomId,propertyId,landlord} = await linkedLease();
      await call('/auth/profile','PATCH',{notificationPreferences:{emailNotifications:true,general:true}});
      cookie = landlord;
      const data = Buffer.from('Nội quy mới').toString('base64');
      const attachment = await call('/files','POST',{propertyId,name:'noi-quy.txt',type:'text/plain',data},201);
      const sent = await call('/actions/notification-send','POST',{propertyId,scope:'rooms',roomIds:[roomId],
        fileId:attachment.id,title:'Nội quy áp dụng',body:'Mời đọc văn bản đính kèm.',kind:'general'});
      expect(sent.emailQueued).toBe(1);
      await app.dispatch();
      await app.dispatch();
      expect(app.notifications().filter(row => row.subject==='Nội quy áp dụng')).toEqual([
        expect.objectContaining({to:'tenant@example.test',attachment:{name:'noi-quy.txt',content:data}})]);
    });
  }

  if (runtime === 'Node') {
    it('Phục vụ ảnh tĩnh và trả trạng thái API khi chưa có bản dựng giao diện', async () => {
      const base = 'https://trozy.example.test';
      const asset = '/meter-synthetic.png';
      const expected = readFileSync(new URL('../fixtures'+asset,import.meta.url));
      const get = await app.request(new Request(base+asset));
      expect(get.headers.get('content-type')).toBe('image/png');
      expect(Buffer.from(await get.arrayBuffer())).toEqual(expected);
      const head = await app.request(new Request(base+asset,{method:'HEAD'}));
      expect(head.status).toBe(200);
      expect(await head.text()).toBe('');
      expect((await app.request(new Request(base+'/missing.png'))).status).toBe(404);
      const start = await app.request(new Request(base+'/'));
      expect(await start.json()).toMatchObject({message:expect.stringContaining('Trozy API')});
    });
  }

  it('Cảnh báo điện tăng đột biến theo lịch sử phòng, từng người có trạng thái đối chiếu riêng', async () => {
    const {roomId,propertyId,landlord,renter} = await linkedLease();
    cookie = landlord;
    const date = new Date();
    let electric = 1000, water = 100;
    for (let offset = -4; offset <= 0; offset++) {
      const period = new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+offset,1)).toISOString().slice(0,7);
      const usage = offset ? 100 : 450;
      const r = await call('/readings','POST',{roomId,propertyId,period,electricOld:electric,electricNew:electric+usage,
        waterOld:water,waterNew:water+5,confirmed:false},201);
      await call('/actions/reading-finalize','POST',{id:r.id,confirmAnomaly:true});
      electric += usage;
      water += 5;
    }
    const analyze = async () => (await call('/extensions/B02','POST',{roomId})).result.alerts.find(a => a.kind==='spike' && a.utility==='electric');
    const alert = await analyze();
    expect(alert).toMatchObject({roomId,currentUsage:450,reviewed:false});
    const review = '/ai/alerts/'+encodeURIComponent(alert.id)+'/review';
    await call(review,'POST',{status:'reviewed',note:'Đã đối chiếu hóa đơn',roomId});
    expect(await analyze()).toMatchObject({reviewed:true,reviewNote:'Đã đối chiếu hóa đơn'});
    cookie = renter;
    expect(await analyze()).toMatchObject({id:alert.id,reviewed:false});
    await call(review,'POST',{status:'dismissed',roomId},403);
    const notice = (await call('/notifications')).records.find(n => n.sourceKey===alert.id);
    expect(notice).toMatchObject({roomId,kind:'general'});
  });

  it('Nhập hợp đồng giấy chỉ dành cho bản nháp, khi dịch vụ đọc tắt người dùng vẫn sửa tay được', async () => {
    const {roomId,propertyId,lease} = await activeLease();
    const form = {roomId,collection:'contracts',source:'paper-contract',geminiConsent:true,fileName:'hop-dong.png',
      contractText:'HỢP ĐỒNG THUÊ PHÒNG\nBên thuê: Khách thử\nGiá thuê: 2.500.000 đồng'};
    await call('/paper-contract/confirm','POST',{...form,id:lease.id},409);
    await call('/paper-contract/extract','POST',{...form,geminiConsent:false},400);
    await call('/paper-contract/extract','POST',form,503);
    expect((await call('/contracts')).records.map(c => c.id)).toEqual([lease.id]);
    const tenantForm = {...form,collection:'tenants'};
    expect(await call('/paper-contract/confirm','POST',tenantForm)).toEqual({ok:true});
    const manual = await call('/tenants','POST',{propertyId,roomId,name:'Nhập tay'},201);
    expect(manual.name).toBe('Nhập tay');
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});
