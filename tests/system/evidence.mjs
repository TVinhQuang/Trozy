import assert from 'node:assert/strict';
import {scenario,run,photo} from './harness.mjs';
import sharp from 'sharp';
import {ready} from '../fixtures/meter-readout.mjs';
const sample=(await sharp(Buffer.from(photo,'base64')).resize(240,90).png().toBuffer()).toString('base64');
const file={name:'demo.png',mimeType:'image/png',buffer:Buffer.from(photo,'base64')};
const btn=(a,name)=>a.getByRole('button',{name,exact:true}).first();
const dialog=p=>p.getByRole('dialog').last();
const roomId='room_101',propertyId='property_01',period='2026-11';
const reader={meterAutomatic:{retryMs:5,maxAttempts:1},meterReader:{
  visionEnabled:()=>true,visionRun:async input=>ready(input,{integerValue:input.utility==='electric'?1442:125})}};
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
      assert.equal(await modal.locator('input[type=number]').last().inputValue(),utility==='electric'?'1442':'125');
      assert.equal(await modal.getByRole('button',{name:/Chỉnh vùng/}).count(),0);
      await modal.getByRole('checkbox',{name:/đối chiếu từng ô/}).check();
      const [response]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/'+sub.id+'/review')),approve.click()]);
      assert.equal(response.status(),200);
      assert.equal((await response.json()).submission.verificationSource,'gemini-vision-and-human');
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
    assert.equal(rows.length,outcome==='retake'?0:1);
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
      // Camera checks sharpness. Only the server may request a proposal.
      const c=document.createElement('canvas');c.width=1600;c.height=900;
      const g=c.getContext('2d');
      let left=0;
      window.display='012345';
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
        for(const display of ['012345','90126 m³','fixture']){
          await p.evaluate(value=>new Promise(done=>{
            window.showDisplay(value);
            const video=document.querySelector('video');
            video.requestVideoFrameCallback(()=>video.requestVideoFrameCallback(()=>done()));
          }),display);
          await btn(d,'Chụp ảnh đủ nét').click();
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
