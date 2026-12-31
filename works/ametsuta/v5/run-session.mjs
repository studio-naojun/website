// A game run must be registered once before progress can be accepted.
// Web Locks live only as long as the page/session, including crash/forced exit.
// The observed-before-query snapshot prevents retiring a just-registered concurrent run.
import {registerRun} from './state.mjs';
const PREFIX='ametsuta-v5-active-run-';
async function hold(locks,id){
 if(!locks?.request||!locks?.query)return {release:()=>{},held:false};
 let free,acquired=false,duplicate=false;
 const done=new Promise(r=>{free=r});
 const ready=new Promise((resolve,reject)=>{
  locks.request(PREFIX+id,{ifAvailable:true,mode:'exclusive'},async lock=>{
   if(!lock){duplicate=true;reject(Error('ランが既に開いています'));return;}
   acquired=true;resolve();await done;
  }).catch(reject);
 });
 try{await ready;}catch(e){free();if(duplicate)throw e;return {release:()=>{},held:false};}return {release:()=>{if(acquired){acquired=false;free();}},held:true};
}
export async function claimRun(repo,id,{locks=globalThis.navigator?.locks,now=Date.now}={}){
 const lease=await hold(locks,id);
 try{
  const observed=await repo.read();let hasLocks=false,retired=[];
  if(lease.held){
   try{const list=await locks.query(),active=new Set(list.held.map(l=>l.name));hasLocks=true;retired=observed.receipts.filter(r=>r.seq>0&&r.locked&&!r.finished&&!active.has(PREFIX+r.id)).map(r=>({id:r.id,seq:r.seq}));}catch{}
  }
  const st=await repo.update(s=>registerRun(s,{id,now:now(),retired,hasLocks,leaseHeld:hasLocks}));
  const record=st.receipts.find(r=>r.id===id&&!r.finished&&r.seq>0);if(!record)throw Error('新しいランを登録できませんでした');
  return {seq:record.seq,state:st,release:lease.release,fallback:!hasLocks};
 }catch(e){lease.release();throw e;}
}
