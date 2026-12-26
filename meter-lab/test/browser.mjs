// Optional real-browser checks using the existing Trozy QA runtime. No Google requests.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {join} from 'node:path';
import {readFile} from 'node:fs/promises';
import {createLabServer} from '../server.mjs';
import {createReader} from '../reader.mjs';
import {samplePng} from '../samples.mjs';

const {chromium,webkit} = await import(process.env.TROZY_QA_PLAYWRIGHT || 'playwright');
const engine = process.argv.includes('--webkit') ? webkit : chromium;
const shots = process.env.TROZY_METER_LAB_SHOTS;
const reply = {detected:'electric',unit:'kWh',integerDigits:'01386',fractionalDigits:'7',issue:'none',reason:'Năm ô số đen và một ô đỏ sau dấu chấm.'};
const upstream = [];
let mode = 'ok';
const reader = createReader({
  env:{GEMINI_API_KEY:'lab-browser-fake',GEMINI_MODELS:'gemini-3.1-flash-lite,gemini-flash-latest'},
  fetchImpl:async (url,init)=>{
    upstream.push({url,body:init.body});
    if (mode === 'rate') return new Response('raw provider error',{status:429});
    if (mode === 'wait') return new Promise((_,reject)=>init.signal.addEventListener('abort',()=>reject(init.signal.reason)));
    const data = mode==='glare'
      ? {...reply,issue:'glare',reason:'Ánh sáng che ô thứ ba. <b>Không chắc</b>'} : reply;
    return Response.json({candidates:[{content:{parts:[{text:JSON.stringify(data)}]}}]});
  }
});
const server=createLabServer({reader});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const base='http://127.0.0.1:'+server.address().port;
let browser;
try {
  const home = await fetch(base);
  assert.equal(home.status,200,'Lab should render from the standalone server');
  browser=await engine.launch({executablePath:engine===chromium ? process.env.TROZY_QA_CHROME : undefined});
  const page=await browser.newPage({viewport:{width:1366,height:820},locale:'vi-VN'});
  page.setDefaultTimeout(6000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',req=>{ if (/^https?:/.test(req.url()) && !req.url().startsWith(base+'/')) errors.push(req.url()); });
  const button=name=>page.getByRole('button',{name,exact:true});
  const snap=async name=>{
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'overflow '+name);
    if (shots && engine===chromium) await page.screenshot({path:join(shots,name+'.png'),fullPage:true,animations:'disabled'});
  };
  const see=async text=>page.getByText(text).first().waitFor({state:'visible'});
  await page.goto(base);
  await see('Đã cấu hình Gemini');
  assert.equal(await button('Đọc bằng Gemini').isDisabled(),true);
  await snap('desktop');
  await button('Cách dùng').click();
  await page.getByRole('dialog').waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({state:'hidden'});
  await button('Mẫu điện').click();
  await page.getByRole('img',{name:'Ảnh đang xem'}).waitFor();
  assert.equal(upstream.length,0,'no upload when only previewing a file');
  await button('Đọc bằng Gemini').click();
  await see('Năm ô số đen');
  assert.equal(await page.locator('#value').textContent(),'1386');
  await see('Khớp chỉ số');
  await snap('read');
  await button('Phóng to ảnh').click();
  await page.getByRole('dialog').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(upstream.length,1);
  await button('Xóa tất cả').click();
  const file = {name:'Mẫu có dấu và tên rất dài '.repeat(5)+'.png',mimeType:'image/png',buffer:await samplePng('water')};
  await page.locator('input[type=file]').setInputFiles(file);
  await page.getByLabel('Mô hình Gemini').selectOption('gemini-flash-latest');
  await page.getByLabel('Nước',{exact:true}).check({force:true});
  await button('Đọc bằng Gemini').click();
  await see('nhận ra công tơ điện');
  assert.match(upstream.at(-1).url,/gemini-flash-latest:/);
  await page.getByLabel('Tự nhận diện',{exact:true}).check({force:true});
  mode='glare';
  await button('Đọc lại ảnh này').click();
  await see('Ánh sáng che ô thứ ba.');
  assert.equal(await page.getByText('Không chắc',{exact:true}).count(),0,'reason is text, not markup');
  await see('Tắt đèn flash');
  await snap('review');
  mode='rate';
  await button('Đọc lại ảnh này').click();
  await see('chạm hạn mức');
  assert.doesNotMatch(await page.locator('body').innerText(),/raw provider error|lab-browser-fake/);
  mode='ok';
  await button('Đọc lại ảnh này').click();
  await see('Năm ô số đen');
  for (const value of ['138,6','-1386','1386.0','1234567890']) {
    await page.locator('#expected').fill(value);
    assert.equal(await page.locator('#expected').inputValue(),value);
    assert.equal(await page.locator('#expected').getAttribute('aria-invalid'),'true');
    assert.match(await page.locator('#comparison').textContent(),/1 đến 9 chữ số/);
    assert.doesNotMatch(await page.locator('#counts').textContent(),/đã đối chiếu/);
  }
  await page.locator('#expected').fill('001386');
  await see('Khớp chỉ số');
  await page.locator('#expected').fill('1385');
  await see('Lệch chỉ số');
  const download=page.waitForEvent('download');
  await button('Tải kết quả').click();
  const item=await download;
  const path=await item.path();
  const raw=await readFile(path,'utf8');
  const report=JSON.parse(raw);
  assert.equal(report.items.length,1);
  assert.equal(report.items[0].match,false);
  assert.equal(report.items[0].result.reading.value,1386);
  assert.doesNotMatch(raw,/base64|lab-browser-fake/);
  await item.delete();
  await button('Xóa tất cả').click();
  await page.setViewportSize({width:390,height:844});
  await snap('mobile');
  const drop=async event=>page.evaluate(async type=>{
    const transfer=new DataTransfer();
    const blob=await (await fetch('/samples/electric.png')).blob();
    transfer.items.add(new File([blob],'anh-thu.png',{type:'image/png'}));
    if (type==='drop'){
      transfer.items.add(new File([blob],'anh-thu-2.png',{type:'image/png'}));
      document.querySelector('#drop').dispatchEvent(new DragEvent('drop',{dataTransfer:transfer,bubbles:true,cancelable:true}));
    } else {
      const paste=new Event('paste',{bubbles:true,cancelable:true});
      Object.defineProperty(paste,'clipboardData',{value:transfer});
      document.dispatchEvent(paste);
    }
  },event);
  await drop('drop');
  await button('Đọc 2 ảnh chờ').click();
  await see('2/2 ảnh đã xử lý');
  assert.equal(upstream.length,7);
  await snap('batch');
  await button('Xóa tất cả').click();
  await drop('paste');
  await page.getByRole('img',{name:'Ảnh đang xem'}).waitFor();
  await drop('drop');
  mode='wait';
  await button('Đọc 3 ảnh chờ').click();
  await button('Dừng đọc').waitFor();
  const limit=Date.now()+4000;
  while(upstream.length===7 && Date.now()<limit) await new Promise(resolve=>setTimeout(resolve,20));
  assert.equal(upstream.length,8);
  await button('Dừng đọc').click();
  await see('Đã dừng');
  await button('Đọc 2 ảnh chờ').waitFor();
  assert.equal(upstream.length,8,'cancel prevents subsequent requests');
  mode='ok';
  await button('Đọc lại ảnh này').click();
  await see('Năm ô số đen');
  assert.equal(upstream.length,9,'the next image can start immediately after cancellation');
  await button('Xóa tất cả').click();
  await page.locator('input[type=file]').setInputFiles({name:'ảnh sai.heic',mimeType:'image/heic',buffer:Buffer.from('invalid')});
  await see('HEIC');
  await page.setViewportSize({width:320,height:690});
  await snap('small');
  await button('Cách dùng').click();
  page.once('dialog',dialog=>dialog.accept());
  await button('Tắt máy chủ thử').click();
  await see('Máy chủ đã tắt');
  assert.equal(server.listening,false);
  assert.deepEqual(errors,[]);
  console.log(engine.name()+': preview, model, verification, diagnostics, export, drop, paste, batch, cancellation and responsive checks passed.');
} finally {
  await browser?.close();
  server.close();
  server.closeAllConnections();
}
