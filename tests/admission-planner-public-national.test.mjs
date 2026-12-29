import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';const dir=new URL('../tools/admission-planner-v2/',import.meta.url);
const old=JSON.parse(fs.readFileSync(new URL('catalog-growth3.json',dir),'utf8'));
const mod=await import(new URL('planner-growth4.mjs',dir));
const fake=(id,date,fields={})=>({id,schoolId:id,year:2027,examDate:date,slot:'AM',status:'official',source:{level:'school'},events:[],...fields});
test('no cross-school public enrollment where an official restriction applies; national and private remain distinct',()=>{
 const a=fake('a','2027-01-20',{institution:'public',publicRestriction:'all-public'}),b=fake('b','2027-02-03',{institution:'public'}),n=fake('n','2027-02-03',{institution:'national'}),p=fake('p','2027-02-03');
 assert.equal(mod.pairSelectionIssue(a,b)?.code,'public-application');assert.equal(mod.pairSelectionIssue(a,n),null);assert.equal(mod.pairSelectionIssue(a,p),null);
});
test('metro policy rejects other metro/kudan schools but preserves same-school conditional special/general applications',()=>{
 const a=fake('a','2027-02-01',{institution:'public',publicRestriction:'metro-group'}),b=fake('b','2027-02-03',{institution:'public',publicRestriction:'metro-group'}),same=fake('a-2','2027-02-03',{schoolId:'a',institution:'public',publicRestriction:'metro-group'});
 assert.equal(mod.pairSelectionIssue(a,b)?.code,'public-application');assert.equal(mod.pairSelectionIssue(a,same),null);
});
test('prior-year first-stage candidate cannot be added as a new ordinary exam without confirmed qualification',()=>{
 const source=old.schools[0].source,base={...old,schools:[...old.schools,{id:'second',name:'テスト二次',gender:'coed',area:'千葉',source}],rounds:[...old.rounds,fake('second','2027-01-24',{prerequisite:'12月一次通過者のみ',institution:'public'})]},r=base.rounds.at(-1);let p=mod.createPlan();
 assert.equal(mod.candidateIssue(p,r,base)?.code,'prior-stage');assert.throws(()=>mod.addRound(p,r,base));
 assert.equal(typeof mod.confirmPriorStage,'function');p=mod.confirmPriorStage(p,r,base,true);assert.equal(mod.candidateIssue(p,r,base),null);p=mod.addRound(p,r,base);assert.equal(mod.parseSaved(JSON.stringify(p),base).selected.includes(r.id),true);
 const oldPlan={...p,priorStages:[]};assert.ok(mod.selectionConflicts(mod.parseSaved(JSON.stringify(oldPlan),base),base).some(x=>x.code==='prior-stage'));
});

const c=JSON.parse(fs.readFileSync(new URL('catalog-growth4.json',dir),'utf8')),rd=id=>c.rounds.find(r=>r.id===id);
test('official 35 public/national school identities, evidence, all previous private records unchanged',()=>{
 assert.deepEqual(mod.validateCatalog(c),[]);assert.equal(c.schools.length,328);assert.equal(c.rounds.length,1548);
 assert.deepEqual(c.schools.slice(0,old.schools.length),old.schools);assert.deepEqual(c.rounds.slice(0,old.rounds.length),old.rounds);
 assert.equal(new Set(c.schools.map(s=>s.id)).size,328);assert.equal(new Set(c.rounds.map(s=>s.id)).size,1548);
 assert.equal(c.schools.filter(s=>s.institution==='public').length,23);assert.equal(c.schools.filter(s=>s.institution==='national').length,12);
 assert.equal(c.coverage.regions.reduce((v,r)=>v+r.schools,0),293);assert.equal(c.coverage.regions.reduce((v,r)=>v+r.denominator,0),294);
 assert.equal(c.coverage.publicNational.conditionalOnly,4);assert.equal(c.rounds.filter(r=>r.prerequisite).length,4);
 assert.notEqual(rd('metro-musashi-general').schoolId,old.schools.find(s=>s.id==='musashi').id);
 for(const r of c.rounds.slice(old.rounds.length)){assert.equal(r.year,2027);assert.match(r.source.url,/^https:\/\//);assert.equal(r.source.level,'school');assert.ok(r.requirements);assert.ok(r.events.some(e=>e.kind==='result'));assert.ok(r.events.some(e=>e.kind==='application'));}
});
test('actual public/national co-application constraints and multi-stage gate',()=>{
 const a=rd('koishikawa-general'),b=rd('kudan-b'),k=rd('sagamihara-pref-1'),n=rd('ocha-national-return'),u=rd('urawa-public-1'),o=rd('omiya-public-1');
 assert.equal(mod.pairSelectionIssue(a,b).code,'public-application');assert.equal(mod.pairSelectionIssue(k,u).code,'public-application');assert.equal(mod.pairSelectionIssue(k,n),null);assert.equal(mod.pairSelectionIssue(u,o),null);
 let p=mod.addRound(mod.addRound(mod.createPlan(),u,c),o,c);assert.ok(mod.advise(p,c).some(x=>x.code==='conditional-choice'));assert.ok(mod.buildSchedule(p,c).events.some(e=>e.kind==='exam'&&e.condition&&e.start==='2027-01-23'));
 for(const id of ['chiba-pref-second','tokatsu-pref-second','inage-public-2','chiba-u-national-2']){const r=rd(id);let p=mod.createPlan();assert.equal(mod.candidateIssue(p,r,c)?.code,'prior-stage');p=mod.confirmPriorStage(p,r,c,true);p=mod.addRound(p,r,c);assert.ok(p.selected.includes(id));assert.ok(mod.buildSchedule(p,c).events.some(e=>e.kind==='exam'&&e.start.slice(0,7)==='2026-12'));assert.ok(!mod.removeRound(p,id,c).priorStages.includes(id))}
});
test('source-confirmed dates and distinct special application windows',()=>{
 const h=rd('hakuo-return');assert.deepEqual(h.events.filter(e=>e.kind==='application').map(e=>[e.start,e.end]),[['2027-01-08T09:00','2027-01-08T15:00'],['2027-01-12T09:00','2027-01-12T12:00']]);
 const k=rd('komaba-national-1');assert.equal(k.examDate,'2027-02-03');assert.ok(k.events.some(e=>e.kind==='exam'&&e.condition));
 const j=rd('chiba-u-national-2');assert.equal(j.examDate,'2027-01-20');assert.ok(j.events.some(e=>e.kind==='result'&&e.start?.startsWith('2027-01-25')));
 assert.equal(rd('minamitama-general').finish,'11:00');assert.equal(rd('kudan-a').events.find(e=>e.kind==='payment').amount,5650);assert.equal(rd('kudan-b').events.find(e=>e.kind==='payment').amount,56500);
});
test('lunch closure is not drawn as a continuous confirmation window',()=>{
 for(const id of ['urawa-public-1','omiya-public-1','kawaguchi-public-1']){
  const rows=rd(id).events.filter(e=>e.kind==='document'&&e.start?.startsWith('2027-02-04'));
  assert.equal(rows.length,2);assert.equal(rows[0].end,'2027-02-04T12:00');assert.equal(rows[1].start,'2027-02-04T13:00');assert.ok(rows[0].optional);assert.ok(!rows[1].optional);
 }
});
