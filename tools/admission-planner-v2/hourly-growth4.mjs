// Pure arithmetic on displayed JST calendar fields: UTC is used as a timezone-
// independent civil-calendar calculation only, never as the displayed zone.
import {dayNumber,selectedRounds,buildSchedule} from './planner-growth4.mjs?v=8';
export const TIGHT_MINUTES=120;
const dayOf=s=>s?.slice(0,10)??null;
const exact=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+':00Z'));
const minute=s=>exact(s)?Date.parse(s+':00Z')/60000:null;
export const dateShift=(d,n)=>new Date((dayNumber(d)+n)*86400000).toISOString().slice(0,10);
export const chartDays=(day,count)=>Array.from({length:Math.max(1,Math.min(3,count))},(_,i)=>dateShift(day,i));
export function setApplicationStatus(plan,id,status){
 if(!plan.selected.includes(id)||!['entered','not-entered','unknown'].includes(status))return plan;
 const applications={...(plan.applications??{})};if(status==='unknown')delete applications[id];else applications[id]=status;
 return {...plan,applications};
}
// One exceptional school has two distinct official application windows. Keep the
// catalog intact; never depict the gap as open. This is scoped to the checked 2027 round.
export function applicationWindows(e){
 if(e.roundId==='chuo-2'&&e.kind==='application'&&e.start==='2027-01-10T00:00'&&e.end==='2027-02-03T14:00')return [
  {...e,id:e.id+'-mail',label:e.label+'（報告書郵送）',end:'2027-01-24T14:00',windowNote:'出欠記録報告書は郵送扱い。同時出願は1通のみ。公式第2回入試要項を確認。'},
  {...e,id:e.id+'-carry',label:e.label+'（当日持参）',start:'2027-01-25T00:00',windowNote:'この区間は報告書当日持参（第1回にも出願した場合は不要）。公式第2回入試要項を確認。'}];
 return [e];
}
export function compareDeadline(result,application,windows=[application]){
 const r=minute(result?.start),d=minute(application?.end),a=minute(application?.start);
 const unknown=result?.approximate||application?.approximate||r==null||d==null;
 if(unknown)return{relation:'unknown',gap:null,usable:null,openingUnknown:a==null,startsLater:false};
 const gap=d-r;
 // An exact deadline can be compared even if application opening is unknown,
 // but the difference is not a guarantee of usable time.
 const openingUnknown=windows.some(w=>minute(w.start)==null||minute(w.end)==null||w.approximate);
 const available=openingUnknown?null:windows.map(w=>[Math.max(r,minute(w.start)),minute(w.end)]).filter(([start,end])=>end>start);
 const usable=available?.reduce((n,[s,e])=>n+e-s,0)??null;
 const startsLater=!!available?.length&&available[0][0]>r;
 const relation=gap<0?'late':gap===0?'same':Math.min(gap,usable??gap)<=TIGHT_MINUTES?'tight':'window';
 return{relation,gap,usable,openingUnknown,startsLater};
}
export function applicationDecisions(p,c){
 const s=buildSchedule(p,c),rounds=selectedRounds(p,c),schoolName=id=>c.schools.find(x=>x.id===id)?.name??rounds.find(x=>x.schoolId===id)?.schoolName??id;
 const events=s.events,allResults=rounds.flatMap(r=>{const x=events.find(e=>e.roundId===r.id&&e.kind==='result');return [{...(x??{}),roundId:r.id,rank:p.ranks.indexOf(r.schoolId)+1,school:schoolName(r.schoolId),round:r.name,schoolId:r.schoolId,examDate:r.examDate,source:r.source,status:r.status,start:x?.start??null}]}),out=[];
 for(const to of rounds){const toRank=p.ranks.indexOf(to.schoolId)+1;
  const applications=events.filter(e=>e.roundId===to.id&&e.kind==='application');
  const windows=(applications.length?applications.flatMap(applicationWindows):[{roundId:to.id,start:null,end:null,kind:'application'}]).sort((a,b)=>(a.start??'').localeCompare(b.start??''));
  // Explicit separate reception periods stay separate. A missing/estimated end
  // cannot be bypassed by selecting a later-looking known deadline.
  const last=windows.reduce((a,b)=>(a.end??'9999')>=(b.end??'9999')?a:b);
  const application={...last,start:windows[0].start??null,approximate:windows.some(w=>w.approximate)};
  const higher=allResults.filter(r=>r.rank<toRank||r.schoolId===to.schoolId&&r.examDate<to.examDate);
  for(const from of higher){
   const cmp=compareDeadline(from,application,windows);
   const otherHigher=higher.filter(r=>r.roundId!==from.roundId).map(r=>({school:r.school,round:r.round,start:r.start,approximate:r.approximate??false,relation:compareDeadline(r,application,windows).relation}));
   const sameSchool=from.schoolId===to.schoolId;
   if(!sameSchool&&from.rank<toRank-1&&cmp.relation==='window')continue;
   out.push({...cmp,sameSchool,adjacent:from.rank===toRank-1,id:from.roundId+'→'+to.id,fromId:from.roundId,toId:to.id,fromRank:from.rank,toRank,fromSchool:from.school,toSchool:schoolName(to.schoolId),fromRound:from.round,toRound:to.name,result:from.start??null,deadline:application.end??null,opening:application.start??null,resultApproximate:!!from.approximate,deadlineApproximate:!!application.approximate,status:p.applications?.[to.id]??'unknown',windows,otherHigher,manual:from.status==='user-entered'||to.status==='user-entered',sources:[from.source,to.source]});
  }
 }
 return out.sort((a,b)=>a.toRank-b.toRank||(a.deadline??'9999').localeCompare(b.deadline??'9999')||(a.result??'9999').localeCompare(b.result??'9999'));
}
// The axes are time precision only. Date-only or approximate endpoints are
// recorded separately, rather than plotting a false 00:00 or precise marker.
export function hourlyDay(events,decisions,day){
 const start=dayNumber(day)*1440,end=start+1440,rel=x=>Math.max(0,Math.min(1440,x-start));
 const view=[];
 for(const event of events.flatMap(applicationWindows)){
  const {kind}=event;if(kind==='prepare'||event.suggested)continue;
  const a=event.start,b=event.end;const range=kind==='application'||kind==='exam'||(kind==='document'&&event.appointment);
  const chosen=kind==='result'||kind==='exam'||event.appointment?(a??b):(b??a);
  if(!chosen)continue;
  const relevant=range&&a&&b?day>=dayOf(a)&&day<=dayOf(b):day===dayOf(chosen);
  if(!relevant)continue;
  // A result announcement's start is the result; viewing end is not the event.
  // If an event has a date-only endpoint, no continuous exact-time bar is implied.
  if(event.approximate||!exact(chosen)||range&&(!exact(a)||b&&!exact(b))){view.push({...event,sourceStart:a,sourceEnd:b,start:null,end:null,precision:event.approximate?'approximate':'date'});continue;}
  const x=range&&exact(a)?minute(a):minute(chosen),y=range&&exact(b)?minute(b):x;
  if(x>=end||y<start)continue;
  view.push({...event,sourceStart:a,sourceEnd:b,start:rel(x),end:rel(y),continuesBefore:x<start,continuesAfter:y>end,precision:'exact',point:!range||!exact(b)||x===y||y===start});
 }
 const judgment=decisions.flatMap(d=>{
  const r=minute(d.result),t=minute(d.deadline),precise=d.relation!=='unknown';
  if(!precise){if(day!==dayOf(d.result)&&day!==dayOf(d.deadline))return [];return [{...d,resultMinute:null,deadlineMinute:null,segmentStart:null,segmentEnd:null,precision:'unknown'}];}
  const low=Math.min(r,t),high=Math.max(r,t);if(high<start||low>=end)return [];
  return[{...d,precision:'exact',resultMinute:r>=start&&r<end?rel(r):null,deadlineMinute:t>=start&&t<end?rel(t):null,segmentStart:rel(low),segmentEnd:rel(high),continuesBefore:low<start,continuesAfter:high>=end}];
 });
 return {day,events:view.sort((a,b)=>(a.start??1441)-(b.start??1441)||(a.rank??0)-(b.rank??0)),decisions:judgment};
}
