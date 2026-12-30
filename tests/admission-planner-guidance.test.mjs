import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const dir = new URL('../tools/admission-planner-v2/', import.meta.url);
const read = name => readFileSync(new URL(name, dir), 'utf8');
const html = read('index.html');
const app = read(html.match(/src="\.\/(app-[^"]+\.mjs)\?/)[1]);
const model = await import(new URL(app.match(/from '(\.\/planner-[^']+)'/)[1], dir));
const catalog = JSON.parse(read('catalog-growth4.json'));
const plan = (...ids) => ids.reduce((p,id) =>
  model.addRound(p, catalog.rounds.find(r => r.id === id), catalog), model.createPlan());

for (const id of ['toshima-1','toshima-2']) {
  test(id + ' keeps the approximate result in the payment warning', () => {
    const p = plan(id,'urawa-1');
    const result = model.buildSchedule(p,catalog).events.find(e => e.roundId === id && e.kind === 'result');
    assert.equal(result.approximate,true);
    const alert = model.advise(p,catalog).find(a => a.code === 'payment-before-result');
    assert.match(alert.detail,/16:00／上位 .*発表 .*19:00頃/);
    assert.doesNotMatch(alert.detail,/時間.*先/);
  });
}
test('summary clocks distinguish exact, approximate, date-only and missing', () => {
  const t = '2027-02-02T19:00';
  assert.equal(model.clockLabel(t,true),'19:00頃');
  assert.equal(model.clockLabel(t,false),'19:00');
  assert.equal(model.clockLabel(t.slice(0,10),true),'');
  assert.equal(model.clockLabel(null,true),'');
  assert.match(model.formatStamp(t.slice(0,10),true),/日付のみ・時刻未確認/);
});

test('same-day payment and approximate announcement cannot imply an exact gap', () => {
  const c = structuredClone(catalog);
  const due = c.rounds.find(r => r.id==='urawa-1').events.find(e => e.kind==='payment');
  due.end = '2027-02-02T19:05';
  const alert = model.advise(plan('toshima-1','urawa-1'),c)
    .find(a => a.code==='payment-before-result' && a.detail.includes('19:05'));
  assert.equal(alert.severity,'check');
  assert.match(alert.detail,/19:00頃.*前後は断定しません/);
  assert.doesNotMatch(alert.detail,/分先|同時刻/);
});

test('cached and current plans round-trip without exporting local fields', async () => {
  const prior = await import(new URL('planner-growth4.mjs',dir));
  const flow = await import(new URL('flow-growth5.mjs',dir));
  const p = model.moveRank(plan('urawa-1','chuo-1','otsumatama-2-1','toshima-2'),'chuo',-1);
  Object.assign(p,{provider:'nichinoken',band:'55-59',applications:{'chuo-1':'entered'},step:3});
  p.chartView.scale='hour';
  const restored=model.parseSaved(JSON.stringify(prior.parseSaved(JSON.stringify(p),catalog)),catalog);
  assert.deepEqual(restored,p);
  assert.deepEqual(model.buildSchedule(restored,catalog),prior.buildSchedule(p,catalog));
  const {fragment}=flow.makeShare(restored,catalog);
  const decoded=flow.decodeShare(fragment,catalog);
  assert.deepEqual(decoded,{year:p.year,selected:p.selected,ranks:p.ranks});
  const received=flow.materializeShare(decoded,catalog);
  assert.equal(received.band,'');
  assert.equal(received.provider,'');
  assert.deepEqual(received.applications,{});
  const manual=model.createPlan(2028);
  const round=model.makeManual(manual,{name:'架空の中学校'.repeat(12),date:'2028-02-01',slot:'AM'});
  manual.manual.push(round);
  const only=model.addRound(manual,round,catalog);
  assert.deepEqual(model.parseSaved(JSON.stringify(only),catalog),only);
  assert.throws(()=>flow.makeShare(only,catalog),/手入力/);
});

const continuous = await import(new URL(app.match(/from '(\.\/continuous-hourly-[^']+)'/)[1],dir));
test('official Toshima announcements start around 19:00 but viewing ends at exact 12:00', () => {
 for (const id of ['toshima-1','toshima-2','toshima-3']) {
  const p=plan(id,'ichikawa-1');
  const e=model.buildSchedule(p,catalog).events.find(x=>x.kind==='result'&&x.roundId===id);
  assert.equal(model.endpointApproximate(e,'start'),true);
  assert.equal(model.endpointApproximate(e,'end'),false);
  assert.match(model.formatStamp(e.start,model.endpointApproximate(e,'start')),/19:00頃$/);
  assert.match(model.formatStamp(e.end,model.endpointApproximate(e,'end')),/12:00$/);
  const m=continuous.buildContinuousTimeline(p,catalog).rows.find(x=>x.id===id).marks.find(x=>x.kind==='result');
  assert.equal(m.precision,'approximate','the announcement stays off the exact-hour axis');
  assert.ok(m.details.some(x=>/19:00（頃・予定）/.test(x)));
  assert.ok(m.details.some(x=>/閲覧終了：.*12:00（発表開始とは別）/.test(x)));
  assert.ok(m.details.every(x=>!/12:00（頃・予定）/.test(x)));
  assert.ok(m.details.some(x=>x==='発表開始は予定時刻・確定ではありません。閲覧終了は公式要項の時刻です。'));
 }
 const p=plan('toshima-2','ichikawa-1');
 const m=continuous.buildContinuousTimeline(p,catalog).rows.find(x=>x.id==='ichikawa-1').marks.find(x=>x.kind==='payment'&&x.end==='2027-02-03T17:30');
 assert.equal(m.risk,'check');assert.ok(m.details.some(x=>/順序を断定できません/.test(x)));
});
test('unverified endpoints remain conservative, including changed official dates and date-only data',()=>{
 const p=plan('hosei2-1');const both=model.buildSchedule(p,catalog).events.find(x=>x.kind==='result');
 assert.equal(model.endpointApproximate(both,'start'),true);assert.equal(model.endpointApproximate(both,'end'),true);
 const m=continuous.buildContinuousTimeline(p,catalog).rows[0].marks.find(x=>x.kind==='result');
 assert.ok(m.details.some(x=>/22:00（頃・予定）/.test(x)));assert.ok(m.details.some(x=>/16:00（頃・予定）/.test(x)));
 const known=model.buildSchedule(plan('toshima-2'),catalog).events.find(x=>x.kind==='result');
 for(const changed of [{...known,end:'2027-02-04T12:05'},{...known,status:'user-entered'},{...known,source:{url:'https://example.invalid/unknown.pdf'}},{...known,roundId:'unverified'}])assert.equal(model.endpointApproximate(changed,'end'),true);
 assert.equal(model.clockLabel('2027-02-04',model.endpointApproximate({...both,end:'2027-02-04'},'end')),'');
 assert.match(model.formatStamp('2027-02-04',true),/日付のみ・時刻未確認/);
 assert.equal(model.formatStamp(null,true),'未確認');
});
