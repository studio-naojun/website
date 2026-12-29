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
test('actual same-score Ohyu and Otsuma follow modern kana spelling, not source availability',async()=>{
 const {readings}=await import(new URL('readings-growth5.mjs',dir));
 const p={...old.createPlan(),gender:'girls',provider:'yotsuya'},ref=f.parseReferenceInput('ohyu-1,60\notsuma-1,60',{year:2027,gender:'girls',provider:'yotsuya',edition:'synthetic'},c);
 assert.ok(readings.ohyu.kana.startsWith('おう')&&readings.otsuma.kana.startsWith('おお'));
 // Modern kana spelling: う precedes お. Do not normalize both spellings to a long-o or sort by source.
 assert.deepEqual(f.rankCandidates([rd('otsuma-1'),rd('ohyu-1')],p,c,ref,readings).map(x=>x.id),['ohyu-1','otsuma-1']);
});
test('every sourced school reading has explicit provenance; secondary is distinguished',async()=>{
 const {readings}=await import(new URL('readings-growth5.mjs',dir));
 assert.equal(Object.keys(readings).length,328);
 for(const s of c.schools){const x=readings[s.id];assert.ok(x.kana&&x.source.startsWith('https://')&&x.checked==='2026-12-29'&&['primary-school-association','primary-school','secondary-wikipedia','secondary-wikidata','secondary-individual-fact'].includes(x.kind)&&x.license,s.id)}
 assert.ok(readings.ohyu.kind.startsWith('primary'));assert.equal(readings.urawa.kind,'secondary-wikipedia');
});
test('all actual date/slot groups use stable kana order and distinguish unranked references',async()=>{
 const {readings}=await import(new URL('readings-growth5.mjs',dir));
 const codes=Object.values(readings).map(r=>r.mextCode).filter(Boolean);assert.equal(new Set(codes).size,codes.length);for(const x of Object.values(readings))assert.match(x.kana,/^[ぁ-ゖー・ 　]+$/);
 const groups=new Map(),collator=new Intl.Collator('ja',{sensitivity:'variant',numeric:true});
 for(const r of c.rounds){const k=r.examDate+':'+r.slot;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r)}
 for(const rows of groups.values()){
  const a=f.rankCandidates(rows,old.createPlan(),c,null,readings),b=f.rankCandidates([...rows].reverse(),old.createPlan(),c,null,readings);
  assert.deepEqual(a.map(r=>r.id),b.map(r=>r.id));for(let i=1;i<a.length;i++)assert.ok(collator.compare(readings[a[i-1].schoolId].kana,readings[a[i].schoolId].kana)<=0);
 }
 const p={...old.createPlan(),gender:'girls',provider:'yotsuya'},res=f.parseReferenceInput('ohyu-1,67\notsuma-1,67',{year:2027,gender:'girls',provider:'yotsuya',edition:'synthetic'},c);
 assert.deepEqual(f.rankCandidates([rd('chuo-1'),rd('otsuma-1'),rd('ohyu-1')],p,c,res,readings).map(r=>r.id),['ohyu-1','otsuma-1','chuo-1']);
});
