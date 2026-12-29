import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {createPlan,addRound,removeRound,parseSaved,buildSchedule,makeManual} from '../tools/admission-planner-v2/planner-ampm.mjs';
import {compareDeadline,applicationDecisions,hourlyDay,chartDays,setApplicationStatus} from '../tools/admission-planner-v2/hourly-growth2.mjs';
const c=JSON.parse(readFileSync(new URL('../tools/admission-planner-v2/catalog.json',import.meta.url)));
const plan=(...ids)=>ids.reduce((p,id)=>addRound(p,c.rounds.find(r=>r.id===id),c),createPlan());
const decision=(...ids)=>applicationDecisions(plan(...ids),c)[0];
const result=(start,approximate=false)=>({start,approximate});const application=(end,start='2027-01-01T09:00',approximate=false)=>({start,end,approximate});
test('official exact next-preference gaps, waiting for a loss is conditional',()=>{
 assert.equal(decision('chuo-1','hosei-2').gap,360);assert.equal(decision('chuo-1','hosei-2').relation,'window');
 assert.equal(decision('denenchofu-3','hosei-3').gap,-480);assert.equal(decision('denenchofu-3','hosei-3').relation,'late');
 assert.equal(decision('ichikawa-2','hosei-3').gap,-300);
});
test('same minute, tight and cross-day are distinct; post-result opening limits usable window',()=>{
 assert.equal(compareDeadline(result('2027-02-02T12:00'),application('2027-02-02T12:00')).relation,'same');
 assert.equal(compareDeadline(result('2027-02-02T10:31'),application('2027-02-02T12:00')).gap,89);
 assert.equal(compareDeadline(result('2027-02-02T10:31'),application('2027-02-02T12:00')).relation,'tight');
 assert.equal(compareDeadline(result('2027-02-02T23:30'),application('2027-02-03T00:15')).gap,45);
 const opened=compareDeadline(result('2027-02-02T08:00'),application('2027-02-02T12:00','2027-02-02T11:30'));assert.equal(opened.gap,240);assert.equal(opened.usable,30);assert.equal(opened.relation,'tight');
});
test('date-only and approximate are not exact nor drawn as midnight; missing is unknown',()=>{
 for(const [r,a] of [[result('2027-02-02'),application('2027-02-02T12:00')],[result('2027-02-02T06:00',true),application('2027-02-03T12:00')],[result('2027-02-02T06:00'),application('2027-02-02')],[result(null),application('2027-02-02T12:00')]]){let x=compareDeadline(r,a);assert.equal(x.relation,'unknown');assert.equal(x.gap,null)}
 let d=hourlyDay(buildSchedule(plan('hosei-1'),c).events,[],'2027-02-01');assert.ok(d.events.some(x=>x.kind==='result'&&x.start==null&&x.precision==='date'));
});
test('only adjacent different-school rounds, statuses persist and never assert completion',()=>{
 let p=plan('chuo-1','chuo-2','hosei-2','hosei-3','urawa-1');let a=applicationDecisions(p,c);assert.ok(a.filter(x=>x.adjacent).length===6);assert.ok(a.every(x=>x.toRank>x.fromRank||x.sameSchool&&x.toRank===x.fromRank));assert.ok(a.filter(x=>!x.adjacent&&!x.sameSchool).every(x=>x.relation!=='window'));assert.ok(a.some(x=>x.fromId==='chuo-1'&&x.toId==='chuo-2'&&x.sameSchool));assert.ok(a.every(x=>x.status==='unknown'));
 p=setApplicationStatus(p,'hosei-2','entered');p=setApplicationStatus(p,'hosei-3','not-entered');assert.ok(applicationDecisions(p,c).filter(x=>x.toId==='hosei-2').every(x=>x.status==='entered'));
 let saved=parseSaved(JSON.stringify(p),c);assert.equal(saved.applications['hosei-2'],'entered');assert.equal(saved.applications['hosei-3'],'not-entered');assert.deepEqual(parseSaved(JSON.stringify({...p,applications:{'bad':'entered','hosei-2':'invalid'}}),c).applications,{});
 assert.ok(!removeRound(saved,'hosei-2',c).applications['hosei-2']);assert.deepEqual(parseSaved(JSON.stringify({...p,applications:undefined}),c).applications,{});
});
test('day clipping preserves one-hour axes, unknown date area and cross-midnight comparison',()=>{
 let p=plan('denenchofu-3','hosei-3'),s=buildSchedule(p,c);let ds=applicationDecisions(p,c);let d=hourlyDay(s.events,ds,'2027-02-04');assert.ok(d.decisions.some(x=>x.deadlineMinute===720&&x.resultMinute===1200&&x.relation==='late'));
 const a=hourlyDay([{id:'x',kind:'application',start:'2027-02-02T12:00',end:'2027-02-03T12:00'}],[],'2027-02-03');assert.equal(a.events[0].start,0);assert.equal(a.events[0].end,720);assert.ok(a.events[0].continuesBefore);
 const q=hourlyDay([{id:'x',kind:'result',start:'2027-02-02T12:00',approximate:true}],[],'2027-02-02');assert.equal(q.events[0].start,null);assert.equal(q.events[0].precision,'approximate');
 assert.deepEqual(chartDays('2027-01-31',3),['2027-01-31','2027-02-01','2027-02-02']);
});

test('additional official cases and two separate Chuo application windows',()=>{
 const expected=[['urawa-1','ichikawa-1',360,'window'],['toin-1p','kyoritsu-2',59,'tight'],['denenchofu-3','meihachi-3',-480,'late'],['denenchofu-1','meihachi-2',900,'window'],['shibumaku-1','chuo-1',null,'unknown'],['kaichi-2','omiya-2',null,'unknown'],['hosei-2','ichikawa-2',null,'unknown']];
 for(const [a,b,gap,relation] of expected){const x=decision(a,b);assert.equal(x.gap,gap,a+' to '+b);assert.equal(x.relation,relation,a+' to '+b)}
 let p=plan('chuo-2'),s=buildSchedule(p,c);let a=hourlyDay(s.events,[],'2027-01-24').events.filter(e=>e.kind==='application');assert.equal(a.length,1);assert.equal(a[0].end,840);a=hourlyDay(s.events,[],'2027-01-25').events.filter(e=>e.kind==='application');assert.equal(a.length,1);assert.equal(a[0].start,0);assert.match(a[0].label,/当日持参/);
});

test('midnight deadlines appear in their stated day and distant comparisons retain exact other endpoint',()=>{
 const e=hourlyDay([{id:'a',kind:'application',start:'2027-02-02T09:00',end:'2027-02-03T00:00'}],[],'2027-02-03').events[0];assert.equal(e.start,0);assert.equal(e.end,0);assert.equal(e.point,true);
 const x={...compareDeadline(result('2027-01-20T10:00'),application('2027-02-05T12:00')),result:'2027-01-20T10:00',deadline:'2027-02-05T12:00'};const v=hourlyDay([], [x], '2027-02-02').decisions[0];assert.equal(v.resultMinute,null);assert.equal(v.deadlineMinute,null);assert.equal(v.result,x.result);assert.equal(v.deadline,x.deadline);assert.equal(v.continuesBefore,true);assert.equal(v.continuesAfter,true);
});
