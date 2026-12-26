// A second event loop measures HTTP responses even while the server is busy with SQLite.
import {isMainThread,parentPort,workerData} from 'node:worker_threads';
import assert from 'node:assert/strict';
export async function read({url,session,id,rooms}){
  const t=performance.now();
  const res=await fetch(url,{headers:{Cookie:session,'X-Trozy-Invoices':'summary'},signal:AbortSignal.timeout(90000)});
  assert.equal(res.status,200);
  const {user,data}=await res.json();
  assert.equal(user.id,id);
  assert.equal(data.rooms.length,rooms);
  if(rooms===1)assert.ok(data.readings.every(row=>row.roomId===data.rooms[0].id));
  return Math.round(performance.now()-t);
}
if(!isMainThread){
  parentPort.postMessage(await Promise.all(workerData.map(read)));
}
