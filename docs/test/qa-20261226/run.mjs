// node scripts/run-project.mjs docs/test/qa-20261226/run.mjs probes|web|perf
import { basename, dirname, join } from 'node:path';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { projectDirectory, runtimeRoot } from '../../../src/shared/project-paths.mjs';

const mode=process.argv[2];
const dir=projectDirectory(process.env.TEMP||'');
if(!dir || dirname(dir)!==join(runtimeRoot,'tmp') || !basename(dir).startsWith('node-') || !['probes','web','perf'].includes(mode)){
  throw Error('Dùng node scripts/run-project.mjs docs/test/qa-20261226/run.mjs probes|web|perf');
}
process.env.TROZY_SYSTEM_DIR=dir;
process.env.TROZY_QA_DIST=join(dir,'prod');
delete process.env.TROZY_QA_SHOTS;
if(mode!=='probes'){
  const chrome='C:/Program Files/Google/Chrome/Application/chrome.exe';
  if(!process.env.TROZY_QA_CHROME && existsSync(chrome))process.env.TROZY_QA_CHROME=chrome;
  const built=spawnSync(process.execPath,['node_modules/vite/bin/vite.js','build','--outDir',process.env.TROZY_QA_DIST],{windowsHide:true,encoding:'utf8'});
  if(built.error)throw built.error;
  if(built.status!==0)throw Error(built.stderr || 'Vite build failed');
}
await import('./'+mode+'.mjs');

