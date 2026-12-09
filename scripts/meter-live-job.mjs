import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';

export async function waitForMeterJob(request,cookie,key,fileId){
 const started=Date.now(),states=[];
 while(Date.now()-started<90_000){
  const response=await request(cookie,`/meter/submissions/${key}/automatic?fileId=${fileId}`);
  assert.equal(response.status,200,JSON.stringify(response.body));
  if(states.at(-1)!==response.body.status)states.push(response.body.status);
  if(!['queued','processing'].includes(response.body.status))return {...response.body,states,durationMs:Date.now()-started};
  await delay(200);
 }
 throw Error('Automatic job exceeded live-check deadline');
}
