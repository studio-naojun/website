import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {createPlan,addRound} from '../tools/admission-planner-v2/planner-growth4.mjs';
import {buildContinuousTimeline,continuousPrintDays,examTimeLabel} from '../tools/admission-planner-v2/continuous-hourly-growth8.mjs';
const c=JSON.parse(fs.readFileSync(new URL('../tools/admission-planner-v2/catalog-growth4.json',import.meta.url)));
const plan=(...ids)=>ids.reduce((p,id)=>addRound(p,c.rounds.find(r=>r.id===id),c),createPlan());
const mark=(t,id)=>t.rows.find(r=>r.id===id).marks.find(m=>m.kind==='exam');
test('actual 50-minute short exam and 255-minute long exam use real start/end labels and full duration',()=>{
 const t=buildContinuousTimeline(plan('chuo-1','otsumatama-2-1'),c);
 const short=mark(t,'otsumatama-2-1'),long=mark(t,'chuo-1');
 assert.equal(short.endOffset-short.offset,50);assert.equal(examTimeLabel(short),'15:30〜16:20');
 assert.equal(long.endOffset-long.offset,255);assert.equal(examTimeLabel(long),'08:30〜12:45');
});
test('unknown completion or start remains explicit, approximate not exact',()=>{
 const t=buildContinuousTimeline(plan('gakushuin-b'),c),b=mark(t,'gakushuin-b');assert.equal(b.precision,'day');assert.equal(examTimeLabel(b),'開始・終了時刻未確認');
 assert.equal(examTimeLabel({start:'2027-02-01T08:30',end:null}),'08:30〜終了未確認');
 assert.equal(examTimeLabel({start:'2027-02-01',end:'2027-02-01T16:20'}),'開始未確認〜16:20');
 assert.equal(examTimeLabel({start:'2027-02-01T08:30',end:'2027-02-01T12:45',approximate:true}),'08:30〜12:45（予定）');
});
test('confirmed cross-midnight and cross-axis time range is clipped only before the axis, not at its visible end',()=>{
 const cc=structuredClone(c),r=cc.rounds.find(x=>x.id==='chuo-1');r.events.push({kind:'exam',label:'架空の検証用追加選考',start:'2027-01-31T23:30',end:'2027-02-01T00:20',condition:'一次通過者のみ',approximate:false});
 r.events.push({kind:'exam',label:'架空の検証用跨日選考',start:'2027-02-06T23:40',end:'2027-02-07T00:30',approximate:false});
 const m=buildContinuousTimeline(plan('chuo-1'),cc),a=m.rows[0].marks.find(x=>x.label==='架空の検証用追加選考'),z=m.rows[0].marks.find(x=>x.label==='架空の検証用跨日選考');
 assert.equal(a.clipped,true);assert.equal(a.precision,'interval');assert.equal(a.offset,0);assert.equal(a.endOffset,20);assert.equal(examTimeLabel(a),'1/31 23:30〜2/1 00:20');
 assert.equal(z.endOffset-z.offset,50);assert.equal(m.end,'2027-02-07');assert.ok(continuousPrintDays(m).includes('2027-02-07'));
});
