// PA5 runs the built Trozy site and its SQLite API together on loopback.
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {existsSync,lstatSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createUser,openStore} from '../src/backend/db.mjs';
import {projectRoot} from '../src/shared/project-paths.mjs';

const members={dung:['Dũng',5211],huy:['Huy',5212],lam:['Lâm',5213],quang:['Quang',5214],quoc:['Quốc',5215]};
const host='127.0.0.1';

export function localFixture(slug){
  if(!Object.hasOwn(members,slug))throw Error('Chạy npm run pa5:local -- <tên>. Chọn dung, huy, lam, quang hoặc quoc.');
  const [display,port]=members[slug];
  const template=readFileSync(new URL('../pa/PA5/Local/Du-lieu-mau.json',import.meta.url),'utf8');
  const {accounts,records}=JSON.parse(template.replaceAll('{slug}',slug)
    .replaceAll('{display}',display).replaceAll('{stamp}',new Date().toISOString()));
  return {slug,display,port,url:'http://'+host+':'+port,accounts,records};
}

export function seedLocal(store,{accounts,records,display,url},file){
  store.transaction(()=>{
    if(store.db.prepare('SELECT count(*) AS n FROM users').get().n){
      if(!accounts.every(a=>store.account(a.userId)?.email===a.email))
        throw Error('Dữ liệu thuộc bộ khác. Hãy kiểm tra thư mục data/pa5.');
      if(!existsSync(file))throw Error('Thiếu Tai-khoan.txt của lần chạy trước. Khôi phục tệp hoặc dùng bản clone mới.');
      return;
    }
    const lines=['TROZY • PA5 LOCAL • '+display,url,'Mỗi nhóm ba dòng gồm vai trò, email và mật khẩu. Không chia sẻ tệp này.',''];
    for(const account of accounts){
      const password=randomBytes(18).toString('base64url');
      createUser(store,{...account,password,verified:true});
      store.db.prepare('UPDATE users SET consented_at=created_at, notification_preferences=? WHERE id=?')
        .run(JSON.stringify({emailNotifications:false}),account.userId);
      lines.push(account.label,account.email,password,'');
    }
    for(const [kind,row] of records)store.put(kind,row);
    // Never replace a previous credential file, even if the database is missing.
    writeFileSync(file,lines.join('\r\n'),{flag:'wx',mode:0o600});
  });
}

async function run(slug){
  const fixture=localFixture(slug);
  const {url,port,display}=fixture;
  const distPath=join(projectRoot,'dist');
  if(!existsSync(join(distPath,'index.html')))throw Error('Chạy npm ci rồi npm run build trước khi mở PA5.');
  const base=join(projectRoot,'data'),home=join(base,'pa5',slug);
  const dbPath=join(home,'trozy.sqlite'),file=join(home,'Tai-khoan.txt');
  for(const dir of [base,join(base,'pa5'),home,dbPath,file,join(home,'.trozy-data-key')]){
    if(existsSync(dir)&&lstatSync(dir).isSymbolicLink())throw Error('Dùng thư mục dữ liệu PA5 riêng trên máy.');
  }
  mkdirSync(home,{recursive:true});
  // The server loads .env on import. Override external integrations in this process first.
  Object.assign(process.env,{
    TROZY_DB_PATH:dbPath,TROZY_DATA_KEY:'',TROZY_PUBLIC_URL:url,TROZY_ALLOWED_ORIGINS:url,
    TROZY_SECURE_COOKIES:'false',TROZY_SEED_DEMO:'false',NODE_ENV:'production',
    TROZY_AI_ENABLED:'false',TROZY_AI_AUTO_START:'false',TROZY_METER_VISION_ENABLED:'off',
    SMTP_HOST:'',SMTP_FROM:'',SMTP_USER:'',SMTP_PASS:'',GEMINI_API_KEY:'',GEMINI_API_KEYS:''
  });
  const {createApp}=await import('../src/backend/server.mjs');
  const {authMail}=await import('../src/backend/mail.mjs');
  const store=openStore(dbPath);
  try{seedLocal(store,fixture,file)}finally{store.close()}
  const app=createApp({dbPath,distPath,seed:false,secureCookies:false,meterReader:{visionEnabled:()=>false}});
  let inbox;
  try{
    app.server.listen(port,host);
    await once(app.server,'listening');
    console.log('PA5 LOCAL • '+display+' • '+url);
    console.log('Mở phiếu '+join(projectRoot,'pa','PA5','Local','Phieu-'+slug+'.html'));
    console.log('Tài khoản riêng tại '+file+'\nGiữ cửa sổ này mở. Nhấn Ctrl+C để dừng.');
    if(slug==='dung'){
      const db=app.store.db;
      let last=db.prepare('SELECT coalesce(max(rowid),0) AS n FROM mail_outbox').get().n;
      const readNew=db.prepare('SELECT rowid AS n,kind,email,token FROM mail_outbox WHERE rowid>? ORDER BY rowid');
      inbox=setInterval(()=>{
        for(const row of readNew.all(last)){
          last=row.n;
          console.log('\n[Thư thử trên máy này • giữ riêng]\n'+authMail(row).text+'\n');
        }
      },500);
    }
    const stop=()=>{clearInterval(inbox);void app.close()};
    process.once('SIGINT',stop);process.once('SIGTERM',stop);
  }catch(error){
    await app.close();
    if(error.code==='EADDRINUSE')throw Error('Cổng '+port+' đang bận. Dừng phiên cũ rồi chạy lại.');
    throw error;
  }
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{await run(process.argv[2])}
  catch(error){console.error(error.message);process.exitCode=1}
}
