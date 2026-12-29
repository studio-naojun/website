/* Unit acceptance for the read-only cert landing. Fixtures are fictional. */
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {summarize,cardDisplay}=require('../assets/study-resume-v1.js');
function sizes(total,extra={}){return Object.fromEntries([1,2,3,4,5].map(n=>[n,extra[n]||'4'.repeat(total)]));}
const ccf={code:'ccao-f',label:'CCAO-F',href:'/claude-cert/ccao-f/',sets:[1,2,3,4,5],practiceTotal:70,examTotal:70,cases:14,draw:0,seconds:7200,optionSizes:sizes(70,{3:'44445'+'4'.repeat(65)})};
const ccar={code:'ccar-f',label:'CCAR-F',href:'/claude-cert/ccar-f/',sets:[1,2,3,4,5],practiceTotal:90,examTotal:60,cases:6,draw:4,seconds:7200,optionSizes:sizes(90)};
const ai={code:'ai-901',label:'AI-901',href:'/cert/ai-901/',sets:[1,2,3,4,5],practiceTotal:50,examTotal:50,cases:10,draw:0,seconds:2700,optionSizes:sizes(50)};
const g={code:'genai-leader',label:'Gen AI Leader',href:'/cert/genai-leader/',sets:[1,2,3,4,5],practiceTotal:55,examTotal:55,cases:11,draw:0,seconds:5400,optionSizes:sizes(55)};
const blank=(extra={})=>({mode:'practice',examSubmitted:false,currentIndex:0,selections:{},committed:{},flags:{},strikes:{},remainingSec:7200,...extra});
function fixture(rows) {const read=[];return {read,storage:{getItem(k){read.push(k);return Object.hasOwn(rows,k)?rows[k]:null;},setItem(){assert.fail('must not change learner record');},removeItem(){assert.fail('must not remove learner record');}}};}
const raw=JSON.stringify;

test('new learner and blank opened practice do not get a deceptive progress card',()=>{
 const f=fixture({'naojun_ai_901_v1_set':'1','naojun_ai_901_v1_set1_v1':raw(blank())});
 assert.deepEqual(summarize([ccf,ai,g],f.storage),{rows:[],invalid:false,unavailable:false});
});
test('CCAO-F uses only original key and preserves explicit saved set; unrelated old or other exam keys ignored',()=>{
 const f=fixture({'naojun_ccao_f_v1_1_set':'3','naojun_ccao_f_v1_1_set3_v3':raw(blank({selections:{'1':[0],'5':[1,3]},currentIndex:4})),
   'naojun_ccao_f_v1_1_set1_v3':raw(blank({flags:{'2':true}})),
   'naojun_ccao_f_v1_set2_v1':raw(blank({selections:{'1':[1]}})),
   'naojun_ai_901_v1_set9_v1':raw(blank({selections:{'1':[1]}}))});
 const r=summarize([ccf,ai],f.storage); assert.equal(r.rows.length,1);
 const row=r.rows[0]; assert.equal(row.code,'ccao-f');assert.equal(row.set,3);assert.equal(row.selected,2);assert.equal(row.total,70);
 assert.equal(row.href,'/claude-cert/ccao-f/?set=3');assert.deepEqual(row.recorded,[1,3]);
 assert.equal(row.kind,'practice');assert.ok(!f.read.includes('naojun_ccao_f_v1_set2_v1'));assert.ok(!f.read.includes('naojun_ai_901_v1_set9_v1'));
});
test('same browser has isolated records for Microsoft and Google; chosen unstarted set falls back to an actual saved attempt',()=>{
 const f=fixture({'naojun_ai_901_v1_set':'5','naojun_ai_901_v1_set2_v1':raw(blank({selections:{'5':[0]}})),
   'naojun_genai_leader_v1_set':'4','naojun_genai_leader_v1_set4_v1':raw(blank({mode:'exam',remainingSec:175}))});
 const r=summarize([ai,g],f.storage);assert.deepEqual(r.rows.map(x=>[x.code,x.set,x.selected,x.total,x.kind,x.href]),[
   ['ai-901',2,1,50,'practice','/cert/ai-901/?set=2'],
   ['genai-leader',4,0,55,'exam','/cert/genai-leader/?set=4']]);
});
test('drawn CCAR-F mock has 60-question denominator, not full 90; submitted mock not labeled incomplete',()=>{
 const f=fixture({'naojun_ccar_f_v1_set':'2','naojun_ccar_f_v1_set2_v1':raw(blank({mode:'exam',examSubmitted:true,draw:[1,2,4,6],selections:{'1':[1],'60':[2]}}))});
 const r=summarize([ccar],f.storage);assert.equal(r.rows[0].total,60);assert.equal(r.rows[0].selected,2);assert.equal(r.rows[0].kind,'submitted');
});
test('malformed, wrong question indices and duplicate choices are not confused with a usable record',()=>{
 const f=fixture({'naojun_ai_901_v1_set1_v1':'{garbled','naojun_ai_901_v1_set2_v1':raw(blank({selections:{'999':[0]}})),
   'naojun_ai_901_v1_set3_v1':raw(blank({selections:{'1':[1,1]}})),
   'naojun_ai_901_v1_set4_v1':raw(blank({selections:{'2':[1]}}))});
 const r=summarize([ai],f.storage);assert.equal(r.invalid,true);assert.equal(r.rows.length,1);assert.equal(r.rows[0].set,4);assert.equal(r.rows[0].selected,1);
});
test('invalid draw or unavailable localStorage cannot be counted as zero practice',()=>{
 const f=fixture({'naojun_ccar_f_v1_set2_v1':raw(blank({mode:'exam',draw:[1,1,4,6],selections:{'1':[1]}}))});
 assert.deepEqual(summarize([ccar],f.storage),{rows:[],invalid:true,unavailable:false});
 assert.deepEqual(summarize([ccar],{getItem(){throw Error('blocked')}}),{rows:[],invalid:false,unavailable:true});
});
test('current selected set, bookmarked-only state and saved currentIndex with no answer remain accessible',()=>{
 const f=fixture({'naojun_ai_901_v1_set':'2','naojun_ai_901_v1_set2_v1':raw(blank({flags:{'10':true}})),
  'naojun_ai_901_v1_set3_v1':raw(blank({currentIndex:3}))});
 const r=summarize([ai],f.storage);assert.equal(r.rows[0].selected,0);assert.equal(r.rows[0].set,2);assert.deepEqual(r.rows[0].recorded,[2,3]);
});
test('drawn mock does not count selections outside selected scenarios',()=>{
 const f=fixture({'naojun_ccar_f_v1_set2_v1':raw(blank({mode:'exam',draw:[1,2,4,6],selections:{'1':[0],'31':[1],'60':[2]}}))});
 const r=summarize([ccar],f.storage);assert.equal(r.rows[0].selected,2);
});

test('a saved selection outside the exact question options or an invalid exam timer cannot suggest progress',()=>{
 const f=fixture({'naojun_ai_901_v1_set1_v1':raw(blank({selections:{'1':[4]}})),
   'naojun_ai_901_v1_set2_v1':raw(blank({mode:'exam',remainingSec:-1})),
   'naojun_ai_901_v1_set3_v1':raw(blank({selections:{'1':[0,1]}})),
   'naojun_ai_901_v1_set4_v1':raw(blank({selections:{'2':[1]}}))});
 const r=summarize([ai],f.storage);assert.equal(r.invalid,true);assert.equal(r.rows[0].set,4);assert.deepEqual(r.rows[0].recorded,[4]);
});
test('a set without a published question structure cannot become a resume link',()=>{
 const unavailable={...ai,optionSizes:{...ai.optionSizes,2:null}};
 const f=fixture({'naojun_ai_901_v1_set2_v1':raw(blank({selections:{'1':[0]}}))});
 assert.deepEqual(summarize([unavailable],f.storage),{rows:[],invalid:true,unavailable:false});
});

test('landing card without verified usable state cannot say continue or claim selected answers',()=>{
 assert.deepEqual(cardDisplay(ai.label,ai.href,null,true),{progress:'',cta:'AI-901の問題を解く',href:'/cert/ai-901/',aria:null});
});
test('landing card uses validated fallback set and preserves unavailable label instead of reintroducing progress',()=>{
 const row={code:'ai-901',label:'AI-901',set:4,kind:'practice',selected:1,total:50,href:'/cert/ai-901/?set=4'};
 assert.deepEqual(cardDisplay(ai.label,ai.href,row,true),{progress:'第4回 ／ 練習　1 / 50問に選択あり',cta:'続きから解く',href:'/cert/ai-901/?set=4',aria:'AI-901 第4回 続きから解く'});
 assert.deepEqual(cardDisplay(ai.label,ai.href,row,false),{progress:'',cta:null,href:'/cert/ai-901/',aria:null});
});

test('generated publication and network observation are distinct: published bank retains a link on failed HEAD',()=>{
 const {publishedSets,unconfirmed}=require('../assets/study-resume-v1.js');
 const published=publishedSets(ai);
 assert.deepEqual(published,[1,2,3,4,5]);
 assert.equal(unconfirmed(published,null),false,'pending request is not a failure');
 assert.equal(unconfirmed(published,[]),true,'all HEAD failed');
 assert.equal(unconfirmed(published,[1,2,3,5]),true,'one HEAD failed');
 assert.equal(unconfirmed(published,published),false);
 const r={code:'ai-901',label:'AI-901',set:4,kind:'practice',selected:2,total:50,href:'/cert/ai-901/?set=4'};
 for(const observed of [[],[1,2,3,5],null]){
   assert.equal(cardDisplay(ai.label,ai.href,r,published.length>0).href,r.href);
 }
});
test('true generated prelaunch is the only reason to label a bank preparing; malformed config is unknown',()=>{
 const {publishedSets,unconfirmed}=require('../assets/study-resume-v1.js');
 const pending={...ai,optionSizes:{1:null,2:null,3:null,4:null,5:null}};
 assert.deepEqual(publishedSets(pending),[]);
 assert.equal(unconfirmed([],[]),false);
 assert.equal(publishedSets(undefined),null);
 assert.equal(unconfirmed(null,[]),false);
 const partial={...ai,optionSizes:{...ai.optionSizes,4:null}};
 assert.deepEqual(publishedSets(partial),[1,2,3,5]);
 assert.equal(unconfirmed(publishedSets(partial),[1,2,3,5]),false);
});
