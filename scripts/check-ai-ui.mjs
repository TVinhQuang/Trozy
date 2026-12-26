// React interaction checks in an in-memory DOM. This does not start/control a browser.
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createServer as createVite } from 'vite';
import { openStore, safeUser } from '../src/backend/db.mjs';
import { seedDemo } from '../src/backend/seed.mjs';
import { dataFor } from '../src/backend/domain.mjs';

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://127.0.0.1:5173/', pretendToBeVisual: true });
const previous = new Map();
function install(name, value) { previous.set(name, Object.getOwnPropertyDescriptor(globalThis, name)); Object.defineProperty(globalThis, name, { configurable: true, writable: true, value }); }
for (const name of ['window', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'HTMLTextAreaElement', 'HTMLSelectElement', 'Element', 'Node', 'Event', 'MouseEvent', 'File', 'FileReader', 'FormData', 'MutationObserver']) install(name, name === 'window' ? dom.window : name === 'document' ? dom.window.document : dom.window[name]);
install('getComputedStyle', dom.window.getComputedStyle.bind(dom.window));
install('requestAnimationFrame', callback => setTimeout(() => callback(Date.now()), 0));
install('cancelAnimationFrame', clearTimeout);
install('IS_REACT_ACT_ENVIRONMENT', true);
dom.window.HTMLElement.prototype.scrollIntoView = function () {};
const originalCreate = URL.createObjectURL, originalRevoke = URL.revokeObjectURL;
URL.createObjectURL = () => 'blob:trozy-in-memory-meter'; URL.revokeObjectURL = () => {};
const nativeFetch = globalThis.fetch;
const store = openStore(':memory:'); seedDemo(store);
const rawUser = store.db.prepare('SELECT * FROM users WHERE email=?').get('chu@trozy.vn');
const user = safeUser(rawUser), data = dataFor(store, rawUser);
const vite = await createVite({ plugins:[{name:'fixture-contract-ocr',enforce:'pre',
  resolveId(source){if(source==='./contract-ocr')return '\0fixture-contract-ocr';},
  load(source){if(source==='\0fixture-contract-ocr')return "export async function readContractPage(){return 'Hợp đồng thuê phòng: 101'}";}
}], server: { middlewareMode: true, hmr: false }, appType: 'custom' });
const { createElement: h } = await import('react');
const { render, screen, fireEvent, waitFor, cleanup, act, within, configure } = await import('@testing-library/react');
// FileReader and Vite share the machine with local model checks; allow actual async work to settle.
configure({ asyncUtilTimeout: 5000 });
const { AppContext } = await vite.ssrLoadModule('/src/frontend/context.tsx');
const { PaperContractInput } = await vite.ssrLoadModule('/src/frontend/paper-contract-input.tsx');
const { AIStatusPanel } = await vite.ssrLoadModule('/src/frontend/ai-ui.tsx');
const { MeterCamera } = await vite.ssrLoadModule('/src/frontend/meter-camera.tsx');
const { MeterEvidenceCapture } = await vite.ssrLoadModule('/src/frontend/meter-evidence-capture.tsx');
const { MeterSubmissionReview, MeterSubmissionsPanel, OwnerMeterEvidenceEntry } = await vite.ssrLoadModule('/src/frontend/meter-submissions-panel.tsx');
const { MeterAutomaticPanel, scheduleMeterProposalExpiry } = await vite.ssrLoadModule('/src/frontend/meter-automatic-panel.tsx');
const { cameraReadiness, cameraCounterRectangle } = await vite.ssrLoadModule('/src/frontend/meter-capture-quality.ts');
const { useMeterOwnerUpdates } = await vite.ssrLoadModule('/src/frontend/meter-owner-updates.ts');
const { AssistantPage } = await vite.ssrLoadModule('/src/frontend/pages/Assistant.tsx');
const { OperationsPages } = await vite.ssrLoadModule('/src/frontend/pages/Operations.tsx');
let checks = 0;
function pass(message) { checks++; console.log(`PASS ${message}`); }
function context(page = 'assistant') {
  const mutations = [], actions = [], notifications = [], navigation = [];
  const value = { user, data, bootstrap: { user, data, capabilities: { B01: true, B02: true, B03: false, B04: true, B05: false } }, propertyId: 'property_01', page, setPropertyId() {}, navigate(value) { navigation.push(value); }, refresh: async () => {}, notify(...args) { notifications.push(args); }, mutate: async (...args) => { mutations.push(args); return { id: 'in-memory-record', ...args[1] }; }, action: async (...args) => { actions.push(args); return {}; }, remove: async () => {} };
  return { value, mutations, actions, notifications, navigation };
}
function mount(Component, props, fixture) { return render(h(AppContext.Provider, { value: fixture.value }, h(Component, props))); }
function mockAPI(handler) {
  const requests = [];
  globalThis.fetch = async (url, options = {}) => {
    const path = String(url), body = options.body ? JSON.parse(options.body) : undefined;
    requests.push({ path, method: options.method || 'GET', body });
    const result = await handler(path, body, options);
    if (result === undefined) throw Error(`Unexpected mocked request: ${path}`);
    if (result instanceof Response) return result;
    return new Response(JSON.stringify(result), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  return requests;
}
const status = { provider: 'ollama', available: false, model: 'qwen3:4b-instruct', modelInstalled: false, models: [], message: 'Ollama chưa chạy; tra cứu cục bộ vẫn dùng được.' };
const localResult = answer => ({ feature: 'B01', engine: 'local', answer, sources: [], suggestions: [], warnings: [] });
const technicalQuality = { version: 1, status: 'pass', canSubmit: true, scope: 'counter', checks: { resolution: true, exposure: true, contrast: true, sharpness: true, glare: true }, reasons: [], metrics: { width: 500, height: 100, meanLuma: 130, contrast: 60, edgeEnergy: 100, clippedDark: 0, clippedLight: 0, glareFraction: 0 } };
const readerSubmission = () => ({ id: 'guided-review', version: 3, propertyId: 'property_01', roomId: 'room_101', utility: 'electric', period: '2026-11', status: 'pending', selectedFileId: 'guided-photo-1', photos: [{ fileId: 'guided-photo-1' }, { fileId: 'guided-photo-2' }] });
function automaticResult(submission = readerSubmission(), changes = {}) {
  const fileId = submission.selectedFileId || submission.photos[0].fileId;
  return { status:'unavailable',proposal:null,reason:'Tạm dùng xác minh thủ công.',fileId,submissionVersion:submission.version,...changes };
}
function automaticReady(submission) {
  const fileId = submission.selectedFileId || submission.photos[0].fileId, unit = submission.utility==='water'?'m3':'kWh';
  return automaticResult(submission,{status:'ready',proposal:{
    id:'api-proposal',fileId,submissionId:submission.id,submissionVersion:submission.version,
    status:'ready',requiresConfirmation:true,engine:'gemini-vision',expiresAt:new Date(Date.now()+60000).toISOString(),
    reading:{displayText:'766',integerValue:766,unit}
  },usage:{status:'available',previousValue:700,proposedValue:766,consumption:66,unit,baselineSource:'previous-reading'}});
}

try {
  {
    const applied=[];
    const requests=mockAPI((path,body)=>{
      if(path==='/api/paper-contract/extract'){
        assert.equal(body.geminiConsent,true); assert.equal(body.roomId,'room_101');assert.ok(body.contractText);assert.equal(body.image,undefined);
        return {fields:{rent:'3500000',deposit:'1000000'}};
      }
      if(path==='/api/paper-contract/confirm')return {ok:true};
    });
    render(h('form',{},h('input',{name:'roomId',defaultValue:'room_101'}),h(PaperContractInput,{collection:'contracts',onApply:fields=>applied.push(fields)})));
    fireEvent.click(screen.getByRole('button',{name:'Nhập từ hợp đồng giấy'}));
    assert.equal(screen.queryByLabelText('Ảnh hợp đồng giấy'),null);
    fireEvent.click(screen.getByRole('checkbox',{name:/Google Gemini/}));
    fireEvent.change(screen.getByLabelText('Ảnh hợp đồng giấy'),{target:{files:[new File(['sample'],'contract.png',{type:'image/png'})]}});
    fireEvent.click(screen.getByRole('button',{name:'Đọc ảnh hợp đồng'}));
    const confirm=await screen.findByRole('button',{name:'Điền các trường đã xác nhận'});
    assert.equal(confirm.disabled,true);assert.deepEqual(applied,[]);
    fireEvent.click(screen.getByRole('checkbox',{name:'Tiền thuê mỗi tháng'}));
    fireEvent.click(confirm);
    await waitFor(()=>assert.deepEqual(applied,[{rent:'3500000'}]));
    assert.equal(requests.length,2);
    pass('UC16 obtains consent before upload and only applies individually selected Gemini fields');cleanup();
  }
  // Owner polling refreshes once initially, then only on visible revision changes.
  {
    const savedInterval = dom.window.setInterval, savedClear = dom.window.clearInterval, visibility = Object.getOwnPropertyDescriptor(document, 'visibilityState');
    const timers = new Map(); let nextTimer = 0, revision = 'a'.repeat(64), refreshes = 0, hidden = false, pendingResolve, pendingSignal;
    function Probe({ identity }) { useMeterOwnerUpdates(identity, async signal => { assert.equal(signal.aborted, false); refreshes++; }); return null; }
    const requests = mockAPI((path, body, options) => {
      assert.equal(path, '/api/meter/updates'); assert.equal(body, undefined);
      if (pendingResolve === 'defer') { pendingSignal = options.signal; return new Promise(resolve => { pendingResolve = resolve; }); }
      return { revision };
    });
    try {
      dom.window.setInterval = callback => { const id = ++nextTimer; timers.set(id, callback); return id; };
      dom.window.clearInterval = id => { timers.delete(id); };
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => hidden ? 'hidden' : 'visible' });
      const fixture = context(), view = mount(Probe, { identity: { id: 'tenant-probe', role: 'tenant' } }, fixture);
      assert.equal(requests.length, 0); assert.equal(timers.size, 0);
      view.rerender(h(AppContext.Provider, { value: fixture.value }, h(Probe, { identity: { id: 'owner-probe', role: 'landlord' } })));
      await waitFor(() => assert.equal(refreshes, 1)); assert.equal(timers.size, 1);
      async function tick() { await act(async () => { for (const callback of [...timers.values()]) callback(); await new Promise(resolve => setTimeout(resolve, 0)); }); }
      await tick(); assert.equal(refreshes, 1);
      revision = 'b'.repeat(64); await tick(); assert.equal(refreshes, 2);
      hidden = true; fireEvent(document, new Event('visibilitychange')); assert.equal(timers.size, 0); const before = requests.length;
      await tick(); assert.equal(requests.length, before);
      revision = 'c'.repeat(64); hidden = false; fireEvent(document, new Event('visibilitychange')); await waitFor(() => assert.equal(refreshes, 3));
      pendingResolve = 'defer'; await tick(); assert.equal(typeof pendingResolve, 'function');
      view.rerender(h(AppContext.Provider, { value: fixture.value }, h(Probe, { identity: { id: 'other-tenant', role: 'tenant' } })));
      assert.equal(pendingSignal.aborted, true); assert.equal(timers.size, 0);
      await act(async () => { pendingResolve({ revision: 'd'.repeat(64) }); await Promise.resolve(); }); assert.equal(refreshes, 3);
      let expiredRequests = 0; const normalFetch = globalThis.fetch;
      globalThis.fetch = async () => { expiredRequests++; return new Response(JSON.stringify({ error: 'Phiên đăng nhập đã hết hạn.' }), { status: 401, headers: { 'Content-Type': 'application/json' } }); };
      view.rerender(h(AppContext.Provider, { value: fixture.value }, h(Probe, { identity: { id: 'expired-owner', role: 'landlord' } })));
      await waitFor(() => { assert.equal(expiredRequests, 1); assert.equal(timers.size, 0); }); assert.equal(refreshes, 4, '401 triggers a single session recheck to clear expired account data'); globalThis.fetch = normalFetch;
      view.unmount();
      pass('Only a visible owner polls revisions; unchanged results avoid refresh, account changes abort pending work, expired sessions stop, and tenants never poll');
    } finally { cleanup(); dom.window.setInterval = savedInterval; dom.window.clearInterval = savedClear; if (visibility) Object.defineProperty(document, 'visibilityState', visibility); else delete document.visibilityState; }
  }

  {
    const fixture = context('notifications'), notice = { id: 'meter-ready-notice', propertyId: 'property_01', recipientUserId: user.id, meterSubmissionId: 'meter-submission-ready', title: 'Ảnh công tơ đã được đọc', body: 'Mở ảnh để xem xét và xác minh.', readBy: [], createdAt: '2026-10-28T10:00:00Z' };
    fixture.value = { ...fixture.value, data: { ...data, notifications: [notice] } };
    const requests = mockAPI(() => assert.fail('Navigation must not read AI or mutate notifications implicitly'));
    mount(OperationsPages, { page: 'notifications' }, fixture);
    fireEvent.click(screen.getByRole('button', { name: 'Xem ảnh công tơ' })); assert.deepEqual(fixture.navigation, ['readings']); assert.equal(fixture.actions.length, 0); assert.equal(requests.length, 0);
    const article = screen.getByText(notice.title).closest('article'); fireEvent.click(within(article).getByRole('button', { name: 'Đánh dấu đã đọc' }));
    await waitFor(() => assert.equal(fixture.actions.length, 1)); assert.deepEqual(fixture.actions[0], ['notification-read', { id: notice.id }]); cleanup();
    const tenantRaw = store.db.prepare('SELECT * FROM users WHERE email=?').get('thue@trozy.vn'), tenantFixture = context('notifications');
    tenantFixture.value = { ...tenantFixture.value, user: safeUser(tenantRaw), data: { ...dataFor(store, tenantRaw), notifications: [notice] } };
    mount(OperationsPages, { page: 'notifications' }, tenantFixture);
    assert.equal(screen.queryByText(notice.title), null); assert.equal(screen.queryByRole('button', { name: 'Xem ảnh công tơ' }), null);
    pass('An owner meter notification opens the readings page without implicit marking, while explicit marking and recipient filtering stay separate'); cleanup();
  }

  // A single clear preview is enough, even on a moving phone.
  {
    assert.equal(cameraReadiness(technicalQuality),true);
    assert.equal(cameraReadiness({...technicalQuality,status:'retake'}),false);
    const rect = cameraCounterRectangle(1080, 1920, .85, .95); assert(rect.left >= 0 && rect.top >= 0 && rect.left + rect.width <= 1080 && rect.top + rect.height <= 1920);
    pass('Camera enables on the first clear frame and blocks a bad one immediately');
  }

  // Camera access is explicit; denied/unsupported access keeps the gallery available.
  {
    const originalMedia = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
    try {
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined });
      mount(MeterCamera, { onCapture() { assert.fail('Unsupported camera cannot capture'); } }, context('readings'));
      fireEvent.click(screen.getByRole('button', { name: 'Mở camera để chụp' }));
      await screen.findByText(/Camera trong web cần HTTPS hoặc localhost/);
      pass('Camera explains HTTPS or permission requirements without opening or uploading a photo'); cleanup();
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => { throw Object.assign(Error('denied'), { name: 'NotAllowedError' }); } } });
      mount(MeterCamera, { onCapture() { assert.fail('Denied camera cannot capture'); } }, context('readings'));
      fireEvent.click(screen.getByRole('button', { name: 'Mở camera để chụp' }));
      await screen.findByText(/Chưa được cấp quyền camera/);
      pass('Denied camera access returns an actionable error and does not leave a capture control enabled'); cleanup();
      let resolvePermission, stops = 0;
      const track = { stop() { stops++; }, addEventListener() {} }, stream = { active: true, getTracks: () => [track], getVideoTracks: () => [track] };
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: () => new Promise(resolve => { resolvePermission = resolve; }) } });
      const view = mount(MeterCamera, { onCapture() { assert.fail('Closed camera cannot capture'); } }, context('readings'));
      fireEvent.click(screen.getByRole('button', { name: 'Mở camera để chụp' })); view.unmount();
      await act(async () => { resolvePermission(stream); await Promise.resolve(); }); assert.equal(stops, 1);
      pass('A permission request resolving after unmount immediately stops every camera track'); cleanup();
    } finally { if (originalMedia) Object.defineProperty(navigator, 'mediaDevices', originalMedia); else delete navigator.mediaDevices; }
  }

  // Mock camera frames exercise the shutter gate and release lifecycle, without real hardware.
  {
    const saved = [], remember = (object, key, value) => { saved.push([object, key, Object.getOwnPropertyDescriptor(object, key)]); Object.defineProperty(object, key, { configurable: true, writable: true, value }); };
    let blurry = true, stops = 0, decoded = 0;
    const decode = () => Promise.resolve({width:960,height:540,close(){decoded++;}});
    const captures = [], track = { stop() { stops++; }, addEventListener() {} }, stream = { active: true, getTracks: () => [track], getVideoTracks: () => [track] };
    try {
      remember(navigator, 'mediaDevices', { getUserMedia: async () => stream });
      remember(globalThis, 'createImageBitmap', decode);
      remember(document, 'visibilityState', 'visible');
      remember(dom.window.HTMLMediaElement.prototype, 'play', async () => {});
      remember(dom.window.HTMLMediaElement.prototype, 'readyState', 2);
      remember(dom.window.HTMLVideoElement.prototype, 'videoWidth', 960);
      remember(dom.window.HTMLVideoElement.prototype, 'videoHeight', 540);
      remember(dom.window.HTMLCanvasElement.prototype, 'getContext', () => ({ drawImage() {}, getImageData(x, y, width, height) { const data = new Uint8ClampedArray(width * height * 4); for (let i = 0; i < width * height; i++) { const value = blurry ? 128 : ((Math.floor(i / width / 8) + Math.floor(i % width / 8)) % 2 ? 65 : 190); data.set([value, value, value, 255], i * 4); } return { data, width, height }; } }));
      remember(dom.window.HTMLCanvasElement.prototype, 'toBlob', callback => callback(new dom.window.Blob([new Uint8Array([255, 216, 255, 224, 1])], { type: 'image/jpeg' })));
      mount(MeterCamera, { onCapture: (...args) => captures.push(args) }, context('readings'));
      fireEvent.click(screen.getByRole('button', { name: 'Mở camera để chụp' }));
      await screen.findByText(/Các nét số chưa tách rõ khỏi nền/);
      const shutter = screen.getByRole('button', { name: 'Chụp ảnh đủ nét' }); assert.equal(shutter.disabled, true); fireEvent.click(shutter); assert.equal(captures.length, 0);
      blurry = false;
      await waitFor(() => assert.equal(shutter.disabled, false));
      // The encoded image differs from the last preview. It must never reach the upload queue.
      blurry = true; fireEvent.click(shutter);
      await screen.findByText(/Cần chụp lại/);
      assert.equal(decoded, 1); assert.equal(captures.length, 0);
      blurry = false;
      await waitFor(() => assert.equal(shutter.disabled, false));
      fireEvent.click(shutter);
      await waitFor(() => assert.equal(captures.length, 1)); assert.equal(decoded, 2); assert.equal(captures[0][0].type, 'image/jpeg');
      assert.deepEqual(captures[0][1], cameraCounterRectangle(960, 540, .5, .8));
      blurry = true;
      await screen.findByText(/Các nét số chưa tách rõ khỏi nền/); assert.equal(shutter.disabled, true); fireEvent.click(shutter); assert.equal(captures.length, 1);
      let finishDecode;
      globalThis.createImageBitmap = () => new Promise(resolve => { finishDecode = () => resolve(decode()); });
      blurry = false;
      await waitFor(() => assert.equal(shutter.disabled, false));
      fireEvent.click(shutter);
      await waitFor(() => assert.equal(typeof finishDecode, 'function'));
      fireEvent.click(screen.getByRole('button', { name: 'Tắt camera' })); assert.equal(stops, 1);
      await act(async () => { finishDecode(); await Promise.resolve(); });
      assert.equal(decoded, 3); assert.equal(captures.length, 1);
      pass('The live shutter rejects unclear frames, enables immediately on clarity, reopens JPEG pixels and releases camera tracks'); cleanup();
    } finally { cleanup(); for (const [object, key, descriptor] of saved.reverse()) { if (descriptor) Object.defineProperty(object, key, descriptor); else delete object[key]; } }
  }

﻿  {
    const fixture = context('assistant');
    const requests = mockAPI(path => path === '/api/ai/status' ? status : undefined);
    mount(AIStatusPanel, {}, fixture);
    await screen.findByText('Tra cứu cục bộ sẵn sàng');
    assert.equal(requests.length, 1); assert(screen.getByText(status.model));
    assert.equal(screen.queryByText(/OCR|Vision|PaddleOCR/), null);
    pass('Assistant status reports text assistance independently of the guided meter reader'); cleanup();
  }

  {
    const fixture = context('readings'), updates = []; let uploads = 0;
    const requests = mockAPI((path, body) => {
      assert.equal(path, '/api/files'); assert.equal(body.roomId, 'room_101'); assert.equal(body.propertyId, 'property_01');
      return { id: `capture-file-${++uploads}` };
    });
    mount(MeterEvidenceCapture, { roomId: 'room_101', period: '2026-11', utility: 'electric', onChange: photos => updates.push(photos) }, fixture);
    fireEvent.change(screen.getByLabelText('Ảnh công tơ để gửi chủ nhà'), { target: { files: [1, 2, 3].map(index => new File([new Uint8Array([137, 80, 78, 71, index])], `capture-${index}.png`, { type: 'image/png' })) } });
    await waitFor(() => { assert.equal(uploads, 3); assert(updates.at(-1).every(photo => !photo.pending)); });
    assert.deepEqual(updates.at(-1).map(photo => photo.fileId), ['capture-file-1', 'capture-file-2', 'capture-file-3']);
    assert(updates.at(-1).every(photo => Object.keys(photo).every(key => ['fileId', 'pending'].includes(key))));
    assert.equal(requests.length, 3); assert.equal(screen.queryByRole('spinbutton'), null); assert.equal(screen.queryByRole('radio'), null);
    fireEvent.click(screen.getByRole('button', { name: 'Xóa ảnh 1' })); assert.equal(updates.at(-1).length, 2); assert.equal(updates.at(-1)[1].fileId, 'capture-file-3');
    pass('Tenant capture uploads only original photos and removes one without changing the others'); cleanup();
  }

  {
    let resolveUpload, pendingSignal; const updates = [], fixture = context('readings');
    mockAPI((path, body, options) => { assert.equal(path, '/api/files'); pendingSignal = options.signal; return new Promise(resolve => { resolveUpload = resolve; }); });
    const props = { roomId: 'room_101', period: '2026-11', utility: 'electric', onChange: photos => updates.push(photos) };
    const view = mount(MeterEvidenceCapture, props, fixture);
    fireEvent.change(screen.getByLabelText('Ảnh công tơ để gửi chủ nhà'), { target: { files: [new File([new Uint8Array([137, 80, 78, 71])], 'old.png', { type: 'image/png' })] } });
    await waitFor(() => assert.equal(typeof resolveUpload, 'function'));
    view.rerender(h(AppContext.Provider, { value: fixture.value }, h(MeterEvidenceCapture, { ...props, period: '2026-12' })));
    assert.equal(pendingSignal.aborted, true);
    await act(async () => { resolveUpload({ id: 'old-photo' }); await Promise.resolve(); });
    assert.deepEqual(updates.at(-1), []); assert.equal(screen.queryByLabelText('Ảnh công tơ 1'), null);
    pass('Changing the period cancels old uploads and clears the previous photo selection'); cleanup();
  }

  {
    const savedTimeout = globalThis.setTimeout, savedClear = globalThis.clearTimeout, savedNow = Date.now;
    let currentTime = 1000000000000, expired = 0, next = 0; const timers = new Map();
    try {
      Date.now = () => currentTime;
      globalThis.setTimeout = (callback, delay) => { const id = ++next; timers.set(id, { callback, delay }); return id; };
      globalThis.clearTimeout = id => timers.delete(id);
      const expiry = currentTime + 31 * 86400000, cancel = scheduleMeterProposalExpiry(new Date(expiry).toISOString(), () => { expired++; });
      let entry = [...timers.entries()][0]; assert.equal(entry[1].delay, 2147483647);
      timers.delete(entry[0]); currentTime += entry[1].delay; entry[1].callback(); assert.equal(expired, 0);
      entry = [...timers.entries()][0]; assert.equal(entry[1].delay, expiry - currentTime);
      timers.delete(entry[0]); currentTime = expiry; entry[1].callback(); assert.equal(expired, 1); cancel(); assert.equal(timers.size, 0);
      const stop = scheduleMeterProposalExpiry(new Date(currentTime + 1000).toISOString(), () => { expired++; }); stop(); assert.equal(timers.size, 0);
    } finally { globalThis.setTimeout = savedTimeout; globalThis.clearTimeout = savedClear; Date.now = savedNow; }
    pass('Thirty-one-day proposals re-arm past the browser timer limit and expire only at their actual expiry, with cancellable timers');
  }

  {
    const fixture = context('readings'), submission = readerSubmission(); let saved = 0;
    const requests = mockAPI((path, body) => {
      if (path.startsWith('/api/meter/submissions/guided-review/automatic?')) return automaticReady(submission);
      assert.equal(path, '/api/meter/submissions/guided-review/review');
      assert.equal(body.proposalId,'api-proposal');assert.equal(body.imageChecked,true);assert.equal(body.value,766);
      return { submission: { status: 'approved' } };
    });
    mount(MeterSubmissionReview, { submission, onClose() {}, onSaved: async () => { saved++; } }, fixture);
    const value = screen.getByLabelText('Chỉ số điện xác minh (kWh, phần nguyên)'), approve = screen.getByRole('button', { name: 'Xác minh chỉ số này' });
    const apply = await screen.findByRole('button', { name: 'Dùng chỉ số đề xuất' });
    assert.equal(requests.length, 1); assert.equal(value.value, ''); assert.equal(screen.queryByLabelText('Số ô số trên hàng chỉ số'), null);
    assert.equal(value.value, ''); assert.equal(saved, 0); assert.equal(requests.some(request => request.path.endsWith('/review')), false);
    fireEvent.click(apply);
    assert.equal(value.value,'766');assert.equal(approve.disabled,true);
    fireEvent.click(screen.getByRole('checkbox',{name:/Tôi đã đối chiếu/}));
    fireEvent.click(approve);
    await waitFor(()=>assert.equal(saved,1));assert.equal(requests.length,2);
    pass('Gemini only fills a proposal upon explicit apply, then requires image confirmation');cleanup();
  }

  {
    const fixture = context('readings'), submission = readerSubmission(); let saved = 0;
    const requests = mockAPI((path, body) => {
      if (path.startsWith('/api/meter/submissions/guided-review/automatic?')) return automaticResult(submission,{reason:'Gemini Vision chưa sẵn sàng.'});
      assert.equal(path, '/api/meter/submissions/guided-review/review'); assert.equal(body.value, 12001); assert.equal(body.proposalId, undefined); return { submission: { status: 'approved' } };
    });
    mount(MeterSubmissionReview, { submission, onClose() {}, onSaved: async () => { saved++; } }, fixture);
    await screen.findByText(/Gemini Vision chưa sẵn sàng/);
    const value = screen.getByLabelText('Chỉ số điện xác minh (kWh, phần nguyên)'); assert.equal(value.value, '');
    fireEvent.change(value, { target: { value: '12001' } }); fireEvent.change(screen.getByLabelText(/Ghi chú xác minh hoặc lý do yêu cầu chụp lại/), { target: { value: 'Đã kiểm tra chỉ số trực tiếp trên ảnh gốc.' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Tôi đã đối chiếu từng ô số, đơn vị và cách chia phần nguyên/phần lẻ trên ảnh gốc' })); fireEvent.click(screen.getByRole('button', { name: 'Xác minh chỉ số này' }));
    await waitFor(() => assert.equal(saved, 1)); assert.equal(requests.length, 2); assert.equal(requests.some(request => /\/(locate|read)$/.test(request.path)), false);
    pass('Unavailable API leaves manual image verification and saving fully usable'); cleanup();
  }

  {
    const fixture=context('readings');
    fixture.value.bootstrap.capabilities.meterReader=false;
    const submission={id:'expired',version:1,roomId:'room_101',utility:'electric',period:'2026-11',status:'pending',
      photos:[{fileId:'expired-photo',expiresAt:'2000-01-01T00:00:00Z'}]};
    const requests=mockAPI((path,body)=>{assert.equal(path,'/api/meter/submissions/expired/review');assert.equal(body.decision,'reject');return {};});
    mount(MeterSubmissionReview,{submission,onClose(){},onSaved:async()=>{}},fixture);
    assert(screen.getByText('Ảnh đã hết thời hạn lưu một tháng.'));
    assert.equal(screen.queryByRole('img'),null);
    assert(screen.getByRole('button',{name:'Xác minh chỉ số này'}).disabled);
    fireEvent.change(screen.getByRole('textbox'),{target:{value:'Ảnh đã hết hạn, vui lòng chụp lại.'}});
    fireEvent.click(screen.getByRole('button',{name:'Yêu cầu chụp lại'}));
    await waitFor(()=>assert.equal(requests.length,1));
    pass('Expired cloud evidence offers a retake without an image, OCR request or approval');cleanup();
  }

  {
    const fixture = context('readings'), submission = { id: 'manual-review', version: 2, roomId: 'room_101', utility: 'electric', period: '2026-11', status: 'pending', selectedFileId: 'original-photo', photos: [{ fileId: 'original-photo', result: { rawText: 'PRIVATE-MACHINE', suggestedValue: 77777 } }] };
    let saved = 0;
    const requests = mockAPI((path, body) => { if (path.startsWith('/api/meter/submissions/manual-review/automatic?')) return automaticResult(submission); assert.equal(path, '/api/meter/submissions/manual-review/review'); assert.equal(body.selectedFileId, 'original-photo'); assert.equal(body.value, 13001); assert.equal(body.imageChecked, true); assert.equal(body.version, 2); assert.equal(body.analysisId, undefined); return { submission: { status: 'approved' } }; });
    mount(MeterSubmissionReview, { submission, onClose() {}, onSaved: async () => { saved++; } }, fixture);
    await screen.findByText('Tạm dùng xác minh thủ công.');
    assert(screen.getByRole('img', { name: 'Ảnh gốc công tơ điện do người thuê gửi' }));
    const value = screen.getByRole('spinbutton'), approve = screen.getByRole('button', { name: 'Xác minh chỉ số này' });
    assert.equal(value.value, ''); assert.equal(approve.disabled, true); assert.equal(screen.queryByText('PRIVATE-MACHINE'), null);
    fireEvent.change(value, { target: { value: '13000' } }); fireEvent.click(screen.getByRole('checkbox')); fireEvent.change(value, { target: { value: '13001' } }); assert.equal(screen.getByRole('checkbox').checked, false);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Đã xem và đối chiếu ảnh gốc.' } }); assert.equal(approve.disabled, true);
    fireEvent.click(screen.getByRole('checkbox')); assert.equal(approve.disabled, false); assert.equal(requests.length, 1);
    fireEvent.click(approve); await waitFor(() => assert.equal(saved, 1)); assert.equal(requests.length, 2);
    pass('Owner review starts blank and saves a manual value only after image confirmation and a review note'); cleanup();
    const rawTenant = store.db.prepare('SELECT * FROM users WHERE email=?').get('thue@trozy.vn'), tenantFixture = context('readings');
    tenantFixture.value = { ...tenantFixture.value, user: safeUser(rawTenant), data: dataFor(store, rawTenant) };
    const requestsBeforeTenant = requests.length;
    mount(MeterSubmissionReview, { submission, onClose() {}, onSaved: async () => assert.fail('A tenant cannot approve') }, tenantFixture);
    assert(screen.getByRole('img', { name: 'Ảnh công tơ điện đã gửi 1' })); assert.equal(screen.queryByRole('spinbutton'), null); assert.equal(screen.queryByRole('checkbox'), null); assert.equal(screen.queryByText('PRIVATE-MACHINE'), null);
    assert.equal(requests.length, requestsBeforeTenant); assert.equal(screen.queryByRole('button', { name: 'Dùng chỉ số đề xuất' }), null); assert.equal(screen.queryByRole('button', { name: 'Chỉnh vùng / đọc thủ công' }), null);
    pass('Tenant receipts show photos and status without readings, recognition requests, proposals or owner review controls'); cleanup();
  }

  {
    const fixture = context('readings'), submission = { ...readerSubmission(), createdAt: '2026-11-05T09:00:00.000Z' };
    fixture.value.data = { ...data, meterSubmissions: [submission] };
    const requests = mockAPI(path => { assert.equal(path, '/api/meter/submissions/guided-review/automatic?fileId=guided-photo-1'); return automaticReady(submission); });
    mount(MeterSubmissionsPanel, {}, fixture);
    await screen.findByText('Dự kiến dùng 66 kWh'); assert(screen.getByText('Đầu kỳ 700 → đề xuất ghi 766'));
    assert.equal(screen.queryByRole('dialog'), null); assert.equal(requests.length, 1); assert.equal(requests[0].method, 'GET');
    assert.equal(fixture.mutations.length, 0); assert.equal(fixture.actions.length, 0); cleanup();
    const rawTenant = store.db.prepare('SELECT * FROM users WHERE email=?').get('thue@trozy.vn'), tenantFixture = context('readings');
    tenantFixture.value.user = safeUser(rawTenant); tenantFixture.value.data = { ...dataFor(store, rawTenant), meterSubmissions: [submission] };
    const before = requests.length; mount(MeterSubmissionsPanel, {}, tenantFixture);
    assert.equal(requests.length, before); assert.equal(screen.queryByText('Dự kiến dùng 66 kWh'), null); assert.equal(screen.queryByText(/Chỉ số đề xuất/), null);
    pass('Owners see prepared reading and usage in the room submission list before opening an image; tenant lists never fetch or reveal automatic proposals'); cleanup();
  }

  {
    const fixture = context('readings'), submissions = Array.from({ length: 32 }, (_, index) => ({ ...readerSubmission(), id: `bounded-${index}`, selectedFileId: `bounded-file-${index}`, photos: [{ fileId: `bounded-file-${index}` }], createdAt: '2026-11-05T09:00:00.000Z' }));
    fixture.value.data = { ...data, meterSubmissions: submissions };
    let active = 0, maximum = 0; const responses = [];
    const requests = mockAPI(path => {
      const id = path.match(/submissions\/([^/]+)\/automatic/)[1], row = submissions.find(item => item.id === id);
      active++; maximum = Math.max(maximum, active);
      return new Promise(resolve => responses.push(() => { active--; resolve(automaticReady(row)); }));
    });
    const view = mount(MeterSubmissionsPanel, {}, fixture); await waitFor(() => assert.equal(requests.length, 3));
    for (let batch = 0; batch < 12 && (requests.length < 30 || active); batch++) {
      await act(async () => { responses.splice(0).forEach(resolve => resolve()); await Promise.resolve(); });
    }
    await waitFor(() => assert.equal(requests.length, 30)); assert.equal(maximum, 3); assert.equal(active, 0);
    assert(screen.getByText('Trang 1/2 · 32 bộ ảnh')); assert.equal(screen.getByRole('button', { name: 'Trang trước' }).disabled, true);
    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' })); await waitFor(() => assert.equal(requests.length, 32));
    await act(async () => { responses.splice(0).forEach(resolve => resolve()); await Promise.resolve(); });
    assert(screen.getByText('Trang 2/2 · 32 bộ ảnh')); assert.equal(screen.getByRole('button', { name: 'Trang sau' }).disabled, true); assert.equal(screen.getAllByRole('button', { name: 'Xem ảnh & xác minh' }).length, 2);
    assert(requests.some(request => request.path.includes('bounded-31/')));
    view.unmount(); pass('List previews use at most three concurrent requests per thirty-row page and older submissions remain reachable through pagination'); cleanup();
  }

  {
    const rawTenant = store.db.prepare('SELECT * FROM users WHERE email=?').get('thue@trozy.vn'), fixture = context('readings'); let uploads = 0, refreshes = 0;
    fixture.value = { ...fixture.value, user: safeUser(rawTenant), data: dataFor(store, rawTenant), refresh: async () => { refreshes++; } };
    const requests = mockAPI((path, body) => {
      if (path === '/api/files') return { id: `tenant-photo-${++uploads}` };
      assert.equal(path, '/api/meter/submissions'); assert.deepEqual(body.photos, [{ fileId: 'tenant-photo-1' }]); assert.equal(body.period, '2026-12'); assert.equal(body.utility, 'electric');
      assert.deepEqual(Object.keys(body).sort(), ['note', 'period', 'photos', 'roomId', 'utility']); return { id: 'photo-receipt', status: 'pending', photos: body.photos };
    });
    mount(MeterSubmissionsPanel, {}, fixture); fireEvent.click(screen.getByRole('button', { name: 'Chụp điện' }));
    fireEvent.change(screen.getByLabelText(/Kỳ gửi ảnh/), { target: { value: '2026-12' } });
    fireEvent.change(screen.getByLabelText('Ảnh công tơ để gửi chủ nhà'), { target: { files: [new File([new Uint8Array([137, 80, 78, 71])], 'meter.png', { type: 'image/png' })] } });
    const send = await screen.findByRole('button', { name: 'Gửi 1 ảnh cho chủ nhà' }); await waitFor(() => assert.equal(send.disabled, false));
    assert.equal(requests.filter(request => request.path === '/api/meter/submissions').length, 0); assert.equal(screen.queryByRole('spinbutton'), null); assert.equal(screen.queryByRole('checkbox'), null);
    fireEvent.click(send); await waitFor(() => assert.equal(refreshes, 1)); await waitFor(() => assert.equal(screen.queryByRole('dialog'), null));
    assert.equal(requests.length, 2); assert.equal(fixture.mutations.length, 0);
    pass('Tenant explicitly sends photo IDs for owner review with no recognition or reading request'); cleanup();
  }

  {
    const fixture = context('readings'); let refreshes = 0;
    const originalRecords = JSON.stringify({ readings: data.readings, invoices: data.invoices });
    fixture.value = { ...fixture.value, data: { ...data, meterSubmissions: [], rooms: [...data.rooms, { id: 'other-property-room', propertyId: 'other-property-ui', code: 'UI-OTHER' }] }, refresh: async () => { refreshes++; throw Error('Tải lại danh sách tạm thời thất bại.'); } };
    const pendingRow = { ...readerSubmission(), id: 'owner-created-ui', source: 'owner', utility: 'water', period: '2026-12', version: 1, selectedFileId: 'owner-upload-ui', photos: [{ fileId: 'owner-upload-ui' }] };
    const requests = mockAPI((path, body) => {
      if (path === '/api/files') { assert.equal(body.roomId, 'room_101'); assert.equal(body.propertyId, 'property_01'); assert.equal(body.name, 'owner-meter.png'); assert.equal(body.type, 'image/png'); return { id: 'owner-upload-ui' }; }
      if (path === '/api/meter/owner-evidence') {
        assert.deepEqual(body, { roomId: 'room_101', period: '2026-12', utility: 'water', photos: [{ fileId: 'owner-upload-ui' }], note: '' }); return new Response(JSON.stringify(pendingRow), { status: 201, headers: { 'Content-Type': 'application/json' } });
      }
      assert.equal(path, '/api/meter/submissions/owner-created-ui/automatic?fileId=owner-upload-ui');
      return automaticReady(pendingRow);
    });
    mount(MeterSubmissionsPanel, {}, fixture); assert.equal(requests.length, 0); fireEvent.click(screen.getByRole('button', { name: 'Đọc ảnh công tơ' }));
    assert(screen.getByRole('dialog', { name: 'Đọc ảnh công tơ của chủ nhà' })); assert.equal(screen.queryByRole('option', { name: /UI-OTHER/ }), null);
    fireEvent.change(screen.getByLabelText(/Phòng của ảnh công tơ/), { target: { value: 'room_101' } }); fireEvent.change(screen.getByLabelText(/Kỳ của ảnh công tơ/), { target: { value: '2026-12' } }); fireEvent.change(screen.getByLabelText('Loại công tơ trong ảnh'), { target: { value: 'water' } });
    const upload = screen.getByLabelText('Ảnh công tơ chủ nhà cần xác minh'), create = screen.getByRole('button', { name: 'Tạo bộ ảnh & đọc tự động' });
    fireEvent.change(upload, { target: { files: [new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'too-large.png', { type: 'image/png' })] } });
    await screen.findByText('Chọn JPG, PNG hoặc WebP có dữ liệu, tối đa 5 MiB mỗi ảnh.'); assert.equal(requests.length, 0); assert.equal(create.disabled, true);
    fireEvent.change(upload, { target: { files: [new File([new Uint8Array([137, 80, 78, 71, 4])], 'owner-meter.png', { type: 'image/png' })] } });
    await waitFor(() => assert.equal(create.disabled, false)); assert.equal(requests.length, 1); assert.equal(requests[0].path, '/api/files'); assert.equal(fixture.mutations.length, 0);
    fireEvent.click(create); await screen.findByRole('dialog', { name: 'Minh chứng nước · 2026-12' }); await screen.findByRole('button', { name: 'Dùng chỉ số đề xuất' });
    assert.equal(screen.getByLabelText('Chỉ số nước xác minh (m³, phần nguyên)').value, ''); assert.equal(screen.getByRole('button', { name: 'Xác minh chỉ số này' }).disabled, true); assert.equal(screen.queryByLabelText('Số ô số trên hàng chỉ số'), null);
    assert.equal(refreshes, 1); assert.equal(requests.filter(request => request.path === '/api/meter/owner-evidence').length, 1); assert.equal(requests.filter(request => /\/(read|locate|review)$/.test(request.path)).length, 0);
    assert.equal(fixture.mutations.length, 0); assert.equal(fixture.actions.length, 0); assert.equal(JSON.stringify({ readings: data.readings, invoices: data.invoices }), originalRecords);
    assert.equal(requests.filter(request => request.path.includes('/automatic?')).length, 1);
    pass('Owner entry enforces size and room/property scope, creates pending evidence and automatically loads a proposal without crop/read clicks, preserving blank reviewed readings even if refresh fails'); cleanup();
  }

  {
    const fixture = context('readings'); let resolveUpload, uploadSignal, resolveCreate, createSignal, created = 0;
    const requests = mockAPI((path, body, options) => {
      if (path === '/api/files') { uploadSignal = options.signal; return new Promise(resolve => { resolveUpload = resolve; }); }
      assert.equal(path, '/api/meter/owner-evidence'); createSignal = options.signal; return new Promise(resolve => { resolveCreate = resolve; });
    });
    const view = mount(MeterSubmissionsPanel, {}, fixture); fireEvent.click(screen.getByRole('button', { name: 'Đọc ảnh công tơ' }));
    fireEvent.change(screen.getByLabelText('Ảnh công tơ chủ nhà cần xác minh'), { target: { files: [new File([new Uint8Array([137, 80, 78, 71])], 'stale-owner.png', { type: 'image/png' })] } });
    await waitFor(() => assert.equal(typeof resolveUpload, 'function'));
    view.rerender(h(AppContext.Provider, { value: { ...fixture.value, propertyId: 'other-property-ui' } }, h(MeterSubmissionsPanel)));
    assert.equal(uploadSignal.aborted, true); await act(async () => { resolveUpload({ id: 'old-owner-photo' }); await Promise.resolve(); }); assert.equal(screen.queryByRole('dialog'), null); assert.equal(requests.length, 1); cleanup();
    const direct = mount(OwnerMeterEvidenceEntry, { onClose() {}, onCreated: async () => { created++; } }, fixture);
    fireEvent.change(screen.getByLabelText('Ảnh công tơ chủ nhà cần xác minh'), { target: { files: [new File([new Uint8Array([137, 80, 78, 71])], 'closed-owner.png', { type: 'image/png' })] } });
    await waitFor(() => assert.equal(requests.length, 2)); await act(async () => { resolveUpload({ id: 'closed-owner-photo' }); await Promise.resolve(); });
    const create = screen.getByRole('button', { name: 'Tạo bộ ảnh & đọc tự động' }); await waitFor(() => assert.equal(create.disabled, false)); fireEvent.click(create);
    await waitFor(() => assert.equal(typeof resolveCreate, 'function')); direct.unmount(); assert.equal(createSignal.aborted, true);
    await act(async () => { resolveCreate({ ...readerSubmission(), source: 'owner', status: 'pending' }); await Promise.resolve(); }); assert.equal(created, 0); assert.equal(requests.filter(request => /\/(read|locate|review)$/.test(request.path)).length, 0);
    pass('Switching property aborts owner photo uploads, and closing owner creation rejects a late pending response instead of attaching it to another review'); cleanup();
  }

  // UC45/46: review the tenant's submitted values before the server classifies the saved ticket.
  {
    const fixture=context('issues');fixture.value.user={...fixture.value.user,id:'user_tenant',role:'tenant',tenantId:'tenant_01'};const requests=mockAPI(()=>undefined);
    mount(OperationsPages,{page:'issues'},fixture);
    fireEvent.click(screen.getByRole('button',{name:'Gửi yêu cầu sửa chữa'}));
    const dialog=screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/Tiêu đề/),{target:{value:'Máy lạnh phòng tôi bị hỏng'}});
    fireEvent.change(within(dialog).getByLabelText(/Mô tả sự cố/),{target:{value:'Máy lạnh bị rò nước khi đang hoạt động.'}});
    fireEvent.click(within(dialog).getByRole('button',{name:'Kiểm tra phiếu'}));
    assert.equal(fixture.mutations.length,0);assert.equal(requests.length,0);
    pass('Maintenance review preserves the unsubmitted report without invoking AI');
    fireEvent.click(within(dialog).getByRole('button',{name:'Xác nhận gửi phiếu'}));
    await waitFor(()=>assert.equal(fixture.mutations.length,1));
    assert.equal(fixture.mutations[0][1].priority,'normal');assert(fixture.mutations[0][1].submissionId);
    pass('Confirmed maintenance report is submitted once with original classification');cleanup();
  }

  // B01: persisted history, escaped model output, citations and explicit draft confirmation.
  {
    const fixture = context('assistant');
    const dangerousText = '<img src=x onerror="window.__aiInjected=true"> Nội dung AI cần đối chiếu.';
    const history = [
      { id: 'older', createdAt: '2026-10-26T08:00:00Z', input: { question: 'Câu hỏi cũ', propertyId: 'property_01' }, result: localResult('Kết quả cũ') },
      { id: 'newer', createdAt: '2026-10-27T08:00:00Z', input: { question: 'Câu hỏi mới', propertyId: 'property_01' }, result: localResult('Kết quả mới') },
    ];
    const requests = mockAPI((path, body) => {
      if (path === '/api/ai/history?feature=B01') return { entries: history };
      if (path === '/api/ai/status') return status;
      if (path === '/api/extensions/B01') { assert.equal(body.propertyId, 'property_01'); assert.equal(body.question, 'Soạn thông báo kiểm tra điện nước'); assert.equal(body.history.length, 4); return { result: { ...localResult(dangerousText), engine: 'ollama', model: 'qwen3:4b-instruct', sources: [{ collection: 'rooms', id: 'room_101', label: 'Nguồn phòng 101', page: 'rooms' }], draft: { title: 'Kiểm tra điện nước', body: 'Mời phòng 101 đối chiếu chỉ số.', kind: 'general', roomIds: ['room_101'] } } }; }
      if (path === '/api/ai/history/clear') return { ok: true };
    });
    mount(AssistantPage, {}, fixture);
    await screen.findByText('Kết quả mới');
    assert.deepEqual([...document.querySelectorAll('.ai-message.user p')].map(node => node.textContent), ['Câu hỏi cũ', 'Câu hỏi mới']);
    assert.equal(document.querySelectorAll('.ai-message .ai-engine').length, 2);
    assert([...document.querySelectorAll('.ai-message .ai-engine')].every(node => node.textContent.includes('Tra cứu dữ liệu cục bộ')));
    pass('B01 restores history chronologically and labels local answers truthfully');
    fireEvent.change(screen.getByLabelText('Câu hỏi cho trợ lý Trozy'), { target: { value: 'Soạn thông báo kiểm tra điện nước' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi câu hỏi' }));
    await screen.findByText(dangerousText);
    assert.equal(document.querySelectorAll('.ai-answer img').length, 0);
    assert.equal(dom.window.__aiInjected, undefined);
    assert(screen.getByText('Ollama · qwen3:4b-instruct'));
    fireEvent.click(screen.getByRole('button', { name: 'Nguồn phòng 101' }));
    assert.deepEqual(fixture.navigation, ['rooms']); assert.equal(fixture.mutations.length, 0);
    pass('B01 escapes untrusted output, distinguishes Ollama and links allowed sources');
    fireEvent.click(screen.getByRole('button', { name: 'Xem trước thông báo' }));
    const dialog = screen.getByRole('dialog');
    assert.equal(fixture.mutations.length, 0);
    assert.equal(within(dialog).getByRole('checkbox', { name: 'Phòng 101' }).checked, true);
    fireEvent.change(within(dialog).getByLabelText(/Nội dung thông báo/), { target: { value: 'Nội dung đã được chủ trọ kiểm tra.' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận gửi thông báo' }));
    await waitFor(() => assert.equal(fixture.actions.length, 1));
    assert.equal(fixture.actions[0][0], 'notification-send');
    assert.deepEqual(fixture.actions[0][1].roomIds, ['room_101']);
    assert.equal(fixture.actions[0][1].propertyId, 'property_01');
    assert.equal(fixture.actions[0][1].body, 'Nội dung đã được chủ trọ kiểm tra.');
    pass('B01 draft preview never sends; explicit confirmation sends reviewed targeted content');
    fireEvent.click(screen.getByRole('button', { name: 'Xóa lịch sử của tôi' }));
    assert(!requests.some(request => request.path === '/api/ai/history/clear'));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Xóa lịch sử', exact: true }));
    await screen.findByText('Hôm nay bạn muốn biết điều gì?');
    assert.equal(requests.filter(request => request.path === '/api/ai/history/clear').length, 1);
    pass('B01 clearing history requires its own explicit confirmation');
    cleanup();
  }
  {
    const submission = readerSubmission();
    mockAPI(path => {
      if (path === '/api/ai/status') return { provider: 'gemini', available: true, model: 'gemini-3.1-flash-lite', modelInstalled: true, models: ['gemini-3.5-flash', 'gemini-3.1-flash-lite'], rotationPool: ['gemini-3.5-flash', 'gemini-3.1-flash-lite'], availableModels: 1, keyCount: 1, message: 'Gemini API sẵn sàng (gemini-3.1-flash-lite · xoay vòng 1/2 model miễn phí).' };
      if (path.includes('/automatic?fileId=')) return automaticReady(submission);
    });
    const fixture = context('assistant');
    mount(AIStatusPanel, {}, fixture);
    await screen.findByText('Trợ lý AI Gemini');
    assert(screen.getAllByText(/gemini-3.1-flash-lite.*1\/2 model/).length >= 1);
    cleanup();
    const applied = [];
    mount(MeterAutomaticPanel, { submission, fileId: submission.selectedFileId, onApply: p => applied.push(p), onInvalidate() {} }, context('readings'));
    await screen.findByText('766 kWh',{selector:'strong'});
    assert.equal(applied.length, 0);
    fireEvent.click(screen.getByRole('button', { name: 'Dùng chỉ số đề xuất' }));
    assert.equal(applied.length, 1);
    assert.equal(applied[0].engine, 'gemini-vision');
    pass('Gemini status shows available models and API proposals require an explicit apply');
    cleanup();
  }
  console.log(`PASS: ${checks} AI interaction checks in an isolated in-memory DOM. No real browser, Ollama, file persistence or messages were used.`);
} finally {
  await act(async () => { cleanup(); });
  globalThis.fetch = nativeFetch;
  await vite.close(); store.close();
  URL.createObjectURL = originalCreate; URL.revokeObjectURL = originalRevoke;
  dom.window.close();
  for (const [name, descriptor] of previous) { if (descriptor) Object.defineProperty(globalThis, name, descriptor); else delete globalThis[name]; }
}
