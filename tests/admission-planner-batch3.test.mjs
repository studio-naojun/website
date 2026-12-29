import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import * as m from '../tools/admission-planner-v2/planner-growth.mjs';
const dir=new URL('../tools/admission-planner-v2/',import.meta.url),read=n=>JSON.parse(fs.readFileSync(new URL(n,dir),'utf8'));
test('batch3 is append-only, coverage by region and unknown fields are auditable',()=>{
 const base=read('catalog-growth.json'),c=read('catalog-growth2.json');assert.ok(c.schools.length>=185);assert.ok(c.rounds.length>base.rounds.length);assert.deepEqual(c.schools.slice(0,base.schools.length),base.schools);assert.deepEqual(c.rounds.slice(0,base.rounds.length),base.rounds);
 assert.deepEqual(m.validateCatalog(c),[]);assert.equal(new Set(c.schools.map(s=>s.name)).size,c.schools.length);assert.equal(c.coverage.regions.reduce((n,r)=>n+r.schools,0),c.schools.length);assert.equal(c.coverage.regions.reduce((n,r)=>n+r.denominator,0),294);assert.ok(c.coverage.regions.every(r=>r.schools<=r.denominator));assert.deepEqual(c.difficulty,[]);
 assert.equal(c.rounds.filter(r=>m.eligible(r,m.createPlan(2028),c)).length,0);
 for(const r of c.rounds.filter(r=>r.source.level==='prefecture')){assert.equal(r.arrival,null);assert.equal(r.finish,null);assert.equal(r.venue,null);assert.ok(r.events.every(e=>e.amount===null&&(!e.start||e.start.length===10)&&(!e.end||e.end.length===10)));if(c.schools.find(s=>s.id===r.schoolId).area==='東京')assert.match(r.events.find(e=>e.kind==='application').label,/原則郵送/)}
});
test('2027 evidence, one-time deposit and final deadline are separate; years not extrapolated',()=>{
 const c=read('catalog-growth2.json'),r=id=>c.rounds.find(x=>x.id===id);assert.equal(r('wasedajg-1').events.find(e=>e.kind==='document').end,'2027-01-14');assert.equal(r('caritas-3e').slot,'PM');assert.equal(r('caritas-3e').events.find(e=>e.label.includes('英語資格証書')).end,'2027-01-28');assert.equal(r('chuoyokohama-2').events.filter(e=>e.kind==='application').length,2);assert.equal(r('chuoyokohama-2').events.filter(e=>e.kind==='application')[1].start,'2027-02-01T22:00');
 assert.equal(r('keiosfc-1').examDate,'2027-02-02');assert.equal(c.rounds.filter(x=>x.schoolId==='keiosfc').length,1);assert.ok(r('keiosfc-1').events.some(e=>e.label.includes('二次試験')&&e.start==='2027-02-04'));
 assert.ok(r('narita-2').events.some(e=>e.kind==='payment'&&e.end==='2027-01-22'));assert.ok(r('narita-2').events.some(e=>e.kind==='payment'&&e.end==='2027-02-04'));
 const p=m.addRound(m.createPlan(2027),r('hongo-2'),c);assert.equal(m.examSlot(r('hongo-2')),'unknown');assert.equal(m.candidateIssue(p,r('yokojogakuin-10'),c).code,'unknown-slot');
});
test('physical asset release and new storage do not overwrite old user plans',()=>{
 const html=fs.readFileSync(new URL('index.html',dir),'utf8'),app=fs.readFileSync(new URL('app-growth9-chart-detail.mjs',dir),'utf8');assert.match(html,/app-growth9-chart-detail\.mjs\?v=13/);assert.match(app,/catalog-growth4\.json/);assert.match(app,/growth:3/);assert.match(app,/growth:2/);assert.match(app,/growth:1/);assert.match(app,/expanded:1/);assert.doesNotMatch(app,/sendBeacon|naojun-metrics/);
});
test('distinct official windows calculate from final deadline without inventing open gap; qualifying result not treated as admission',async()=>{
 const h=await import(new URL('hourly-growth2.mjs',dir));const c=read('catalog-growth2.json'),r=id=>c.rounds.find(x=>x.id===id);
 let p=m.createPlan();p=m.addRound(p,r('chuoyokohama-1'),c);p=m.addRound(p,r('chuoyokohama-2'),c);
 const a=h.applicationDecisions(p,c).find(d=>d.fromId==='chuoyokohama-1'&&d.toId==='chuoyokohama-2');assert.equal(a.relation,'window');assert.equal(a.deadline,'2027-02-02T14:00');assert.equal(a.gap,960);assert.equal(a.usable,960);assert.equal(a.windows.length,2);const events=m.buildSchedule(p,c).events;assert.equal(h.hourlyDay(events,[a],'2027-01-30').events.filter(e=>e.roundId==='chuoyokohama-2'&&e.kind==='application').length,0);const on=h.hourlyDay(events,[a],'2027-02-01').events.find(e=>e.roundId==='chuoyokohama-2'&&e.kind==='application');assert.equal(on.start,1320);
 p=m.createPlan();p=m.addRound(p,r('keiosfc-1'),c);p=m.addRound(p,r('hosei-3'),c);const b=h.applicationDecisions(p,c).find(d=>d.fromId==='keiosfc-1');assert.equal(b.result,'2027-02-04');assert.equal(b.relation,'unknown');assert.equal(r('keiosfc-1').events.filter(e=>e.kind==='result').length,1);
});
