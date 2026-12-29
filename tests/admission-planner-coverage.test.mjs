import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as m from '../tools/admission-planner-v2/planner-expanded.mjs';
const dir=new URL('../tools/admission-planner-v2/',import.meta.url);
const read=name=>JSON.parse(fs.readFileSync(new URL(name,dir),'utf8'));
const original=read('catalog.json'),expanded=fs.existsSync(new URL('catalog-expanded.json',dir))?read('catalog-expanded.json'):original;
const byId=id=>expanded.rounds.find(r=>r.id===id);
test('three requested 2027 schools appear in each official general round with exact February 2 AM dates',()=>{
 const expected={senzoku:['1-AM','2-AM'],kichijo:['1-AM','2-AM'],otsuma:['1-AM','1-PM','2-AM','3-AM']};
 for(const [id,dates] of Object.entries(expected)){
  const school=expanded.schools.find(s=>s.id===id);assert.ok(school,'missing '+id);
  const actual=expanded.rounds.filter(r=>r.schoolId===id);
  assert.deepEqual(actual.map(r=>Number(r.examDate.slice(8))+'-'+r.slot).sort(),dates.sort());
  const second=actual.find(r=>r.examDate==='2027-02-02'&&r.slot==='AM');
  assert.ok(second);assert.ok(m.eligible(second,m.createPlan(2027),expanded));
  assert.equal(m.candidateIssue(m.createPlan(2027),second,expanded),null);
  assert.equal(m.addRound(m.createPlan(2027),second,expanded).selected[0],second.id);
  assert.ok(second.events.find(e=>e.kind==='application'&&e.end));assert.ok(second.events.find(e=>e.kind==='result'&&e.start));assert.ok(second.events.find(e=>e.kind==='payment'&&(e.end||e.start)));
  assert.equal(second.year,2027);assert.equal(second.status,'official');assert.ok(second.source.url.startsWith('https://'));
 }
});
test('new catalog preserves all previously published facts and never imports next-year guesses or scores',()=>{
 assert.ok(expanded.schools.length>original.schools.length);assert.ok(expanded.rounds.length>original.rounds.length);
 for(const s of original.schools)assert.deepEqual(expanded.schools.find(x=>x.id===s.id),s);
 for(const r of original.rounds)assert.deepEqual(byId(r.id),r);
 assert.deepEqual(expanded.difficulty,[]);assert.deepEqual(m.validateCatalog(expanded),[]);
 assert.ok(expanded.rounds.every(r=>r.year===2027));assert.equal(expanded.rounds.filter(r=>m.eligible(r,m.createPlan(2028),expanded)).length,0);
 for(const r of expanded.rounds){assert.ok(r.events.some(e=>e.kind==='application'),'application event '+r.id);assert.ok(r.events.some(e=>e.kind==='result'),'result event '+r.id);assert.ok(r.events.some(e=>e.kind==='payment'),'payment event '+r.id);}
});
test('each added official round is reachable on its actual slot without confusing applicants with other dates',()=>{
 for(const r of expanded.rounds.filter(r=>!original.rounds.some(x=>x.id===r.id))){const p=m.createPlan(2027);assert.equal(m.candidateIssue(p,r,expanded),null,r.id);assert.equal(m.addRound(p,r,expanded).selected[0],r.id);assert.ok(m.buildSchedule(m.addRound(p,r,expanded),expanded).events.some(e=>e.kind==='exam'&&e.start?.slice(0,10)===r.examDate));}
 assert.ok(expanded.rounds.filter(r=>r.examDate==='2027-02-02'&&r.slot==='AM').length>=9);
 for(const day of [1,2,3,4,5])for(const slot of ['AM','PM'])assert.ok(expanded.rounds.some(r=>r.examDate==='2027-02-0'+day&&r.slot===slot),day+' '+slot);
 assert.equal(byId('kichijo-2').finish,'12:25');assert.match(byId('kichijo-2').notes,/科目終了12:15/);

});
test('active HTML points to a distinct new app and new catalog; old published app stays available',()=>{
 const html=fs.readFileSync(new URL('index.html',dir),'utf8');assert.match(html,/app-growth9-chart-detail\.mjs\?v=13/);
 const app=fs.readFileSync(new URL('app-growth9-chart-detail.mjs',dir),'utf8');assert.match(app,/catalog-growth4\.json/);assert.match(app,/data-manual-missing/);assert.doesNotMatch(app,/sendBeacon|naojun-metrics/);
});
test('independently checked deadlines and mandatory attendance cannot regress',()=>{
 assert.equal(byId('megurome-1').name,'第1回 4科');assert.equal(byId('megurome-3').name,'第3回 4科');
 assert.equal(byId('shukuyono-med').finish,'16:25');assert.equal(byId('shukuyono-1').finish,'12:35');assert.equal(byId('shukuyono-2').finish,'12:15');
 for(const r of expanded.rounds.filter(x=>x.schoolId==='tcutodo')){assert.ok(r.events.some(e=>e.label.includes('延納届')&&e.end==='2027-02-04T10:00'));assert.ok(r.events.some(e=>e.kind==='payment'&&e.end==='2027-02-10T13:00'));}
 assert.ok(byId('jindaif-1').events.some(e=>e.label.includes('J_DES利用者')&&e.end==='2027-01-25T23:59'&&e.condition));
 for(const id of ['jindaif-2','jindaif-3'])assert.ok(!JSON.stringify(byId(id)).includes('J_DES'));
 assert.equal(byId('otsuma-2').events.find(e=>e.kind==='payment').amount,null);
 assert.ok(byId('yamawaki-a-eng').requirements.includes('2024年度第1回'));
});
