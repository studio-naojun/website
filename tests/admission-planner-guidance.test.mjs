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
