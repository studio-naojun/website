import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {sealCredential} from './x_account_credentials.mjs';
import {checkApproval,run} from './x_oneoff_publish.mjs';

const now=new Date('2026-12-27T01:00:00Z');
const env={NAOJUN_X_API_KEY:'shared-key',NAOJUN_X_API_SECRET:'shared-secret'};
const sha=t=>createHash('sha256').update(t).digest('hex');
function doc(patch={},status='approved'){
  const url='https://naojun.jp/claude-cert/';
  const text='Claude認定試験の対策サイトを無料・登録不要で公開中。日本語の練習問題と模試つき。\n'+url+
    '?utm_source=x&utm_medium=organic_social&utm_campaign=claude_cert_x_test';
  return {schemaVersion:1,status,post:{id:'claude_cert_x_test',account:'naojun_security',campaignId:'claude_cert_x_test',
    canonicalUrl:url,approvedBy:'Jun',approvedAt:'2026-12-26T00:00:00Z',expiresAt:'2027-01-05T00:00:00Z',
    text,textSha256:sha(text),...patch}};
}
async function fixture(document){
  const root=await mkdtemp(join(tmpdir(),'x-oneoff-'));
  await mkdir(join(root,'content'));
  await writeFile(join(root,'content/x-approved-oneoff.json'),JSON.stringify(document));
  await writeFile(join(root,'content/x-account-credentials.enc.json'),JSON.stringify({schema_version:1,
    encryption:'aes-256-gcm-hkdf-sha256',accounts:{naojun_security:{username:'naojun_security',user_id:'1',
      updated_at:now.toISOString(),sealed:sealCredential({accessToken:'t',accessTokenSecret:'s'},env.NAOJUN_X_API_SECRET,'naojun_security')}}}));
  return root;
}
const response=(data,status=200)=>({ok:status<400,status,headers:{get:()=>null},text:async()=>JSON.stringify(data)});
function fakeX(calls,{user='naojun_security'}={}){
  return async(url,options)=>{
    calls.push(options.method+' '+new URL(url).pathname);
    if(url.endsWith('/2/users/me'))return response({data:{id:'1',username:user}});
    if(options.method==='GET')return response({data:[]});
    return response({data:{id:'999'}},201);
  };
}
test('the committed approval file is well formed apart from its approval state',async()=>{
  const committed=JSON.parse(await readFile(new URL('../content/x-approved-oneoff.json',import.meta.url),'utf8'));
  const {problems}=checkApproval(committed,new Date(committed.post.approvedAt));
  assert.deepEqual(problems.filter(p=>p!=='not-approved'),[]);
});
test('refuses anything outside the exact approval',()=>{
  assert.deepEqual(checkApproval(doc(),now).problems,[]);
  const has=(d,p)=>assert.ok(checkApproval(d,now).problems.includes(p),p);
  has(doc({},'pending'),'not-approved');
  has(doc({account:'naojun_juken'}),'account-not-allowed');
  has(doc({textSha256:sha('other')}),'text-hash-mismatch');
  has(doc({canonicalUrl:'https://example.com/claude-cert/'}),'bad-destination');
  has(doc({expiresAt:'2026-12-26T12:00:00Z'}),'expired-or-too-long');
});
test('dry-run and refused runs make no request',async()=>{
  const calls=[];
  const root=await fixture(doc({},'pending'));
  assert.equal((await run({mode:'dry-run',root,now,env,fetchImpl:fakeX(calls)})).status,'dry-run');
  assert.equal((await run({mode:'publish-one',root,now,env,fetchImpl:fakeX(calls)})).status,'refused');
  assert.deepEqual(calls,[]);
});
test('posts once, then refuses the same post',async()=>{
  const calls=[];
  const root=await fixture(doc());
  const first=await run({mode:'publish-one',root,now,env,fetchImpl:fakeX(calls),log:()=>{}});
  assert.equal(first.status,'posted');
  const second=await run({mode:'publish-one',root,now,env,fetchImpl:fakeX(calls)});
  assert.deepEqual(second.problems,['already-published']);
  assert.equal(calls.filter(c=>c==='POST /2/tweets').length,1);
});
test('aborts on the wrong account before posting',async()=>{
  const calls=[];
  const root=await fixture(doc());
  await assert.rejects(run({mode:'publish-one',root,now,env,fetchImpl:fakeX(calls,{user:'naojun_juken'})}),/wrong_x_identity/);
  assert.ok(!calls.includes('POST /2/tweets'));
});
