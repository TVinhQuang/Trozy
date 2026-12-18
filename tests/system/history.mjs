// Run private copies of historical browser experiments, preserving the original evidence.
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {resolve,join,relative} from 'node:path';
import {spawnSync} from 'node:child_process';
import {projectDirectory} from '../../src/shared/project-paths.mjs';
const dir=projectDirectory(process.env.TROZY_SYSTEM_DIR||'tmp/pa-audit15');
const legacy='docs/test/qa-doclap-20261213/',more='docs/test/qa-doclap-tiep-20261213/';
const read=path=>readFileSync(path,'utf8');
async function capture(page,ctx,ui){
  await page.coverage.startJSCoverage({resetOnNavigation:false});
  const close=ctx.close.bind(ctx);
  ctx.close=async(...args)=>{
    if(!page.isClosed())for(const e of await page.coverage.stopJSCoverage()){
      if(!e.functions||!e.url.match(/\/assets\/[^/]+\.js$/))continue;
      ui.push({url:new URL(e.url).pathname,functions:e.functions});
    }
    await close(...args);
  };
}
const runtime=read(legacy+'runtime.mjs').replaceAll('../../../src/','../../src/')
  .replace('export const engine=',"import fs from 'node:fs';const ui=[];"+capture.toString()+"\nexport const engine=")
  .replace('    page.setDefaultTimeout','    await capture(page,ctx,ui);page.setDefaultTimeout')
  .replace('await browser.close();',"for(const c of browser.contexts())await c.close();fs.writeFileSync(new URL('./'+process.env.TROZY_SUITE+'-ui.json',import.meta.url),JSON.stringify(ui));await browser.close();");
writeFileSync(join(dir,'runtime.mjs'),runtime);
const all=['flows','independent','retry','lifecycle','money','booking','ledger','draft','sync','bounds'];
for(const item of all){
  if(process.argv[2]&&!new RegExp(process.argv[2]).test(item))continue;
  const path=item+'.mjs',label='legacy-'+item;
  const code=read((existsSync(legacy+path)?legacy:more)+path).replaceAll('../../../src/','../../src/')
    .replaceAll('../qa-doclap-20261213/runtime.mjs','./runtime.mjs')
    // A second identical refund now requires a separate decision. Lose the
    // response only after approval, then retry from a newly opened form.
    .replace('const lost=await loseFirst(owner,path,await form());',`
    const conflict=await save(owner,path,await form());
    assert.equal(conflict.code,409);
    assert.equal(start-store.get('invoices','HD-10-101').paid,23000);
    const review=owner.getByRole('dialog',{name:'Kiểm tra giao dịch trùng'});
    await review.getByRole('checkbox').check();
    const lost=await loseFirst(owner,path,button(review,'Ghi giao dịch riêng'));
    assert.ok(lost.first.duplicateToken);
    assert.equal(start-store.get('invoices','HD-10-101').paid,46000);
    `)
    .replace('const {requestId:a,...p}=lost.first', 'const {requestId:a,duplicateToken,...p}=lost.first')
    .replace("log({id:'reload-new-intent'",`
    assert.notEqual(a,b);
    assert.equal(replay.code,409);
    assert.equal(beforeReload,store.get('invoices','HD-10-101').paid);
    assert.equal(start-view.invoices.find(i=>i.id==='HD-10-101').paid,46000);
    await button(review,'Không ghi thêm').click();
    log({id:'reload-new-intent'`)
    .replace("verdict('cash-label-matches-net-collection',Number(parts[4]),net);",
      "verdict('allocation-label-and-value',[data.lines[0].includes('Tiền thu phân bổ vào hóa đơn'),Number(parts[4])],[true,2037500]);");
  writeFileSync(join(dir,label+'.mjs'),code);
  const result=spawnSync(process.execPath,['--import','./tests/system/trace.mjs',join(dir,label+'.mjs'),'chrome'],{
    windowsHide:true,encoding:'utf8',env:{...process.env,TROZY_SUITE:label,TROZY_QA_DIST:relative(resolve('.'),join(dir,'mapped')),TROZY_QA_SCREENSHOTS:''}
  });
  const log=result.stdout+'\n'+result.stderr;
  writeFileSync(join(dir,label+'.log'),log);
  const problems=log.split('\n').filter(l=>/"pass":false|"inconclusive":|Error:/.test(l));
  console.log(item,result.status,problems.map(l=>l.slice(0,130)));
  if(result.status||problems.length)process.exitCode=1;
}
