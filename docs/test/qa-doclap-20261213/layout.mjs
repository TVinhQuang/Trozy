// Include widths immediately adjacent to the 900 px breakpoint.
import {start,goto,engine} from './runtime.mjs';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {projectDirectory} from '../../../src/shared/project-paths.mjs';
const routes=JSON.parse(readFileSync(new URL('../qa-20261212/samples.json',import.meta.url),'utf8')).screens;
const shots=process.env.TROZY_QA_SCREENSHOTS&&projectDirectory(process.env.TROZY_QA_SCREENSHOTS);
const {login,errors,version,close}=await start();
const records=[];
function measure(){
  const visible=el=>el.clientWidth>0&&el.getClientRects().length;
  const tooWide=el=>visible(el)&&el.scrollWidth>el.clientWidth+2;
  const n=selector=>[...document.querySelectorAll(selector)];
  return {
    page:document.documentElement.scrollWidth-innerWidth,
    overflow:n('main .table-scroll,main .room-summary-scroll,main .table-wrap').filter(tooWide).map(el=>el.scrollWidth-el.clientWidth),
    cells:n('main td,main th,main td button,main .row-actions').filter(tooWide).map(el=>el.textContent.trim().slice(0,35)).slice(0,4),
    blankNames:n('main button').filter(el=>visible(el)&&!el.textContent.trim()&&!el.getAttribute('aria-label')&&!el.title&&!el.getAttribute('aria-labelledby')).length,
    headings:n('main h1').filter(visible).length
  };
}
try{
  for(const role of ['chu','thue']){
    const page=await login(role);
    const sizes=process.argv.includes('--extra')?
      [[320,700,100],[375,812,100],[768,1024,100],[1101,800,100],[1366,768,100],[1440,900,100],[390,844,200]]:[[900,720,100],[901,720,100],[1024,768,100],[1280,800,100],[390,844,150]];
    for(const [width,height,text] of sizes){
      await page.setViewportSize({width,height});
      await page.evaluate(n=>document.documentElement.style.fontSize=n+'%',text);
      for(const [actor,route,title] of routes){
        if(actor!==role)continue;
        await goto(page,route,title);
        const result={role,route,width,height,text,...await page.evaluate(measure)};
        records.push(result);
        if(shots&&((width===901&&role==='chu'&&['rooms','services','payments'].includes(route))||(text===150&&['invoices','services'].includes(route)))){
          const row=page.locator('main table:visible tbody tr').first();
          if(await row.count())await row.evaluate(e=>e.scrollIntoView({block:'center'}));
          await page.screenshot({path:join(shots,[engine,role,width,route].join('-')+'.png'),animations:'disabled'});
        }
      }
      const part=records.filter(r=>r.role===role&&r.width===width);
      console.log(JSON.stringify({role,width,text,count:part.length,page:part.filter(r=>r.page>1).length,wide:part.filter(r=>r.overflow.length).length,cells:part.filter(r=>r.cells.length).length}));
    }
    await page.context().close();
  }
  console.log(JSON.stringify({engine,version,errors,records}));
  if(records.some(r=>r.page>1||r.overflow.length||r.cells.length||r.headings!==1||r.blankNames)||errors.length)process.exitCode=1;
}finally{await close();}
