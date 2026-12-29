import {createPlan,parseSaved,eligible} from './planner-growth4.mjs?v=8';
export const SHARE_LIMIT=4096;
export function slotSequence(year){
 return [{key:'jan',day:'jan',slot:'AM'},...Array.from({length:5},(_,i)=>['AM','PM'].map(slot=>({key:year+'-02-0'+(i+1)+'-'+slot,day:year+'-02-0'+(i+1),slot}))).flat()];
}
export function nextSlot(year,day,slot){const a=slotSequence(year),i=a.findIndex(x=>x.day===day&&(day==='jan'||x.slot===slot));return i>=0?a[i+1]??null:null}
const ids=(c,year)=>new Map(c.rounds.filter(r=>r.year===year&&r.status==='official').map(r=>[r.id,r]));
const keyOK=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(s);
const b64=s=>btoa(s).replace(/=+$/,'').replace(/\+/g,'-').replace(/\//g,'_');
const un64=s=>atob(s.replace(/-/g,'+').replace(/_/g,'/'));
export function makeShare(p,c){
 const map=ids(c,p.year),selected=p.selected.filter(id=>map.has(id)),schoolIds=new Set(selected.map(id=>map.get(id).schoolId));
 if(!selected.length)throw new Error('共有できる公式試験を選んでください。手入力の試験は共有されません。');
 const ranks=[...new Set(p.ranks.filter(id=>schoolIds.has(id))),...[]];
 for(const s of schoolIds)if(!ranks.includes(s))ranks.push(s);
 const fragment='#plan=v1.'+b64(JSON.stringify({year:p.year,selected,ranks}));
 if(fragment.length>SHARE_LIMIT)throw new Error('共有URLが長すぎます。試験を減らしてから作成してください。');
 decodeShare(fragment,c);return{fragment,omitted:p.selected.length-selected.length};
}
export function decodeShare(fragment,c){
 const bad=()=>{throw new Error('共有URLが無効です。年度・試験ID・形式を確認してください。')};
 if(typeof fragment!=='string'||fragment.length>SHARE_LIMIT||!/^#plan=v1\.[A-Za-z0-9_-]+$/.test(fragment))return bad();
 let x;try{const raw=un64(fragment.slice(9));if(b64(raw)!==fragment.slice(9))return bad();x=JSON.parse(raw)}catch{return bad()}
 if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).sort().join(',')!=='ranks,selected,year'||![2027,2028].includes(x.year)||!Array.isArray(x.selected)||!Array.isArray(x.ranks)||!x.selected.length||x.selected.length>64||x.ranks.length>64)return bad();
 const map=ids(c,x.year);
 if(x.selected.some(id=>!keyOK(id)||!map.has(id))||new Set(x.selected).size!==x.selected.length||x.ranks.some(id=>!keyOK(id))||new Set(x.ranks).size!==x.ranks.length)return bad();
 const schools=new Set(x.selected.map(id=>map.get(id).schoolId));
 if(x.ranks.length!==schools.size||x.ranks.some(s=>!schools.has(s)))return bad();
 return{year:x.year,selected:[...x.selected],ranks:[...x.ranks]};
}
export function materializeShare(x,c){
 // Only exact admitted identifiers. Gate and application states must be
 // verified by the receiving person, not encoded by the sender.
 const checked=decodeShare('#plan=v1.'+b64(JSON.stringify(x)),c);
 return parseSaved(JSON.stringify({...createPlan(checked.year),...checked,step:1}),c);
}
const providers=['yotsuya','nichinoken','sapix'],genders=['girls','boys'];
function contextOK(m){return !!m&&[2027,2028].includes(m.year)&&providers.includes(m.provider)&&genders.includes(m.gender)&&typeof m.edition==='string'&&m.edition.trim().length>0&&m.edition.length<=80;}
export function parseReferenceInput(text,meta,c){
 if(!contextOK(meta))throw new Error('同じ年度・模試・男女区分・資料の回を指定してください。');
 if(typeof text!=='string'||text.length>150000)throw new Error('参考値の入力が大きすぎます。');
 let lines=text.trim().split(/\r?\n/).filter(x=>x.trim());
 if(/^round_id,score$/i.test(lines[0]?.trim()))lines.shift();
 if(!lines.length||lines.length>2000)throw new Error('試験ID,数値 の形式で入力してください。');
 const map=ids(c,meta.year),scores=Object.create(null);
 for(const line of lines){const [id,s,...rest]=line.split(',').map(x=>x.trim());const r=map.get(id);
  if(rest.length||!keyOK(id)||!r||!eligible(r,{year:meta.year,gender:meta.gender},c)||!/^\d{1,3}(?:\.\d{1,2})?$/.test(s??'')||Number(s)>100||Object.hasOwn(scores,id))throw new Error('該当年度・男女・試験ID・数値（0〜100）を確認してください。重複や不明なIDは登録できません。');
  scores[id]=Number(s);
 }
 return{year:meta.year,provider:meta.provider,gender:meta.gender,edition:meta.edition.trim(),scores};
}
export function restoreReference(raw,c){
 try{const o=JSON.parse(raw);if(!contextOK(o)||!o.scores||typeof o.scores!=='object'||Array.isArray(o.scores))return null;return parseReferenceInput(Object.entries(o.scores).map(([id,n])=>id+','+n).join('\n'),o,c)}catch{return null}
}
export function referenceFor(r,p,ref){
 if(!ref||!contextOK(ref)||p.year!==ref.year||p.provider!==ref.provider||p.gender!==ref.gender||r.year!==ref.year||r.status!=='official')return null;
 const n=Object.hasOwn(ref.scores,r.id)?ref.scores[r.id]:null;return typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=100?n:null;
}
function readingFor(r,readings){const x=readings[r.schoolId];return x&&typeof x.kana==='string'&&/^[ぁ-ゖー・ 　]+$/.test(x.kana)&&typeof x.source==='string'&&x.source.startsWith('https://')?x.kana:null}
export function rankCandidates(rows,p,c,ref,readings={}){
 const names=new Map(c.schools.map(s=>[s.id,s.name])),collator=new Intl.Collator('ja',{sensitivity:'variant',numeric:true});
 const name=r=>names.get(r.schoolId)??r.schoolName??r.schoolId;
 return [...rows].sort((a,b)=>{
  const date=a.examDate.localeCompare(b.examDate);if(date)return date;
  const slot=Number(a.slot==='unknown')-Number(b.slot==='unknown');if(slot)return slot;
  if(a.slot!==b.slot)return a.slot.localeCompare(b.slot);
  const x=referenceFor(a,p,ref),y=referenceFor(b,p,ref);
  if(x!==null&&y!==null&&x!==y)return y-x;if((x===null)!==(y===null))return x===null?1:-1;
  const ra=readingFor(a,readings),rb=readingFor(b,readings);if((ra===null)!==(rb===null))return ra===null?1:-1;
  return (ra&&rb?collator.compare(ra,rb):0)||collator.compare(name(a),name(b))||collator.compare(a.name,b.name)||a.id.localeCompare(b.id);
 });
}
