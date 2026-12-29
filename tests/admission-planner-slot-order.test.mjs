import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {scopeKey,validateIndex,validateGroup,orderedVisible,DATA_FORMAT,INDEX_FORMAT,CATALOG_SHA,PROVIDER_INFO} from '../tools/admission-planner-v2/slot-reference-growth7.mjs';
const base=new URL('../tools/admission-planner-v2/',import.meta.url),read=f=>JSON.parse(fs.readFileSync(new URL(f,base)));
const c={schools:[{id:'a',gender:'coed'},{id:'b',gender:'girls'},{id:'c',gender:'girls'},{id:'d',gender:'boys'}],rounds:['a','b','c','d'].map(id=>({id,schoolId:id,status:'official',year:2027,examDate:'2027-02-01',slot:'AM'}))};
const scope={year:2027,provider:'yotsuya',gender:'girls',date:'2027-02-01',slot:'AM'};
const group={format:DATA_FORMAT,catalogSha256:CATALOG_SHA,provider:'yotsuya',gender:'girls',year:2027,date:'2027-02-01',slot:'AM',ids:['b','a'],schoolReferenceIds:['a']};
test('only fixed year, provider, cohort, date and permitted slots; no arbitrary query',()=>{
 assert.equal(scopeKey(scope),'yotsuya-girls-2027-02-01-AM');
 for(const patch of [{year:2028},{provider:'sapix'},{provider:''},{gender:'all'},{date:'2027-02-06'},{date:'2027-01-00'},{date:'../../x'},{slot:'all'}])assert.equal(scopeKey({...scope,...patch}),null);
});
test('strict index and data fields, no out-of-scope ID or score values',()=>{
 const idx={format:INDEX_FORMAT,catalogSha256:CATALOG_SHA,keys:[scopeKey(scope)]};
 assert.deepEqual([...validateIndex(idx)],idx.keys);
 for(const invalid of [{...idx,scores:[]},{...idx,keys:[scopeKey(scope),scopeKey(scope)]},{...idx,keys:['sapix-girls-2027-02-01-AM']},{...idx,catalogSha256:'wrong'}])assert.equal(validateIndex(invalid),null);
 assert.ok(validateGroup(group,c,scope));
 for(const invalid of [{...group,score:3},{...group,previewOnly:true},{...group,catalogSha256:'bad'},{...group,ids:['b','b']},{...group,ids:['d']},{...group,ids:['missing']},{...group,schoolReferenceIds:['c']},{...group,schoolReferenceIds:['a','a']},{...group,provider:'nichinoken'},{...group,slot:'PM'}])assert.equal(validateGroup(invalid,c,scope),null);
});
test('rank only within matching date/slot group, stable unknown tail, never drop filtered IDs',()=>{
 const u={id:'u',examDate:'2027-02-01',slot:'unknown'},f={id:'f',examDate:'2027-02-02',slot:'AM'};
 const rows=[...c.rounds.slice(0,3),u,f];
 assert.deepEqual(orderedVisible(rows,[group]).map(x=>x.id),['b','a','c','u','f']);
 assert.deepEqual(orderedVisible(rows.filter(r=>r.id!=='a'),[group]).map(x=>x.id),['b','c','u','f']);
});
test('all public candidate groups are private-source-free, fixed catalog and valid official IDs',()=>{
 const catalog=read('catalog-growth4.json'),raw=fs.readFileSync(new URL('catalog-growth4.json',base));
 assert.equal(crypto.createHash('sha256').update(raw).digest('hex'),CATALOG_SHA);
 assert.equal(catalog.schools.length,328);assert.equal(catalog.rounds.length,1548);
 const idx=read('slot-reference-index-growth7.json'),keys=validateIndex(idx);assert.ok(keys);assert.equal(keys.size,167);
 const actual=fs.readdirSync(new URL('slot-reference-growth7/',base)).sort();assert.deepEqual(actual,[...keys].map(k=>k+'.json').sort());
 let n=0,fallback=0;for(const key of keys){const data=read('slot-reference-growth7/'+key+'.json');
 assert.equal(scopeKey(data),key);assert.ok(validateGroup(data,catalog,data));assert.deepEqual(data.schoolReferenceIds,[...data.schoolReferenceIds].sort());assert.ok(data.ids.every(id=>typeof id==='string'));
 n+=data.ids.length;fallback+=data.schoolReferenceIds.length;
 }
 assert.equal(n,1471);assert.equal(fallback,1131);assert.deepEqual(Object.keys(PROVIDER_INFO).sort(),['nichinoken','yotsuya']);
});
