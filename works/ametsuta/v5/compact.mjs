/** Transfer v2. Dictionary order is immutable; new IDs must only append in a new table.
 * Unknown syntactically valid IDs remain strings. A transfer is not proof of entitlement.
 */
import {CATALOG,SLOTS} from './catalog-archive-a02.mjs';
import {validateSave} from './state.mjs';
const DICT=Object.freeze(CATALOG.map(x=>x.id)),LOOK=new Map(DICT.map((id,i)=>[id,i]));
const slotNames=SLOTS.map(x=>x[0]);
const SCENES=['ame','torii','kiri','unkai','hare','miya'],WEATHERS=['rain','mist','sun','stars'],POSES=['smile','joy','quiet','wind'],ARTS=['a02-v1','v5-a1'];
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const fail=()=>{throw Error('圧縮形式が不正です')};
const arr=(a,n,max=n)=>Array.isArray(a)&&a.length>=n&&a.length<=max?a:fail();
const at=(a,i)=>Number.isInteger(i)&&i>=0&&i<a.length?a[i]:fail();
function encodeUuid(id){
 if(!UUID.test(id))return id;
 const u=Uint8Array.from(id.replaceAll('-','').match(/../g),x=>parseInt(x,16));
 return '~'+btoa(String.fromCharCode(...u)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
function decodeUuid(s){
 if(typeof s!=='string')fail();
 if(!s.startsWith('~'))return s;
 if(!/^~[a-zA-Z0-9_-]{22}$/.test(s))fail();
 const x=atob(s.slice(1).replaceAll('-','+').replaceAll('_','/')+'==');
 if(x.length!==16)fail();
 const h=Array.from(x,c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join('');
 const u=h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
 if(encodeUuid(u)!==s)fail();return u;
}
const code=id=>LOOK.has(id)?LOOK.get(id):id;
const uncode=i=>typeof i==='string'?i:at(DICT,i);
export function compactSave(save){
 const s=validateSave(save),eqs=[],all=[],pictures=new Map(),equipment=new Map();
 const eq=e=>{const a=slotNames.map(k=>code(e[k])),j=JSON.stringify(a);if(!equipment.has(j)){equipment.set(j,eqs.length);eqs.push(a);}return equipment.get(j)};
 const mainEq=eq(s.equipped);
 const pic=p=>{
  if(pictures.has(p.id))return pictures.get(p.id);
  const prefix='p-'+p.runId+'-',suffix=p.id.startsWith(prefix)?p.id.slice(prefix.length):null;
  const key=suffix!==null&&/^\d{1,8}$/.test(suffix)&&String(Number(suffix))===suffix?Number(suffix):p.id;
  const packed=[encodeUuid(p.runId),key,p.height,p.seed,SCENES.indexOf(p.scene),WEATHERS.indexOf(p.weather),POSES.indexOf(p.pose),ARTS.indexOf(p.artVersion),eq(p.equipped)];
  pictures.set(p.id,all.length);all.push(packed);return all.length-1;
 };
 const recent=s.album.recent.map(pic),fav=s.album.favorites.map(pic);
 return [encodeUuid(s.saveId),s.revision,s.bestHeight,[s.stats.chain,s.stats.perfects,s.stats.birds,s.stats.total,s.stats.runs],s.unlocked.map(code),mainEq,eqs,all,recent,fav,s.settings.muted?1:0,s.migration?1:0,s.settings.introSeen?1:0];
}
export function expandSave(p){
 arr(p,12,13);const [sid,revision,bestHeight,stats,unlocked,mainEq,eqs,packed,recent,fav,muted,migration,intro=0]=p;
 arr(stats,5);arr(unlocked,0,512);arr(eqs,1,37);arr(packed,0,36);arr(recent,0,24);arr(fav,0,12);
 if(![0,1].includes(muted)||![0,1].includes(migration)||![0,1].includes(intro))fail();
 const eqsExpanded=eqs.map(e=>{arr(e,slotNames.length);return Object.fromEntries(slotNames.map((k,i)=>[k,uncode(e[i])]));});
 const pics=packed.map(q=>{arr(q,9);const [rid,key,height,seed,scene,weather,pose,art,equip]=q,runId=decodeUuid(rid);
  const id=typeof key==='number'&&Number.isInteger(key)&&key>=0&&key<=99999999?'p-'+runId+'-'+key:key;
  return {id,runId,height,seed,scene:at(SCENES,scene),weather:at(WEATHERS,weather),pose:at(POSES,pose),artVersion:at(ARTS,art),equipped:at(eqsExpanded,equip)};
 });
 return validateSave({schemaVersion:1,saveId:decodeUuid(sid),revision,bestHeight,stats:{chain:stats[0],perfects:stats[1],birds:stats[2],total:stats[3],runs:stats[4]},unlocked:unlocked.map(uncode),equipped:at(eqsExpanded,mainEq),album:{recent:recent.map(i=>at(pics,i)),favorites:fav.map(i=>at(pics,i))},settings:{muted:!!muted,introSeen:!!intro},receipts:[],imports:[],migration:!!migration});
}
