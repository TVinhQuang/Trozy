import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {parseEnv} from 'node:util';
import {spawn} from 'node:child_process';
import {createReader, MAX_BYTES} from './reader.mjs';
import {problem} from './diagnostics.mjs';
import {samplePng} from './samples.mjs';

const APP_ID = 'trozy-meter-lab';
const assets = new Map([
  ['/', ['web/index.html','text/html; charset=utf-8']],
  ['/lab.js', ['web/lab.js','text/javascript; charset=utf-8']],
  ['/lab.css', ['web/lab.css','text/css; charset=utf-8']],
  ['/trozy-logo.webp', ['../public/trozy-logo.webp','image/webp']],
  ['/favicon.svg', ['../public/favicon.svg','image/svg+xml']]
]);

function settings() {
  const env = {};
  // Read only Gemini settings. Neither env file is ever served by HTTP.
  for (const source of ['../.env','./.env',null]) {
    let values;
    try {
      values = source ? parseEnv(readFileSync(new URL(source,import.meta.url),'utf8')) : process.env;
    } catch (err) {
      if (err.code === 'ENOENT') continue;
      return {};
    }
    if (values.GEMINI_API_KEY !== undefined || values.GEMINI_API_KEYS !== undefined) {
      env.GEMINI_API_KEY = values.GEMINI_API_KEY;
      env.GEMINI_API_KEYS = values.GEMINI_API_KEYS;
    }
    for (const name of ['GEMINI_MODELS','TROZY_GEMINI_TIMEOUT_MS','TROZY_GEMINI_API_MODE']) {
      if (values[name] !== undefined) env[name] = values[name];
    }
  }
  return env;
}

async function receive(req) {
  const chunks = [];
  let size = 0;
  if (Number(req.headers['content-length']) > MAX_BYTES) return null;
  for await (const chunk of req.iterator({destroyOnReturn:false})) {
    size += chunk.length;
    if (size > MAX_BYTES) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks,size);
}

function json(res, data) {
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(data.httpStatus ?? 200, {'Content-Type':'application/json; charset=utf-8'});
  res.end(JSON.stringify(data));
}

export function createLabServer({reader=createReader({env:settings()})} = {}) {
  let current = null;
  const server = createServer({requestTimeout:30_000, headersTimeout:15_000}, async (req,res) => {
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' blob:; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'none'");
    const host = req.headers.host;
    const port = req.socket.localPort;
    const sameHost = [`127.0.0.1:${port}`, `localhost:${port}`].includes(host);
    const reject = code => { req.resume(); json(res, problem(code)); };
    try {
      if (!sameHost) return reject('forbidden');
      if (req.method === 'GET') {
        const asset = assets.get(req.url);
        if (asset) {
          const bytes = await readFile(new URL(asset[0],import.meta.url));
          return res.writeHead(200,{'Content-Type':asset[1]}).end(bytes);
        }
        const match = /^\/samples\/(electric|water)\.png$/.exec(req.url);
        if (match) {
          const image = await samplePng(match[1]);
          return res.writeHead(200,{'Content-Type':'image/png'}).end(image);
        }
        if (req.url === '/api/status') return json(res,{app:APP_ID,...reader.status()});
      }
      if (req.method !== 'POST' || !['/api/read','/api/stop','/api/cancel'].includes(req.url)) return res.writeHead(404).end();
      if (req.headers.origin !== 'http://'+host) return reject('forbidden');
      const job = req.headers['x-meter-job'];
      if (req.url === '/api/cancel') {
        // Some browsers keep an aborted fetch open. Never cancel another tab's work.
        const cancelled = Boolean(job && current?.job === job);
        if (cancelled) current.controller.abort();
        return json(res,{cancelled});
      }
      if (req.url === '/api/stop') {
        if (req.headers['x-meter-lab'] !== 'stop') return reject('forbidden');
        if (current) return reject('busy');
        res.setHeader('Connection','close');
        server.close();
        return json(res,{stopped:true});
      }
      if (req.headers['content-type'] !== 'application/octet-stream') return reject('invalid_request');
      if (current) return reject('busy');
      const controller = new AbortController();
      current = {job,controller};
      res.once('close',()=>{ if (!res.writableEnded) controller.abort(); });
      try {
        const bytes = await receive(req);
        if (!bytes) return reject('too_large');
        const start = performance.now();
        const result = await reader.read(bytes,{
          utility:req.headers['x-meter-utility'],model:req.headers['x-meter-model'],signal:controller.signal
        });
        json(res,{...result,durationMs:Math.round(performance.now()-start)});
      } finally {
        current = null;
      }
    } catch {
      json(res,problem('internal'));
    }
  });
  return server;
}

function openBrowser(url) {
  const browser = spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true,stdio:'ignore'});
  browser.on('error',()=>console.log('Mở trình duyệt và truy cập '+url));
  browser.unref();
}

if (import.meta.main) {
  const port = Number(process.env.METER_LAB_PORT || 4317);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    console.error('METER_LAB_PORT phải là một số từ 1024 đến 65535.');
    process.exitCode = 1;
  } else {
    const url = 'http://127.0.0.1:'+port+'/';
    const server = createLabServer();
    const open = process.platform === 'win32' && process.argv.includes('--open');
    server.on('error',async err=>{
      if (open && err.code === 'EADDRINUSE') {
        try {
          const res = await fetch(url+'api/status',{redirect:'error',signal:AbortSignal.timeout(1500)});
          if (res.ok && (await res.json()).app === APP_ID) return openBrowser(url);
        } catch {
          // A different process owns this port. Do not open an unrelated page.
        }
      }
      console.error(err.code === 'EADDRINUSE'
        ? 'Cổng '+port+' đang được sử dụng. Hãy đổi METER_LAB_PORT nếu chưa mở ứng dụng thử.'
        : 'Không mở được máy chủ tại máy. Mã lỗi '+err.code);
      process.exitCode = 1;
    });
    server.listen(port,'127.0.0.1',()=>{
      console.log('Trozy · Thử đọc công tơ bằng Gemini\n'+url+'\nNhấn Ctrl+C để dừng máy chủ.');
      if (open) openBrowser(url);
    });
  }
}
