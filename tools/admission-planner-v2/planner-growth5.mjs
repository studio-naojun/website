export const DAYS=86400000;
export const YEARS=[2027,2028];
export const PROVIDERS=['','yotsuya','nichinoken','sapix'];
export const BANDS=['','under-40','40-44','45-49','50-54','55-59','60-64','65-69','70-plus'];
const genders=['all','girls','boys'];
const types=['prepare','application','exam','result','payment','extension','document'];
const dayPart=x=>x?.slice(0,10)??null;
export const dayNumber=x=>Date.parse(dayPart(x)+'T00:00:00Z')/DAYS;
const validDate=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
export function validExamDate(x,year){return validDate(x)&&x.startsWith(year+'-')&&(x.slice(5,7)==='01'||(x.slice(5,7)==='02'&&Number(x.slice(8))<=5))}
const validTime=x=>typeof x==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(x);
const validStamp=(x,y)=>x==null||(typeof x==='string'&&validDate(dayPart(x))&&(x.length===10||(x.length===16&&x[10]==='T'&&validTime(x.slice(11))))&&x>=`${y-1}-09-01`&&x<=`${y}-04-30T23:59`);
const validHTTPS=x=>{try{const u=new URL(x);return u.protocol==='https:'&&!u.username&&!u.password}catch{return false}};
const cmp=(x,y)=>(x??'9999').localeCompare(y??'9999');
const schoolFor=(r,c)=>r.status==='user-entered'?{id:r.schoolId,name:r.schoolName,gender:'coed',area:'手入力'}:c.schools.find(s=>s.id===r.schoolId);
const knownRound=(id,p,c)=>[...c.rounds,...p.manual].find(r=>r.id===id&&r.year===p.year);
export function validateCatalog(c){
 const errors=[];const ids=new Set(),schools=new Set();
 if(c?.schema!==1||!Array.isArray(c.schools)||!Array.isArray(c.rounds))return ['schema'];
 for(const s of c.schools){if(!s.id||schools.has(s.id)||!s.name||!['coed','girls','boys'].includes(s.gender)||!validHTTPS(s.source?.url))errors.push('school:'+s.id);schools.add(s.id)}
 for(const r of c.rounds){
 if(ids.has(r.id)||!schools.has(r.schoolId)||!YEARS.includes(r.year)||r.status!=='official'||!validExamDate(r.examDate,r.year)||!validHTTPS(r.source?.url)||!r.source?.section||!validDate(r.source?.checked)||!['AM','PM','unknown'].includes(r.slot)||r.gender!=null&&!['coed','girls','boys'].includes(r.gender)||r.arrival!=null&&!validTime(r.arrival)||r.finish!=null&&!validTime(r.finish)||r.arrival&&r.finish&&r.finish<r.arrival)errors.push('round:'+r.id);
 ids.add(r.id);
 for(const e of r.events??[]){if(!types.includes(e.kind)||!e.label||!validStamp(e.start,r.year)||!validStamp(e.end,r.year)||(e.start&&e.end&&dayNumber(e.start)>dayNumber(e.end))||e.amount!=null&&(!Number.isSafeInteger(e.amount)||e.amount<0))errors.push('event:'+r.id+':'+e.label)}
 }
 return errors;
}
export function createPlan(year=2027){return{schema:1,year:YEARS.includes(year)?year:2027,gender:'all',provider:'',band:'',selected:[],ranks:[],manual:[],priorStages:[],applications:{},chartView:{scale:'week',date:null,count:1},step:1}}
export const selectedRounds=(p,c)=>p.selected.map(id=>knownRound(id,p,c)).filter(Boolean).sort((a,b)=>cmp(a.examDate,b.examDate)||cmp(a.slot,b.slot)||cmp(a.arrival,b.arrival));
export const eligible=(r,p,c)=>{const gender=r.gender??schoolFor(r,c)?.gender;return r.year===p.year&&(p.gender==='all'||gender==='coed'||gender===p.gender)};
// The source explicitly requires a February 1 afternoon interview for Futaba;
// its completion time is unpublished. Reserve both slots conservatively.
export function examSlot(r){
 if(!r)return 'unknown';if(r.dayBlock)return 'both';
 if(r.id==='futaba-1'&&r.year===2027&&r.notes?.includes('午後面接'))return 'both';
 return ['AM','PM'].includes(r.slot)?r.slot:'unknown';
}
export const occupiesSlot=(r,slot)=>examSlot(r)==='both'||examSlot(r)==='unknown'||examSlot(r)===slot;
// An additional mandatory exam is not a separately selectable round.
// Conditional stages are warnings, not rejection of a possible backup plan.
const supplementaryExams=r=>(r.events??[]).filter(e=>e.start&&dayPart(e.start)!==r.examDate&&(e.kind==='exam'||e.kind==='document'&&/二次試験/.test(e.label)));
export const mandatoryExamDates=r=>[...new Set([r.examDate,...supplementaryExams(r).filter(e=>!e.condition&&!e.optional).map(e=>dayPart(e.start))])];
export const occupiesSlotOn=(r,day,slot)=>r.examDate===day?occupiesSlot(r,slot):mandatoryExamDates(r).includes(day);
const isFeb=r=>r.examDate?.slice(5,7)==='02';
export function pairSelectionIssue(a,b){
 if(a.id===b.id)return null;
 const issue=(code,message,date=a.examDate)=>({code,message,ids:[a.id,b.id],date});
 if(a.institution==='public'&&b.institution==='public'&&a.schoolId!==b.schoolId&&([a,b].some(x=>x.publicRestriction==='all-public')||(a.publicRestriction==='metro-group'&&b.publicRestriction==='metro-group')))return issue('public-application','学校の募集要項で別の公立中高一貫校への併願出願が禁止されています。国立・私立とは区別してください。');
 if(a.exclusive&&a.exclusive===b.exclusive)return issue('exclusive','同じ試験の択一時間帯です。いずれか一方を選んでください。');
 const sharedExtra=mandatoryExamDates(a).find(d=>mandatoryExamDates(b).includes(d)&&(d!==a.examDate||d!==b.examDate));
 if(sharedExtra)return issue('multi-day','複数日にわたる必須選考と別試験の日程が重なります。学校要項で指定日時を確認してください。',sharedExtra);
 if(a.examDate!==b.examDate)return null;
 const x=examSlot(a),y=examSlot(b);
 if(x==='both'||y==='both')return issue('full-day',a.id==='futaba-1'||b.id==='futaba-1'?'午後面接の終了時刻が未確認です。雙葉の午前・午後枠を確保し、別試験との併願は学校に確認してください。':'終日・午前午後にまたがる試験は、同日の別試験と組み合わせられません。');
 if((x==='unknown'&&a.status==='official'||y==='unknown'&&b.status==='official'))return issue('unknown-slot','時間帯未確認の公式試験は同日の別試験と組み合わせず、学校最新要項で確認してください。');
 if(!isFeb(a)){
  if(x===y&&['AM','PM'].includes(x)&&(a.source?.level==='prefecture'||b.source?.level==='prefecture'))return issue('same-slot','自治体公表の同時間帯の別試験は、学校最新要項で時間を確認するまで併用しないでください。');
  // January keeps its original two-per-day picker, but a known start inside
  // another's exam or exactly at its end can never be a viable combination.
  const within=(earlier,later)=>later.arrival&&earlier.arrival&&earlier.finish&&later.arrival>=earlier.arrival&&later.arrival<=earlier.finish;
  const equal=(v,w)=>v&&w&&v===w;
  if(within(a,b)||within(b,a)||equal(a.arrival,b.arrival)||equal(a.finish,b.arrival)||equal(b.finish,a.arrival))
   return issue('time-overlap','同じ日の試験時間・集合時刻が重なるか同時です。別の日程を選んでください。');
  return null;
 }
 if(x==='unknown'||y==='unknown')return issue('unknown-slot','時間帯未確認の試験は同日の別試験と組み合わせず、公式要項で確認してください。');
 if(x===y)return issue('same-slot',(x==='AM'?'午前':'午後')+'は各日1校・回までです。選択済みの試験を外して変更してください。');
 const morning=x==='AM'?a:b,afternoon=x==='PM'?a:b;
 // Earliest published exit is not the actual exit, but it can show a known
 // collision. Estimated exit and transit must never imply feasibility.
 const release=morning.id==='kaisei-1'&&morning.year===2027&&morning.notes?.includes('14:20以降')?'14:20':morning.finish;
 if(release&&afternoon.arrival&&release>=afternoon.arrival||morning.arrival&&afternoon.arrival&&morning.arrival>=afternoon.arrival||morning.finish&&afternoon.finish&&morning.finish>=afternoon.finish)
  return issue('time-overlap','午前の試験終了・退出と午後の集合時刻が重なるか順序が成立しません。別の日程を選んでください。');
 return null;
}
function manualSlotIssue(r){if(!isFeb(r)||r.status!=='user-entered')return null;
 const invalid=r.slot==='AM'&&r.arrival&&r.arrival>='12:00'||r.slot==='PM'&&r.finish&&r.finish<'12:00';
 return invalid?{code:'slot-time',date:r.examDate,ids:[r.id],message:'手入力の午前・午後枠と時刻が一致しません。募集要項で時間帯を確認して入力し直してください。'}:null;
}
function priorStageIssue(p,r){return r?.prerequisite&&!p.priorStages?.includes(r.id)?{code:'prior-stage',date:r.examDate,ids:[r.id],message:'一次選考通過済みの方だけが受検できます。本人が通過を確認してから選択してください。'}:null}
export function confirmPriorStage(p,r,c,confirmed){const official=c.rounds.find(x=>x.id===r?.id&&x.year===p.year&&x.prerequisite);if(!official||typeof confirmed!=='boolean')return p;const next=new Set(p.priorStages??[]);if(confirmed)next.add(official.id);else next.delete(official.id);return {...p,priorStages:[...next]}}
export function candidateIssue(p,r,c){
 if(!r||r.year!==p.year||!validExamDate(r.examDate,p.year))return {code:'year',message:'年度が異なる試験は追加できません。'};
 if(!eligible(r,p,c))return {code:'gender',message:'選択した募集対象に合いません。'};
 const stage=priorStageIssue(p,r);if(stage)return stage;
 if(p.selected.includes(r.id))return null;const manualIssue=manualSlotIssue(r);if(manualIssue)return manualIssue;
 const choices=selectedRounds(p,c);
 if(choices.filter(x=>x.examDate===r.examDate).length>=2)return {code:'day-limit',message:'同じ日は2校・回までです。2月は午前・午後各1校・回を選択してください。'};
 for(const a of choices){const issue=pairSelectionIssue(a,r);if(issue)return issue}
 return null;
}
export function selectionConflicts(p,c){
 const choices=selectedRounds(p,c),issues=[...choices.map(manualSlotIssue),...choices.map(r=>priorStageIssue(p,r))].filter(Boolean);
 for(let i=0;i<choices.length;i++)for(let j=i+1;j<choices.length;j++){const issue=pairSelectionIssue(choices[i],choices[j]);if(issue)issues.push(issue)}
 for(const date of new Set(choices.map(x=>x.examDate))){const rows=choices.filter(x=>x.examDate===date);if(rows.length>2)issues.push({code:'day-limit',date,ids:rows.map(x=>x.id),message:'同じ日は2校・回までです。2月は午前・午後各1校・回を選択してください。'})}
 return issues;
}
export function addRound(p,r,c){
 const issue=candidateIssue(p,r,c);if(issue)throw Error(issue.message);
 if(p.selected.includes(r.id))return p;
 return {...p,selected:[...p.selected,r.id],ranks:p.ranks.includes(r.schoolId)?[...p.ranks]:[...p.ranks,r.schoolId]};
}
export function removeRound(p,id,c){const selected=p.selected.filter(x=>x!==id);const next={...p,selected};const retained=new Set(selectedRounds(next,c).map(r=>r.schoolId));const applications={...(p.applications??{})};delete applications[id];return{...next,applications,priorStages:(p.priorStages??[]).filter(x=>x!==id),ranks:p.ranks.filter(x=>retained.has(x))}}
export function moveRank(p,schoolId,direction){const i=p.ranks.indexOf(schoolId),j=i+direction;if(i<0||j<0||j>=p.ranks.length)return p;const ranks=[...p.ranks];[ranks[i],ranks[j]]=[ranks[j],ranks[i]];return{...p,ranks}}
export function makeManual(p,fields){
 const name=String(fields.name??'').trim().slice(0,80),date=fields.date;
 if(!name||!validExamDate(date,p.year))throw Error('学校名と対象年度の1月または2/1〜5の日付を入力してください。');
 const selectedSlot=['AM','PM'].includes(fields.slot)?fields.slot:'unknown';const dayBlock=fields.slot==='full';
 const source=String(fields.source??'').trim();if(source&&!validHTTPS(source))throw Error('出典URLは https:// から入力してください。');
 for(const k of ['application','applicationStart','result','payment'])if(fields[k]&&!validStamp(fields[k],p.year))throw Error('手続日付が対象年度の範囲外です。');
 if(fields.applicationStart&&fields.application&&fields.applicationStart>fields.application)throw Error('出願開始・締切の順序を確認してください。');
 if(fields.application&&dayPart(fields.application)>date||fields.result&&dayPart(fields.result)<date||fields.payment&&dayPart(fields.payment)<date||fields.result&&fields.payment&&dayPart(fields.payment)<dayPart(fields.result))throw Error('試験日と手続期限の順序を確認してください。');
 const arrival=fields.arrival||null,finish=fields.finish||null;
 if((arrival&&!validTime(arrival))||(finish&&!validTime(finish))||(arrival&&finish&&arrival>finish))throw Error('試験時刻の順序を確認してください。');
 const schoolId='manual:'+name;const id='manual:'+p.year+':'+name+':'+date+':'+selectedSlot+':'+String(fields.round??'').trim().slice(0,40);
 return {id,schoolId,schoolName:name,name:String(fields.round??'').trim().slice(0,40)||'手入力の試験',year:p.year,examDate:date,slot:selectedSlot,...(dayBlock?{dayBlock:true}:{}),arrival,finish,venue:null,status:'user-entered',source:{url:source||null,title:'利用者の入力',checked:null,section:null},notes:'入力値は学校の公式確認とは別扱いです。',events:[
  {kind:'application',label:'出願期間',start:fields.applicationStart||null,end:fields.application||null,amount:null},{kind:'result',label:'合格発表',start:fields.result||null,end:null,amount:null},{kind:'payment',label:'入学金',start:null,end:fields.payment||null,amount:null} ]};
}
export function parseSaved(raw,c){
 try{
 const o=JSON.parse(raw);if(o?.schema!==1||!YEARS.includes(o.year))return createPlan();
 let p=createPlan(o.year);p.gender=genders.includes(o.gender)?o.gender:'all';p.provider=PROVIDERS.includes(o.provider)?o.provider:'';p.band=BANDS.includes(o.band)?o.band:'';
 if(Array.isArray(o.manual))for(const x of o.manual.slice(0,64)){
  try{const a=x.events.find(e=>e.kind==='application'),r=x.events.find(e=>e.kind==='result'),b=x.events.find(e=>e.kind==='payment');
  const m=makeManual(p,{name:x.schoolName,date:x.examDate,round:x.name==='手入力の試験'?'':x.name,slot:x.dayBlock?'full':x.slot,arrival:x.arrival,finish:x.finish,source:x.source?.url,applicationStart:a?.start,application:a?.end,result:r?.start,payment:b?.end});
  if(m.id===x.id&&!p.manual.some(x=>x.id===m.id))p.manual.push(m);
  }catch{}
 }
 if(Array.isArray(o.priorStages))p.priorStages=[...new Set(o.priorStages)].filter(id=>c.rounds.some(r=>r.id===id&&r.year===p.year&&r.prerequisite));
 // Restore valid saved identities without reapplying the newer AM/PM rule.
 // This intentionally retains old contradictory choices for an explicit repair.
 if(Array.isArray(o.selected))for(const id of o.selected.slice(0,64)){const r=knownRound(id,p,c);if(r&&eligible(r,p,c)&&!p.selected.includes(id)){p.selected.push(id);if(!p.ranks.includes(r.schoolId))p.ranks.push(r.schoolId)}}
 if(Array.isArray(o.ranks)){const orders=[...new Set(o.ranks)].filter(x=>p.ranks.includes(x));p.ranks=[...orders,...p.ranks.filter(x=>!orders.includes(x))]}
 p.applications=Object.fromEntries(p.selected.filter(id=>['entered','not-entered'].includes(o.applications?.[id])).map(id=>[id,o.applications[id]]));
 const v=o.chartView;const viewDate=validDate(v?.date)&&v.date>=`${p.year-1}-09-01`&&v.date<=`${p.year}-04-30`?v.date:null;
 p.chartView={scale:['week','day','hour'].includes(v?.scale)?v.scale:'week',date:viewDate,count:[1,2,3].includes(v?.count)?v.count:1};
 p.step=[1,2,3].includes(o.step)?o.step:1;if(!p.selected.length&&p.step===3)p.step=2;if(selectionConflicts(p,c).length)p.step=1;return p;
 }catch{return createPlan()}
}
export function buildSchedule(p,c){
 const events=[],unknowns=[];const rounds=selectedRounds(p,c);
 for(const r of rounds){
 const s=schoolFor(r,c);const shared={roundId:r.id,schoolId:r.schoolId,school:s.name,round:r.name,rank:p.ranks.indexOf(r.schoolId)+1,source:r.source,status:r.status};
 const emit=e=>{const full={...e,...shared,id:r.id+'-'+events.length};events.push(full);if(!e.start&&!e.end&&!e.optional&&!e.suggested&&!['application','result','payment','document','extension'].includes(e.kind))unknowns.push({...full,reason:'日付・時刻不明'});};
 if(!r.events.some(e=>e.kind==='prepare'))emit({kind:'prepare',label:'写真・受験票・必要書類を確認',start:r.events.find(e=>e.kind==='application')?.start??null,end:null,note:'計画上の準備目安。学校の指定期限ではありません。',suggested:true});
 r.events.forEach(emit);
 emit({kind:'exam',label:'受験（集合または確認時刻）',start:r.examDate+(r.arrival?'T'+r.arrival:''),end:r.finish?r.examDate+'T'+r.finish:null,note:[r.venue??'会場未確認',r.notes].filter(Boolean).join('。')});
 if(r.source.level==='prefecture')unknowns.push({...shared,label:'学校最新要項・手続条件の照合'});
 if(!r.arrival)unknowns.push({...shared,label:'集合・開始時刻'});
 if(!r.finish)unknowns.push({...shared,label:'試験終了時刻'});
 if(!r.venue||r.venue.includes('確認')||r.venue.includes('指定'))unknowns.push({...shared,label:'試験会場'});
 for(const e of r.events){
  if(e.kind==='application'&&!e.start)unknowns.push({...shared,label:'出願開始'});
  if(e.kind==='application'&&!e.end)unknowns.push({...shared,label:'出願締切'});
  if(e.kind==='application'&&e.amount==null)unknowns.push({...shared,label:'検定料'});
  if(e.kind==='result'&&!e.start)unknowns.push({...shared,label:'合格発表日'});
  if(e.kind==='result'&&e.start&&!e.start.includes('T'))unknowns.push({...shared,label:'発表時刻'});
  if(e.kind==='payment'&&e.amount==null&&!e.optional)unknowns.push({...shared,label:e.label+' 金額'});
  if(['payment','document','extension'].includes(e.kind)&&!e.start&&!e.end&&!e.optional)unknowns.push({...shared,label:e.label+' 期限'});
  // A known calendar date is not a missing deadline. Arrival appointments
  // need a clock or service window to plan feasible attendance, however.
  const attendance=e.kind==='document'&&(e.appointment||/来校|持参|窓口|受取|集合|説明会|登校|ガイダンス|オリエンテーション|採寸/.test(e.label));
  const appointmentDate=e.start??e.end;
  const examBound=appointmentDate?.slice(0,10)===r.examDate&&r.arrival&&/試験日|当日/.test(e.label);
  if(attendance&&!e.optional&&!examBound&&appointmentDate&&!e.start?.includes('T')&&!e.end?.includes('T'))unknowns.push({...shared,label:e.label+' 来校時刻'+(e.condition?'（条件付き）':'')});
  if(e.kind==='extension'&&!e.optional&&e.amount==null&&/費用.*未確認/.test(e.note??''))unknowns.push({...shared,label:e.label+' 費用（条件付き）'});
 }
 }
 // Schedule actions by deadline, not hidden application opening. Result announcements by start.
 const actionDate=e=>e.kind==='result'||e.kind==='exam'||e.kind==='prepare'||e.appointment?(e.start??e.end):(e.end??e.start);
 events.sort((a,b)=>cmp(actionDate(a),actionDate(b))||a.rank-b.rank);
 return{events,unknowns:[...new Map(unknowns.map(x=>[x.roundId+'|'+x.label,x])).values()],rounds};
}
const maxEnd=r=>r.finish;
export function advise(p,c){
 const out=[],rounds=selectedRounds(p,c);const s=buildSchedule(p,c);
 const add=(code,severity,title,detail,ids)=>out.push({code,severity,title,detail,ids});
 const label=r=>schoolFor(r,c).name+' '+r.name;
 for(const issue of selectionConflicts(p,c))add('selection-conflict','alert','受験枠を修正してください',issue.ids.map(id=>label(rounds.find(r=>r.id===id))).join(' ／ ')+'。'+issue.message,issue.ids);
 for(let i=0;i<rounds.length;i++)for(let j=i+1;j<rounds.length;j++){
  const a=rounds[i],b=rounds[j];if(a.secondStageGroup&&a.secondStageGroup===b.secondStageGroup&&a.schoolId!==b.schoolId)add('conditional-choice','check','両校通過時は二次選考を一校に絞る',label(a)+' と '+label(b)+' は一次出願・受検を併願できますが、両校通過後の二次選考は一校のみです。',[a.id,b.id]);if(a.schoolId===b.schoolId&&a.noLaterAfterPass&&a.examDate<b.examDate)add('later-round-after-pass','check','同じ学校の後の受験には条件があります',label(a)+' に合格した場合、'+label(b)+' は受験できません。学校要項に従って手続きを確認。',[a.id,b.id]);
  for(const [primary,other] of [[a,b],[b,a]])for(const e of supplementaryExams(primary)){const day=dayPart(e.start);if(e.condition&&mandatoryExamDates(other).includes(day))add('conditional-exam','check','条件付き二次選考の重複を確認',label(primary)+' '+e.label+' '+formatStamp(e.start,e.approximate)+'（'+e.condition+'）と '+label(other)+' の予定が重なる可能性があります。日程・集合時刻を学校に確認。',[primary.id,other.id])}
  if(a.examDate!==b.examDate||pairSelectionIssue(a,b))continue;
  if(a.arrival&&a.finish&&b.arrival&&b.finish&&a.arrival<b.finish&&b.arrival<a.finish)add('overlap','alert','試験時間が重なる',label(a)+' と '+label(b)+'。一方を別日にする案を検討。',[a.id,b.id]);
  else if(!a.arrival||!a.finish||!b.arrival||!b.finish)add('travel-unknown','alert','同日の受験可否は未確認',label(a)+' と '+label(b)+'。試験終了・集合・会場を確認。',[a.id,b.id]);
  else{
   const first=a.arrival<b.arrival?a:b,second=first===a?b:a;
   const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
   const gap=minutes(second.arrival)-minutes(maxEnd(first));
   add('travel','check','移動時間を確認',label(first)+' → '+label(second)+'。確認できた終了時刻から集合まで'+Math.max(0,gap)+'分。退出・交通・昼食は含まず、移動可能とは判定しません。',[first.id,second.id]);
  }
 }
 // Holding a place requires more than payment: required post-result document
 // collection, extension applications and scheduled appointments are also relevant.
 const ownResult=new Map(s.events.filter(e=>e.kind==='result').map(e=>[e.roundId,e.start]));
 const obligations=s.events.filter(e=>{
  const due=e.appointment?(e.start??e.end):(e.end??e.start), own=ownResult.get(e.roundId);
  if(!due||e.optional||e.suggested)return false;
  if(e.kind==='payment'||e.kind==='extension')return true;
  return e.kind==='document'&&own&&dayNumber(due)>=dayNumber(own);
 });
 for(const obligation of obligations){
  const due=obligation.appointment?(obligation.start??obligation.end):(obligation.end??obligation.start);
  for(const result of s.events.filter(e=>e.kind==='result'&&e.start&&e.rank<obligation.rank&&e.schoolId!==obligation.schoolId)){
   const dayGap=dayNumber(result.start)-dayNumber(due);
   const uncertain=dayGap===0&&(!result.start.includes('T')||!due.includes('T')||result.approximate||obligation.approximate);
   if(dayGap>0||uncertain||dayGap===0&&result.start>=due){
    const condition=obligation.condition?'（'+obligation.condition+'）':'';
    let interval='';
    if(!uncertain&&!result.approximate&&!obligation.approximate&&result.start.includes('T')&&due.includes('T')){
     const mins=(Date.parse(result.start+':00Z')-Date.parse(due+':00Z'))/60000;
     if(mins>0)interval='。発表より'+Math.floor(mins/60)+'時間'+(mins%60?mins%60+'分':'')+'先';
    }
    const ext=obligation.kind==='payment'&&obligation.condition?.includes('納入済')?'。延納・分納を選んだ場合もこの期限を確認':'';
    add(obligation.kind==='payment'?'payment-before-result':'admission-before-result',uncertain?'check':'alert','上位校の結果前に手続判断の可能性',obligation.school+' '+obligation.label+condition+' '+formatStamp(due,obligation.approximate)+'／上位 '+result.school+' 発表 '+formatStamp(result.start,result.approximate)+interval+ext+'。'+(uncertain?'時刻未確認のため前後は断定しません。':'延納・返金・来校などの条件を原典で確認。'),[obligation.roundId,result.roundId]);
   }
  }
 }
 // Official or manual uncertainty never becomes an invented precise recommendation.
 if(s.unknowns.length)add('missing','check','主要項目の未確認 '+s.unknowns.length+'件','期限日、金額、試験・来校・発表などの必要時刻、会場を確認してください。日付だけ確認できた一般の期限は、時刻未確認でも期限日ありとして扱います。',[]);
 if(p.provider&&p.band){const refs=rounds.map(r=>difficultyReference(p,r,c.difficulty??[])).filter(Boolean);if(!refs.length)add('difficulty','check','学校別の参考難度は未確認','入力した模試・偏差値帯は端末内に保存されます。同じ塾・年度・回の公開許諾済み資料が未配備のため、学校別難度・合格可能性は判定しません。',[]);else for(const x of refs)add('difficulty','check','同じ模試の参考情報',x.relation==='below'?'入力帯より参考範囲が上です。日程と併願先を確認してください。':'参考範囲との比較情報です。合格確率ではありません。',[x.roundId]);}
 return [...new Map(out.map(x=>[x.code+'|'+x.detail,x])).values()].sort((a,b)=>(a.severity==='alert'?0:1)-(b.severity==='alert'?0:1));
}
export function alternatives(p,c,id){
 const original=knownRound(id,p,c);if(!original||!p.selected.includes(id))return[];
 const oldRank=p.ranks.indexOf(original.schoolId);
 return c.rounds.filter(r=>r.schoolId===original.schoolId&&r.id!==id&&!p.selected.includes(r.id)&&eligible(r,p,c)).flatMap(r=>{
 try{const removed=removeRound(p,id,c);let candidate=addRound(removed,r,c);if(!removed.ranks.includes(r.schoolId)){const ranks=candidate.ranks.filter(x=>x!==r.schoolId);ranks.splice(Math.max(0,oldRank),0,r.schoolId);candidate={...candidate,ranks}}
 const risk=advise(candidate,c).filter(x=>x.severity==='alert').length;
 return[{round:r,plan:candidate,risk}]}catch{return[]}
 }).sort((a,b)=>a.risk-b.risk||cmp(a.round.examDate,b.round.examDate));
}
export function difficultyReference(p,r,records){
 if(!p.provider||!p.band)return null;
 const entry=records.find(x=>x.schoolId===r.schoolId&&x.roundId===r.id&&x.year===p.year&&x.provider===p.provider&&x.permission==='verified-publishable'&&validHTTPS(x.source)&&Array.isArray(x.range)&&x.range.length===2&&x.range.every(Number.isFinite));
 if(!entry)return null;
 const b=p.band==='under-40'?[0,39]:p.band==='70-plus'?[70,100]:p.band.split('-').map(Number);
 return {roundId:r.id,relation:b[1]<entry.range[0]?'below':b[0]>entry.range[1]?'above':'overlap'};
}
export function timelineBounds(events){const values=events.flatMap(e=>[e.start,e.end]).filter(Boolean).map(dayPart).sort();if(!values.length)return null;return{start:values[0],end:values.at(-1),days:dayNumber(values.at(-1))-dayNumber(values[0])+1}}
export function chartViewport(events,year,requested=null){
 const defaultDate=year+'-02-01',bounds=timelineBounds(events);
 const start=validDate(requested)&&requested>=`${year-1}-09-01`&&requested<=`${year}-04-30`?requested:defaultDate;
 const earliest=[bounds?.start,defaultDate,start].filter(Boolean).sort()[0],end=[bounds?.end,start].filter(Boolean).sort().at(-1),max=[bounds?.end,defaultDate,start].filter(Boolean).sort().at(-1);
 return{start,end,days:dayNumber(end)-dayNumber(start)+1,min:earliest,max,earliest:bounds?.start??defaultDate};
}
// Endpoint precision is independent of the event-wide legacy approximate flag.
// Verified 2027 Toshima 4-subject rounds only: current official November PDF p.2
// https://www.toshimagaoka.ed.jp/wp/wp-content/uploads/2026/11/81e74eeeadf7a8ea09f033b7cb44ad6b-1.pdf
// states announcement at 19:00 頃 and an exact viewing end the next day at 12:00.
// Match the old catalog's explicit source, status, identity AND both timestamps;
// if any fact changes, use the original conservative flag pending fresh review.
const toshimaResultSource='https://www.toshimagaoka.ed.jp/wp/wp-content/uploads/2026/09/2d18576f23c6894918990b0a9e74e267.pdf';
const toshimaResultEndpoints=Object.freeze({
 'toshima-1':Object.freeze(['2027-02-02T19:00','2027-02-03T12:00']),
 'toshima-2':Object.freeze(['2027-02-03T19:00','2027-02-04T12:00']),
 'toshima-3':Object.freeze(['2027-02-04T19:00','2027-02-05T12:00'])
});
export function endpointApproximate(e,endpoint){
 const verified=Object.hasOwn(toshimaResultEndpoints,e.roundId)?toshimaResultEndpoints[e.roundId]:null;
 if(endpoint==='end'&&verified&&e.schoolId==='toshima'&&e.kind==='result'&&e.status==='official'&&e.source?.url===toshimaResultSource&&e.start===verified[0]&&e.end===verified[1])return false;
 return !!e.approximate;
}
export function clockLabel(x,approximate=false){
 return x?.includes('T')?x.slice(11)+(approximate?'頃':''):'';
}
export function formatStamp(x,approximate=false){if(!x)return '未確認';const [y,m,d]=x.slice(0,10).split('-');return `${y}/${Number(m)}/${Number(d)}`+(x.length>10?' '+clockLabel(x,approximate):'（日付のみ・時刻未確認）')}
