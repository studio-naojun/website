import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
const dir=new URL('../tools/admission-planner-v2/',import.meta.url),read=n=>JSON.parse(fs.readFileSync(new URL(n,dir),'utf8'));
test('private 294 official population accounted for, outside-window school explicitly not selectable, existing catalog preserved',async()=>{
 const m=await import(new URL('planner-growth3.mjs',dir)),base=read('catalog-growth2.json'),c=read('catalog-growth3.json');
 assert.equal(c.schools.length,293);assert.ok(c.rounds.length>1450);assert.deepEqual(c.schools.slice(0,base.schools.length),base.schools);assert.deepEqual(c.rounds.slice(0,base.rounds.length),base.rounds);assert.deepEqual(m.validateCatalog(c),[]);assert.equal(new Set(c.schools.map(s=>s.name)).size,c.schools.length);for(const r of c.rounds.slice(base.rounds.length)){assert.equal(m.candidateIssue(m.createPlan(2027),r,c),null,r.id);assert.ok(m.buildSchedule(m.addRound(m.createPlan(2027),r,c),c).events.some(e=>e.kind==='exam'&&e.start?.slice(0,10)===r.examDate),r.id);if(r.source.level==='prefecture'){assert.equal(r.arrival,null);assert.equal(r.finish,null);assert.ok(r.events.every(e=>e.amount===null&&(!e.start||e.start.length===10)&&(!e.end||e.end.length===10)),r.id)}}
 assert.deepEqual(c.coverage.regions.map(x=>[x.area,x.schools,x.denominator]),[['東京',179,180],['神奈川',56,56],['埼玉',32,32],['千葉',26,26]]);
 assert.equal(c.coverage.outsideWindow.length,1);assert.equal(c.coverage.outsideWindow[0].id,'sacred-heart');assert.equal(c.coverage.outsideWindow[0].examDate,'2026-12-21');assert.equal(c.rounds.some(x=>x.schoolId==='sacred-heart'),false);
 assert.equal(c.rounds.filter(r=>m.eligible(r,m.createPlan(2028),c)).length,0);assert.deepEqual(c.difficulty,[]);
});
test('required consecutive exam days reserve second day; conditional second stage warns but does not reject unrelated alternatives',async()=>{
 const m=await import(new URL('planner-growth3.mjs',dir)),c=read('catalog-growth3.json'),r=id=>c.rounds.find(x=>x.id===id);
 let p=m.addRound(m.createPlan(),r('wakabato-1'),c);
 assert.equal(m.candidateIssue(p,r('senzoku-2'),c).code,'multi-day');assert.ok(m.mandatoryExamDates(r('wakabato-1')).includes('2027-02-02'));
 assert.equal(m.candidateIssue(m.addRound(m.createPlan(),r('kunion-1'),c),r('senzoku-2'),c).code,'multi-day');
 assert.equal(r('kunion-1').events.find(e=>e.kind==='exam').start,'2027-02-02T09:00');assert.equal(r('kunion-1').events.find(e=>e.kind==='payment').amount,727600);
 const legacy={...p,selected:['wakabato-1','senzoku-2'],ranks:['wakabato','senzoku']};assert.equal(m.parseSaved(JSON.stringify(legacy),c).selected.length,2);assert.ok(m.selectionConflicts(m.parseSaved(JSON.stringify(legacy),c),c).length);
 p=m.addRound(m.createPlan(),r('keio-chutobu-1'),c);assert.equal(m.candidateIssue(p,r('buzanjo-5p'),c),null);p=m.addRound(p,r('buzanjo-5p'),c);assert.ok(m.advise(p,c).some(x=>x.code==='conditional-exam'&&x.ids.includes('keio-chutobu-1')));
 assert.ok(m.buildSchedule(p,c).events.some(e=>e.roundId==='keio-chutobu-1'&&e.kind==='result'&&e.start==='2027-02-06T15:00'));
 const m2=m.addRound(m.createPlan(),r('tokyomirai-1'),c);assert.equal(m.candidateIssue(m2,r('tokyomirai-2'),c).code,'exclusive');
});
test('verified Chiba and condition-specific deadlines stay distinct',async()=>{
 const h=await import(new URL('hourly-growth3.mjs',dir)),m=await import(new URL('planner-growth3.mjs',dir)),c=read('catalog-growth3.json'),r=id=>c.rounds.find(x=>x.id===id);
 assert.equal(r('tokito-1').events.find(e=>e.kind==='payment').end,null);assert.equal(r('tokito-1').events.find(e=>e.kind==='payment').amount,300000);
 assert.equal(r('saniku-1').events.find(e=>e.kind==='payment').end,'2027-02-11');
 let p=m.addRound(m.createPlan(),r('jishukan-a1'),c);p=m.addRound(p,r('jishukan-b1'),c);const d=h.applicationDecisions(p,c).find(x=>x.fromId==='jishukan-a1');assert.equal(d.windows.length,2);assert.equal(d.deadline,'2027-02-02T08:30');assert.equal(d.gap,1050);assert.equal(d.usable,1050);
 const q=m.addRound(m.createPlan(),r('teisei-1'),c);assert.equal(m.candidateIssue(q,r('teisei-1p'),c).code,'exclusive');
});
