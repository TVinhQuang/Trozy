import {once} from 'node:events';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {projectDirectory} from '../../src/shared/project-paths.mjs';
import {Session} from 'node:inspector/promises';

Object.assign(process.env,{SMTP_HOST:'',SMTP_USER:'',SMTP_PASS:'',SMTP_FROM:'',GEMINI_API_KEY:'',GEMINI_API_KEYS:'',
  TROZY_PUBLIC_URL:'http://127.0.0.1',TROZY_AI_ENABLED:'false',TROZY_AI_AUTO_START:'false',TROZY_METER_READER_ENABLED:'false',
  TROZY_METER_AUTOMATIC_ENABLED:'false',TROZY_METER_VISION_FALLBACK:'false'});
const network=globalThis.fetch;
globalThis.fetch=(url,...args)=>{
  assert.equal(new URL(url.url||url).hostname,'127.0.0.1','Only loopback is allowed');
  return network(url,...args);
};
const output=projectDirectory(process.env.TROZY_SYSTEM_DIR||'tmp/pa-audit15');
const distPath=projectDirectory(process.env.TROZY_QA_DIST||join(output,'mapped'));
assert.ok(distPath,'Expected a project-local build directory');
const write=(name,x)=>writeFileSync(join(output,name+'.json'),JSON.stringify(x,null,2));
const profiler=new Session();
profiler.connect();
await profiler.post('Profiler.enable');
await profiler.post('Profiler.startPreciseCoverage',{callCount:true,detailed:true});
const {createApp}=await import('../../src/backend/server.mjs');
const {chromium,webkit}=await import(process.env.TROZY_QA_PLAYWRIGHT||'playwright');
const wk=process.env.TROZY_ENGINE==='webkit';
let browser,ui=[],results=[];
const cases=[];
export function scenario(uc,name,test){
  const id='UC'+String(uc).padStart(2,'0')+'-S'+String(1+cases.filter(c=>c.uc===uc).length).padStart(2,'0');
  cases.push({id,uc,name,test});
}
export const photo=readFileSync(new URL('../fixtures/meter-synthetic.png',import.meta.url)).toString('base64');
export async function run(label){
  if(wk)label+='-webkit';
  const selection=process.argv[2]?new RegExp(process.argv[2]):null;
  for(const {id,uc,name,test} of cases){
    if(selection&&!selection.test(id+' '+name))continue;
    const start=Date.now();
    // Each case has an independent server, database, throttle counters, sessions and outbox.
    const app=createApp({distPath,dbPath:':memory:',seed:true,secureCookies:false,...test.options});
    app.server.listen(0,'127.0.0.1');
    await once(app.server,'listening');
    const origin='http://127.0.0.1:'+app.server.address().port;
    const sessions={},pages=[],errors=[],calls=[];
    const login=async role=>{
      if(!role)return '';
      if(!sessions[role]){
        const response=await fetch(origin+'/api/auth/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},
          body:JSON.stringify({email:role+'@trozy.vn',password:'Trozy@2026'})});
        assert.equal(response.status,200);
        sessions[role]=response.headers.get('set-cookie').split(';')[0];
      }
      return sessions[role];
    };
    async function call(path,body,role='chu',status=200,method=body===undefined?'GET':'POST'){
      const res=await fetch(origin+'/api/'+path,{method,headers:{Origin:origin,Cookie:await login(role),'Content-Type':'application/json'},
        body:body===undefined?undefined:JSON.stringify(body)});
      const obj=res.headers.get('content-type')?.includes('json')?await res.json():Buffer.from(await res.arrayBuffer());
      calls.push([role,method,path,res.status]);
      assert.ok([status].flat().includes(res.status),path+' expected '+status+' received '+res.status+' '+(obj.error||''));
      if(res.status>=400)assert.ok(obj.error,'Expected a business error response');
      return obj;
    }
    async function page(role='chu',route='dashboard',width=1280,opts={}){
      browser??=wk?await webkit.launch():await chromium.launch({executablePath:process.env.TROZY_QA_CHROME||undefined,
        args:['--use-fake-device-for-media-stream','--disable-background-networking','--no-first-run','--disable-component-update','--disable-breakpad']});
      const context=await browser.newContext({locale:'vi-VN',timezoneId:'Asia/Ho_Chi_Minh',serviceWorkers:'block',reducedMotion:'reduce',
        viewport:{width,height:900},...opts});
      await context.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
      if(role)await context.addCookies([{name:'trozy_session',value:(await login(role)).split('=')[1],url:origin}]);
      const p=await context.newPage();
      p.setDefaultTimeout(wk?10000:6500);
      if(!wk)await p.coverage.startJSCoverage({resetOnNavigation:false});
      pages.push(p);
      p.on('pageerror',e=>errors.push(e.message));
      await p.goto(origin+'/#'+route);
      await p.locator(role?'#main-content h1':'[autocomplete=username]').first().waitFor();
      return p;
    }
    const record={id,uc,name,calls};
    try{
      await test({call,page,store:app.store,login,origin});
      assert.deepEqual(errors,[]);
      record.pass=true;
    }catch(e){
      record.pass=false;
      record.error=e.stack.split('\n').slice(0,7).join('\n');
      console.error(id,name,record.error);
      process.exitCode=1;
    }finally{
      for(const p of pages){
        if(!wk&&!p.isClosed())for(const e of await p.coverage.stopJSCoverage()){
          if(e.functions&&/\/assets\/[^/]+\.js$/.test(e.url))ui.push({url:new URL(e.url).pathname,functions:e.functions});
        }
        await p.context().close();
      }
      app.server.closeAllConnections();
      await app.close();
      record.ms=Date.now()-start;
      record.browser=pages.length?browser.version():undefined;
      results.push(record);
      if(results.length%15===0)console.log('Ran',results.length,id);
    }
  }
  await browser?.close();
  assert.ok(results.length);
  if(selection)label+='-partial';
  write(label+'-results',results);
  const {result}=await profiler.post('Profiler.takePreciseCoverage');
  if(!wk&&!selection){
    const root=new URL('../../src/',import.meta.url).href;
    write(label+'-server',result.filter(r=>r.url.startsWith(root)));
    if(ui.length)write(label+'-ui',ui);
  }
  profiler.disconnect();
  console.log(label,results.filter(x=>x.pass).length,'/',results.length);
}
