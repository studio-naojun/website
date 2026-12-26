import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {sealCredential} from './x_account_credentials.mjs';
import {checkPost,run} from './x_agy_publish.mjs';

const now=new Date('2026-12-27T01:00:00Z');
const env={NAOJUN_X_API_KEY:'shared-key',NAOJUN_X_API_SECRET:'shared-secret'};
const post=(patch={})=>JSON.stringify({schemaVersion:1,id:'agy_20261227_stay',createdAt:'2026-12-27T09:00:00+09:00',
  expiresAt:'2026-12-29T09:00:00+09:00',url:'https://naojun.jp/stay/',text:'子どもと泊まるホテルを地図から探せます。',...patch});
async function fixture(raw,{enabled=true,state,oneoff}={}){
  const root=await mkdtemp(join(tmpdir(),'x-agy-'));
  await mkdir(join(root,'content'));
  await writeFile(join(root,'content/x-agy-config.json'),JSON.stringify({enabled}));
  if(state)await writeFile(join(root,'content/x-agy-state.json'),JSON.stringify(state));
  if(oneoff)await writeFile(join(root,'content/x-oneoff-state.json'),JSON.stringify(oneoff));
  await writeFile(join(root,'content/x-account-credentials.enc.json'),JSON.stringify({schema_version:1,
    encryption:'aes-256-gcm-hkdf-sha256',accounts:{naojun_security:{username:'naojun_security',user_id:'1',
      updated_at:now.toISOString(),sealed:sealCredential({accessToken:'t',accessTokenSecret:'s'},env.NAOJUN_X_API_SECRET,'naojun_security')}}}));
  const queueFile=join(root,'queue.json');
  if(raw!==null)await writeFile(queueFile,raw);
  return {root,queueFile};
}
const response=(data,status=200)=>({ok:status<400,status,headers:{get:()=>null},text:async()=>JSON.stringify(data)});
function fake(calls,{user='naojun_security',live=200,postStatus=201}={}){
  return async(url,options)=>{
    calls.push(options.method+' '+new URL(url).host+new URL(url).pathname);
    if(options.method==='HEAD')return {status:live};
    if(url.endsWith('/2/users/me'))return response({data:{id:'1',username:user}});
    if(options.method==='GET')return response({data:[]});
    return postStatus<300?response({data:{id:'999'}},postStatus):response({title:'Forbidden'},postStatus);
  };
}
const go=(files,extra={})=>run({mode:'publish-one',env,now,log:()=>{},...files,...extra});
const posts=calls=>calls.filter(c=>c.startsWith('POST ')).length;

test('a valid post gets the tracked link appended',()=>{
  const result=checkPost(post(),now);
  assert.deepEqual(result.problems,[]);
  assert.ok(result.postText.endsWith('https://naojun.jp/stay/?utm_source=x&utm_medium=organic_social&utm_campaign=agy_20261227_stay'));
});
test('Japanese punctuation next to Latin words and version numbers are allowed',()=>{
  assert.deepEqual(checkPost(post({text:'公開中。Claude認定の対策は v1.2 に対応、全1,850問です。'}),now).problems,[]);
});
test('refuses anything outside the limits',()=>{
  const has=(patch,problem)=>assert.ok(checkPost(post(patch),now).problems.includes(problem),problem);
  has({text:'よろしくお願いします @someone さん'},'mention-or-hashtag');
  has({text:'今日のおすすめの宿です ＃旅行'},'mention-or-hashtag');
  has({text:'詳しくは example.com を見てください'},'link-in-text');
  has({text:'詳しくは なおじゅん.jp を見てください'},'link-in-text');
  has({text:'詳しくは https://example.com を見てください'},'link-in-text');
  has({text:'見えない文字\u200bを含む本文の例です'},'control-character');
  has({text:'長'.repeat(140)},'too-long');
  has({url:'https://example.com/stay/'},'url-not-allowed');
  has({url:'https://naojun.jp/stay/?x=1'},'url-not-allowed');
  has({url:'https://naojun.jp.example.com/stay/'},'url-not-allowed');
  has({expiresAt:'2027-01-27T09:00:00+09:00'},'bad-dates');
  has({id:'jun_1'},'bad-id');
  has({account:'naojun_juken'},'unexpected-fields');
});
test('no file, a disabled switch and dry-run make no X request',async()=>{
  const calls=[];
  assert.equal((await go(await fixture(null),{fetchImpl:fake(calls)})).status,'no-post');
  assert.equal((await go(await fixture(post(),{enabled:false}),{fetchImpl:fake(calls)})).status,'disabled');
  assert.deepEqual(calls,[]);
  assert.equal((await go(await fixture(post()),{mode:'dry-run',fetchImpl:fake(calls)})).status,'dry-run');
  assert.deepEqual(calls,['HEAD naojun.jp/stay/']);
});
test('posts once, then stays quiet for the same file',async()=>{
  const calls=[];
  const files=await fixture(post());
  assert.equal((await go(files,{fetchImpl:fake(calls)})).status,'posted');
  assert.equal((await go(files,{fetchImpl:fake(calls)})).status,'already-published');
  assert.equal(posts(calls),1);
});
test('one post per JST day and each page once',async()=>{
  const calls=[];
  const state={schemaVersion:1,uncertain:[],rejected:[],published:[{id:'agy_earlier',canonicalUrl:'https://naojun.jp/works/',publishedAt:now.toISOString()}]};
  assert.equal((await go(await fixture(post(),{state}),{fetchImpl:fake(calls)})).status,'daily-limit');
  const used=await fixture(post(),{oneoff:{published:[{canonicalUrl:'https://naojun.jp/stay/'}]}});
  assert.deepEqual((await go(used,{fetchImpl:fake(calls)})).problems,['url-already-posted']);
  assert.equal((await go(used,{fetchImpl:fake(calls)})).status,'rejected-before');
  assert.equal(posts(calls),0);
});
test('a dead page, a wrong account and an X refusal never publish or retry forever',async()=>{
  const calls=[];
  assert.equal((await go(await fixture(post()),{fetchImpl:fake(calls,{live:404})})).status,'target-not-live');
  await assert.rejects(go(await fixture(post()),{fetchImpl:fake(calls,{user:'naojun_juken'})}),/wrong_x_identity/);
  assert.equal(posts(calls),0);
  const files=await fixture(post());
  assert.deepEqual((await go(files,{fetchImpl:fake(calls,{postStatus:403})})).problems,['x-api-http-403']);
  assert.equal((await go(files,{fetchImpl:fake(calls)})).status,'rejected-before');
  assert.equal(posts(calls),1);
});
test('an unknown outcome is recorded and blocks further posts',async()=>{
  const calls=[];
  const files=await fixture(post());
  assert.equal((await go(files,{fetchImpl:fake(calls,{postStatus:500})})).status,'uncertain');
  const state=JSON.parse(await readFile(join(files.root,'content/x-agy-state.json'),'utf8'));
  assert.equal(state.uncertain.length,1);
  assert.equal((await go(files,{fetchImpl:fake(calls)})).status,'blocked-uncertain');
  assert.equal(posts(calls),1);
});
