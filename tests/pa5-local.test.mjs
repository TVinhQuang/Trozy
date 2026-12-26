import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync,mkdirSync,mkdtempSync,rmdirSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {openStore,passwordMatches} from '../src/backend/db.mjs';
import {projectRoot} from '../src/shared/project-paths.mjs';

test('PA5 local has a runnable command and a loopback worksheet for every member',async()=>{
  const pkg=JSON.parse(readFileSync(join(projectRoot,'package.json'),'utf8'));
  assert.equal(pkg.scripts['pa5:local'],'node scripts/pa5-local.mjs');
  const {localFixture}=await import('../scripts/pa5-local.mjs');
  assert.throws(()=>localFixture('../other'));
  for(const [index,slug] of ['dung','huy','lam','quang','quoc'].entries()){
    const {url,accounts,records,display}=localFixture(slug);
    assert.equal(url,'http://127.0.0.1:'+(5211+index));
    assert.equal(accounts.length,6);
    assert(accounts.every(a=>a.email.endsWith('@example.test')&&!a.password));
    assert(records.some(([kind,r])=>kind==='properties'&&r.name==='[PA5 '+display+' LOCAL] An Nhiên'));
    assert(records.some(([kind,r])=>kind==='payments'&&r.reportedAmount===125000&&r.status==='pending'));
    const sheet=readFileSync(join(projectRoot,'pa','PA5','Local','Phieu-'+slug+'.html'),'utf8');
    assert(sheet.includes('href="'+url+'"'));
    assert(sheet.includes('npm run pa5:local -- '+slug));
    assert.doesNotMatch(sheet,/workers\.dev|Chay-Local\.mjs/);
  }
});

test('PA5 creates private logins once and preserves earlier work on restart',async t=>{
  const launcher=join(projectRoot,'scripts','pa5-local.mjs');
  assert.ok(existsSync(launcher),'Missing local launcher');
  const {localFixture,seedLocal}=await import('../scripts/pa5-local.mjs');
  const base=join(projectRoot,'tmp');
  mkdirSync(base,{recursive:true});
  const dir=mkdtempSync(join(base,'pa5-check-')),file=join(dir,'Tai-khoan.txt');
  const store=openStore(':memory:');
  t.after(()=>{store.close();if(existsSync(file))unlinkSync(file);rmdirSync(dir)});
  const fixture=localFixture('huy');
  seedLocal(store,fixture,file);
  const text=readFileSync(file,'utf8'),lines=text.split(/\r?\n/);
  const passwords=new Set();
  for(const {email,userId} of fixture.accounts){
    const i=lines.indexOf(email);assert(i>=0);
    assert(passwordMatches(lines[i+1],store.account(userId).password_hash));
    passwords.add(lines[i+1]);
  }
  assert.equal(passwords.size,6);
  const first=store.list('properties')[0];
  store.put('properties',{...first,name:'Edited'});
  seedLocal(store,fixture,file);
  assert.equal(store.get('properties',first.id).name,'Edited');
  assert.equal(readFileSync(file,'utf8'),text);
  assert.throws(()=>seedLocal(store,localFixture('lam'),file));
});
