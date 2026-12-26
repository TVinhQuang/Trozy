import {today} from './model.mjs';

// During one bootstrap only notifications and their audits can change after
// due transfers. Reuse the two large, read-only histories for the response.
export function bootstrapView(store,owner){
  const history=new Map();
  return {...store,list(collection,id){
    if(id!==owner||(collection!=='invoices'&&collection!=='readings'))return store.list(collection,id);
    if(!history.has(collection))history.set(collection,store.list(collection,id));
    return history.get(collection);
  }};
}

// One short-lived summary per SQLite connection. Authentication always runs
// first. total_changes catches our writes, data_version catches other writers.
export function ownerSummaryCache(db){
  const changes=db.prepare('SELECT total_changes() AS n');
  const version=db.prepare('PRAGMA data_version');
  let entry,timer;
  function clear(){
    clearTimeout(timer);
    entry=timer=undefined;
  }
  function stamp(){
    return {day:today(),external:version.get().data_version,writes:changes.get().n};
  }
  function lookup(user){
    if(!entry||user.role!=='landlord'||entry.owner!==user.id)return;
    const now=stamp();
    if(entry.day===now.day&&entry.writes===now.writes&&entry.external===now.external&&
       performance.now()<entry.expires)return entry;
    clear();
  }
  function remember(user,start,body,revision){
    clear();
    if(user.role!=='landlord'||body.length>8*1024*1024)return;
    const end=stamp();
    // Our synchronous reminder pass can write notices. If another connection
    // changed anything while building the response, do not reuse that snapshot.
    if(end.external!==start.external||end.day!==start.day)return;
    entry={...end,owner:user.id,body,revision,expires:performance.now()+10000};
    timer=setTimeout(clear,10000);
    timer.unref();
  }
  return {lookup,stamp,remember,clear};
}
