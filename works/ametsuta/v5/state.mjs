import {SLOTS,DEFAULTS,ITEMS,INITIAL,canEquip,unlockFor} from './catalog.mjs';
export const SCHEMA=1,MAX_RECENT=24,MAX_FAV=12,MAX_HEIGHT=1e7;
const ID=/^[a-zA-Z0-9_-]{1,90}$/;
const own=(o,k)=>Object.hasOwn(o,k);
const obj=(o)=>Boolean(o&&typeof o==='object'&&!Array.isArray(o)&&Object.getPrototypeOf(o)===Object.prototype);
const fail=(what)=>{throw Error('保存データが不正です：'+what);};
const num=(x,lo,hi,int=false,label='数値')=>typeof x==='number'&&Number.isFinite(x)&&x>=lo&&x<=hi&&(!int||Number.isInteger(x))?x:fail(label);
const id=(x,label='ID')=>typeof x==='string'&&ID.test(x)?x:fail(label);
const strList=(x,max,label)=>Array.isArray(x)&&x.length<=max&&new Set(x).size===x.length?x.map(v=>id(v,label)).sort():fail(label);
const height=x=>num(x,0,MAX_HEIGHT,false,'高さ');
const count=x=>num(x,0,1e8,true,'回数');
const counterKeys=['chain','perfects','birds','total','runs'];
const defaultStats=()=>({chain:0,perfects:0,birds:0,total:0,runs:0});
const equips=e=>{
 if(!obj(e))fail('装備');
 const out={};for(const [slot] of SLOTS){const v=id(e[slot],slot);if(own(ITEMS,v)&&ITEMS[v].slot!==slot)fail('装備枠');out[slot]=v;}
 if(Object.keys(e).length!==SLOTS.length)fail('装備枠');
 return out;
};
export function photoScene(h){return h>=1000?'miya':h>=700?'hare':h>=450?'unkai':h>=250?'kiri':h>=100?'torii':'ame';}
const photo=p=>{
 if(!obj(p)||!['a02-v1','v5-a1'].includes(p.artVersion))fail('写真形式');
 const h=height(p.height),scene=id(p.scene);
 if(!['ame','torii','kiri','unkai','hare','miya'].includes(scene))fail('景色');
 if(!['rain','mist','sun','stars'].includes(p.weather)||!['smile','joy','quiet','wind'].includes(p.pose))fail('写真表情');
 return {id:id(p.id,'写真ID'),runId:id(p.runId,'写真ラン'),height:h,seed:num(p.seed,0,4294967295,true),scene,weather:p.weather,pose:p.pose,artVersion:p.artVersion,equipped:equips(p.equipped)};
};
const photoList=(a,max)=>{if(!Array.isArray(a)||a.length>max)fail('写真枚数');let list=a.map(photo);if(new Set(list.map(x=>x.id)).size!==list.length)fail('写真重複');return list;};
const receipt=r=>{
 if(!obj(r)||typeof r.finished!=='boolean')fail('ラン履歴');
 return {id:id(r.id,'ランID'),seq:num(r.seq??0,0,1e9,true,'ラン世代'),locked:r.locked===true,expiresAt:num(r.expiresAt??0,0,8640000000000000,true,'ラン期限'),index:count(r.index),height:height(r.height),perfects:count(r.perfects),birds:count(r.birds),finished:r.finished};
};
export function newSave(saveId=globalThis.crypto.randomUUID()){
 return {schemaVersion:SCHEMA,saveId:id(saveId),revision:0,bestHeight:0,stats:defaultStats(),unlocked:[...INITIAL].sort(),equipped:{...DEFAULTS},album:{recent:[],favorites:[]},settings:{muted:false,introSeen:false},runSerial:0,receipts:[],migration:false,imports:[]};
}
export function validateSave(s){
 if(!obj(s)||s.schemaVersion!==SCHEMA)fail('保存形式');
 if(!obj(s.stats)||!obj(s.album)||!obj(s.settings)||typeof s.settings.muted!=='boolean'||(s.settings.introSeen!==undefined&&typeof s.settings.introSeen!=='boolean')||typeof s.migration!=='boolean')fail('構造');
 const stats={};for(const k of counterKeys)stats[k]=k==='total'?num(s.stats[k],0,1e12,false):count(s.stats[k]);
 const unlocked=strList(s.unlocked,512,'収集');
 if(INITIAL.some(v=>!unlocked.includes(v)))fail('初期装備');
 const equipped=equips(s.equipped);
 for(const v of Object.values(equipped))if(!unlocked.includes(v))fail('未獲得装備');
 if(!Array.isArray(s.receipts)||s.receipts.length>64)fail('ラン履歴');
 const receipts=s.receipts.map(receipt),runSerial=num(s.runSerial??0,0,1e9,true,'ラン世代');if(new Set(receipts.map(x=>x.id)).size!==receipts.length||receipts.some(r=>r.seq>runSerial)||new Set(receipts.filter(r=>r.seq>0).map(r=>r.seq)).size!==receipts.filter(r=>r.seq>0).length)fail('ラン重複');
 const recent=photoList(s.album.recent,MAX_RECENT),favorites=photoList(s.album.favorites,MAX_FAV);
 // A favorite and its recent copy must be identical.
 for(const p of favorites){const r=recent.find(q=>q.id===p.id);if(r&&JSON.stringify(r)!==JSON.stringify(p))fail('写真同一性');}
 return {schemaVersion:SCHEMA,saveId:id(s.saveId),revision:num(s.revision,0,1e9,true),bestHeight:height(s.bestHeight),stats,unlocked,equipped,album:{recent,favorites},settings:{muted:s.settings.muted,introSeen:s.settings.introSeen??false},runSerial,receipts,migration:s.migration,imports:strList(s.imports,64,'取込履歴')};
}
export const RUN_LEASE_MS=15*60*1000;
export function registerRun(state,{id:rid,now,retired=[],hasLocks=false,leaseHeld=hasLocks}){
 const s=validateSave(state),runId=id(rid,'ランID'),stamp=num(now,0,8640000000000000-RUN_LEASE_MS,true,'ラン時刻');
 if(!Array.isArray(retired)||retired.length>64||typeof hasLocks!=='boolean'||typeof leaseHeld!=='boolean')fail('ラン退役');
 const old=s.receipts.find(r=>r.id===runId);if(old&&!old.finished&&old.seq>0)throw Error('ランIDは既に登録されています');
 // Only finished, legacy, or observed-and-proven-unowned runs are retired.
 // A concurrent new registration cannot be in the observed (id,seq) pairs.
 const gone=new Set(retired.map(r=>id(r.id)+':'+num(r.seq,1,1e9,true)));
 s.receipts=s.receipts.filter(r=>!r.finished&&r.seq!==0&&!(hasLocks&&r.locked?gone.has(r.id+':'+r.seq):r.expiresAt<=stamp));
 if(s.receipts.length>=64)throw Error('同時に遊んでいる画面が多すぎます。別のゲーム画面を閉じて再試行してください。');
 if(s.runSerial>=1e9)throw Error('記録の世代上限です。バックアップを保管してください。');
 const seq=++s.runSerial;s.receipts.push({id:runId,seq,locked:leaseHeld,expiresAt:stamp+RUN_LEASE_MS,index:0,height:0,perfects:0,birds:0,finished:false});return validateSave(s);
}
export function renewRun(state,{id:rid,seq,now}){
 const s=validateSave(state),r=s.receipts.find(r=>r.id===rid&&r.seq===seq&&!r.finished);
 if(!r)return s;const at=num(now,0,8640000000000000-RUN_LEASE_MS,true,'ラン時刻');r.expiresAt=Math.max(r.expiresAt,at+RUN_LEASE_MS);return s;
}
function progress(state,e,done){
 const s=validateSave(state),runId=id(e.runId),h=height(e.height),index=done?undefined:count(e.index);
 const p=count(e.perfects),b=count(e.birds),chain=count(e.maxChain);
 const old=s.receipts.find(x=>x.id===runId);
 // An absent, retired, old-generation or duplicate receipt never creates a new run.
 if(!old||old.seq===0||e.runSeq!==old.seq||old.finished||!done&&index<=old.index)return s;
 if(h<old.height||p<old.perfects||b<old.birds)fail('ラン巻戻り');
 const prevBest=s.bestHeight;s.bestHeight=Math.max(h,s.bestHeight);s.stats.chain=Math.max(s.stats.chain,chain);s.stats.perfects+=p-old.perfects;s.stats.birds+=b-old.birds;
 const at=num(e.now??0,0,8640000000000000-RUN_LEASE_MS,true,'ラン時刻');const r={...old,expiresAt:Math.max(old.expiresAt,at+RUN_LEASE_MS),index:done?old.index:index,height:h,perfects:p,birds:b,finished:done};
 if(done){s.stats.total+=h;s.stats.runs++;}
 s.receipts=[...s.receipts.filter(x=>x.id!==runId),r];
 if(!done&&(h>prevBest||!s.album.recent.some(p=>p.runId===runId)||s.album.recent.some(p=>p.runId===runId&&p.scene!==photoScene(h)))){
  const scene=photoScene(h),snap={id:`p-${runId}-${index}`,runId,height:h,seed:num(e.seed,0,4294967295,true),scene,weather:scene==='miya'?'stars':scene==='hare'||scene==='unkai'?'sun':scene==='kiri'?'mist':'rain',pose:scene==='kiri'?'wind':scene==='miya'?'quiet':'joy',artVersion:'v5-a1',equipped:equips(e.equipped??s.equipped)};
  photo(snap);
  s.album.recent=[...s.album.recent.filter(x=>x.runId!==runId),snap].slice(-MAX_RECENT);
 }
 s.unlocked=unlockFor(s);
 return validateSave(s);
}
export function applyLanding(s,e){return progress(s,e,false);}
export function finishRun(s,e){return progress(s,e,true);}
export function equip(save,slots){
 const s=validateSave(save),e=equips(slots);
 if(!canEquip(s,e))throw Error('未獲得の装備は決定できません');
 s.equipped=e;return validateSave(s);
}
export function toggleFavorite(save,pid){
 const s=validateSave(save);id(pid);
 if(s.album.favorites.some(x=>x.id===pid)){s.album.favorites=s.album.favorites.filter(x=>x.id!==pid);return s;}
 const p=s.album.recent.find(x=>x.id===pid);
 if(!p)throw Error('写真が見つかりません');
 if(s.album.favorites.length>=MAX_FAV)throw Error('お気に入りが12枚あります。選択を外してから保存してください。');
 s.album.favorites.push(structuredClone(p));return s;
}
export function refreshUnlocks(save){const s=validateSave(save);s.unlocked=unlockFor(s);return s;}
export function previewV4(raw,pbRaw){
 if((raw===null||raw===undefined)&&(pbRaw===null||pbRaw===undefined))return null;
 let v={};try{if(raw!==null&&raw!==undefined)v=JSON.parse(raw);}catch{fail('四代保存');}
 if(!obj(v))fail('四代形式');
 const n=(k,max=1e8)=>v[k]===undefined?0:num(v[k],0,max,k!=='best'&&k!=='total','四代'+k);
 const pb=pbRaw===null||pbRaw===undefined?0:Number(pbRaw);if(!Number.isFinite(pb)||pb<0||pb>MAX_HEIGHT)fail('四代最高記録');
 const best=Math.max(pb,n('best',MAX_HEIGHT/10)*10),stats={chain:n('chain'),perfects:n('perfects'),birds:n('birds'),total:n('total',1e11)*10,runs:n('runs')};
 if(v.got!==undefined&&(!Array.isArray(v.got)||v.got.length>12||v.got.some(x=>typeof x!=='string'||!own(ITEMS,'hood-'+x))))fail('四代頭巾');
 const unlocked=(v.got??[]).map(x=>'hood-'+x),hood=unlocked.includes('hood-'+v.hood)?'hood-'+v.hood:'hood-none';
 return {height:best,stats,unlocked,hood};
}
export function applyV4(save,m){
 const s=validateSave(save);if(!m||s.migration)return s;s.bestHeight=Math.max(s.bestHeight,height(m.height));
 for(const k of counterKeys)s.stats[k]=Math.max(s.stats[k],m.stats[k]);
 s.unlocked=[...new Set([...s.unlocked,...m.unlocked])].sort();
 if(s.equipped.hood==='hood-none'&&s.unlocked.includes(m.hood))s.equipped.hood=m.hood;
 s.migration=true;s.unlocked=unlockFor(s);return validateSave(s);
}
function combinePhotos(a,b,max,preference){
 const map=new Map();
 for(const p of [...a,...b]){const exists=map.get(p.id);if(exists&&JSON.stringify(exists)!==JSON.stringify(p))fail('写真ID競合');map.set(p.id,p);}
 if(map.size<=max)return [...map.values()];
 if(!preference)throw Error('写真枠が不足しています。残す端末を選んでください。');
 const [preferred,other]=preference==='incoming'?[b,a]:[a,b];const out=[...preferred];
 for(const p of other)if(out.length<max&&!out.some(q=>q.id===p.id))out.push(p);
 return out;
}
export function mergeSaves(local,incoming,{photoPreference=null,preferEquip=false,transferId=null}={}){
 if(![null,'local','incoming'].includes(photoPreference)||typeof preferEquip!=='boolean')fail('取込選択');
 const s=validateSave(local),r=validateSave(incoming);
 if(transferId&&s.imports.includes(id(transferId)))return s;
 s.bestHeight=Math.max(s.bestHeight,r.bestHeight);
 for(const k of counterKeys)s.stats[k]=Math.max(s.stats[k],r.stats[k]);
 s.unlocked=[...new Set([...s.unlocked,...r.unlocked])].sort();
 s.album.recent=combinePhotos(s.album.recent,r.album.recent,MAX_RECENT,photoPreference);
 s.album.favorites=combinePhotos(s.album.favorites,r.album.favorites,MAX_FAV,photoPreference);
 if(preferEquip)s.equipped={...r.equipped};
 s.migration||=r.migration;if(transferId)s.imports=[...new Set([...s.imports,transferId])].slice(-64).sort();
 s.unlocked=unlockFor(s);return validateSave(s);
}
export function canonicalJson(value){
 if(value===null||typeof value!=='object')return JSON.stringify(value);
 if(Array.isArray(value))return '['+value.map(canonicalJson).join(',')+']';
 return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonicalJson(value[k])).join(',')+'}';
}
export function checksum(text){let x=0x811c9dc5;for(const b of new TextEncoder().encode(text)){x^=b;x=Math.imul(x,0x01000193);}return (x>>>0).toString(16).padStart(8,'0');}
