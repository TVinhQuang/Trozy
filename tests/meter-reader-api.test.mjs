import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {fixture,note} from './fixtures/manual-meter-fixture.mjs';
import {calculateInvoice} from '../src/backend/domain.mjs';
import {meterSubmissionUsage} from '../src/backend/meter-workflow.mjs';
import {createMeterReaderService} from '../src/backend/meter-reader-service.mjs';
import {ready} from './fixtures/meter-readout.mjs';

test('UC28-TC03 · declining proposal cannot consume evidence or change a reading',async t=>{
  const f=await setup(t,input=>ready(input,{integerValue:1}));
  const before=f.store.list('readings');
  const {proposal}=await propose(f);
  const row=f.store.get('meterSubmissions',f.receipt.id);
  const usage=meterSubmissionUsage(f.store,row,proposal);
  assert.equal(usage.status,'decreased');
  assert.equal(usage.previousValue,f.prior.electricNew);
  assert.equal(usage.consumption,null);
  const review={decision:'approve',version:1,value:1,selectedFileId:f.fileId,
    imageChecked:true,note,proposalId:proposal.id};
  assert.throws(()=>f.service.review(f.owner,row.id,review),/nhỏ hơn chỉ số chốt kỳ trước/);
  assert.deepEqual(f.store.list('readings'),before);
  assert.equal(f.store.get('meterSubmissions',row.id).status,'pending');
  assert.equal(f.store.db.prepare('SELECT used_at FROM meter_reader_proposals WHERE id=?').get(proposal.id).used_at,null);
});

test('UC27-TC03, UC28-TC01 · invoice uses only verified units after both approvals',async t=>{
  const f=await setup(t);
  const invoice=()=>calculateInvoice(f.store,f.owner,{roomId:'room_101',period:'2026-11'});
  const {proposal}=await propose(f);
  assert.throws(invoice,/chốt chỉ số/);
  const approval={decision:'approve',version:1,value:proposal.reading.integerValue,selectedFileId:f.fileId,
    imageChecked:true,note,proposalId:proposal.id};
  const electric=f.service.review(f.owner,f.receipt.id,approval);
  assert.equal(electric.reading.confirmed,false);
  assert.throws(invoice,/chốt chỉ số/);
  const water=f.service.submitPhotos(f.tenant,f.request('water'));
  const final=f.service.review(f.owner,water.id,{decision:'approve',version:1,
    value:f.prior.waterNew+2,note,imageChecked:true});
  assert.equal(final.reading.confirmed,true);
  const bill=invoice();
  assert.equal(bill.electricNew,proposal.reading.integerValue);
  assert.equal(bill.items.find(x=>x.name==='Điện').quantity,10);
  assert.equal(bill.items.find(x=>x.name==='Nước').quantity,2);
  assert.equal(f.store.list('invoices').some(x=>x.roomId==='room_101'&&x.period==='2026-11'),false);
});

async function pixels(){return sharp('tests/fixtures/meter-synthetic.png').resize(240,90).png().toBuffer();}
test('UC28 · flat photos never reach Gemini and do not alter the receipt',async t=>{
 const f=await setup(t);
 const flat=await sharp({create:{width:400,height:200,channels:3,background:'#000'}}).png().toBuffer();
 f.store.db.prepare('UPDATE files SET bytes=? WHERE id=?').run(flat,f.fileId);
 await assert.rejects(propose(f),e=>e.status===422);
 assert.equal(f.calls.length,0);
 assert.equal(f.store.get('meterSubmissions',f.receipt.id).status,'pending');
});
async function setup(t,run,utility='electric'){
 const f=fixture(t),bytes=await pixels(),fileId=f.file({bytes}),receipt=f.service.submitPhotos(f.tenant,f.request(utility,fileId));
 const input={fileId,version:1};
 const calls=[],reader=createMeterReaderService(f.store,{visionEnabled:()=>true,visionRun:async value=>{
  calls.push(value);return run?run(value):ready(value,{integerValue:f.prior[utility==='electric'?'electricNew':'waterNew']+10});
 }});
 return {...f,bytes,fileId,receipt,input,calls,reader};
}

function propose(f){
 return f.reader.automatic(f.owner,f.receipt.id,f.input,{guard:()=>{},onPersist:()=>{}});
}

test('UC28 · refuse forged units, values and unsupported engines before persistence',async t=>{
 for(const patch of [{engine:'old'},{modelDigest:'old'},{visionEvidence:null},{reading:{integerValue:1,unit:'m3',displayText:'1'}},{reading:{integerValue:-1,unit:'kWh',displayText:'-1'}}]){
  const f=await setup(t,input=>({...ready(input),...patch}));
  await assert.rejects(propose(f),error=>error.status===502);
  assert.equal(f.store.db.prepare('SELECT count(*) n FROM meter_reader_proposals').get().n,0);
 }
});
test('UC28 · only the normalized photo is sent, with metadata removed',async t=>{
 const f=await setup(t);
 const original=await sharp(f.bytes).withMetadata({orientation:6}).jpeg().toBuffer();
 f.store.db.prepare('UPDATE files SET bytes=? WHERE id=?').run(original,f.fileId);
 await propose(f);
 const meta=await sharp(f.calls[0].bytes).metadata();
 assert.equal(meta.width,90);assert.equal(meta.height,240);assert.equal(meta.exif,undefined);
 assert.deepEqual(Buffer.from(f.store.fileInfo(f.fileId).bytes),original);
});
test('UC28 · corrupt photos are rejected before a provider request',async t=>{
 const f=await setup(t);
 for(const image of [Buffer.from('fake'),Buffer.from([255,216,255]),Buffer.alloc(5*1024*1024+1)]){
  f.store.db.prepare('UPDATE files SET bytes=? WHERE id=?').run(image,f.fileId);
  await assert.rejects(propose(f),error=>[400,413].includes(error.status));
 }
 assert.equal(f.calls.length,0);
});
