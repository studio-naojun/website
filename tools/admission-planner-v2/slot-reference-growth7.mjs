// A fixed, date-specific display-order projection, not a table of numeric scores.
export const DATA_FORMAT='admission-slot-order-v3',INDEX_FORMAT='admission-slot-index-v2';
export const CATALOG_SHA='5ab5b41dcb9149123391b443245fdb71f172e10e8e268a14d2e915694364727a';
export const PROVIDER_INFO=Object.freeze({
 yotsuya:Object.freeze({name:'四谷大塚',edition:'2026/7/5 合不合判定テスト Aライン80%',year:2027}),
 nichinoken:Object.freeze({name:'日能研',edition:'2026/7/9 予想R4',year:2027})
});
const validKey=/^(yotsuya|nichinoken)-(girls|boys)-2027-(01-(0[1-9]|[12][0-9]|3[01])|02-0[1-5])-(AM|PM|unknown)$/;
const fields=(x,keys)=>x&&typeof x==='object'&&Object.keys(x).sort().join(',')===keys;
const strings=a=>Array.isArray(a)&&a.every(x=>typeof x==='string')&&new Set(a).size===a.length;
export function scopeKey(s){
 if(s?.year!==2027||!Object.hasOwn(PROVIDER_INFO,s.provider)||!['girls','boys'].includes(s.gender)||!['AM','PM','unknown'].includes(s.slot)||typeof s.date!=='string')return null;
 const k=[s.provider,s.gender,s.date,s.slot].join('-');return validKey.test(k)?k:null;
}
export function validateIndex(data){
 if(!fields(data,'catalogSha256,format,keys')||data.format!==INDEX_FORMAT||data.catalogSha256!==CATALOG_SHA||!strings(data.keys)||!data.keys.every(k=>validKey.test(k)))return null;
 return new Set(data.keys);
}
export function validateGroup(data,c,scope){
 if(!scopeKey(scope)||!fields(data,'catalogSha256,date,format,gender,ids,provider,schoolReferenceIds,slot,year')||data.format!==DATA_FORMAT||data.catalogSha256!==CATALOG_SHA||scopeKey(data)!==scopeKey(scope)||data.year!==2027||!strings(data.ids)||!data.ids.length||!strings(data.schoolReferenceIds)||data.schoolReferenceIds.some(id=>!data.ids.includes(id))||(scope.slot==='unknown'&&data.schoolReferenceIds.length!==data.ids.length))return null;
 const schools=new Map(c.schools.map(s=>[s.id,s]));
 const allowed=new Set(c.rounds.filter(r=>r.status==='official'&&r.year===scope.year&&r.examDate===scope.date&&r.slot===scope.slot&&[scope.gender,'coed'].includes(schools.get(r.schoolId)?.gender)&&[scope.gender,'coed'].includes(r.gender??schools.get(r.schoolId)?.gender)).map(r=>r.id));
 return data.ids.every(id=>allowed.has(id))?data:null;
}
export function orderedVisible(base,groups){
 const groupsByScope=new Map(groups.map(g=>[`${g.date}|${g.slot}`,new Map(g.ids.map((id,i)=>[id,i]))]));
 const output=[],buckets=new Map();
 for(const r of base){const key=r.examDate+'|'+r.slot;if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(r);}
 for(const [key,rows] of buckets){const known=groupsByScope.get(key);if(!known){output.push(...rows);continue;}output.push(...rows.filter(r=>known.has(r.id)).sort((a,b)=>known.get(a.id)-known.get(b.id)),...rows.filter(r=>!known.has(r.id)));}
 return output;
}
