const $ = id => document.getElementById(id);
const labels = {read:'Đọc được',review:'Cần kiểm tra',error:'Lỗi',loading:'Đang đọc',pending:'Chờ đọc'};
const utilities = {auto:'Tự nhận diện',electric:'Điện',water:'Nước'};
const units = {kWh:'kWh',m3:'m³'};
let photos = [];
let selected;
let active;
let configured = false;
let stopped = false;
let adding = false;
let maxBytes = 12 * 1024 * 1024;

function display(id, text) {
  $(id).textContent = text || '';
  $(id).hidden = !text;
}
function tone(node, state, label = labels[state]) {
  node.dataset.tone = state;
  node.textContent = label;
}
function match(item) {
  if (!item.result?.reading || !/^[0-9]{1,9}$/.test(item.expected)) return null;
  return Number(item.expected) === item.result.reading.value;
}
function compare() {
  const same = match(selected);
  const invalid = selected.expected !== '' && same === null;
  $('expected').setAttribute('aria-invalid', String(invalid));
  if (invalid) return tone($('comparison'),'error','Nhập 1 đến 9 chữ số phần nguyên, không dùng dấu phân cách.');
  if (same === null) tone($('comparison'),'pending','');
  else tone($('comparison'),same ? 'read':'error',same ? 'Khớp chỉ số':'Lệch chỉ số');
}
function stateOf(item) {
  return active?.current === item ? 'loading' : item.result?.status || 'pending';
}
function renderOutput() {
  const result = selected?.result;
  const loading = Boolean(active?.current && selected === active.current);
  const reading = result?.reading;
  $('waiting').hidden = !loading;
  $('emptyResult').hidden = Boolean(result || loading);
  $('state').hidden = !result && !loading;
  $('output').hidden = loading || !result;
  $('numbers').hidden = $('verify').hidden = loading || !reading;
  if (loading) {
    tone($('state'),'loading');
    $('progress').textContent = active.total > 1 ? `Đang đọc ảnh ${active.number} trong ${active.total} ảnh…` : 'Gemini đang kiểm tra mặt số…';
    return;
  }
  if (!result) {
    $('emptyResult').textContent = selected ? 'Bấm đọc để xem chỉ số của ảnh này.' : 'Chọn ảnh rồi bấm đọc để xem chỉ số và lý do nhận diện.';
    return;
  }
  const {detected,code,model,durationMs,providerHttp,dimensions} = result;
  tone($('state'),result.status,code === 'aborted' ? 'Đã dừng' : labels[result.status]);
  if (reading) {
    $('value').textContent = reading.value;
    $('unit').textContent = units[reading.unit];
    $('digits').textContent = reading.digits;
    $('fraction').textContent = reading.fraction ? ','+reading.fraction : '';
    $('expected').value = selected.expected;
    compare();
  }
  $('reason').textContent = result.reason;
  display('hint',result.hint);
  $('details').textContent = [
    utilities[detected], model, dimensions && `${dimensions.width} × ${dimensions.height} px`,
    Number.isFinite(durationMs) && (durationMs/1000).toFixed(2).replace('.',',')+' giây',
    providerHttp && 'HTTP '+providerHttp, code !== 'ok' && code
  ].filter(Boolean).join(' · ');
}

function renderSession() {
  $('session').hidden = !photos.length;
  const finished = photos.filter(item=>item.result);
  const checks = finished.map(match).filter(value=>value !== null);
  const unread = photos.length - finished.length;
  $('save').disabled = Boolean(active || !finished.length);
  $('batch').hidden = Boolean(active || photos.length < 2 || !unread);
  $('batch').disabled = !configured || adding;
  $('batch').textContent = `Đọc ${unread} ảnh chờ`;
  $('processed').textContent = `${finished.length}/${photos.length} ảnh đã xử lý`;
  const counts = ['read','review','error'].map(status => {
    const count = finished.filter(item=>item.result.status===status).length;
    return count && `${labels[status]} ${count}`;
  });
  if (checks.length) counts.push(`Khớp ${checks.filter(Boolean).length}/${checks.length} ảnh đã đối chiếu`);
  $('counts').textContent = counts.filter(Boolean).join(' · ');
  $('list').replaceChildren();
  if (photos.length < 2) return;
  for (const item of photos) {
    const row = document.createElement('button');
    row.setAttribute('aria-current',String(selected===item));
    const thumbnail = new Image();
    thumbnail.src = item.url;
    thumbnail.alt = '';
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = name.title = item.file.name;
    const summary = document.createElement('b');
    const reading = item.result?.reading;
    if (reading) summary.textContent = `${reading.value} ${units[reading.unit]}`;
    const status = document.createElement('span');
    status.className = 'status';
    const same = match(item);
    if (same === null) tone(status,stateOf(item),item.result?.code==='aborted' ? 'Đã dừng' : undefined);
    else tone(status,same ? 'read':'error',same ? 'Khớp chỉ số':'Lệch chỉ số');
    row.append(thumbnail,name,summary,status);
    row.disabled = Boolean(active || adding);
    row.addEventListener('click',()=>{
      selected = item;
      render();
      $('drop').scrollIntoView({block:'start'});
      $('zoomIn').focus({preventScroll:true});
    });
    $('list').append(row);
  }
}

function render() {
  const locked = Boolean(active || adding);
  $('choose').hidden = $('samples').hidden = Boolean(selected);
  $('preview').hidden = $('photoTools').hidden = !selected;
  for (const button of document.querySelectorAll('#add,#remove,#reset,#choose,[data-sample]')) button.disabled = locked;
  $('kinds').disabled = locked;
  $('stopServer').disabled = locked || stopped;
  $('model').disabled = locked || !configured;
  $('read').disabled = locked || !selected || !configured;
  $('read').hidden = Boolean(active);
  $('cancel').hidden = !active;
  $('read').querySelector('span').textContent = selected?.result ? 'Đọc lại ảnh này' : 'Đọc bằng Gemini';
  if (selected) {
    if ($('photo').src !== selected.url) $('photo').src = selected.url;
    $('fileName').textContent = $('fileName').title = selected.file.name;
    const mb = selected.file.size / 1048576;
    $('size').textContent = mb < 1 ? Math.ceil(mb*1024)+' KiB' : mb.toFixed(1).replace('.',',')+' MiB';
  } else {
    $('photo').removeAttribute('src');
    for (const id of ['fileName','value','unit','digits','fraction','reason','hint','details']) $(id).textContent = '';
    $('fileName').removeAttribute('title');
    $('expected').value = '';
  }
  renderOutput();
  renderSession();
}

async function add(files, expected='') {
  if (active || adding) return;
  adding = true;
  render();
  const warnings = [];
  const added = [];
  try {
    for (const file of files) {
      if (photos.length + added.length >= 10) {
        warnings.push('Tối đa 10 ảnh trong một phiên. Hãy bỏ bớt ảnh trước khi thêm.');
        break;
      }
      if (!file.size || file.size > maxBytes) {
        warnings.push(file.name + (file.size ? ' vượt 12 MiB. Hãy giảm dung lượng ảnh.' : ' là tệp rỗng.'));
        continue;
      }
      if (!/^image\/(jpeg|png|webp)$/i.test(file.type) &&
          (file.type || !/\.(jpe?g|png|webp)$/i.test(file.name))) {
        warnings.push(`${file.name} không được hỗ trợ. Dùng JPG, PNG, WebP hoặc đổi HEIC sang JPG.`);
        continue;
      }
      const url = URL.createObjectURL(file);
      const probe = new Image();
      probe.src = url;
      try {
        await probe.decode();
      } catch {
        URL.revokeObjectURL(url);
        warnings.push(`Không mở được ${file.name}. Tệp có thể hỏng. Hãy xuất lại sang JPG hoặc PNG.`);
        continue;
      }
      added.push({file,url,expected,result:null});
    }
    photos.push(...added);
    if (added.length) selected = added[0];
    display('warning',warnings.slice(0,4).join(' '));
  } finally {
    adding = false;
    render();
  }
}

function remove(all) {
  if (active || adding) return;
  const index = photos.indexOf(selected);
  for (const item of photos) if (all || item===selected) URL.revokeObjectURL(item.url);
  photos = all ? [] : photos.filter(item=>item !== selected);
  selected = photos[Math.min(index,photos.length-1)];
  display('warning','');
  render();
  if (!selected) $('choose').focus();
}

async function read(queue) {
  if (active || adding || !configured || !queue.length) return;
  const model = $('model').value;
  const utility = document.querySelector('[name="utility"]:checked').value;
  const controller = new AbortController();
  active = {total:queue.length,number:0,controller};
  display('warning','');
  try {
    for (const item of queue) {
      if (controller.signal.aborted) break;
      selected = active.current = item;
      active.number++;
      active.job = crypto.randomUUID();
      item.utility = utility;
      item.result = null;
      render();
      try {
        const response = await fetch('/api/read',{
          method:'POST', signal:controller.signal,
          headers:{'Content-Type':'application/octet-stream','X-Meter-Utility':utility,'X-Meter-Model':model,'X-Meter-Job':active.job},
          body:item.file
        });
        const data = await response.json();
        if (!['read','review','error'].includes(data.status)) throw Error('Invalid response');
        item.result = data;
      } catch {
        item.result = controller.signal.aborted
          ? {status:'error',code:'aborted',reading:null,reason:'Đã dừng đọc. Yêu cầu đã gửi vẫn có thể tính vào hạn mức.',hint:'Bấm đọc lại nếu muốn thử ảnh này.'}
          : {status:'error',code:'local_server',reading:null,reason:'Không nhận được kết quả từ máy chủ tại máy.',hint:'Kiểm tra cửa sổ chạy ứng dụng và khởi động lại nếu cần.'};
      }
      if (item.result.status === 'error' && !['damaged','unsupported','too_large','too_many_pixels','request_size','empty'].includes(item.result.code)) {
        if (active.number < active.total) display('warning','Đã dừng lượt đọc nhiều ảnh. Các ảnh còn chờ chưa được gửi.');
        break;
      }
    }
  } finally {
    if (active.cancel) await active.cancel;
    active = null;
    render();
  }
}

function download() {
  const items = photos.map(item=>({
    filename:item.file.name,utility:item.utility || null,expected:/^[0-9]{1,9}$/.test(item.expected) ? item.expected : null,match:match(item),result:item.result
  }));
  const report = {
    createdAt:new Date().toISOString(),
    total:items.length,
    processed:items.filter(item=>item.result).length,
    checked:items.filter(item=>item.match!==null).length,
    matched:items.filter(item=>item.match).length, items
  };
  const link = document.createElement('a');
  link.download = 'thu-cong-to-'+report.createdAt.replace(/[:.]/g,'-')+'.json';
  link.href = URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),2000);
}

$('choose').onclick = $('add').onclick = ()=>$('files').click();
$('files').onchange = () => {
  const files = Array.from($('files').files);
  $('files').value = '';
  void add(files);
};
window.addEventListener('dragover',event=>{
  event.preventDefault();
  if (!active && !adding) $('drop').classList.add('dragging');
});
window.addEventListener('dragleave',event=>{
  if (!event.relatedTarget) $('drop').classList.remove('dragging');
});
window.addEventListener('drop',event=>{
  event.preventDefault();
  $('drop').classList.remove('dragging');
  if (event.dataTransfer.files.length) void add(event.dataTransfer.files);
});
document.addEventListener('paste',event=>{
  if (event.clipboardData?.files.length) {
    event.preventDefault();
    void add(event.clipboardData.files);
  }
});

for (const button of document.querySelectorAll('[data-sample]')) {
  button.onclick = async () => {
    const type = button.dataset.sample;
    try {
      const res = await fetch('/samples/'+type+'.png');
      if (!res.ok) throw Error('Missing sample');
      const file = new File([await res.blob()],type==='electric'?'Mẫu điện.png':'Mẫu nước.png',{type:'image/png'});
      await add([file],type==='electric'?'1386':'128');
    } catch {
      display('warning','Không mở được ảnh mẫu. Kiểm tra máy chủ thử hoặc chọn ảnh từ máy.');
    }
  };
}
$('read').onclick = ()=>read([selected]);
$('cancel').onclick = ()=>{
  if (!active || active.cancel) return;
  active.cancel = fetch('/api/cancel',{
    method:'POST',headers:{'X-Meter-Job':active.job},signal:AbortSignal.timeout(3000)
  }).catch(()=>null);
  active.controller.abort();
};
$('batch').onclick = ()=>read(photos.filter(item=>!item.result));
$('remove').onclick = ()=>remove(false);
$('reset').onclick = ()=>remove(true);
$('save').onclick = download;
$('expected').oninput = event=>{
  selected.expected = event.target.value;
  compare();
  renderSession();
};

$('help').onclick = ()=>$('guide').showModal();
$('stopServer').onclick = async ()=>{
  if (active || !confirm('Tắt máy chủ thử trên máy này? Bạn vẫn có thể tải kết quả ở trang hiện tại.')) return;
  $('guide').close();
  try {
    const res = await fetch('/api/stop',{method:'POST',headers:{'X-Meter-Lab':'stop'}});
    const data = await res.json();
    if (!data.stopped) return display('configError',data.reason || 'Chưa tắt được máy chủ. Hãy thử lại.');
    stopped = true;
    configured = false;
    tone($('service'),'review','Máy chủ đã tắt');
    display('configError','Để thử tiếp, mở lại Mo-thu-cong-to.cmd. Hãy tải kết quả trước khi đóng trang.');
    render();
  } catch {
    display('configError','Không kết nối được với máy chủ. Kiểm tra cửa sổ chạy ứng dụng thử.');
  }
};
$('zoomIn').onclick = ()=>{
  $('large').src = selected.url;
  $('viewer').showModal();
};
$('scale').onclick = ()=>{
  const original = $('large').classList.toggle('original');
  $('scale').textContent = original ? 'Vừa cửa sổ':'Xem kích thước gốc';
};
$('viewer').onclose = ()=>{
  $('large').removeAttribute('src');
  $('large').classList.remove('original');
  $('scale').textContent = 'Xem kích thước gốc';
};
for (const button of document.querySelectorAll('.close')) button.onclick = ()=>button.closest('dialog').close();

async function configure() {
  try {
    const res = await fetch('/api/status');
    if (!res.ok) throw Error('Server unavailable');
    const info = await res.json();
    maxBytes = info.maxBytes;
    for (const model of info.models) $('model').add(new Option(model,model));
    configured = info.configured;
    if (configured) tone($('service'),'read','Đã cấu hình Gemini');
    else {
      tone($('service'),'review','Cần cấu hình Gemini');
      display('configError','Bạn vẫn có thể xem ảnh. Để đọc, kiểm tra GEMINI_API_KEY và GEMINI_MODELS trong tệp .env rồi mở lại ứng dụng thử.');
    }
  } catch {
    tone($('service'),'error','Chưa kết nối');
    display('configError','Không kết nối được máy chủ tại máy. Hãy mở lại ứng dụng thử và tải lại trang.');
  }
  render();
}
void configure();
