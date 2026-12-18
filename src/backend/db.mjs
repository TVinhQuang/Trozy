import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';

import {id,now,identityCodec,auditFields} from './model.mjs';
export {id,now,today,COLLECTIONS,safeUser,hashToken} from './model.mjs';
export function passwordHash(password) { const salt=randomBytes(16).toString('hex');return `${salt}:${scryptSync(password,salt,64).toString('hex')}`; }
export function passwordMatches(password,stored) { try {const [salt,digest]=stored.split(':'); const expected=Buffer.from(digest,'hex');const actual=scryptSync(password,salt,64);return expected.length===actual.length&&timingSafeEqual(expected,actual);} catch {return false;} }
export function openStore(path='data/trozy.sqlite') {
  if(path!==':memory:')mkdirSync(dirname(resolve(path)),{recursive:true});
  let key;
  if(process.env.TROZY_DATA_KEY){if(!/^[a-fA-F0-9]{64}$/.test(process.env.TROZY_DATA_KEY))throw new Error('TROZY_DATA_KEY must contain 64 hexadecimal characters');key=Buffer.from(process.env.TROZY_DATA_KEY,'hex');}
  else if(path===':memory:')key=randomBytes(32);
  else {const keyPath=resolve(dirname(resolve(path)),'.trozy-data-key');if(!existsSync(keyPath))writeFileSync(keyPath,randomBytes(32),{flag:'wx',mode:0o600});key=readFileSync(keyPath);if(key.length!==32)throw new Error('Invalid local data encryption key');}
  const {encode,decode}=identityCodec(key);
  const db=new DatabaseSync(path);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL UNIQUE COLLATE NOCASE,password_hash TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('landlord','tenant')),phone TEXT NOT NULL DEFAULT '',tenant_id TEXT,landlord_id TEXT,verified INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS access_events (id TEXT PRIMARY KEY,ownerId TEXT NOT NULL,propertyId TEXT,actorId TEXT NOT NULL,actorName TEXT NOT NULL,createdAt TEXT NOT NULL,resource TEXT NOT NULL,recordId TEXT NOT NULL,action TEXT NOT NULL,outcome TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS access_events_by_property ON access_events(ownerId,propertyId,createdAt);
    CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,expires_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS auth_tokens (token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,kind TEXT NOT NULL,expires_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS mail_outbox (id TEXT PRIMARY KEY,email TEXT NOT NULL,kind TEXT NOT NULL,token TEXT NOT NULL,created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS notification_mail_outbox (id TEXT PRIMARY KEY,notification_id TEXT NOT NULL,owner_id TEXT NOT NULL,user_id TEXT NOT NULL,email TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'queued',attempts INTEGER NOT NULL DEFAULT 0,last_error TEXT,created_at TEXT NOT NULL,delivered_at TEXT,UNIQUE(notification_id,user_id));
    CREATE INDEX IF NOT EXISTS notification_mail_queue ON notification_mail_outbox(status,created_at);
    CREATE TABLE IF NOT EXISTS records (collection TEXT NOT NULL,id TEXT NOT NULL,owner_id TEXT NOT NULL REFERENCES users(id),property_id TEXT,tenant_id TEXT,data TEXT NOT NULL CHECK(json_valid(data)),PRIMARY KEY(collection,id));
    CREATE INDEX IF NOT EXISTS records_owner ON records(owner_id,collection);
    CREATE INDEX IF NOT EXISTS payment_references ON records(owner_id)
      WHERE collection='payments' AND json_extract(data,'$.reference') IS NOT NULL;
    CREATE INDEX IF NOT EXISTS financial_amount ON records(owner_id,collection,coalesce(json_extract(data,'$.operationAmount'),json_extract(data,'$.amount')))
      WHERE collection IN ('payments','charges','transactions','deposits');
    CREATE INDEX IF NOT EXISTS records_by_tenant ON records(owner_id,tenant_id,collection);
    CREATE INDEX IF NOT EXISTS scheduled_contracts ON records(owner_id,json_extract(data,'$.startDate'))
      WHERE collection='contracts' AND json_extract(data,'$.status')='scheduled';
    CREATE UNIQUE INDEX IF NOT EXISTS rooms_code_unique ON records(owner_id,property_id,lower(json_extract(data,'$.code'))) WHERE collection='rooms';

    CREATE UNIQUE INDEX IF NOT EXISTS reading_period_unique ON records(owner_id,json_extract(data,'$.roomId'),json_extract(data,'$.period')) WHERE collection='readings';
    CREATE UNIQUE INDEX IF NOT EXISTS meter_profile_unique ON records(owner_id,json_extract(data,'$.roomId'),json_extract(data,'$.utility')) WHERE collection='meterProfiles';
    CREATE UNIQUE INDEX IF NOT EXISTS meter_code_unique ON records(owner_id,property_id,lower(json_extract(data,'$.code'))) WHERE collection='meters';
    CREATE UNIQUE INDEX IF NOT EXISTS settings_property_unique ON records(owner_id,property_id) WHERE collection='settings';
    CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY,owner_id TEXT NOT NULL REFERENCES users(id),uploader_id TEXT NOT NULL REFERENCES users(id),property_id TEXT,tenant_id TEXT,name TEXT NOT NULL,type TEXT NOT NULL,bytes BLOB NOT NULL,created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS schema_migrations(version INTEGER PRIMARY KEY,applied_at TEXT NOT NULL);
    INSERT OR IGNORE INTO schema_migrations VALUES(1,strftime('%Y-%m-%dT%H:%M:%fZ','now'));`);
  db.exec(`BEGIN IMMEDIATE;
    DROP INDEX IF EXISTS invoice_period_unique;
    DROP INDEX IF EXISTS invoice_regular_period;
    CREATE UNIQUE INDEX IF NOT EXISTS invoice_periodic_bill ON records(owner_id,json_extract(data,'$.roomId'),json_extract(data,'$.period')) WHERE collection='invoices' AND json_extract(data,'$.status')!='cancelled' AND json_extract(data,'$.settlementId') IS NULL AND COALESCE(json_extract(data,'$.finalInvoice'),0)=0;
    CREATE UNIQUE INDEX IF NOT EXISTS invoice_final_bill ON records(owner_id,json_extract(data,'$.contractId')) WHERE collection='invoices' AND json_extract(data,'$.finalInvoice')=1 AND json_extract(data,'$.status')!='cancelled';
    CREATE UNIQUE INDEX IF NOT EXISTS invoice_settlement ON records(owner_id,json_extract(data,'$.settlementId')) WHERE collection='invoices' AND json_extract(data,'$.settlementId') IS NOT NULL AND json_extract(data,'$.status')!='cancelled';
    COMMIT;`);
  const tokenColumns=db.prepare('PRAGMA table_info(auth_tokens)').all().map(column=>column.name);
  if(!tokenColumns.includes('target_email'))db.exec('ALTER TABLE auth_tokens ADD COLUMN target_email TEXT');
  if(!tokenColumns.includes('attempts'))db.exec('ALTER TABLE auth_tokens ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0');
  const userColumns=db.prepare('PRAGMA table_info(users)').all().map(column=>column.name);
  if(!userColumns.includes('consented_at'))db.exec('ALTER TABLE users ADD COLUMN consented_at TEXT');
  if(!userColumns.includes('pending_invite'))db.exec('ALTER TABLE users ADD COLUMN pending_invite TEXT');
  if(!userColumns.includes('pending_email'))db.exec('ALTER TABLE users ADD COLUMN pending_email TEXT');
  if(!userColumns.includes('avatar_file_id'))db.exec('ALTER TABLE users ADD COLUMN avatar_file_id TEXT');
  if(!userColumns.includes('notification_preferences'))db.exec("ALTER TABLE users ADD COLUMN notification_preferences TEXT NOT NULL DEFAULT '{}'");
  db.exec("INSERT OR IGNORE INTO schema_migrations VALUES(2,strftime('%Y-%m-%dT%H:%M:%fZ','now'))");
  const mailColumns=db.prepare('PRAGMA table_info(mail_outbox)').all().map(column=>column.name);
  if(!mailColumns.includes('status'))db.exec("ALTER TABLE mail_outbox ADD COLUMN status TEXT NOT NULL DEFAULT 'local'");
  if(!mailColumns.includes('delivery_error'))db.exec('ALTER TABLE mail_outbox ADD COLUMN delivery_error TEXT');
  if(!mailColumns.includes('delivered_at'))db.exec('ALTER TABLE mail_outbox ADD COLUMN delivered_at TEXT');
  db.exec("INSERT OR IGNORE INTO schema_migrations VALUES(3,strftime('%Y-%m-%dT%H:%M:%fZ','now'))");
  const fileColumns=db.prepare('PRAGMA table_info(files)').all().map(column=>column.name);
  if(!fileColumns.includes('purpose'))db.exec('ALTER TABLE files ADD COLUMN purpose TEXT');
  if(!fileColumns.includes('expires_at'))db.exec('ALTER TABLE files ADD COLUMN expires_at INTEGER');
  if(!fileColumns.includes('room_id'))db.exec('ALTER TABLE files ADD COLUMN room_id TEXT');
  db.exec("INSERT OR IGNORE INTO schema_migrations VALUES(4,strftime('%Y-%m-%dT%H:%M:%fZ','now'))");
  db.exec("INSERT OR IGNORE INTO schema_migrations VALUES(5,strftime('%Y-%m-%dT%H:%M:%fZ','now'))");
  db.exec(readFileSync(new URL('../../cloudflare/migrations/0004_tenant_link_requests.sql',import.meta.url),'utf8'));
  const read=db.prepare('SELECT data FROM records WHERE collection=? AND id=?');
  const all=db.prepare('SELECT data FROM records WHERE collection=? ORDER BY rowid');
  const byTenant=db.prepare('SELECT data FROM records WHERE collection=? AND owner_id=? AND tenant_id=? ORDER BY rowid');
  // The index already enforces one reading per owner, room and month. Keep rowid
  // order for clients and collapse overlapping periods after a room transfer.
  const scopedReadings=db.prepare(`SELECT DISTINCT r.rowid,r.data FROM json_each(?) AS span
    CROSS JOIN records AS r INDEXED BY reading_period_unique
    WHERE r.owner_id=? AND r.collection='readings'
    AND json_extract(r.data,'$.roomId')=json_extract(span.value,'$.roomId')
    AND json_extract(r.data,'$.period') BETWEEN coalesce(json_extract(span.value,'$.from'),'')
      AND coalesce(json_extract(span.value,'$.until'),'9999-12')
    AND json_extract(r.data,'$.confirmed')=1 ORDER BY r.rowid`);
  const dueContracts=db.prepare(`SELECT data FROM records WHERE owner_id=? AND collection='contracts'
    AND json_extract(data,'$.status')='scheduled' AND json_extract(data,'$.startDate')<=? ORDER BY rowid`);
  const byAmount=db.prepare(`SELECT data FROM records WHERE owner_id=? AND collection=?
    AND collection IN ('payments','charges','transactions','deposits')
    AND coalesce(json_extract(data,'$.operationAmount'),json_extract(data,'$.amount'))=? ORDER BY rowid`);
  const references=db.prepare("SELECT data FROM records WHERE owner_id=? AND collection='payments' AND json_extract(data,'$.reference') IS NOT NULL");
  const own=db.prepare('SELECT data FROM records WHERE collection=? AND owner_id=? ORDER BY rowid');
  const write=db.prepare('INSERT INTO records(collection,id,owner_id,property_id,tenant_id,data) VALUES(?,?,?,?,?,?) ON CONFLICT(collection,id) DO UPDATE SET owner_id=excluded.owner_id,property_id=excluded.property_id,tenant_id=excluded.tenant_id,data=excluded.data');
  let original=null;
  function remember(collection,key){
    if(!original||!auditFields[collection])return;
    const ref=collection+'/'+key;
    if(!original.has(ref)){const row=read.get(collection,key);original.set(ref,row?decode(row.data):{});}
  }
  const store={db,
    fileInfo:key=>db.prepare('SELECT * FROM files WHERE id=? AND (expires_at IS NULL OR expires_at>unixepoch())').get(key),
    hasPropertyFile:(owner,property)=>!!db.prepare('SELECT 1 FROM files WHERE owner_id=? AND property_id=? LIMIT 1').get(owner,property),
    account:key=>db.prepare('SELECT * FROM users WHERE id=?').get(key),
    preview:fn=>{db.exec('SAVEPOINT import_preview');try{return fn();}finally{db.exec('ROLLBACK TO import_preview; RELEASE import_preview');}},
    attempt:fn=>{db.exec('SAVEPOINT import_row');try{return fn();}catch(error){db.exec('ROLLBACK TO import_row');throw error;}finally{db.exec('RELEASE import_row');}},
    get:(collection,key)=>{const row=read.get(collection,key);return row?decode(row.data):null;},
    listForTenant:(collection,ownerId,tenantId)=>byTenant.all(collection,ownerId,tenantId).map(row=>decode(row.data)),
    byAmount:(collection,owner,amount)=>byAmount.all(owner,collection,amount).map(row=>decode(row.data)),
    referencedPayments:owner=>references.all(owner).map(row=>decode(row.data)),
    listReadings:(ownerId,spans)=>spans.length?scopedReadings.all(JSON.stringify(spans),ownerId).map(row=>decode(row.data)):[],
    dueContracts:(ownerId,date)=>dueContracts.all(ownerId,date).map(row=>decode(row.data)),
    list:(collection,ownerId)=> (ownerId?own.all(collection,ownerId):all.all(collection)).map(row=>decode(row.data)),
    put:(collection,row)=>{remember(collection,row.id);const saved={...row,updatedAt:now(),createdAt:row.createdAt||now()};write.run(collection,saved.id,saved.ownerId,saved.propertyId||null,saved.tenantId||null,JSON.stringify(encode(saved)));return saved;},
    remove:(collection,key)=>{remember(collection,key);return db.prepare('DELETE FROM records WHERE collection=? AND id=?').run(collection,key);},
    changeFields:(collection,key)=>{
      const ref=collection+'/'+key,before=original?.get(ref);
      if(!before)return [];
      const after=store.get(collection,key)||{};
      return auditFields[collection].split(' ').filter(k=>JSON.stringify(before[k]??null)!==JSON.stringify(after[k]??null)).map(field=>({field,before:before[field]??null,after:after[field]??null}));
    },
    transaction:fn=>{db.exec('BEGIN IMMEDIATE');original=new Map();try{const result=fn();db.exec('COMMIT');return result;}catch(error){db.exec('ROLLBACK');throw error;}finally{original=null;}},
    close:()=>db.close()
  };
  return store;
}
export function createUser(store,{name,email,password,role='landlord',phone='',tenantId=null,landlordId=null,verified=false,userId=id('usr')}) {
  store.db.prepare('INSERT INTO users(id,name,email,password_hash,role,phone,tenant_id,landlord_id,verified,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)').run(userId,name,email.toLowerCase(),passwordHash(password),role,phone,tenantId,landlordId,verified?1:0,now());
  return store.db.prepare('SELECT * FROM users WHERE id=?').get(userId);
}
