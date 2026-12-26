import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';

function audit(t){
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec('CREATE TABLE records(collection TEXT,id TEXT,owner_id TEXT,data TEXT)');
  const put=(collection,id,row,owner='one')=>db.prepare('INSERT INTO records VALUES(?,?,?,?)').run(collection,id,owner,JSON.stringify(row));
  const run=()=>{
    db.exec('PRAGMA query_only=ON');
    const sql=readFileSync(new URL('../scripts/check-invoice-history.sql',import.meta.url),'utf8');
    return db.prepare(sql).get();
  };
  return {put,run};
}
const units={roomId:'r',period:'2026-12',electricOld:15,electricNew:20,waterOld:3,waterNew:4};
const bill={...units,tenantId:'t',status:'issued',paid:0,total:100,items:[{amount:100}]};
test('invoice audit · counts collisions, incorrect totals, payment gaps and independent meter errors',t=>{
  const {put,run}=audit(t);
  put('readings','r',{...units,confirmed:true});
  put('invoices','b',{...bill,paid:50,electricNew:21,waterOld:0,total:110});
  put('invoices','b2',bill);
  put('invoices','f',{...bill,finalInvoice:true});
  put('invoices','d',{...bill,status:'draft',period:'2027-01'});
  put('invoices','c',{...bill,status:'cancelled'});
  put('payments','p',{invoiceId:'b',amount:50,kind:'transfer_report'});
  const out=run();
  for(const [key,n] of Object.entries({issued:3,drafts:1,cancelled:1,ordinary_duplicates:1,final_pairs:1,electric_mismatch:1,water_mismatch:1,missing_reading:1,paid_mismatch:1,total_mismatch:1}))assert.equal(out[key],n,key);
});
test('invoice audit · separates owners, non-meter charges, recovery, deposit, credit and reversal',t=>{
  const {put,run}=audit(t);
  put('readings','r',{...units,confirmed:true});
  put('invoices','m',{...bill,paid:75});
  put('payments','p',{invoiceId:'m',amount:100});
  put('payments','p2',{invoiceId:'m',amount:25,appliedAmount:-25,kind:'refund'});
  put('invoices','d',{...bill,settlementId:'s',electricNew:9});
  put('invoices','tt',{...bill,recoveryOf:'f',electricNew:9});
  put('invoices','o',{...bill,electricMethod:'fixed',waterMethod:'person'},'other');
  const out=run();
  for(const key of ['ordinary_duplicates','final_pairs','electric_mismatch','water_mismatch','missing_reading','paid_mismatch','total_mismatch'])assert.equal(out[key],0,key);
  assert.equal(out.issued,4);
});
