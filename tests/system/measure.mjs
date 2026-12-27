import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {mergeProcessCovs} from '@bcoe/v8-coverage';
import {convert} from 'ast-v8-to-istanbul';
import {parseAstAsync} from 'vite';
import lib from 'istanbul-lib-coverage';
import {projectDirectory} from '../../src/shared/project-paths.mjs';
const dir=projectDirectory(process.env.TROZY_SYSTEM_DIR||'tmp/pa-audit15'),read=p=>fs.readFileSync(p,'utf8'),load=n=>JSON.parse(read(path.join(dir,n)));
const root=path.resolve('src')+path.sep;
const sourceFiles=new Set(fs.readdirSync(root,{recursive:true})
  .filter(p=>/\.(mjs|js|ts|tsx)$/.test(p)&&!p.endsWith('.d.ts'))
  .map(p=>path.join(root,p)));
// Only use the suites in the system run, never a partial rerun or a Vitest report.
const labels=[...load('drivers.json'),'extra','paper2','exit','baseline','race',
  'http-node','http-meter','http-cloud','independent','evidence','interface','journeys',
  'assistant','workspace','settlements','navigation','recovery','billing-integrity','pa5-followup','pa5-additions',
  ...['flows','independent','retry','lifecycle','money','booking','ledger','draft','sync','bounds'].map(x=>'legacy-'+x)];
const all=labels.flatMap(label=>[label+'-server.json',...(fs.existsSync(path.join(dir,label+'-ui.json'))?[label+'-ui.json']:[])]);
const bundles=new Map();
const sources=all.map(n=>({result:load(n).map((r,i)=>({...r,scriptId:String(i)}))}));
const data=lib.createCoverageMap({});
let server=0,client=0;
for(const cov of mergeProcessCovs(sources).result){
 const ui=cov.url.startsWith('/assets/');
 const f=ui?path.join(dir,'mapped',cov.url):fileURLToPath(cov.url);
 if(ui&&(!fs.existsSync(f)||!fs.existsSync(f+'.map')))throw Error('Asset missing from current build: '+cov.url);
 const sourceMap=ui?JSON.parse(read(f+'.map')):undefined;
 if(ui){
   // Vite can emit both the application entry and the OCR entry as index-*.js.
   // Identify a chunk by its source entry, then reject mismatched hashes.
   const group=cov.url.replace(/-[a-zA-Z0-9_-]{8}\.js$/,'.js')+'#'+sourceMap.sources.at(-1);
   if(sourceMap.file!==path.basename(f)||bundles.has(group)&&bundles.get(group)!==cov.url)
     throw Error('Rerun all browser tests on the same build: '+group);
   bundles.set(group,cov.url);
  sourceMap.sources=sourceMap.sources.map(n=>path.resolve(path.dirname(f),n).replaceAll('\\','/'));
  if(!sourceMap.sources.some(n=>path.resolve(n).startsWith(root)))continue;
  client++;
 }else server++;
 const code=read(f);
 const entries=await convert({ast:parseAstAsync(code),code,wrapperLength:0,sourceMap,coverage:{...cov,url:pathToFileURL(f).href}}).catch(e=>{console.error(f);throw e;});
 for(const [p,d] of Object.entries(entries))if(sourceFiles.has(p))data.addFileCoverage(d);
}
const keys=['statements','lines','functions','branches'];
const files={},summary={};
const aggregate=(section,key,total,covered)=>{
 const rec=((summary[section]??={})[key]??={total:0,covered:0});
 rec.total+=total;rec.covered+=covered;rec.pct=Math.floor(rec.covered*10000/rec.total)/100;
};
// Files not loaded by any scenario stay in the denominator with zero hits.
async function emptySummary(file){
 // Vite strips a UTF-8 BOM before assigning AST offsets.
 const code=read(file).replace(/^\uFEFF/,'').replaceAll('\r\n','\n');
 const coverage={url:pathToFileURL(file).href,scriptId:'0',functions:[
   {functionName:'',ranges:[{startOffset:0,endOffset:code.length,count:0}],isBlockCoverage:true},
 ]};
 const entries=await convert({code,coverage,wrapperLength:0,ast:parseAstAsync(code)}).catch(e=>{console.error(file);throw e;});
 return lib.createFileCoverage(entries[file]).toSummary().toJSON();
}
for(const f of sourceFiles){
 const id=path.relative(process.cwd(),f).replaceAll('\\','/'),r=files[id]={measured:data.files().includes(f)};
 const v=r.measured?data.fileCoverageFor(f).toSummary().toJSON():await emptySummary(f);
 for(const key of keys){
  const total=v[key].total,covered=r.measured?v[key].covered:0;
  r[key]={total,covered};
  aggregate('all',key,total,covered);
  aggregate(id.split('/')[1],key,total,covered);
 }
}
fs.writeFileSync(path.join(dir,'actual.json'),JSON.stringify(data.toJSON()));
const output={server,client,inputs:all,summary,files};
fs.writeFileSync(path.join(dir,'system.json'),JSON.stringify(output,null,2));
console.log('Server modules',server,'UI chunks',client,'measured',data.files().length,'of',Object.keys(files).length,JSON.stringify(summary.all));
console.log('Not loaded',Object.keys(files).filter(k=>!files[k].measured));

if(summary.all.statements.pct<80){console.error('System statement coverage below 80%');process.exitCode=1;}
