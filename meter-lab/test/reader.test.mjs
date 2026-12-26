import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import {createReader} from '../reader.mjs';

const env = {GEMINI_API_KEY:'lab-private-key', GEMINI_API_KEYS:'other-private-key', GEMINI_MODELS:'gemini-one,gemini-two'};
const png = await sharp({create:{width:350,height:240,channels:3,background:'#def'}})
  .withExif({IFD0:{Artist:'Do not send this'}}).png().toBuffer();
const clear = {detected:'electric',unit:'kWh', integerDigits:'00766',fractionalDigits:'4',issue:'none',
  reason:'Năm ô đen chỉ phần nguyên, ô đỏ bên phải là phần lẻ.'};

function fixture(reply=clear, config=env) {
  const calls=[];
  const reader=createReader({env:config,fetchImpl:async (url,init)=>{
    calls.push({url,init});
    return typeof reply==='function' ? reply(init) : Response.json({
      candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(reply)}]}}]
    });
  }});
  return {calls, reader};
}

test('reads the whole part, preserves the display and strips metadata without exposing keys',async ()=>{
  const {reader,calls}=fixture();
  const result=await reader.read(png,{utility:'auto'});
  assert.equal(result.status,'read');
  assert.deepEqual(result.reading,{value:766,digits:'00766',fraction:'4',unit:'kWh'});
  assert.equal(result.reason,clear.reason);
  assert.equal(result.detected,'electric');
  assert.equal(result.model,'gemini-one');
  assert.equal('confidence' in result,false);
  assert.equal(calls.length,1);
  const {url,init}=calls[0];
  assert.equal(new URL(url).hostname,'generativelanguage.googleapis.com');
  assert.ok(url.endsWith('/gemini-one:generateContent'));
  assert.equal(init.headers['x-goog-api-key'],env.GEMINI_API_KEY);
  const request=JSON.parse(init.body);
  const part=request.contents[0].parts.find(x=>x.inlineData).inlineData;
  const meta=await sharp(Buffer.from(part.data,'base64')).metadata();
  assert.equal(meta.exif,undefined);
  assert.equal(meta.width,350);
  assert.equal(meta.format,'jpeg');
  assert.equal(part.mimeType,'image/jpeg');
  assert.doesNotMatch(JSON.stringify([result,reader.status(),init.body,url]),/private-key|Do not send this/);
  assert.deepEqual(reader.status().models,['gemini-one','gemini-two']);
  assert.equal(reader.status().configured,true);
});

test('water with zero whole units is a reading, no rounding, model can be chosen explicitly',async ()=>{
  const {reader,calls}=fixture({...clear,detected:'water',unit:'m3',integerDigits:'00000',fractionalDigits:'999'});
  const result=await reader.read(png,{utility:'water',model:'gemini-two'});
  assert.equal(result.status,'read');
  assert.deepEqual(result.reading,{value:0,digits:'00000',fraction:'999',unit:'m3'});
  assert.equal(result.model,'gemini-two');
  assert.match(calls[0].url,/gemini-two:generateContent$/);
});

test('the meter type is a guard against a different meter, never an instruction to relabel the image',async ()=>{
  const {reader}=fixture();
  const result=await reader.read(png,{utility:'water'});
  assert.equal(result.code,'wrong_type');
  assert.equal(result.status,'review');
  assert.equal(result.reading,null);
  assert.match(result.reason,/điện/i);
  assert.match(result.reason,/nước/i);
});

for(const [patch,code] of [
  [{issue:'glare',reason:'Vệt sáng che ô thứ ba.'},'glare'],
  [{issue:'blur'},'blur'], [{issue:'transition'},'transition'],
  [{issue:'multiple_meters'},'multiple_meters'], [{issue:'decimal_unclear'},'decimal_unclear'],
  [{detected:'unknown',unit:'unknown',issue:'not_meter'},'not_meter'],
  [{unit:'m3'},'unit_mismatch'],[{detected:'unknown',unit:'unknown'},'unit_mismatch'],
  [{integerDigits:'12.3'},'invalid_output'],[{integerDigits:''},'invalid_output'],
  [{integerDigits:'1234567891'},'invalid_output'],[{integerDigits:34},'invalid_output'],
  [{fractionalDigits:'?'},'invalid_output'], [{reason:''},'invalid_output'],[{issue:'unknown_issue'},'invalid_output']
]) test('withholds all digits when uncertain or inconsistent '+JSON.stringify(patch),async ()=>{
  const {reader}=fixture({...clear,...patch});
  const result=await reader.read(png);
  assert.equal(result.code,code);
  assert.equal(result.reading,null);
  assert.notEqual(result.status,'read');
  assert.ok(result.hint.length>12 && result.reason.length>5);
  if(patch.issue==='glare') assert.match(result.reason,/Vệt sáng/);
});

for(const [code,reply] of [
  ['auth',()=>new Response('private-key',{status:403})],
  ['rate_limited',()=>new Response('secret error',{status:429})],
  ['model_missing',()=>new Response('',{status:404})],
  ['unavailable',()=>new Response('',{status:503})],
  ['network',()=>{throw Error('private-key');}],
  ['incomplete',()=>Response.json({candidates:[{finishReason:'MAX_TOKENS'}]})],
  ['invalid_json',()=>new Response('private-key')]
]) test(code+' returns actionable, scrubbed diagnostics and does not try other models or keys',async ()=>{
  const {reader,calls}=fixture(reply);
  const result=await reader.read(png);
  assert.equal(calls.length,1);
  assert.equal(result.status,'error');
  assert.equal(result.code,code);
  assert.equal(result.reading,null);
  assert.equal(result.model,'gemini-one');
  assert.ok(result.hint.length>12 && result.reason.length>5);
  assert.doesNotMatch(JSON.stringify(result),/private-key|secret error|cục bộ|keySlot/);
});

test('checks the actual image, file type, byte limit and user options before any API call',async ()=>{
  const {reader,calls}=fixture();
  for(const [bytes,options,code] of [
    [Buffer.alloc(0),{},'empty'],[Buffer.alloc(12*1024*1024+1),{},'too_large'],
    [Buffer.from('not an image'),{},'unsupported'],
    [Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"/>'),{},'unsupported'],
    [png.subarray(0,48),{},'damaged'],
    [png,{utility:'gas'},'invalid_options'],[png,{model:'external-url'},'invalid_options'],
    [png,{signal:AbortSignal.abort()},'aborted']
  ]){
    const result=await reader.read(bytes,options);
    assert.equal(result.code,code);
    assert.equal(result.reading,null);
  }
  assert.equal(calls.length,0);
});

test('missing credentials and a malformed model list keep the lab usable for local preview',async ()=>{
  for(const config of [{},{...env,GEMINI_MODELS:'bad/path-private-key'}]){
    const {reader,calls}=fixture(clear,config);
    assert.equal(reader.status().configured,false);
    const result=await reader.read(png);
    assert.equal(result.code,'configuration');
    assert.match(result.hint,/\.env/);
    assert.doesNotMatch(JSON.stringify([result,reader.status()]),/private-key/);
    assert.equal(calls.length,0);
  }
});

test('diagnostics distinguish an invalid whole part, fraction, unit, and missing explanation',async ()=>{
  for(const [change,description] of [
    [{integerDigits:'1,2'},/phần nguyên/],
    [{fractionalDigits:'12a'},/phần lẻ/],
    [{unit:'m3'},/kWh.*m³|m³.*kWh/],
    [{reason:''},/giải thích/]
  ]) {
    const {reader}=fixture({...clear,...change});
    const result=await reader.read(png);
    assert.equal(result.reading,null);
    assert.match(result.reason,description);
  }
});

test('cancellation aborts the actual Gemini HTTP request',async ()=>{
  const controller=new AbortController();
  const {reader,calls}=fixture(({signal})=>new Promise((resolve,reject)=>{
    signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
    controller.abort();
  }));
  const result=await reader.read(png,{signal:controller.signal});
  assert.equal(calls[0].init.signal.aborted,true);
  assert.equal(result.code,'aborted');
});
