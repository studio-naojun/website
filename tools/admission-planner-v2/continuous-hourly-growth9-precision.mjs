// Civil JST arithmetic: UTC is only a timezone-independent day/minute calculator.
import {buildSchedule,dayNumber,formatStamp,endpointApproximate} from './planner-growth5.mjs?v=14';
import {dateShift,applicationWindows} from './hourly-growth4.mjs?v=8';
import {applicationStrategies,strategyDetails,strategyCostText} from './strategy-growth6.mjs?v=10';
const day=s=>typeof s==='string'?s.slice(0,10):null;
const exact=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+':00Z'));
const minute=s=>exact(s)?Date.parse(s+':00Z')/60000:null;
const duration=n=>n===0?'0分':(Math.floor(Math.abs(n)/60)?Math.floor(Math.abs(n)/60)+'時間':'')+(Math.abs(n)%60?Math.abs(n)%60+'分':'');
const stamp=(s,approx)=>formatStamp(s)+(s&&approx?'（頃・予定）':'');
const yen=n=>Number.isFinite(n)?n.toLocaleString('ja-JP')+'円':'金額未確認';
const due=e=>e.kind==='result'||e.kind==='exam'?e.start:e.kind==='application'?e.end:(e.end??e.start);
const types=new Set(['application','exam','result','payment','extension']);
export const markerLabels={application:'出願締切',exam:'試験',result:'合格発表',payment:'入金締切',extension:'延納手続'};
export const continuousLegend='◆ 出願締切　━ 試験（集合〜科目終了目安）　● 合格発表開始　■ 入金締切　◇ 延納手続　! 先行出願・先行入金／? 時刻や条件を要確認。試験の横棒は開始から終了まで。薄い帯は日付のみ・予定で時刻確定ではありません。左端「←」は2/1より前の実日時（0時の期限ではありません）。';
// Labels use known official or explicitly entered times only. The civil-day band
// still communicates the day when either precise endpoint is unavailable.
export function examTimeLabel(e){
 if(!exact(e.start)&&!exact(e.end))return '開始・終了時刻未確認'+(e.approximate?'（予定）':'');
 const cross=day(e.start)&&day(e.end)&&day(e.start)!==day(e.end);
 const time=v=>exact(v)?(cross?Number(v.slice(5,7))+'/'+Number(v.slice(8,10))+' '+v.slice(11):v.slice(11)):null;
 const text=(time(e.start)??'開始未確認')+'〜'+(time(e.end)??'終了未確認');
 return text+(e.approximate?'（予定）':exact(e.start)&&exact(e.end)&&minute(e.end)<=minute(e.start)?'（時刻要確認）':'');
}
export function paymentRelation(payment,result){
 const a=due(payment),b=result?.start;if(!a||!b)return{kind:'unknown',minutes:null};
 if(day(a)<day(b)){const m=!payment.approximate&&!result.approximate&&exact(a)&&exact(b)?minute(b)-minute(a):null;return {kind:m==null?'before-day':'before',minutes:m};}
 if(day(a)>day(b))return{kind:'after',minutes:null};
 if(payment.approximate||result.approximate||!exact(a)||!exact(b))return{kind:'unknown',minutes:null};
 const m=minute(b)-minute(a);return{kind:m>0?'before':m===0?'same':'after',minutes:m};
}
function obligationDetails(e,results){
 if(e.optional||!['payment','extension'].includes(e.kind))return {risk:null,details:[]};
 const relevant=results.filter(r=>r.rank>0&&r.rank<e.rank&&r.schoolId!==e.schoolId);
 const comparisons=relevant.map(r=>({r,...paymentRelation(e,r)})).filter(x=>x.kind!=='after');
 if(!comparisons.length)return{risk:null,details:[]};
 const before=comparisons.some(x=>['before','before-day','same'].includes(x.kind));
 const label=e.kind==='payment'?'入金':'延納手続';
 return {risk:before?(e.kind==='payment'?'advance-payment':'advance-extension'):'check',details:[
  before?'上位校の発表前（または同時）に'+label+'の判断が必要です。':'上位校の発表・'+label+'期限の時刻が未確認です。',
  ...comparisons.map(({r,kind,minutes})=>r.rank+'位 '+r.school+' '+r.round+' 発表 '+stamp(r.start,r.approximate)+'：'+(kind==='before'?duration(minutes)+'前の期限':kind==='before-day'?'発表より前の日付の期限（時間差未確認）':kind==='same'?'同時刻・余裕0分':'順序を断定できません。')),
  '実際の入学・辞退の判断に応じて納入または延納が必要です。分納・延納・全額納入は各条件に従い、選択肢の金額を合算しないでください。支払済みとは仮定しません。返還の有無・条件は原典を確認してください。'
 ]};
}
function point(e,start){
 const t=due(e);if(!t)return{at:null,offset:null,endOffset:null,precision:'unknown',clipped:false};
 const n=(dayNumber(t)-dayNumber(start))*1440;
 // Pre-axis events go to the left edge with explicit clipping; date-only never
 // becomes a precise midnight time. True event timestamps always remain intact.
 if(day(t)<start){
  const finish=e.kind==='exam'&&!e.approximate&&exact(t)&&exact(e.end)?minute(e.end)-dayNumber(start)*1440:null;
  if(finish!=null&&finish>0&&minute(e.end)>minute(t))return{at:t,offset:0,endOffset:finish,precision:'interval',clipped:true};
  return{at:t,offset:0,endOffset:0,precision:e.approximate?'approximate':exact(t)?'exact':'day',clipped:true};
 }
 if(e.approximate||!exact(t))return{at:t,offset:n,endOffset:n+1440,precision:e.approximate?'approximate':'day',clipped:false};
 const a=minute(t)-dayNumber(start)*1440;
 if(e.kind==='exam'&&exact(e.end)&&minute(e.end)>minute(t))return{at:t,offset:a,endOffset:minute(e.end)-dayNumber(start)*1440,precision:'interval',clipped:false};
 return{at:t,offset:a,endOffset:a,precision:'exact',clipped:false};
}
function eventDetails(e,projection){
 const when=due(e);
 const label=e.kind==='application'?stamp(e.end,e.approximate):e.kind==='result'?stamp(e.start,e.approximate):e.kind==='exam'?stamp(e.start,e.approximate)+(e.end?' 〜 '+stamp(e.end,e.approximate)+'（科目終了目安・退出保証なし）':'／終了時刻未確認'):stamp(when,e.approximate);
 const d=[e.school+' '+e.round+' ｜ '+markerLabels[e.kind]+'：'+e.label,label];
 if(projection.clipped)d.push('2/1より前の予定です。軸の左端は表示上の位置で、実際の締切・試験時刻ではありません。');
 if(e.kind==='application'&&e.start)d.push('受付開始：'+stamp(e.start,e.approximate));
 if(e.kind==='application'||e.kind==='payment'||e.kind==='extension'&&e.amount!=null)d.push((e.kind==='application'?'検定料：':'金額：')+yen(e.amount));
 if(e.kind==='result'&&e.end)d.push('閲覧終了：'+stamp(e.end,endpointApproximate(e,'end'))+'（発表開始とは別）');
 if(e.condition)d.push('条件：'+e.condition);if(e.optional)d.push('任意');if(e.note)d.push(e.note);if(e.windowNote)d.push(e.windowNote);
 if(e.status==='user-entered')d.push('手入力・公式未確認');if(e.source?.level==='prefecture')d.push('自治体公表・学校詳細未照合');
 if(e.kind==='exam'&&exact(e.start)&&exact(e.end)&&minute(e.end)<=minute(e.start))d.push('元資料の時刻順序を確認してください。試験時間として連続表示しません。');
 if(projection.precision==='day')d.push('日付のみ確認・時刻未確認。');if(projection.precision==='approximate')d.push(e.kind==='result'&&e.start&&e.end&&endpointApproximate(e,'start')&&!endpointApproximate(e,'end')?'発表開始は予定時刻・確定ではありません。閲覧終了は公式要項の時刻です。':'予定時刻・確定ではありません。');
 if(projection.precision==='unknown')d.push('日時未確認。軸には置きません。');
 return d;
}
export function buildContinuousTimeline(p,c){
 const schedule=buildSchedule(p,c),start=p.year+'-02-01',strategies=applicationStrategies(p,c),results=schedule.events.filter(e=>e.kind==='result'),all=schedule.events.filter(e=>types.has(e.kind)&&!e.suggested).flatMap(applicationWindows);
 let end=p.year+'-02-05';
 const rows=schedule.rounds.map(r=>{
  const es=all.filter(e=>e.roundId===r.id),strategy=strategies.find(g=>g.toId===r.id),last=strategy?es.filter(e=>e.kind==='application').filter(e=>e.end===strategy.deadline).at(-1):null;
  const marks=es.map(e=>{
   const v=point(e,start),ob=obligationDetails(e,results);let risk=ob.risk,extra=ob.details,st=null;
   if(last&&e.id===last.id){st=strategy;
    if(strategy.status!=='entered')risk=strategy.kind==='advance'?'advance':strategy.kind==='tight'||strategy.kind==='unknown'?'check':null;
    extra=[...strategyDetails(strategy),strategyCostText(strategy)];
   }
   for(const dt of [v.at,e.kind==='exam'?e.end:null])if(dt&&day(dt)>end)end=day(dt);
   const basic=eventDetails(e,v);const details=[...basic.filter(line=>!st||!line.startsWith('検定料：')),...extra];return{...e,...v,risk,details,strategy:st};
  });
  const name=c.schools.find(s=>s.id===r.schoolId)?.name??r.schoolName??r.schoolId;
  return{id:r.id,school:name,round:r.name,examDate:r.examDate,rank:p.ranks.indexOf(r.schoolId)+1,source:r.source,marks};
 });
 return{year:p.year,start,end,days:dayNumber(end)-dayNumber(start)+1,rows};
}
export function continuousPrintDays(model){
 // Do not print dozens of empty consecutive later days. Include every dated
 // mark/interval and the 2/1–5 baseline. State the omission in the PDF.
 const dates=new Set(Array.from({length:5},(_,i)=>dateShift(model.start,i)));
 for(const row of model.rows)for(const m of row.marks){if(m.offset==null||m.clipped&&!(m.precision==='interval'&&m.endOffset>0)){dates.add(model.start);continue;}const a=Math.floor(m.offset/1440),z=Math.floor(Math.max(m.offset,m.endOffset-1)/1440);for(let i=a;i<=z;i++)dates.add(dateShift(model.start,i));}
 return [...dates].sort();
}
