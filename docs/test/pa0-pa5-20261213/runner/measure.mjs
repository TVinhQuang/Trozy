import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {mergeProcessCovs} from '@bcoe/v8-coverage';
import {convert} from 'ast-v8-to-istanbul';
import {parseAstAsync} from 'vite';
import lib from 'istanbul-lib-coverage';
const dir=fileURLToPath(new URL('.',import.meta.url)),read=p=>fs.readFileSync(p,'utf8'),load=n=>JSON.parse(read(path.join(dir,n)));
const base=load('coverage/coverage-summary.json'),root=path.resolve('src')+path.sep;
const all=fs.readdirSync(dir).filter(n=>n.endsWith('-server.json')||n.endsWith('-ui.json'));
const sources=all.map(n=>({result:load(n).map((r,i)=>({...r,scriptId:String(i)}))}));
const data=lib.createCoverageMap({});
let server=0,client=0;
for(const cov of mergeProcessCovs(sources).result){
 const ui=cov.url.startsWith('/assets/');
 const f=ui?path.join(dir,'mapped',cov.url):fileURLToPath(cov.url);
 const sourceMap=ui?JSON.parse(read(f+'.map')):undefined;
 if(ui){
  sourceMap.sources=sourceMap.sources.map(n=>path.resolve(path.dirname(f),n).replaceAll('\\','/'));
  if(!sourceMap.sources.some(n=>path.resolve(n).startsWith(root)))continue;
  client++;
 }else server++;
 const code=read(f);
 const entries=await convert({ast:parseAstAsync(code),code,wrapperLength:0,sourceMap,coverage:{...cov,url:pathToFileURL(f).href}});
 for(const [p,d] of Object.entries(entries))if(p.startsWith(root)&&Object.hasOwn(base,p))data.addFileCoverage(d);
}
const keys=['statements','lines','functions','branches'];
const files={},summary={};
const aggregate=(section,key,total,covered)=>{
 const rec=((summary[section]??={})[key]??={total:0,covered:0});
 rec.total+=total;rec.covered+=covered;rec.pct=Math.floor(rec.covered*10000/rec.total)/100;
};
for(const f of Object.keys(base).filter(n=>n.startsWith(root))){
 const id=path.relative(process.cwd(),f).replaceAll('\\','/'),r=files[id]={measured:data.files().includes(f)};
 const v=r.measured?data.fileCoverageFor(f).toSummary().toJSON():base[f];
 for(const key of keys){
  const total=v[key].total,covered=r.measured?v[key].covered:0;
  r[key]={total,covered};
  aggregate('all',key,total,covered);
  aggregate(id.split('/')[1],key,total,covered);
 }
}
const output={server,client,inputs:all,summary,files};
fs.writeFileSync(path.join(dir,'system.json'),JSON.stringify(output,null,2));
console.log('Server modules',server,'UI chunks',client,'measured',data.files().length,'of',Object.keys(files).length,JSON.stringify(summary.all));
console.log('Not loaded',Object.keys(files).filter(k=>!files[k].measured));
