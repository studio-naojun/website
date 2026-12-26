/* One approved announcement, @naojun_security only. Manual dispatch; no free-text input, replies or scheduling. */
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {asUrl,cleanUrl,xWeight} from './x_social_publish.mjs';
import {loadAccountCredentials} from './x_account_runtime.mjs';
import {xRequest} from './x_markets_post.mjs';

const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const HANDLE='naojun_security';
const ID=/^[a-z0-9][a-z0-9_-]{5,78}$/;
const CAMPAIGN=/^[a-z0-9_-]{6,64}$/;
const MAX_WINDOW_MS=14*86400000;
const sha=text=>createHash('sha256').update(text).digest('hex');
const readJson=async(path,fallback)=>{try{return JSON.parse(await readFile(path,'utf8'));}catch(e){if(e.code==='ENOENT')return fallback;throw e;}};

/* Returns {problems, post}. Publishing requires an empty problem list. */
export function checkApproval(document,now=new Date()){
  const post=document?.post;
  if(document?.schemaVersion!==1||!post||typeof post!=='object')return {problems:['malformed-document'],post:null};
  const problems=[];
  if(document.status!=='approved')problems.push('not-approved');
  if(post.account!==HANDLE)problems.push('account-not-allowed');
  if(!ID.test(post.id||''))problems.push('bad-id');
  const approved=Date.parse(post.approvedAt),expires=Date.parse(post.expiresAt);
  if(!post.approvedBy||!Number.isFinite(approved)||approved-now.getTime()>300000)problems.push('bad-approval-stamp');
  if(!Number.isFinite(expires)||expires<=now.getTime()||expires-approved>MAX_WINDOW_MS)problems.push('expired-or-too-long');
  const text=typeof post.text==='string'?post.text:'';
  if(!text.trim()||xWeight(text)>280)problems.push('bad-length');
  if(text.includes('@')||text.includes('#'))problems.push('mention-or-hashtag');
  if(post.textSha256!==sha(text))problems.push('text-hash-mismatch');
  const url=cleanUrl(post.canonicalUrl);
  if(!url||url.search||!CAMPAIGN.test(post.campaignId||''))problems.push('bad-destination');
  else{
    const utm=new URL(url);
    utm.searchParams.set('utm_source','x');
    utm.searchParams.set('utm_medium','organic_social');
    utm.searchParams.set('utm_campaign',post.campaignId);
    if(text.split(/https?:\/\/\S+/g).length!==2||!text.endsWith(utm.href))problems.push('url-not-exact');
  }
  return {problems,post};
}

const same=(row,post)=>row.id===post.id||row.textSha256===post.textSha256||row.canonicalUrl===post.canonicalUrl;

export async function run({mode=process.env.X_ONEOFF_MODE||'dry-run',env=process.env,root=ROOT,
    fetchImpl=fetch,now=new Date(),log=console.log}={}){
  if(!['dry-run','publish-one'].includes(mode))throw Error('invalid_oneoff_mode');
  const {problems,post}=checkApproval(await readJson(resolve(root,'content/x-approved-oneoff.json'),{}),now);
  const statePath=resolve(root,'content/x-oneoff-state.json');
  const state=await readJson(statePath,{schemaVersion:1,published:[],uncertain:[]});
  if(state.schemaVersion!==1||!Array.isArray(state.published)||!Array.isArray(state.uncertain))throw Error('invalid_oneoff_state');
  const nina=await readJson(resolve(root,'content/x-social-state.json'),{published:[],uncertain:[]});
  if(post){
    const posted=[...state.published,...(nina.published||[]).filter(r=>r.account==='security')];
    if(posted.some(r=>same(r,post)))problems.push('already-published');
    if(state.uncertain.some(r=>same(r,post)))problems.push('uncertain-check-the-account');
  }
  if(mode==='dry-run')return {status:'dry-run',account:HANDLE,problems,text:post?.text??null,weight:post?.text?xWeight(post.text):0};
  if(problems.length)return {status:'refused',problems};

  const creds=await loadAccountCredentials({target:HANDLE,env,storePath:resolve(root,'content/x-account-credentials.enc.json')});
  const request=(method,path,options={})=>xRequest(method,path,creds,{...options,fetchImpl});
  const me=await request('GET','/2/users/me');
  if(!me.data?.id||me.data.username?.toLowerCase()!==HANDLE)throw Error('wrong_x_identity');
  const recentUrl='/2/users/'+encodeURIComponent(me.data.id)+'/tweets?max_results=20&tweet.fields=entities';
  const find=rows=>(rows||[]).find(r=>r.text===post.text||asUrl(r,post.canonicalUrl,post.campaignId));
  const recent=await request('GET',recentUrl);
  if(recent.data!==undefined&&!Array.isArray(recent.data))throw Error('unverifiable_x_recent_posts');
  let id=find(recent.data)?.id,status='reconciled';
  if(!id){
    try{
      const made=await request('POST','/2/tweets',{body:{text:post.text}});
      if(!made.data?.id)throw Error('uncertain_x_post_response');
      id=made.data.id;status='posted';
    }catch(error){
      const match=/X API HTTP (\d{3})\b/.exec(String(error?.message||''));
      if(match&&Number(match[1])>=400&&Number(match[1])<500)throw error;
      try{id=find((await request('GET',recentUrl)).data)?.id;}catch{id=null;}
      if(!id){
        state.uncertain.push({id:post.id,textSha256:post.textSha256,canonicalUrl:post.canonicalUrl,attemptedAt:now.toISOString()});
        await writeFile(statePath,JSON.stringify(state,null,2)+'\n','utf8');
        log('UNCERTAIN: check the account by hand; this post will not be retried.');
        return {status:'uncertain'};
      }
    }
  }
  const receipt={id:post.id,textSha256:post.textSha256,canonicalUrl:post.canonicalUrl,campaignId:post.campaignId,
    xId:String(id),xUrl:'https://x.com/'+HANDLE+'/status/'+id,publishedAt:now.toISOString(),status};
  state.published.push(receipt);
  await writeFile(statePath,JSON.stringify(state,null,2)+'\n','utf8');
  return {status,receipt};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  run().then(x=>{console.log(JSON.stringify(x));if(x.status==='refused')process.exitCode=1;if(x.status==='uncertain')process.exitCode=2;})
    .catch(e=>{console.error('X one-off publisher: '+e.message);process.exitCode=1;});
}
