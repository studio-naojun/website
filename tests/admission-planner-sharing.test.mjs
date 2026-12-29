import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const dir=new URL('../tools/admission-planner-v2/',import.meta.url);
const c=JSON.parse(fs.readFileSync(new URL('catalog-growth4.json',dir)));
const old=await import(new URL('planner-growth4.mjs',dir));
let f=old;try{f=await import(new URL('flow-growth5.mjs',dir))}catch(e){if(e.code!=='ERR_MODULE_NOT_FOUND')throw e}
const rd=id=>c.rounds.find(r=>r.id===id);
test('chronological slots, skip from AM to PM then next date',()=>{
 assert.deepEqual(f.slotSequence(2027).map(x=>x.key),['jan','2027-02-01-AM','2027-02-01-PM','2027-02-02-AM','2027-02-02-PM','2027-02-03-AM','2027-02-03-PM','2027-02-04-AM','2027-02-04-PM','2027-02-05-AM','2027-02-05-PM']);
 assert.equal(f.nextSlot(2027,'2027-02-01','AM').slot,'PM');assert.equal(f.nextSlot(2027,'2027-02-01','PM').day,'2027-02-02');assert.equal(f.nextSlot(2027,'2027-02-05','PM'),null);
});
test('share link minimum payload, rank order retained, private/local material excluded',()=>{
 let p=old.createPlan();p.provider='sapix';p.band='60-64';p.gender='girls';p=old.addRound(p,rd('senzoku-2'),c);p=old.addRound(p,rd('otsuma-3'),c);p=old.moveRank(p,rd('otsuma-3').schoolId,-1);p.applications={'senzoku-2':'entered'};p.priorStages=['chiba-pref-second'];p.privateNote='very-secret';p.manual=[{id:'manual-private',schoolName:'秘密名'}];p.selected.push('manual-private');p.ranks.push('private-school');
 const {fragment,omitted}=f.makeShare(p,c);assert.equal(omitted,1);assert.match(fragment,/^#plan=v1\.[A-Za-z0-9_-]+$/);const x=f.decodeShare(fragment,c);assert.deepEqual(x.selected,['senzoku-2','otsuma-3']);assert.deepEqual(x.ranks,p.ranks.slice(0,2));assert.deepEqual(Object.keys(x).sort(),['ranks','selected','year']);const raw=atob(fragment.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'));assert.doesNotMatch(raw,/sapix|60-64|girls|entered|secret|manual|private|chiba/);
});
test('share bad version, dates, unknown ID, duplicate and extra fields fail closed',()=>{
 const enc=x=>'#plan=v1.'+btoa(JSON.stringify(x)).replace(/=+$/,'').replace(/\+/g,'-').replace(/\//g,'_');
 const base={year:2027,selected:['senzoku-2'],ranks:[rd('senzoku-2').schoolId]};
 for(const h of ['#plan=v2.abc','#plan=v1.***','#plan=v1.'+'a'.repeat(5000),enc({...base,year:2028}),enc({...base,selected:['nonexistent']}),enc({...base,selected:['senzoku-2','senzoku-2']}),enc({...base,privateNote:'abc'}),enc({...base,ranks:['different']})])assert.throws(()=>f.decodeShare(h,c));
});
test('imported prior-stage requires new confirmation; receiving plan overwrite explicit',()=>{
 const p={...old.createPlan(),selected:['chiba-pref-second'],ranks:[rd('chiba-pref-second').schoolId],priorStages:['chiba-pref-second']};const x=f.decodeShare(f.makeShare(p,c).fragment,c);
 const imported=f.materializeShare(x,c);assert.deepEqual(imported.priorStages,[]);assert.ok(old.selectionConflicts(imported,c).some(e=>e.code==='prior-stage'));assert.equal(imported.step,1);
});
test('one source cohort, score descending, tied official kana, unknown score last, no mixed values',()=>{
 const rs=['senzoku-2','kichijo-2','otsuma-2','hakuo-general'].map(rd),p={...old.createPlan(),gender:'girls',provider:'yotsuya'};
 const reading={senzoku:{kana:'せんぞく',source:'https://example.edu/s'},kichijo:{kana:'きちじょう',source:'https://example.edu/k'},otsuma:{kana:'おおつま',source:'https://example.edu/o'}};
 const refs=f.parseReferenceInput('senzoku-2,55\nkichijo-2,60\notsuma-2,60',{year:2027,gender:'girls',provider:'yotsuya',edition:'fixture'},c);
 assert.deepEqual(f.rankCandidates(rs,p,c,refs,reading).map(x=>x.id),['otsuma-2','kichijo-2','senzoku-2','hakuo-general']);
 assert.equal(f.referenceFor(rs[0],{...p,provider:'sapix'},refs),null);assert.equal(f.referenceFor(rs[0],{...p,year:2028},refs),null);assert.equal(f.referenceFor(rs[0],{...p,gender:'all'},refs),null);
 assert.throws(()=>f.parseReferenceInput('senzoku-2,91\nsenzoku-2,90',{year:2027,gender:'girls',provider:'yotsuya',edition:'fixture'},c));
});
