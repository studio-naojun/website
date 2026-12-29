import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import * as m from '../tools/admission-planner-v2/planner-ampm.mjs';
const c=JSON.parse(fs.readFileSync(new URL('../tools/admission-planner-v2/catalog.json',import.meta.url)));const r=id=>c.rounds.find(x=>x.id===id);const add=(p,id)=>m.addRound(p,r(id),c);const plan=(...ids)=>ids.reduce(add,m.createPlan());
const manual=(p,name,slot,arrival,finish,date='2028-02-01')=>m.makeManual(p,{name,date,slot,arrival,finish});const attach=(p,r)=>m.addRound({...p,manual:[...p.manual,r]},r,c);
test('real current bug: each February date permits only one morning and one afternoon',()=>{
 assert.throws(()=>add(plan('chuo-1'),'koka-1'),/午前/);assert.throws(()=>add(plan('koka-2'),'toin-1p'),/午後/);assert.equal(plan('chuo-1','koka-2').selected.length,2);assert.ok(m.advise(plan('chuo-1','koka-2'),c).some(x=>x.code==='travel'));
});
test('official afternoon interview reserves both slots; uncertain journey never assumed possible',()=>{
 assert.throws(()=>add(plan('futaba-1'),'koka-2'),/午後|面接/);assert.throws(()=>add(plan('koka-2'),'futaba-1'),/午後|面接/);
 const p=plan('azabu-1','denenchofu-p');assert.equal(p.selected.length,2);assert.ok(m.advise(p,c).some(x=>x.code==='travel'&&x.detail.includes('45分')));
});
test('manual cross-slot overlap, exact collision, reversed order and day block rejected',()=>{
 let p=m.createPlan(2028);let am=manual(p,'AM fixture','AM','08:40','15:30');p=attach(p,am);
 assert.throws(()=>attach(p,manual(p,'PM overlap','PM','15:00','17:30')),/重な|集合|終了/);assert.throws(()=>attach(p,manual(p,'PM equal','PM','15:30','17:30')),/重な|集合|終了/);assert.equal(attach(p,manual(p,'PM later','PM','16:00','17:30')).selected.length,2);
 let u=attach(m.createPlan(2028),manual(m.createPlan(2028),'unknown fixture','unknown',null,null));assert.throws(()=>attach(u,manual(u,'PM','PM',null,null)),/未確認/);
 const full=manual(m.createPlan(2028),'full','full','08:30','17:00');let f=attach(m.createPlan(2028),full);assert.throws(()=>attach(f,manual(f,'PM','PM','17:10','18:00')),/終日/);
 let unknownTime=attach(m.createPlan(2028),manual(m.createPlan(2028),'AM uncertain','AM',null,null));unknownTime=attach(unknownTime,manual(unknownTime,'PM uncertain','PM',null,null));assert.ok(m.advise(unknownTime,c).some(x=>x.code==='travel-unknown'));
});
test('legacy contradictory plan retained exactly, editing required and no silent deletion',()=>{
 const raw={...m.createPlan(),selected:['chuo-1','koka-1'],ranks:['koka','chuo'],applications:{'chuo-1':'entered'},step:3};const p=m.parseSaved(JSON.stringify(raw),c);assert.deepEqual(p.selected,raw.selected);assert.deepEqual(p.ranks,raw.ranks);assert.equal(p.applications['chuo-1'],'entered');assert.equal(p.step,1);assert.ok(m.selectionConflicts(p,c).length);const q=m.removeRound(p,'koka-1',c);assert.equal(m.selectionConflicts(q,c).length,0);assert.equal(q.applications['chuo-1'],'entered');
});
test('date viewport defaults Feb 1 independent of earlier preparation or January-only activity',()=>{
 const jan=m.buildSchedule(plan('urawa-1'),c).events;assert.equal(m.chartViewport(jan,2027).start,'2027-02-01');assert.equal(m.chartViewport([{start:'2027-01-01',end:'2027-01-07'}],2027).start,'2027-02-01');assert.equal(m.chartViewport([{start:'2027-01-01',end:'2027-01-07'}],2027).end,'2027-02-01');assert.equal(m.chartViewport(jan,2027,'2027-01-10').start,'2027-01-10');assert.equal(m.chartViewport([],2028).start,'2028-02-01');
 const p=m.parseSaved(JSON.stringify({...m.createPlan(),chartView:{scale:'day',date:'2027-01-10',count:2}}),c);assert.deepEqual(p.chartView,{scale:'day',date:'2027-01-10',count:2});
});

test('full-day choices persist and legacy invalid manual slots require explicit repair',()=>{
 const fullPlan=m.createPlan(2028),full=manual(fullPlan,'Full','full','08:30','17:00');
 const saved=attach(fullPlan,full);const restored=m.parseSaved(JSON.stringify(saved),c);
 assert.equal(restored.manual[0].dayBlock,true);assert.equal(m.examSlot(restored.manual[0]),'both');assert.deepEqual(restored.selected,saved.selected);
 assert.throws(()=>attach(restored,manual(restored,'Late','PM','18:00','19:00')),/終日/);
 const wrong=manual(fullPlan,'Old manual','AM','13:00','16:00');
 assert.throws(()=>attach(fullPlan,wrong),/枠と時刻/);
 const raw={...fullPlan,manual:[wrong],selected:[wrong.id],ranks:[wrong.schoolId],step:3};
 const normalized=m.parseSaved(JSON.stringify(raw),c);
 assert.deepEqual(normalized.selected,raw.selected);assert.equal(normalized.step,1);assert.equal(m.selectionConflicts(normalized,c)[0].code,'slot-time');
});

test('January known clashes and exact boundaries are rejected while valid or uncertain times retain the original picker',()=>{
 for(const [a,b] of [['kaichi-1','sakae-1'],['omiya-1a','sakae-1'],['kaichi-2','sakae-2'],['kaichi-3','sakae-3'],['urawa-1','omiya-4']]){
  assert.throws(()=>add(plan(a),b),/重な|同時/);assert.throws(()=>add(plan(b),a),/重な|同時/);
 }
 assert.throws(()=>add(plan('omiya-1a'),'omiya-1b'),/択一/);
 const valid=plan('kaichi-2','kaichi-math');assert.equal(valid.selected.length,2);assert.ok(m.advise(valid,c).some(x=>x.code==='travel'));
 const day='2028-01-10',p=m.createPlan(2028),a=manual(p,'AM Jan','AM','08:40','12:30',day),one=attach(p,a);
 assert.throws(()=>attach(one,manual(one,'Exact boundary','PM','12:30','14:00',day)),/重な|同時/);
 assert.throws(()=>attach(one,manual(one,'Known start only','PM','12:00',null,day)),/重な|同時/);
 assert.throws(()=>attach(one,manual(one,'Same start','unknown','08:40',null,day)),/重な|同時/);
 const unknown=attach(one,manual(one,'Unknown January','unknown',null,null,day));
 assert.equal(unknown.selected.length,2);assert.ok(m.advise(unknown,c).some(x=>x.code==='travel-unknown'));
});

test('January legacy conflict is retained for manual repair without losing entered status or rank',()=>{
 const original={...m.createPlan(),selected:['kaichi-1','sakae-1'],ranks:['sakae','kaichi'],applications:{'kaichi-1':'entered','sakae-1':'not-entered'},step:3};
 const p=m.parseSaved(JSON.stringify(original),c);
 assert.equal(p.step,1);assert.deepEqual(p.selected,original.selected);assert.deepEqual(p.ranks,original.ranks);assert.deepEqual(p.applications,original.applications);
 assert.equal(m.selectionConflicts(p,c)[0].code,'time-overlap');
 const repaired=m.removeRound(p,'sakae-1',c);assert.equal(m.selectionConflicts(repaired,c).length,0);assert.equal(repaired.applications['kaichi-1'],'entered');
});
