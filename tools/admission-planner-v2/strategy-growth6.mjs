import {selectedRounds,buildSchedule,formatStamp} from './planner-growth4.mjs?v=8';
import {applicationDecisions,applicationWindows} from './hourly-growth4.mjs?v=8';
const kindFor=relations=>relations.includes('late')?'advance':relations.includes('same')?'advance':relations.includes('tight')?'tight':relations.includes('unknown')?'unknown':'window';
const day=s=>s?.slice(0,10)??null;
const duration=n=>n===0?'0分':(Math.floor(Math.abs(n)/60)?Math.floor(Math.abs(n)/60)+'時間':'')+(Math.abs(n)%60?Math.abs(n)%60+'分':'');
const stamp=(s,a=false)=>formatStamp(s)+(s&&a?'（頃・予定）':'');
export const statusNames={entered:'出願済み（入力）','not-entered':'未出願（入力）',unknown:'出願状況 未確認'};
// Keep every original comparison as evidence inside a single strategy per target round.
// These are strategic choices, not invalid exam selections or software errors.
export function applicationStrategies(p,c){
 const selected=selectedRounds(p,c),byId=new Map(selected.map(r=>[r.id,r])),events=buildSchedule(p,c).events;
 const all=applicationDecisions(p,c),grouped=new Map();
 // Include every other higher-ranked result mentioned by the comparisons, including
 // a viable nonadjacent branch. It may affect the final decision even if not urgent.
 for(const d of all){if(!grouped.has(d.toId))grouped.set(d.toId,[]);grouped.get(d.toId).push(d);}
 const output=[];for(const [toId,ds] of grouped){
  const first=ds[0],target=byId.get(toId);const targetApps=events.filter(e=>e.roundId===toId&&e.kind==='application');
  const costs=[...new Set(targetApps.map(e=>e.amount).filter(n=>Number.isFinite(n)))];const fee=target.status==='official'&&target.source?.level!=='prefecture'&&targetApps.length&&targetApps.every(x=>Number.isFinite(x.amount))&&costs.length===1?costs[0]:null;
  const upper=ds.map(d=>({...d,dateBeforeResult:d.relation==='unknown'&&!!day(d.result)&&!!day(d.deadline)&&day(d.deadline)<day(d.result),deadlines:events.filter(e=>e.roundId===d.fromId&&e.kind==='application').flatMap(applicationWindows)}));
  // `otherHigher` covers nonadjacent viable comparisons suppressed by the legacy
  // visualizer. Display their existence in the same target alert, never as duplicates.
  const otherNames=new Set(upper.map(d=>d.fromId));const context=selected.filter(r=>otherNames.has(r.id)||r.id===toId);
  output.push({toId,toRank:first.toRank,toSchool:first.toSchool,toRound:first.toRound,examDate:target.examDate,kind:kindFor(upper.map(d=>d.dateBeforeResult?'late':d.relation)),status:first.status,sameSchool:upper.some(d=>d.sameSchool),differentSchool:upper.some(d=>!d.sameSchool),deadline:first.deadline,deadlineApproximate:first.deadlineApproximate,windows:first.windows,fee,upper,sources:context.map(r=>r.source).filter(Boolean),otherHigher:[...new Map(upper.flatMap(x=>x.otherHigher).filter(o=>!upper.some(u=>u.fromSchool===o.school&&u.fromRound===o.round)).map(x=>[x.school+'|'+x.round,x])).values()]});
 }
 return output.sort((a,b)=>a.toRank-b.toRank||a.examDate.localeCompare(b.examDate));
}
export function strategyTitle(g){
 if(g.status==='entered')return '出願済み：併願の確認';
 return {advance:'先に併願出願が必要',tight:'発表前に出願準備を',unknown:'発表・締切の時刻を確認',window:'発表後の出願を検討'}[g.kind];
}
function upperGap(d){
 if(d.relation==='late')return '締切は発表の'+duration(d.gap)+'前';
 if(d.relation==='same')return '締切と発表が同時刻（余裕0分）';
 if(d.dateBeforeResult)return '締切日が発表日より前（時刻・時間差は未確認）';
 if(d.relation==='unknown')return '時刻・予定未確認のため前後を断定しません';
 return '発表から締切まで '+duration(d.gap)+(d.relation==='tight'?'（僅差）':'')+(d.usable!=null&&d.usable<d.gap?'、実受付の合計 '+duration(d.usable):'');
}
export function strategyDetails(g){
 const target='この試験の出願締切：'+stamp(g.deadline,g.deadlineApproximate)+'。'+statusNames[g.status];
 const a=g.upper.map(d=>{const deadlines=d.deadlines.length?d.deadlines.map(e=>stamp(e.end,e.approximate)).join('・'):'未確認';return (d.sameSchool?'同校別回：':d.fromRank+'位：')+d.fromSchool+' '+d.fromRound+' の出願締切 '+deadlines+'／発表 '+stamp(d.result,d.resultApproximate)+'（'+upperGap(d)+'）。';});
 const extra=g.windows.length>1?['この試験の受付期間は別窓口：'+g.windows.map(w=>stamp(w.start)+'〜'+stamp(w.end)+(w.windowNote?'（'+w.windowNote+'）':'')).join('／')+'。間の空白は受付できません。']:[];
 if(g.otherHigher.length)extra.push('ほかの上位結果も確認：'+g.otherHigher.map(x=>x.school+' '+x.round+' '+stamp(x.start,x.approximate)).join('／')+'。');
 if(g.status==='entered')extra.push('出願済みの入力です。再出願は不要、受験票・必要書類を確認してください。');
 else if(g.kind==='advance')extra.push('上位校の結果を待つと間に合いません。併願する場合はそれぞれの締切までに先に出願してください。');
 else if(g.kind==='tight')extra.push('結果確認後に時間が少ないため、書類・支払い準備は先に。出願完了を保証しません。');
 else if(g.kind==='window')extra.push('発表後に出願できる予定です。受付期間・必要書類・支払い・完了条件を確認。');
 else extra.push('最新要項と出願状況を確認し、必要なら先に出願してください。');
 return [target,...a,...extra];
}
export function strategyCostText(g){
 const amount=g.fee==null?'検定料は未確認':'検定料 '+g.fee.toLocaleString('ja-JP')+'円（単回）';
 if(g.sameSchool&&!g.differentSchool)return amount+'。同校の複数回出願・合格後受験条件・割引や返金を学校要項で確認してください。';
 if(g.kind==='advance'||g.status==='entered')return amount+'。先に出願する場合は支払いが必要です。上位校に合格してこの試験を受験しない場合も、支払った検定料が費用負担として残る可能性があります。返金の有無・条件は学校要項で確認してください。'+(g.sameSchool?' 同校別回の共通費用や割引は別途確認。':'');
 return amount+'。出願する場合の費用・返金条件は学校要項で確認してください。';
}
// Prefer the actual application deadline day; otherwise the target exam/event
// visible in the chosen range. Exactly one annotation per target across all days.
function priority(row,group){const e=row.event;if(e.kind==='application'&&day(e.sourceEnd??e.end)===row.day)return 0;if(e.kind==='exam'&&row.day===group.examDate)return 1;if(e.kind==='application')return 2;if(e.kind==='result')return 3;return 4;}
export function attachDateStrategies(rows,groups){
 const out=rows.map(r=>({...r,event:{...r.event}})),unplaced=[];
 for(const g of groups){const found=out.filter(r=>r.event.roundId===g.toId).sort((a,b)=>priority(a,g)-priority(b,g)||a.day.localeCompare(b.day));if(!found.length){unplaced.push(g);continue;}found[0].event.strategy=g;}
 return {rows:out,unplaced};
}
export function attachHourlyStrategies(views,groups){
 const raw=views.flatMap((v,vi)=>v.events.map((event,ei)=>({day:v.day,vi,ei,event}))),attached=attachDateStrategies(raw,groups);const output=views.map(v=>({...v,decisions:[],events:[...v.events]}));for(const r of attached.rows)output[r.vi].events[r.ei]=r.event;
 return{views:output,unplaced:attached.unplaced};
}
