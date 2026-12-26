import fs from 'node:fs';
import { Session } from 'node:inspector/promises';
const which=process.argv[2];
Object.assign(process.env,{SMTP_HOST:'',SMTP_USER:'',SMTP_PASS:'',SMTP_FROM:'',GEMINI_API_KEY:'',GEMINI_API_KEYS:'',TROZY_PUBLIC_URL:'http://127.0.0.1',TROZY_AI_ENABLED:'false',TROZY_AI_AUTO_START:'false',TROZY_METER_READER_ENABLED:'false',TROZY_METER_AUTOMATIC_ENABLED:'false',TROZY_METER_VISION_FALLBACK:'false',TROZY_QA_DIST:'tmp/pa-audit15/mapped'});
const rawFetch=globalThis.fetch;
globalThis.fetch=(url,...a)=>{if(new URL(url.url||url).hostname!=='127.0.0.1')throw Error('not local');return rawFetch(url,...a)};
const s=new Session();s.connect();
await s.post('Profiler.enable');await s.post('Profiler.startPreciseCoverage',{callCount:true,detailed:true});
const pages=[];
globalThis.auditPage=async p=>{if(['ui','business','walk','views','finalflows'].includes(which))await p.clock.setFixedTime(new Date());pages.push(p);await p.coverage.startJSCoverage({resetOnNavigation:false})};
globalThis.flushChrome=async()=>{
 const entries=[];
 for(const p of pages)if(!p.isClosed())for(const e of await p.coverage.stopJSCoverage()){
  if(!e.url.match(/\/assets\/[^/]+\.js$/)||!e.functions)continue;
  entries.push({url:new URL(e.url).pathname,functions:e.functions});
 }
 fs.writeFileSync(new URL('./'+which+'-ui.json',import.meta.url),JSON.stringify(entries));
};
if(['operations','stay','settlement','records','scenarios','closeout','views','walk','ui','finalflows','business'].includes(which)){
 const RealDate=Date, delta=Date.parse('2026-11-29T12:01:00+07:00')-Date.now();
 globalThis.Date=class extends RealDate {
  constructor(...a){if(a.length)super(...a);else super(RealDate.now()+delta)}
  static now(){return RealDate.now()+delta}
 };
}
try {await import('./'+which+'.mjs')} finally {
 const {result}=await s.post('Profiler.takePreciseCoverage');
 fs.writeFileSync(new URL('./'+which+'-server.json',import.meta.url),JSON.stringify(result.filter(r=>r.url.startsWith(new URL('../../src/',import.meta.url).href))));
 await s.post('Profiler.stopPreciseCoverage');s.disconnect();
}
