import {newSave,validateSave,canonicalJson,checksum} from './state.mjs';
const DB='ametsuta-v5-local',STORE='generations',LOCK='ametsuta-v5-save-lock',PREFIX='ametsuta-v5-prefs-';
const pack=state=>{const payload=canonicalJson(validateSave(state));return {payload,check:checksum(payload)};};
function unpack(record){if(!record||typeof record.payload!=='string'||record.check!==checksum(record.payload))throw Error('保存チェック不一致');return validateSave(JSON.parse(record.payload));}
const recover=(active,previous,initial)=>{
 if(active===undefined&&previous===undefined)return {state:initial,record:undefined,recovered:false};
 try{return {state:unpack(active),record:active,recovered:false};}catch{}
 try{return {state:unpack(previous),record:previous,recovered:true};}catch{throw Error('保存の両世代を読み込めません。バックアップから復元してください。');}
};
function openIdb(idb){
 return new Promise((res,rej)=>{const rq=idb.open(DB,1);let blocked=false;rq.onupgradeneeded=()=>{if(!rq.result.objectStoreNames.contains(STORE))rq.result.createObjectStore(STORE);};rq.onsuccess=()=>{if(blocked)rq.result.close();else res(rq.result);};rq.onerror=()=>rej(rq.error??Error('保存を開けません'));rq.onblocked=()=>{blocked=true;rej(Error('別のタブが旧世代を使用中です'));};});
}
function idbTx(db,initial,mutate=null,{recovery=false,restoreCorrupt=false}={}){
 return new Promise((resolve,reject)=>{
 const tx=db.transaction(STORE,mutate?'readwrite':'readonly'),store=tx.objectStore(STORE);
 const a=store.get('current'),p=store.get('previous');let result,err;
 a.onsuccess=p.onsuccess=()=>{
  if(a.readyState!=='done'||p.readyState!=='done')return;
  try {
   let r;try{r=recover(a.result,p.result,initial);}catch(e){
     if(!restoreCorrupt||!mutate)throw e;
     if(a.result!==undefined)store.put(a.result,'corrupt-current');
     if(p.result!==undefined)store.put(p.result,'corrupt-previous');
     r={state:initial,record:undefined,recovered:true,restoredCorrupt:true};
   }let s=r.state;
   if(mutate){const n=validateSave(mutate(s));n.revision=s.revision+1;const record=pack(n);
    if(recovery&&r.record)store.put(r.record,'before-import');
    if(r.record)store.put(r.record,'previous');else if(r.restoredCorrupt)store.put(record,'previous');
    store.put(record,'current');s=n;
   }
   result={state:s,recovered:r.recovered};
  }catch(e){err=e;try{tx.abort()}catch{}}
 };
 tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(err??tx.error??Error('保存処理に失敗しました'));tx.onerror=()=>{}; // abort owns the error
 });
}
function parseRecord(raw){if(raw===null)return undefined;try{return JSON.parse(raw);}catch{return null;}}
function localTx(storage,locks,initial,mutate=null,{recovery=false,restoreCorrupt=false}={}){
 return locks.request(LOCK,async()=>{
  const pointer=storage.getItem(PREFIX+'pointer')==='b'?'b':'a',other=pointer==='a'?'b':'a';
  const a=parseRecord(storage.getItem(PREFIX+pointer)),p=parseRecord(storage.getItem(PREFIX+other));
  let r;try{r=recover(a,p,initial);}catch(e){
   if(!restoreCorrupt||!mutate)throw e;
   const rawA=storage.getItem(PREFIX+'a'),rawB=storage.getItem(PREFIX+'b');
   if(rawA!==null)storage.setItem(PREFIX+'corrupt-a',rawA);if(rawB!==null)storage.setItem(PREFIX+'corrupt-b',rawB);
   r={state:initial,record:undefined,recovered:true};
  }let s=r.state;
  if(mutate){
    const n=validateSave(mutate(s));n.revision=s.revision+1;const record=pack(n);
    // If pointer was corrupt, the recovered valid generation is 'other'; write corrupt slot first.
    const dest=r.recovered?pointer:other;
    if(recovery&&r.record)storage.setItem(PREFIX+'before-import',JSON.stringify(r.record));
    storage.setItem(PREFIX+dest,JSON.stringify(record));
    if(unpack(parseRecord(storage.getItem(PREFIX+dest))).revision!==n.revision)throw Error('保存の読み戻しに失敗しました');
    storage.setItem(PREFIX+'pointer',dest);s=n;
  }
  return {state:s,recovered:r.recovered};
 });
}
export async function createRepository({idb=globalThis.indexedDB,storage,locks=globalThis.navigator?.locks}={}){
 let working=newSave(),mode='memory',db=null,warning='',corrupted=false;
 try{if(idb){db=await openIdb(idb);mode='indexeddb';}}catch{}
 if(!db){try{storage??=globalThis.localStorage;if(storage&&locks){storage.getItem(PREFIX+'pointer');mode='localstorage';}}catch{}}
 if(mode==='memory')warning='この端末には保存できません。バックアップを保管してください。';
 const durableMode=mode;
 const transaction=(mutate,options,selected=mode)=>{
  if(selected==='indexeddb')return idbTx(db,working,mutate,options);
  if(selected==='localstorage')return localTx(storage,locks,working,mutate,options);
  const state=mutate?validateSave(mutate(working)):working;if(mutate)state.revision=working.revision+1;
  return Promise.resolve({state,recovered:false});
 };
 let queue=Promise.resolve();
 const task=fn=>{const p=queue.then(fn);queue=p.catch(()=>{});return p;};
 const read=()=>task(async()=>{
  try{const r=await transaction(null);working=r.state;if(r.recovered)warning='直前の正常な保存を読み込みました。';}
  catch(e){warning=e.message+' 現在の保存には書き込みません。';corrupted=e.message.includes('両世代');mode='memory';}
  return structuredClone(working);
 });
 const update=(fn,options={})=>task(async()=>{
  // Do not rerun a side-effectful mutation. All callers supply pure mutation functions.
  let attempted=null,mutationError=null;
  const op=s=>{try{attempted=validateSave(fn(s));return attempted;}catch(e){mutationError=e;throw e;}};
  try{
   const restore=Boolean(corrupted&&options.recovery&&durableMode!=='memory');
   const r=await transaction(op,restore?{...options,restoreCorrupt:true}:options,restore?durableMode:mode);working=r.state;
   if(restore){mode=durableMode;corrupted=false;warning='破損した保存を退避し、確認済みバックアップから復旧しました。';}
   if(r.recovered&&!restore&&mode!=='memory')warning='直前の正常な保存から復元しました。';
   return structuredClone(working);
  } catch(e){
   if(mutationError)throw mutationError;
   // On a failed persistent write, retain the computed legal progress in memory,
   // never overwrite the durable generation or report a successful write.
   warning='記録を端末に保存できませんでした。バックアップを作成してください。';mode='memory';
   const oldRev=working.revision;working=attempted??validateSave(fn(working));working.revision=oldRev+1;return structuredClone(working);
  }
 });
 const initial=await read();
 // On a brand-new store persist an ID. Do not repair corrupt stores automatically.
 if(initial.revision===0&&mode!=='memory')await update(s=>s);
 return Object.freeze({read,update,get status(){return {mode,warning,durable:mode!=='memory',corrupted};},close(){db?.close();}});
}
