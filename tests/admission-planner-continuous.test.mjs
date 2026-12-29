import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {createPlan,addRound,buildSchedule} from '../tools/admission-planner-v2/planner-growth4.mjs';
import {buildContinuousTimeline,paymentRelation,continuousPrintDays} from '../tools/admission-planner-v2/continuous-hourly-growth7.mjs';
const c=JSON.parse(fs.readFileSync(new URL('../tools/admission-planner-v2/catalog-growth4.json',import.meta.url)));
const plan=(...ids)=>ids.reduce((p,id)=>addRound(p,c.rounds.find(x=>x.id===id),c),createPlan());
const row=(t,id)=>t.rows.find(x=>x.id===id);
const evt=(r,kind,label)=>r.marks.find(x=>x.kind===kind&&(!label||x.label.includes(label)));
test('one exam row each, actual early application clipped at zero, official timestamps and warning kept',()=>{
 const t=buildContinuousTimeline(plan('chuo-1','gakushuin-b'),c);assert.equal(t.start,'2027-02-01');assert.equal(t.rows.length,2);assert.deepEqual(t.rows.map(r=>r.id),['chuo-1','gakushuin-b']);
 const first=row(t,'chuo-1'),b=row(t,'gakushuin-b'),app=evt(b,'application');assert.equal(app.offset,0);assert.equal(app.clipped,true);assert.equal(app.at,'2027-01-27T15:00');assert.equal(app.risk,'advance');assert.match(app.details.join(' '),/135時間前.*30,000円/s);assert.equal(evt(first,'application').risk,null);
 const exam=evt(first,'exam');assert.equal(exam.offset,510);assert.equal(exam.endOffset,765);assert.equal(exam.precision,'interval');assert.equal(evt(first,'result').offset,1800);assert.equal(evt(first,'result').at,'2027-02-02T06:00');assert.equal(evt(first,'payment').offset,3600);assert.equal(evt(b,'exam').precision,'day');assert.equal(evt(b,'exam').offset,2880);assert.equal(evt(b,'exam').endOffset,4320);assert.equal(evt(b,'result').offset,5160);assert.equal(evt(b,'payment').offset,6540);
});
test('advance admission deposits compare all higher results and retain separate conditional OR payments',()=>{
 const t=buildContinuousTimeline(plan('denenchofu-3','ichikawa-1'),c),r=row(t,'ichikawa-1'),p=r.marks.filter(m=>m.kind==='payment');assert.equal(p.length,3);
 const balance=p.find(m=>m.label==='残額');assert.equal(balance.at,'2027-02-03T17:30');assert.equal(balance.risk,'advance-payment');assert.match(balance.details.join(' '),/26時間30分.*180,000円|180,000円.*26時間30分/s);assert.match(balance.details.join(' '),/前納金を期限までに納入済/);
 assert.equal(p.filter(m=>m.clipped&&m.offset===0).length,2);assert.ok(p.every(m=>m.details.join(' ').includes('条件')));
 assert.ok(t.end>='2027-02-09');assert.ok(continuousPrintDays(t).includes('2027-02-09'));
});
test('precise earlier vs simultaneous vs day-only/approximate uncertainty',()=>{
 assert.equal(paymentRelation({end:'2027-02-02T14:59'},{start:'2027-02-02T15:00'}).kind,'before');assert.equal(paymentRelation({end:'2027-02-02T15:00'},{start:'2027-02-02T15:00'}).kind,'same');
 assert.equal(paymentRelation({end:'2027-02-02'},{start:'2027-02-02T15:00'}).kind,'unknown');assert.equal(paymentRelation({end:'2027-02-02'},{start:'2027-02-03'}).kind,'before-day');assert.equal(paymentRelation({end:'2027-02-02T14:00'},{start:'2027-02-02T15:00',approximate:true}).kind,'unknown');
});
test('two application windows not fused; only true latest deadline strategy; conditional supplementary exam and unknown dates preserved',()=>{
 const t=buildContinuousTimeline(plan('chuo-1','chuo-2'),c),r=row(t,'chuo-2'),apps=r.marks.filter(m=>m.kind==='application');assert.deepEqual(apps.map(m=>m.at),['2027-01-24T14:00','2027-02-03T14:00']);assert.equal(apps[0].clipped,true);assert.ok(apps[1].offset>0);assert.equal(apps.filter(m=>m.strategy).length,1);
 const weird=structuredClone(c);const rr=weird.rounds.find(x=>x.id==='chuo-1');rr.events.push({kind:'exam',label:'追加選考',start:'2027-02-05',end:null,condition:'一次通過者のみ'},{kind:'payment',label:'未確認金',end:null,amount:null},{kind:'result',label:'予定発表',start:'2027-02-06T10:00',approximate:true});
 const t2=buildContinuousTimeline(plan('chuo-1'),weird),r2=row(t2,'chuo-1');assert.ok(r2.marks.some(m=>m.label==='追加選考'&&m.precision==='day'&&m.details.join(' ').includes('一次通過者のみ')));assert.ok(r2.marks.some(m=>m.label==='未確認金'&&m.precision==='unknown'&&m.offset===null));assert.ok(r2.marks.some(m=>m.label==='予定発表'&&m.precision==='approximate'&&m.offset===7200&&m.endOffset===8640));
});
