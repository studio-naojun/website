import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateCatalog, createPlan, addRound, removeRound, moveRank, selectedRounds, buildSchedule, advise, alternatives, difficultyReference, parseSaved, makeManual, validExamDate, timelineBounds, formatStamp} from '../tools/admission-planner-v2/planner-ampm.mjs';
const catalog=JSON.parse(readFileSync(new URL('../tools/admission-planner-v2/catalog.json',import.meta.url)));
const r=(id)=>catalog.rounds.find(x=>x.id===id);
const add=(p,id)=>addRound(p,r(id),catalog);
test('catalog official sources date precision, breadth and no future-year guesses',()=>{
 assert.deepEqual(validateCatalog(catalog),[]); assert.ok(catalog.schools.length>=20);
 assert.ok(catalog.rounds.every(r=>r.year===2027 && r.source.url.startsWith('https://') && r.source.checked==='2026-12-29'));
 assert.ok(catalog.rounds.filter(r=>r.examDate.startsWith('2027-01')).length>=10);
 assert.ok(catalog.rounds.some(r=>r.events.some(e=>e.condition)));
});
test('Jan and Feb boundaries, max two sessions a day and gender filtering',()=>{
 assert.equal(validExamDate('2027-01-31',2027),true);
 assert.equal(validExamDate('2027-02-06',2027),false);
 assert.equal(validExamDate('2027-02-30',2027),false);
 assert.equal(validExamDate('2027-01-10',2028),false);
 let p=createPlan(2027);p=add(p,'chuo-1');p=add(p,'koka-2');
 assert.throws(()=>add(p,'futaba-1'),/2/);
 assert.throws(()=>add(createPlan(2028),'chuo-1'),/年度/);
 p={...createPlan(2027),gender:'boys'};assert.throws(()=>add(p,'futaba-1'),/対象/);
});
test('same-school choice shares rank; incompatible alternate session cannot both enter',()=>{
 let p=createPlan(2027);p=add(p,'chuo-1');p=add(p,'chuo-2');p=add(p,'hosei2-1');
 assert.deepEqual(p.ranks,['chuo','hosei2']);p=moveRank(p,'hosei2',-1);
 assert.deepEqual(p.ranks,['hosei2','chuo']);p=removeRound(p,'chuo-1',catalog);
 assert.deepEqual(p.ranks,['hosei2','chuo']);
 p=add(p,'omiya-1a');assert.throws(()=>add(p,'omiya-1b'),/択一/);
 assert.deepEqual(selectedRounds(p,catalog).map(x=>x.id).sort(),['chuo-2','hosei2-1','omiya-1a']);
});
test('official conditional payments preserve standard and extension deadlines',()=>{
 let p=add(createPlan(2027),'urawa-1');
 const {events}=buildSchedule(p,catalog);
 assert.ok(events.some(e=>e.kind==='extension'&&e.end==='2027-01-20T16:00'));
 assert.ok(events.some(e=>e.kind==='payment'&&e.end==='2027-01-20T16:00'&&e.condition));
 assert.ok(events.some(e=>e.kind==='payment'&&e.end==='2027-02-03T16:00'&&e.condition));
 assert.ok(events.some(e=>e.kind==='payment'&&e.end==='2027-02-06T16:00'));
});
test('unknown result and exact date not converted to arbitrary clock; preparation distinct',()=>{
 let p=add(createPlan(2027),'hosei-1');
 const s=buildSchedule(p,catalog);
 assert.ok(s.events.some(e=>e.kind==='result'&&e.start==='2027-02-01'&&e.end===null));
 assert.ok(s.events.some(e=>e.kind==='prepare'));
 assert.ok(s.unknowns.some(e=>e.label.includes('試験終了')));
});
test('same-day overlap flagged; non-overlap still requires travel check; lower school deadline before desired result flagged',()=>{
 let p=parseSaved(JSON.stringify({...createPlan(2027),selected:['chuo-1','futaba-1'],ranks:['chuo','futaba'],step:3}),catalog);
 assert.equal(p.step,1);assert.ok(advise(p,catalog).some(x=>x.code==='selection-conflict'));assert.throws(()=>add(add(createPlan(2027),'chuo-1'),'futaba-1'),/午後面接/);
 p=add(add(createPlan(2027),'chuo-1'),'koka-2');
 assert.ok(advise(p,catalog).some(x=>x.code==='travel'));
 p=add(add(createPlan(2027),'chuo-1'),'urawa-1');
 assert.ok(advise(p,catalog).some(x=>x.code==='payment-before-result'));
});
test('alternatives same year only, no mutation or often conflicting replacement',()=>{
 const p=add(createPlan(2027),'chuo-1');const raw=JSON.stringify(p);
 const a=alternatives(p,catalog,'chuo-1');
 assert.ok(a.some(x=>x.round.id==='chuo-2'));assert.equal(JSON.stringify(p),raw);
 assert.equal(alternatives(createPlan(2028),catalog,'chuo-1').length,0);
});
test('difficulty adapter uses matching verified and publishable mock only, no production table',()=>{
 const p={...createPlan(2027),provider:'sapix',band:'50-54'};
 const record={schoolId:'chuo',roundId:'chuo-1',year:2027,provider:'sapix',range:[55,59],permission:'verified-publishable',source:'https://example.test/mock'};
 assert.equal(difficultyReference(p,r('chuo-1'),[]),null);
 assert.equal(difficultyReference(p,r('chuo-1'),[{...record,permission:'unknown'}]),null);
 assert.equal(difficultyReference({...p,provider:'nichinoken'},r('chuo-1'),[record]),null);
 assert.equal(difficultyReference(p,r('chuo-1'),[record]).relation,'below');
});
test('manual path 2028, explicit source and years, corrupted storage not resurrected',()=>{
 const p=createPlan(2028);
 const m=makeManual(p,{name:'テスト校 <script>',date:'2028-02-01',slot:'AM',application:'2028-01-20T12:00',payment:'2028-02-03T12:00',source:'https://example.test/guide'});
 assert.equal(m.status,'user-entered');assert.equal(m.year,2028);
 assert.throws(()=>makeManual(p,{name:'テスト校',date:'2027-02-01'}),/年度|日付/);
 assert.throws(()=>makeManual(p,{name:'テスト校',date:'2028-02-01',payment:'2027-02-01'}),/年度/);
 assert.equal(parseSaved('garbage',catalog).year,2027);
 assert.deepEqual(parseSaved(JSON.stringify({...p,selected:['chuo-1']}),catalog).selected,[]);
 assert.deepEqual(parseSaved(JSON.stringify(add(createPlan(2027),'chuo-1')),catalog).selected,['chuo-1']);
});
test('timeline bounds include prior December and preserve day position',()=>{
 const p=add(createPlan(2027),'urawa-1');const {events}=buildSchedule(p,catalog);
 const b=timelineBounds(events);assert.equal(b.start,'2026-12-16');assert.equal(b.end,'2027-02-06');assert.ok(b.days>30);
});
test('review fixes: mandatory school-specific procedures and optional refund/loan separated',()=>{
 assert.ok(r('shibumaku-1').events.some(e=>e.label.includes('最終手続')&&e.end==='2027-02-07T14:00'));
 assert.ok(r('shibumaku-2').events.some(e=>e.label.includes('保護者説明会')&&e.end==='2027-02-19T12:00'));
 assert.equal(r('kaisei-1').events.find(e=>e.kind==='payment').amount,440000);
 assert.ok(r('hosei2-1').events.some(e=>e.label.includes('口座振替')&&e.end==='2027-03-03T16:00'));
 assert.equal(r('toin-1a').events.find(e=>e.label.includes('学園債')).optional,true);
 assert.equal(r('ohyu-1').events.find(e=>e.kind==='application').end,'2027-01-29T23:59');
 assert.equal(r('koka-1').events.find(e=>e.label.includes('制服等')).start,'2027-02-11T09:00');
 assert.equal(r('koka-2').events.find(e=>e.label.includes('制服等')).start,'2027-02-11T11:00');
 assert.ok(r('chuo-2').events.some(e=>e.end==='2027-02-08'&&e.label.includes('必着')));
 assert.ok(r('futaba-1').requirements.includes('90分'));
});
test('school-level later round restriction appears only when selected',()=>{
 let p=add(add(createPlan(2027),'kyoritsu-1'),'kyoritsu-2');
 assert.ok(advise(p,catalog).some(a=>a.code==='later-round-after-pass'));
});
test('optional budget item is not an urgent payment risk and date precision unknown stays unknown',()=>{
 const custom={...catalog,rounds:catalog.rounds.map(x=>x.id==='chuo-1'?{...x,events:[{kind:'result',label:'発表',start:'2027-03-15',end:null}]}:x)};
 const p=add(add(createPlan(2027),'chuo-1'),'toin-1p');
 assert.ok(r('toin-1p').events.some(e=>e.label.includes('学園債')&&e.optional));
 assert.ok(!advise(p,custom).some(a=>a.code==='payment-before-result'&&a.detail.includes('学園債')));
});
test('mandatory document pickup before higher preference result must be warned, not only payments',()=>{
 const p=add(add(createPlan(2027),'hosei2-1'),'futaba-1');
 assert.ok(advise(p,catalog).some(x=>x.code==='admission-before-result'&&x.detail.includes('入学書類受取')));
});
test('date-only result at same day is uncertainty, not a definite sequence',()=>{
 const p=add(add(createPlan(2027),'hosei-3'),'meihachi-2');
 const alerts=advise(p,catalog).filter(x=>x.code==='payment-before-result'&&x.detail.includes('法政大学中学校'));
 assert.ok(alerts.some(x=>x.severity==='check'));
});
test('Ichikawa deposit and extended deadline both before preferred Denenchofu result; extension not automatic',()=>{
 const p=add(add(createPlan(2027),'denenchofu-3'),'ichikawa-1');
 const risks=advise(p,catalog);
 assert.ok(risks.some(x=>x.code==='payment-before-result'&&x.detail.includes('残額')&&x.detail.includes('26時間30分')));
 assert.ok(risks.some(x=>x.detail.includes('前納金')));
 const rows=buildSchedule(p,catalog).events;
 assert.ok(rows.some(e=>e.roundId==='denenchofu-3'&&e.kind==='extension'&&e.end==='2027-02-05T16:00'));
 assert.ok(rows.some(e=>e.roundId==='denenchofu-3'&&e.kind==='payment'&&e.end==='2027-02-09T12:00'&&e.condition));
 assert.equal(r('ichikawa-2').venue,'本校');assert.equal(r('ichikawa-1').venue,'幕張メッセ');
});
test('prior-year data never implied 2027; conditional required and optional distinct',()=>{
 assert.equal(r('shibumaku-1').events.find(e=>e.label==='入学金').amount,null);
 assert.equal(r('shibumaku-1').events.find(e=>e.label==='前納金').amount,50000);
 assert.equal(r('toshima-1').events.find(e=>e.kind==='payment').amount,null);
 assert.equal(r('hosei-3').events.find(e=>e.kind==='payment').amount,null);
 assert.ok(r('toshima-1').events.some(e=>e.label.includes('繰上')&&!e.optional&&e.condition));
 const p=add(createPlan(2027),'toin-1a');
 assert.ok(!buildSchedule(p,catalog).unknowns.some(x=>x.label.includes('学園債')));
});
test('missing single procedure date counted once, not duplicated as separate field',()=>{
 const p=add(createPlan(2027),'denenchofu-3');
 assert.equal(buildSchedule(p,catalog).unknowns.filter(x=>x.label.includes('手続書類ダウンロード')).length,1);
});
test('date precision: date-only postal deadline is not missing date; conditional visit time is a major unknown',()=>{
 const p=add(createPlan(2027),'chuo-1');
 const s=buildSchedule(p,catalog);
 assert.ok(s.events.some(e=>e.end==='2027-02-08'&&e.label.includes('郵送必着')));
 assert.ok(!s.unknowns.some(x=>x.label.includes('郵送必着')));
 assert.ok(s.unknowns.some(x=>x.label.includes('入学手続書類 持参')&&x.label.includes('来校時刻')));
 assert.equal(formatStamp('2027-02-08'),'2027/2/8（日付のみ・時刻未確認）');
 assert.equal(formatStamp('2027-02-08T16:00'),'2027/2/8 16:00');
});
