import assert from 'node:assert/strict';
import {scenario,run,photo} from './harness.mjs';
import sharp from 'sharp';
import {ready,corners} from '../fixtures/reader-response.mjs';
const sample=(await sharp(Buffer.from(photo,'base64')).resize(240,90).png().toBuffer()).toString('base64');
const file={name:'demo.png',mimeType:'image/png',buffer:Buffer.from(photo,'base64')};
const btn=(a,name)=>a.getByRole('button',{name,exact:true}).first();
const dialog=p=>p.getByRole('dialog').last();
const roomId='room_101',propertyId='property_01',period='2026-11';
const reader={meterAutomatic:{retryMs:5,maxAttempts:1},meterReader:{
  status:async utility=>({available:true,readerAvailable:true,locatorAvailable:true,automaticAvailable:true,engine:utility==='electric'?'paddleocr':'visionstate'}),
  run:async input=>{
    if(input.mode==='locate')return {status:'selected',width:240,height:90,candidates:[{confidence:.92,corners}],warnings:[]};
    if(input.mode!=='read')return ready(input);
    const r=ready({...input,profile:input});
    if(r.ocrEvidence){
      r.ocrEvidence.scope='owner-region';
      r.ocrEvidence.observations[0].pass='region';
    }
    return r;
  },visionEnabled:()=>false}};
for(const utility of ['electric','water']){
 for(const outcome of ['approve','retake','reader']){
  const check=async({page,call})=>{
    const f=await call('files',{name:'demo.png',purpose:'meter',type:'image/png',data:outcome==='reader'?sample:photo,propertyId,roomId},'thue',201);
    const sub=await call('meter/submissions',{roomId,utility,period,photos:[{fileId:f.id}]},'thue',202);
    const p=await page('chu','readings');
    await btn(p,'Xem ảnh & xác minh').click();
    const modal=dialog(p);
    const approve=btn(modal,'Xác minh chỉ số này');
    assert.equal(await approve.isDisabled(),true);
    if(outcome==='reader'){
      await btn(modal,'Dùng chỉ số đề xuất').click().catch(async e=>{
        console.error((await modal.innerText()).slice(0,750));
        throw e;
      });
      assert.equal(await approve.isDisabled(),true);
      await btn(modal,'Chỉnh vùng / đọc thủ công').click();
      await modal.locator('.meter-reader-handle-hit').first().waitFor();
      const handle=modal.locator('.meter-reader-handle-hit').first();
      await handle.press('ArrowLeft');
      await handle.scrollIntoViewIfNeeded();
      const rect=await handle.boundingBox(),x=rect.x+rect.width/2,y=rect.y+rect.height/2;
      await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+6,y+2,{steps:4});await p.mouse.up();
      await btn(modal,'Đổi chiều đọc 90°').click();
      await btn(modal,'Đổi chiều đọc 180°').click();
      await modal.getByText('Nhập vị trí bốn góc').click();
      await modal.getByLabel(/Góc 1 · ngang/).fill('12');
      await modal.getByLabel(/Góc 1 · dọc/).fill('30');
      await modal.getByLabel(/Số ô số trên hàng chỉ số|Số bánh số/).fill('6');
      const decimals=modal.getByLabel(/Số chữ số phần lẻ/);
      await decimals.fill('6');
      const confirm=modal.getByRole('checkbox',{name:/Tôi đã chọn đúng toàn bộ/});
      assert.ok(await confirm.isDisabled());
      await decimals.fill('1');await btn(modal,'Tìm vùng số').click();
      await modal.getByRole('button',{name:/Chọn vùng gợi ý 1/}).click();
      await confirm.check();
      const [response]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/'+sub.id+'/read')),btn(modal,'Đọc vùng đã chọn').click()]);
      assert.equal(response.status(),200,(await response.json()).error);
      assert.equal((await response.json()).proposal.reading.integerValue,13010);
      assert.equal(await approve.isDisabled(),true);
      await btn(modal,'Đổi chiều đọc 180°').click();
      assert.equal(await confirm.isChecked(),false);
      assert.equal(await approve.isDisabled(),true);
      await p.keyboard.press('Escape');
    }else{
      await modal.locator('textarea').last().fill('Đã kiểm tra ảnh đúng công tơ tại phòng');
      if(outcome==='approve'){
        await modal.locator('input[type=number]').last().fill(utility==='electric'?'1442':'125');
        assert.equal(await approve.isDisabled(),true);
        await modal.getByRole('checkbox',{name:/đối chiếu từng ô/}).check();
      }
      const submit=outcome==='approve'?approve:modal.getByRole('button',{name:/yêu cầu chụp lại/i});
      const [res]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/'+sub.id+'/review')),submit.click()]);
      assert.equal(res.status(),200);
    }
    const {data}=await call('bootstrap');
    const rows=data.readings.filter(x=>x.roomId===roomId&&x.period===period);
    assert.equal(rows.length,outcome==='approve'?1:0);
    assert.ok(!rows.some(x=>x.confirmed));
  };
  if(outcome==='reader')check.options=reader;
  scenario(28,utility+' '+outcome,check);
 }
}
for(const [utility,mode] of [['điện','upload'],['nước','upload'],['điện','remove'],['nước','camera'],['điện','denied']]){
  scenario(27,'Người thuê gửi ảnh '+utility+' '+mode,async({page,call})=>{
    const p=await page('thue','readings',390,{permissions:mode==='camera'?['camera']:[]});
    if(mode==='camera')await p.evaluate(async photo=>{
      const face=new Image();face.src='data:image/png;base64,'+photo;await face.decode();
      // Move the display between frames. The first shot is sharp but has no digits.
      const c=document.createElement('canvas');c.width=1600;c.height=900;
      const g=c.getContext('2d');
      let left=0;
      window.display='METER';
      const paint=()=>{
        g.fillStyle='#ddd';g.fillRect(0,0,c.width,c.height);
        if(window.display==='fixture'){g.drawImage(face,0,130,1600,640);return;}
        g.fillStyle='#222';g.font='bold 180px Arial';g.textAlign='center';
        g.fillText(window.display,800+(left++%2?90:-90),515);
      };
      window.showDisplay=value=>{window.display=value;paint();};
      Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{
        getUserMedia:async()=>{paint();setInterval(paint,90);return c.captureStream(15);}
      }});
    },photo);
    await btn(p,'Chụp '+utility).click();
    const d=dialog(p);
    assert.equal(await d.locator('input[type=number]').count(),0);
    if(['denied','camera'].includes(mode)){
      await btn(d,'Mở camera để chụp').click();
      if(mode==='denied'){
        await d.locator('[role=alert]').first().waitFor();
        assert.equal(await d.locator('input[type=file]').count(),1);
      }else{
        const uploads=[];
        p.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/files'))uploads.push(r);});
        const shutter=btn(d,'Chụp ảnh đủ nét');
        await shutter.click();
        await d.getByRole('alert').filter({hasText:/chụp lại/i}).first().waitFor({timeout:20000});
        assert.equal(uploads.length,0);
        assert.equal(await btn(d,'Xóa ảnh 1').count(),0);
        for(const display of ['012345','90126 m³','fixture']){
          await p.evaluate(value=>new Promise(done=>{
            window.showDisplay(value);
            const video=document.querySelector('video');
            video.requestVideoFrameCallback(()=>video.requestVideoFrameCallback(()=>done()));
          }),display);
          await d.getByRole('button',{name:display==='012345'?'Chụp lại':'Chụp ảnh đủ nét',exact:true}).click();
          const ready=d.getByText('Ảnh sẵn sàng gửi',{exact:true});
          await ready.or(d.getByRole('alert')).first().waitFor({timeout:22000});
          assert.ok(await ready.isVisible(),display+' · '+await d.getByRole('alert').allTextContents());
          assert.equal(await btn(d,'Xóa ảnh 1').count(),1);
          await btn(d,'Xóa ảnh 1').click();
        }
        assert.equal(uploads.length,3);
      }
      await p.keyboard.press('Escape');
      assert.equal((await call('meter/submissions',undefined,'thue')).records.length,0);
      return;
    }
    await d.locator('input[type=month]').fill(period);
    await d.locator('input[type=file]').first().setInputFiles(file);
    const send=btn(d,'Gửi 1 ảnh cho chủ nhà');
    await send.waitFor();
    if(mode==='remove'){
      await btn(d,'Xóa ảnh 1').click();
      assert.ok(await d.getByRole('button',{name:/ảnh cho chủ nhà/}).isDisabled());
      return;
    }
    const [response]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/meter/submissions')&&r.request().method()==='POST'),send.click()]);
    assert.equal(response.status(),202);
    assert.equal(response.request().postDataJSON().value,undefined);
    assert.equal((await call('meter/submissions')).records.length,1);
  });
}
await run('evidence');
