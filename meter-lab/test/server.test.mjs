import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import sharp from 'sharp';
import {createLabServer} from '../server.mjs';
import {createReader} from '../reader.mjs';

async function run(t, reader) {
  const server=createLabServer({reader});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>{server.close();server.closeAllConnections();});
  const base='http://127.0.0.1:'+server.address().port;
  const post=(bytes,overrides={},path='/api/read')=>fetch(base+path,{
    method:'POST',body:bytes,headers:{origin:base,'content-type':'application/octet-stream',
      'x-meter-utility':'auto','x-meter-model':'gemini-test', ...overrides}
  });
  return {base,post,server};
}

test('serves only the lab and two synthetic samples and never exposes credentials',async t=>{
  const reader=createReader({env:{GEMINI_API_KEY:'lab-private',GEMINI_MODELS:'gemini-test'}});
  const {base}=await run(t,reader);
  const response=await fetch(base+'/api/status');
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'no-store');
  const config=await response.json();
  assert.equal(config.configured,true);
  assert.doesNotMatch(JSON.stringify(config),/lab-private/);
  for(const path of ['/.env','/server.mjs','/../src/ai/gemini.mjs','/api/read','/samples/other.png']){
    assert.equal((await fetch(base+path)).status,404);
  }
  for(const type of ['electric','water']){
    const res=await fetch(base+'/samples/'+type+'.png');
    assert.equal(res.headers.get('content-type'),'image/png');
    const image=await sharp(Buffer.from(await res.arrayBuffer())).metadata();
    assert.equal(image.format,'png');
    assert.ok(image.width>600);
  }
});

test('rejects cross-site, wrong body format and invalid uploads without contacting Gemini',async t=>{
  const {post}=await run(t,createReader({env:{GEMINI_API_KEY:'x',GEMINI_MODELS:'gemini-test'},
    fetchImpl:async()=>{throw Error('Should not reach provider');}}));
  for(const [headers,expected] of [[{origin:'https://invalid.example'},403],[{origin:'null'},403],
    [{'content-type':'text/plain'},415],[{'x-meter-utility':'bad'},400]]) {
    const res=await post('bad',headers);
    assert.equal(res.status,expected);
    assert.equal((await res.json()).reading,null);
    assert.equal(res.headers.get('access-control-allow-origin'),null);
  }
  const res=await post(Buffer.alloc(12*1024*1024+1));
  assert.equal(res.status,413);
  assert.equal((await res.json()).code,'too_large');
});

test('browser API returns meter results and clear errors, never echoes arbitrary upstream messages',async t=>{
  const {post,base}=await run(t,createReader({env:{GEMINI_API_KEY:'secret-test',GEMINI_MODELS:'gemini-test'},
    fetchImpl:async()=>Response.json({candidates:[{content:{parts:[{text:JSON.stringify({
      issue:'none',integerDigits:'00412',fractionalDigits:'37',reason:'Dãy bánh số rõ trước ô màu đỏ.',detected:'water',unit:'m3'
    })}]}}]})}));
  const png=await (await fetch(base+'/samples/water.png')).arrayBuffer();
  const res=await post(png,{'x-meter-utility':'water'});
  assert.equal(res.status,200);
  const result=await res.json();
  assert.equal(result.reading.value,412);
  assert.equal(result.model,'gemini-test');
  assert.ok(result.durationMs>=0);
  assert.doesNotMatch(JSON.stringify(result),/secret-test|base64/);
  const wrong=await (await post(png,{'x-meter-utility':'electric'})).json();
  assert.equal(wrong.code,'wrong_type');
  assert.equal(wrong.reading,null);
  const bad=await post('not an image');
  assert.equal(bad.status,415);
  assert.equal((await bad.json()).code,'unsupported');
});

test('a failed reader cannot leak exceptions and the server stays available',async t=>{
  const {post}=await run(t,{read(){throw Error('secret stack data');}});
  const response=await post('a');
  assert.equal(response.status,500);
  const data=await response.json();
  assert.equal(data.reading,null);
  assert.doesNotMatch(JSON.stringify(data),/secret stack/);
});

test('only an explicit same-origin stop closes the loopback server',async t=>{
  const {base,server,post}=await run(t,createReader());
  const target='/api/stop';
  assert.equal((await fetch(base+target)).status,404);
  assert.equal((await post('',{origin:'https://example.invalid','x-meter-lab':'stop'},target)).status,403);
  assert.equal((await post('',{},target)).status,403);
  assert.equal(server.listening,true);
  const stopped=await post('',{'x-meter-lab':'stop'},target);
  assert.equal(stopped.status,200);
  assert.equal((await stopped.json()).stopped,true);
  assert.equal(server.listening,false);
});

test('busy reader rejects concurrent submissions and shutdown without disturbing the first request',async t=>{
  let release;
  const ready=Promise.withResolvers();
  const {server,post}=await run(t,{read:async()=>{
    ready.resolve();
    await new Promise(resolve=>{release=resolve;});
    return {status:'review',reading:null,reason:'Ảnh mờ'};
  }});
  const first=post('file');
  await ready.promise;
  try {
    assert.equal((await post('file')).status,429);
    const stop=await post('',{'x-meter-lab':'stop'},'/api/stop');
    assert.equal(stop.status,429);
    assert.equal(server.listening,true);
  } finally {
    release();
    await first;
  }
});

test('an explicit cancel affects only the matching read even if the browser keeps the request open',async t=>{
  const started=Promise.withResolvers();
  const {post}=await run(t,{read:async(bytes,{signal})=>{
    started.resolve(signal);
    await new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true}));
    return {status:'error',code:'aborted',reading:null};
  }});
  const headers={'x-meter-job':'9d031c3e-bfa5-4d83-9d32-cbd443c852c1'};
  const ongoing=post('file',headers).catch(()=>null);
  const signal=await started.promise;
  assert.equal((await post('',{...headers,origin:'null'},'/api/cancel')).status,403);
  const other=await post('',{'x-meter-job':'d74f7673-3e5d-42a2-8753-1c997647c146'},'/api/cancel');
  assert.equal((await other.json()).cancelled,false);
  assert.equal(signal.aborted,false);
  const cancel=await post('',headers,'/api/cancel');
  assert.equal((await cancel.json()).cancelled,true);
  assert.equal(signal.aborted,true);
  assert.equal((await (await ongoing).json()).code,'aborted');
});
