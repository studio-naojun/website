import {validateSave,canonicalJson,checksum} from './state.mjs';
import {compactSave,expandSave} from './compact.mjs';
export const URL_LIMIT=1800,MAX_EXPANDED=65536,MAX_BACKUP=131072;
const DAY=86400000;
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
const toB64=b=>btoa(String.fromCharCode(...b)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const fromB64=s=>{
 if(!/^[a-zA-Z0-9_-]+$/.test(s)||s.length%4===1)throw Error('URL形式が不正です');
 const bytes=Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')+'='.repeat((4-s.length%4)%4)),x=>x.charCodeAt(0));
 if(toB64(bytes)!==s)throw Error('URL形式が不正です');return bytes;
};
const exported=s=>{const v=validateSave(s);v.receipts=[];v.runSerial=0;v.imports=[];return v;};
function wrap(s,issued,kind){
 const save=exported(s),payload=canonicalJson({v:1,kind,issued,save});return canonicalJson({payload,check:checksum(payload)});
}
function unwrap(text,kind,now=Date.now()){
 try{
 const outer=JSON.parse(text);if(typeof outer.payload!=='string'||outer.check!==checksum(outer.payload))throw Error();
 const p=JSON.parse(outer.payload);if(p.v!==1||p.kind!==kind||!Number.isInteger(p.issued)||p.issued<0||p.issued>now+5*60*1000)throw Error();
 if(kind==='transfer'&&now-p.issued>7*DAY)throw Error('期限切れです');
 const s=validateSave(p.save);return {save:s,transferId:'t-'+outer.check,issued:p.issued};
 }catch(e){if(e.message==='期限切れです')throw e;throw Error('引継ぎデータが破損しているか未対応です');}
}
async function transform(bytes,stream,limit){
 const reader=new Blob([bytes]).stream().pipeThrough(stream).getReader(),chunks=[];let total=0;
 try {while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>limit){await reader.cancel();throw Error('データ容量を超過しました');}chunks.push(value);}}
 finally{reader.releaseLock();}
 const all=new Uint8Array(total);let pos=0;for(const c of chunks){all.set(c,pos);pos+=c.length;}return all;
}
async function transferFingerprint(text){
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(text)));return 't-'+Array.from(bytes.slice(0,16),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function encodeTransfer(s,now=Date.now()){
 const payload=[2,Math.floor(now),compactSave(exported(s))];
 const raw=enc.encode(JSON.stringify([payload,checksum(canonicalJson(payload))]));
 if(raw.length>MAX_EXPANDED)throw Error('完全バックアップを保存してください');
 const zipped=await transform(raw,new CompressionStream('deflate-raw'),MAX_EXPANDED);
 return '2.'+toB64(zipped);
}
export async function decodeTransfer(t,now=Date.now()){
 if(typeof t!=='string'||t.length>URL_LIMIT||!/^([12])\./.test(t))throw Error('引継ぎURL形式が不正です');
 try{
  const text=dec.decode(await transform(fromB64(t.slice(2)),new DecompressionStream('deflate-raw'),MAX_EXPANDED));
  if(t.startsWith('1.'))return unwrap(text,'transfer',now);
  const wrap=JSON.parse(text);if(!Array.isArray(wrap)||wrap.length!==2)throw Error();
  const [payload,check]=wrap;if(!Array.isArray(payload)||payload.length!==3||payload[0]!==2||check!==checksum(canonicalJson(payload)))throw Error();
  const issued=payload[1];if(!Number.isInteger(issued)||issued<0||issued>now+5*60*1000)throw Error();
  if(now-issued>7*DAY)throw Error('期限切れです');
  return {save:expandSave(payload[2]),transferId:await transferFingerprint(canonicalJson(payload)),issued};
 }catch(e){if(e.message==='期限切れです')throw e;throw Error('引継ぎデータを検証できません');}
}
export function makeTransferUrl(base,t){
 const url=new URL(base);url.hash='';url.search='';if(!['http:','https:'].includes(url.protocol))throw Error('URL形式が不正です');
 url.hash='transfer='+t;if(url.href.length>URL_LIMIT)throw Error('URLに収まりません。完全バックアップを保存してください。');return url.href;
}
export async function encodeBackup(s,now=Date.now()){const text=wrap(s,Math.floor(now),'backup');if(enc.encode(text).length>MAX_BACKUP)throw Error('保存容量を超過しました');return text;}
export async function decodeBackup(text,now=Date.now()){if(typeof text!=='string'||enc.encode(text).length>MAX_BACKUP)throw Error('バックアップ容量が不正です');return unwrap(text,'backup',now);}
