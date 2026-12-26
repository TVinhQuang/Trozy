import { JSDOM } from 'jsdom';
import { afterAll } from 'vitest';

const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://127.0.0.1/',pretendToBeVisual:true});
const originals=new Map();
for(const name of ['window','document','navigator','location','localStorage','HTMLElement','HTMLInputElement','HTMLSelectElement','HTMLTextAreaElement','Element','Node','Event','MouseEvent','KeyboardEvent','File','FileReader','FormData','MutationObserver','getComputedStyle','requestAnimationFrame','cancelAnimationFrame']){
  originals.set(name,Object.getOwnPropertyDescriptor(globalThis,name));
  Object.defineProperty(globalThis,name,{configurable:true,writable:true,value:dom.window[name]});
}
afterAll(async()=>{
  // Flush React's queued work before restoring the host globals.
  await new Promise(resolve=>setImmediate(resolve));
  dom.window.close();
  for(const [name,descriptor] of originals){
    if(descriptor)Object.defineProperty(globalThis,name,descriptor);
    else delete globalThis[name];
  }
});
