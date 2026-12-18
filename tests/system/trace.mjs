// Preload only for suites exercising the HTTP server or Worker request boundary.
import {Session} from 'node:inspector';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {projectDirectory} from '../../src/shared/project-paths.mjs';
const dir=projectDirectory(process.env.TROZY_SYSTEM_DIR||'tmp/pa-audit15');
const label=process.env.TROZY_SUITE;
if(!dir||!label||!/^[a-z0-9-]+$/.test(label))throw Error('Invalid suite output');
const root=new URL('../../src/',import.meta.url).href;
const session=new Session();
session.connect();
session.post('Profiler.enable');
session.post('Profiler.startPreciseCoverage',{callCount:true,detailed:true});
process.once('exit',()=>{
  session.post('Profiler.takePreciseCoverage',(err,data)=>{
    if(err)throw err;
    writeFileSync(join(dir,label+'-server.json'),JSON.stringify(data.result.filter(r=>r.url.startsWith(root))));
  });
  session.disconnect();
});
