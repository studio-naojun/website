/* Publishes the one post AGY queues on its fork. The queue file is read as data only; no fork code runs.
   @naojun_security only, naojun.jp links only, one post per JST day, each page once. */
import {readFile,writeFile,appendFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {asUrl,xWeight} from './x_social_publish.mjs';
import {loadAccountCredentials} from './x_account_runtime.mjs';
import {xRequest} from './x_markets_post.mjs';
import {makeReceipt} from './x_agy_receipt.mjs';

const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const HANDLE='naojun_security';
const KEYS=['createdAt','expiresAt','id','schemaVersion','text','url'];
const ID=/^agy_[a-z0-9_-]{4,56}$/;
const STAMP=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/;
const MAX_BYTES=8192;
const MAX_LIFE_MS=7*86400000;
const DAILY_LIMIT=1;
// Mentions, tags, cashtags (both widths), anything X would turn into a link, and invisible characters.
const BANNED=[
  ['mention-or-hashtag',/[@＠#＃]/],
  ['cashtag',/[$＄][A-Za-z]/],
  ['link-in-text',/https?:|[\p{L}\p{N}_-][.．](?:[A-Za-z]{2,}|日本|みんな|コム)/u],
  ['control-character',/[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/],
];
const sha=value=>createHash('sha256').update(value).digest('hex');
const jstDay=value=>new Date(new Date(value).getTime()+9*3600000).toISOString().slice(0,10);
const readJson=async(path,fallback)=>{try{return JSON.parse(await readFile(path,'utf8'));}catch(e){if(e.code==='ENOENT')return fallback;throw e;}};

function siteUrl(value){
  try{
    const u=new URL(value);
    const ok=u.href===value&&u.protocol==='https:'&&u.hostname==='naojun.jp'&&!u.port&&!u.username&&!u.password&&
      !u.search&&!u.hash&&/^\/(?:[a-z0-9-]+\/)*$/.test(u.pathname);
    return ok?u:null;
  }catch{return null;}
}

export function checkPost(raw,now=new Date()){
  if(Buffer.byteLength(raw)>MAX_BYTES)return {problems:['too-large'],post:null};
  let post;
  try{post=JSON.parse(raw);}catch{return {problems:['not-json'],post:null};}
  if(!post||typeof post!=='object'||Array.isArray(post))return {problems:['not-an-object'],post:null};
  const problems=[];
  if(post.schemaVersion!==1||Object.keys(post).sort().join()!==KEYS.join())problems.push('unexpected-fields');
  if(typeof post.id!=='string'||!ID.test(post.id))problems.push('bad-id');
  const created=STAMP.test(post.createdAt)?Date.parse(post.createdAt):NaN;
  const expires=STAMP.test(post.expiresAt)?Date.parse(post.expiresAt):NaN;
  if(!Number.isFinite(created)||!Number.isFinite(expires)||created-now.getTime()>300000||
    expires<=created||expires-created>MAX_LIFE_MS)problems.push('bad-dates');
  else if(expires<=now.getTime())problems.push('expired');
  const url=siteUrl(post.url);
  if(!url)problems.push('url-not-allowed');
  const text=typeof post.text==='string'?post.text:'';
  if(text.trim()!==text||[...text].length<10)problems.push('bad-text');
  for(const [name,pattern] of BANNED)if(pattern.test(text))problems.push(name);
  let postText=null;
  if(url&&typeof post.id==='string'){
    const utm=new URL(url);
    utm.searchParams.set('utm_source','x');
    utm.searchParams.set('utm_medium','organic_social');
    utm.searchParams.set('utm_campaign',post.id);
    postText=text+'\n'+utm.href;
    if(xWeight(postText)>280)problems.push('too-long');
  }
  return {problems,post,postText};
}

export async function run({mode=process.env.X_AGY_MODE||'dry-run',queueFile=process.env.X_AGY_FILE,
    env=process.env,root=ROOT,fetchImpl=fetch,now=new Date(),log=console.log}={}){
  if(!['dry-run','publish-one'].includes(mode))throw Error('invalid_agy_mode');
  const config=await readJson(resolve(root,'content/x-agy-config.json'),{});
  if(config.enabled!==true)return {status:'disabled'};
  let raw='';
  if(queueFile){try{raw=await readFile(queueFile,'utf8');}catch(e){if(e.code!=='ENOENT')throw e;}}
  if(!raw.trim())return {status:'no-post'};
  const statePath=resolve(root,'content/x-agy-state.json');
  const state=await readJson(statePath,{schemaVersion:1,published:[],uncertain:[],rejected:[]});
  if(state.schemaVersion!==1||![state.published,state.uncertain,state.rejected].every(Array.isArray))throw Error('invalid_agy_state');
  const save=()=>writeFile(statePath,JSON.stringify(state,null,2)+'\n','utf8');
  const fileSha=sha(raw);
  const seen=state.rejected.find(r=>r.fileSha256===fileSha);
  if(seen)return {status:'rejected-before',problems:seen.problems};
  const reject=async(problems,id)=>{
    if(mode==='publish-one'){
      state.rejected=[...state.rejected,{fileSha256:fileSha,id:ID.test(id||'')?id:null,problems,at:now.toISOString()}].slice(-30);
      await save();
    }
    return {status:'rejected',problems,id:ID.test(id||'')?id:null};
  };
  const {problems,post,postText}=checkPost(raw,now);
  if(post&&state.published.some(r=>r.id===post.id))return {status:'already-published',id:post.id};
  if(problems.length===1&&problems[0]==='expired')return {status:'expired',id:post.id};
  if(problems.length)return reject(problems,post?.id);

  const oneoff=await readJson(resolve(root,'content/x-oneoff-state.json'),{published:[]});
  const nina=await readJson(resolve(root,'content/x-social-state.json'),{published:[]});
  const posted=[...state.published,...(oneoff.published||[]),...(nina.published||[]).filter(r=>r.account==='security')];
  if(posted.some(r=>r.canonicalUrl===post.url))return reject(['url-already-posted'],post.id);
  if(state.uncertain.length)return {status:'blocked-uncertain'};
  const today=jstDay(now);
  if([...state.published.map(r=>r.publishedAt),...state.uncertain.map(r=>r.attemptedAt)]
    .filter(at=>jstDay(at)===today).length>=DAILY_LIMIT)return {status:'daily-limit',id:post.id};
  const path=new URL(post.url).pathname;
  const feed=await readJson(resolve(root,'admissions/feed.json'),{entries:[]});
  if((feed.entries||[]).some(row=>row.web_only===true&&'/admissions/'+String(row.path||'').replace(/^\/+|\/+$/g,'')+'/'===path))
    return reject(['web-only-page'],post.id);
  const live=await fetchImpl(post.url,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(20000)});
  if(live.status!==200)return {status:'target-not-live',http:live.status,id:post.id};
  log('POST TEXT ('+xWeight(postText)+'/280):\n'+postText);
  if(mode==='dry-run')return {status:'dry-run',id:post.id,account:HANDLE,text:postText};

  const creds=await loadAccountCredentials({target:HANDLE,env,storePath:resolve(root,'content/x-account-credentials.enc.json')});
  const request=(method,apiPath,options={})=>xRequest(method,apiPath,creds,{...options,fetchImpl});
  const me=await request('GET','/2/users/me');
  if(!me.data?.id||me.data.username?.toLowerCase()!==HANDLE)throw Error('wrong_x_identity');
  const recentUrl='/2/users/'+encodeURIComponent(me.data.id)+'/tweets?max_results=20&tweet.fields=entities';
  const find=rows=>(rows||[]).find(r=>r.text===postText||asUrl(r,post.url,post.id));
  const recent=await request('GET',recentUrl);
  if(recent.data!==undefined&&!Array.isArray(recent.data))throw Error('unverifiable_x_recent_posts');
  let id=find(recent.data)?.id,status='reconciled';
  if(!id){
    try{
      const made=await request('POST','/2/tweets',{body:{text:postText}});
      if(!made.data?.id)throw Error('uncertain_x_post_response');
      id=made.data.id;status='posted';
    }catch(error){
      const code=Number(/X API HTTP (\d{3})\b/.exec(String(error?.message||''))?.[1]);
      if(code===429)return {status:'rate-limited',id:post.id};
      if(code>=400&&code<500)return reject(['x-api-http-'+code],post.id);
      try{id=find((await request('GET',recentUrl)).data)?.id;}catch{id=null;}
      if(!id){
        state.uncertain.push({id:post.id,canonicalUrl:post.url,attemptedAt:now.toISOString()});
        await save();
        return {status:'uncertain',id:post.id};
      }
    }
  }
  const receipt={id:post.id,canonicalUrl:post.url,text:postText,textSha256:sha(postText),
    xId:String(id),xUrl:'https://x.com/'+HANDLE+'/status/'+id,publishedAt:now.toISOString(),status};
  state.published.push(receipt);
  await save();
  return {status,receipt};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  const receiptPath=process.env.X_AGY_RECEIPT;
  const record=async result=>{
    if(receiptPath)await writeFile(receiptPath,JSON.stringify(makeReceipt(result,{
      runId:process.env.GITHUB_RUN_ID,runAttempt:process.env.GITHUB_RUN_ATTEMPT,triggerSha:process.env.GITHUB_SHA,
      headSha:process.env.X_AGY_CHECKOUT_SHA,mode:process.env.X_AGY_MODE||'dry-run',
    }),null,2)+'\n','utf8');
  };
  run().then(async result=>{
    console.log(JSON.stringify(result));
    if(result.status==='rejected')process.exitCode=1;
    if(result.status==='uncertain')process.exitCode=2;
    // Write only after the existing state-save path returns. A receipt failure never retries X.
    try{await record(result);}catch{console.error('X AGY receipt write failed');process.exitCode=1;}
    if(process.env.GITHUB_STEP_SUMMARY)await appendFile(process.env.GITHUB_STEP_SUMMARY,
      '## X AGY queue\n\n```json\n'+JSON.stringify(result,null,2)+'\n```\n');
  },async e=>{
    console.error('X AGY publisher: '+e.message);process.exitCode=1;
    try{await record({status:'publisher-error'});}catch{console.error('X AGY receipt write failed');}
  }).catch(()=>{console.error('X AGY summary write failed');process.exitCode=1;});
}
