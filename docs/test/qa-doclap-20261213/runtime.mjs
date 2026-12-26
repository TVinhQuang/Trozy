import {once} from 'node:events';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {projectDirectory} from '../../../src/shared/project-paths.mjs';
import assert from 'node:assert/strict';
Object.assign(process.env,{
  SMTP_HOST:'',SMTP_USER:'',SMTP_PASS:'',SMTP_FROM:'',GEMINI_API_KEY:'',GEMINI_API_KEYS:'',
  TROZY_PUBLIC_URL:'http://127.0.0.1',TROZY_AI_ENABLED:'false',TROZY_AI_AUTO_START:'false',
  TROZY_METER_READER_ENABLED:'false',TROZY_METER_AUTOMATIC_ENABLED:'false',TROZY_METER_VISION_FALLBACK:'false',
  PLAYWRIGHT_BROWSERS_PATH:projectDirectory('.cache/playwright'),
});
export const engine=process.argv[2]||'chrome';
export const button=(p,name)=>p.getByRole('button',{name,exact:true}).first();
export const dialog=p=>p.locator('[role=dialog]').last();
export const field=(p,key)=>dialog(p).locator('[name='+key+']');
export async function goto(p,route,title){
  await p.evaluate(hash=>location.hash=hash,route);
  await p.getByRole('heading',{level:1,name:title,exact:true}).waitFor();
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
}
export async function start(){
  const distPath=projectDirectory(process.env.TROZY_QA_DIST||'dist');
  assert.ok(distPath&&existsSync(join(distPath,'index.html')));
  const {createApp}=await import('../../../src/backend/server.mjs');
  const {chromium,webkit}=await import(process.env.TROZY_QA_PLAYWRIGHT||'playwright');
  const browser=engine==='webkit'?await webkit.launch({headless:true}):await chromium.launch({executablePath:process.env.TROZY_QA_CHROME||undefined,headless:true,
    args:['--disable-background-networking','--disable-component-update','--disable-breakpad','--disable-crash-reporter','--no-first-run']});
  const app=createApp({dbPath:':memory:',seed:true,distPath,secureCookies:false});
  app.server.listen(0,'127.0.0.1');
  await once(app.server,'listening');
  const base='http://127.0.0.1:'+app.server.address().port;
  const errors=[];
  async function login(role, width=390, height=844){
    const ctx=await browser.newContext({viewport:{width,height},locale:'vi-VN',timezoneId:'Asia/Ho_Chi_Minh',hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce'});
    await ctx.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
    const page=await ctx.newPage();
    page.setDefaultTimeout(8500);
    page.on('pageerror',e=>errors.push([role,page.url().split('#').at(-1),e.message]));
    await page.goto(base);
    await page.locator('[autocomplete=username]').fill(role+'@trozy.vn');
    await page.locator('[autocomplete=current-password]').fill('Trozy@2026');
    await page.locator('.auth-submit').click();
    await page.getByRole('heading',{level:1,name:'Tổng quan'}).waitFor();
    return page;
  }
  return {login,store:app.store,version:browser.version(),errors,close:async()=>{await browser.close();await app.close();}};
}
export function verdict(id,actual,expected){
  const pass=JSON.stringify(actual)===JSON.stringify(expected);
  console.log(JSON.stringify({id,pass,actual,expected}));
  if(!pass)process.exitCode=1;
}
