/* Stage-1 growth posts: fixed, pre-approved texts for @naojun_security (Buffer) and @naojun.jp (Bluesky).
   Reads content/growth-posts.json. Kill switch: enabled:false. Modes: dry-run (no network), run, clear. */
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {dirname,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createBufferClient,hasBufferTimeConflict} from './x_promo_schedule.mjs';
import {xWeight} from './x_social_publish.mjs';

const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const PDS='https://bsky.social';
const OWNER_DID='did:plc:i7bmtrkfyadjjakfdsqdjwqv';
const COLLECTION='app.bsky.feed.post';
const HOUR=3600000;
const MAX_DAILY=3, MIN_GAP_HOURS=4, MAX_X_QUEUE=10;
const DONE=new Set(['scheduled','sent','unknown']);

const sha=v=>createHash('sha256').update(v).digest('hex');
export const dueMs=item=>Date.parse(`${item.date}T${item.time}:00+09:00`);
const jstDay=ms=>new Date(ms+9*HOUR).toISOString().slice(0,10);

export function compose(item,channel){
  if(!item.url)return {text:item.text,url:null};
  const u=new URL(item.url);
  u.searchParams.set('utm_source',channel==='x'?'x':'bluesky');
  u.searchParams.set('utm_medium','organic_social');
  u.searchParams.set('utm_campaign',item.campaign);
  return {text:`${item.text}\n${u.href}`,url:u.href};
}

export function validate(item){
  const bad=[];
  if(!/^g1_[a-z0-9_]+$/.test(item.id||''))bad.push('id');
  if(!Number.isFinite(dueMs(item)))bad.push('due');
  if(!item.text||item.text!==item.text.trim())bad.push('text');
  if(/[@＠#＃]|https?:/.test(item.text||''))bad.push('banned');
  // Only the portal page: a link to one exam page would start the 72h path cooldown of the existing X slots.
  if(item.url&&(item.url!=='https://naojun.jp/cert/'||!item.campaign))bad.push('url');
  for(const ch of item.channels||[]){
    const {text}=compose(item,ch);
    if(ch==='x'){if(xWeight(text)>280)bad.push('x-too-long');}
    else if(ch==='bluesky'){if([...new Intl.Segmenter('ja').segment(text)].length>300)bad.push('bluesky-too-long');}
    else bad.push('channel');
  }
  return bad;
}

export function tid(item){
  const seed=BigInt('0x'+sha(item.id).slice(0,16));
  const value=((BigInt(dueMs(item))*1000n+((seed>>10n)%1000000n))<<10n)|(seed&1023n);
  const abc='234567abcdefghijklmnopqrstuvwxyz';
  let out='';
  for(let shift=60n;shift>=0n;shift-=5n)out+=abc[Number((value>>shift)&31n)];
  return out;
}

async function bsky(fetchImpl,path,{token,body}={}){
  const res=await fetchImpl(PDS+path,{method:body?'POST':'GET',
    headers:{...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:`Bearer ${token}`}:{})},
    body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)});
  const data=await res.json().catch(()=>null);
  if(!res.ok){const e=new Error(`bluesky_http_${res.status}`);e.status=res.status;e.code=data?.error;throw e;}
  return data;
}

async function getPost(fetchImpl,token,rkey){
  try{return await bsky(fetchImpl,`/xrpc/com.atproto.repo.getRecord?repo=${OWNER_DID}&collection=${COLLECTION}&rkey=${rkey}`,{token});}
  catch(e){if((e.status===400||e.status===404)&&['RecordNotFound','NotFound'].includes(e.code))return null;throw e;}
}

async function runX({items,state,env,fetchImpl,now,horizonHours,account}){
  const nowMs=now.getTime();
  const mine=items.filter(i=>i.channels.includes('x'));
  const open=mine.some(i=>{const s=state.posts[`x:${i.id}`];const d=dueMs(i);
    // A queued post needs a look only after its time (to record it as sent): runs are frequent and
    // the Buffer key is shared with the other schedulers.
    return s?.status==='unknown'||(s?.status==='scheduled'&&d<=nowMs)||(!DONE.has(s?.status)&&d>nowMs+60000&&d<=nowMs+horizonHours*HOUR);});
  if(!open)return;
  const client=createBufferClient({apiKey:env.NAOJUN_BUFFER_API_KEY,fetchImpl});
  const channel=await client.resolveChannel(account);
  const scheduled=await client.listPosts(channel.organizationId,channel.channelId,'scheduled');
  const sent=await client.listPosts(channel.organizationId,channel.channelId,'sent');
  let queue=scheduled.length;
  for(const item of mine){
    const key=`x:${item.id}`, prev=state.posts[key], {text}=compose(item,'x'), due=dueMs(item);
    const hit=sent.find(p=>p.text===text)||scheduled.find(p=>p.text===text);
    if(hit){
      state.posts[key]={status:sent.includes(hit)?'sent':'scheduled',bufferPostId:hit.id,at:hit.sentAt||hit.dueAt,permalink:hit.externalLink||null};
      continue;
    }
    if(DONE.has(prev?.status))continue; // never re-create what may already exist
    if(due<=nowMs+60000||due>nowMs+horizonHours*HOUR)continue;
    if(item.after&&!['scheduled','sent'].includes(state.posts[`x:${item.after}`]?.status))continue;
    if(queue>=MAX_X_QUEUE)break;
    if(hasBufferTimeConflict(due,[...scheduled,...sent],null,60).conflict){state.posts[key]={status:'skipped',reason:'buffer-time-conflict'};continue;}
    try{
      const res=await client.createScheduledPost({channelId:channel.channelId,text,dueAt:new Date(due).toISOString()});
      if(res.ok){state.posts[key]={status:'scheduled',bufferPostId:res.post.id,at:new Date(due).toISOString()};queue++;}
      else state.posts[key]={status:res.definite?'failed':'unknown',reason:res.message};
    }catch(e){state.posts[key]={status:'unknown',reason:e.message};}
  }
}

async function runBluesky({items,state,env,fetchImpl,now,windowHours,sleep}){
  const nowMs=now.getTime();
  const due=items.filter(i=>i.channels.includes('bluesky')&&dueMs(i)<=nowMs&&!['sent'].includes(state.posts[`bluesky:${i.id}`]?.status)
    &&state.posts[`bluesky:${i.id}`]?.status!=='missed');
  let token=null;
  for(const item of due){
    const key=`bluesky:${item.id}`;
    const late=nowMs>dueMs(item)+windowHours*HOUR;
    if(late&&state.posts[key]?.status!=='unknown'){state.posts[key]={status:'missed'};continue;}
    if(item.after&&state.posts[`bluesky:${item.after}`]?.status!=='sent')continue;
    if(!token){
      const s=await bsky(fetchImpl,'/xrpc/com.atproto.server.createSession',{body:{identifier:env.BSKY_HANDLE,password:env.BSKY_APP_PASSWORD}});
      if(s.did!==OWNER_DID)throw new Error('unexpected_bluesky_account');
      token=s.accessJwt;
    }
    const rkey=tid(item);
    const uri=`https://bsky.app/profile/naojun.jp/post/${rkey}`;
    if(await getPost(fetchImpl,token,rkey)){state.posts[key]={status:'sent',permalink:uri};continue;}
    if(late){state.posts[key]={status:'missed'};continue;}
    const page=await bsky(fetchImpl,`/xrpc/com.atproto.repo.listRecords?repo=${OWNER_DID}&collection=${COLLECTION}&limit=100`,{token});
    const times=page.records.map(r=>Date.parse(r.value.createdAt)).filter(Number.isFinite);
    if(times.filter(t=>jstDay(t)===jstDay(nowMs)).length>=MAX_DAILY||times.some(t=>nowMs-t<MIN_GAP_HOURS*HOUR))continue;
    const {text,url}=compose(item,'bluesky');
    const record={$type:COLLECTION,text,langs:['ja'],createdAt:now.toISOString()};
    if(url){
      const start=Buffer.byteLength(text.slice(0,text.indexOf(url)));
      record.facets=[{index:{byteStart:start,byteEnd:start+Buffer.byteLength(url)},features:[{$type:'app.bsky.richtext.facet#link',uri:url}]}];
    }
    try{await bsky(fetchImpl,'/xrpc/com.atproto.repo.createRecord',{token,body:{repo:OWNER_DID,collection:COLLECTION,rkey,record}});}
    catch(e){if(e.status>=400&&e.status<500&&e.status!==409){state.posts[key]={status:'failed',reason:e.message};continue;}}
    await sleep(2000);
    state.posts[key]=await getPost(fetchImpl,token,rkey)?{status:'sent',permalink:uri}:{status:'unknown'};
  }
}

export async function run({mode=process.env.GROWTH_MODE||'dry-run',env=process.env,root=ROOT,fetchImpl=fetch,now=new Date(),
  sleep=ms=>new Promise(r=>setTimeout(r,ms))}={}){
  if(!['dry-run','run','clear'].includes(mode))throw new Error('invalid_mode');
  const config=JSON.parse(await readFile(resolve(root,'content/growth-posts.json'),'utf8'));
  const statePath=resolve(root,'content/growth-state.json');
  const state=JSON.parse(await readFile(statePath,'utf8'));
  const snapshot=()=>JSON.stringify([state.posts,state.errors||[]]);
  const before=snapshot();
  const problems=config.items.flatMap(i=>validate(i).map(p=>`${i.id}:${p}`));
  if(new Set(config.items.map(i=>i.id)).size!==config.items.length)problems.push('duplicate-id');
  if(problems.length)throw new Error('invalid_items '+problems.join(','));
  if(mode==='dry-run')return {status:'dry-run',enabled:config.enabled===true,items:config.items.map(i=>({id:i.id,due:`${i.date} ${i.time} JST`,
    channels:i.channels,x:i.channels.includes('x')?xWeight(compose(i,'x').text):null}))};
  if(mode==='clear'){
    const client=createBufferClient({apiKey:env.NAOJUN_BUFFER_API_KEY,fetchImpl});
    const channel=await client.resolveChannel(config.account);
    const queued=new Set((await client.listPosts(channel.organizationId,channel.channelId,'scheduled')).map(p=>p.id));
    for(const [key,row] of Object.entries(state.posts)){
      if(!queued.has(row.bufferPostId))continue;
      const res=await client.deletePost(row.bufferPostId);
      state.posts[key]=res.ok?{status:'cleared'}:{...row,reason:res.message};
    }
  }else{
    if(config.enabled!==true)return {status:'disabled'};
    const errors=[];
    const args={items:config.items,state,env,fetchImpl,now,sleep};
    // One channel failing must not stop the other, and what was done must still be saved.
    await runX({...args,horizonHours:config.horizonHours,account:config.account}).catch(e=>errors.push(`x:${e.message}`));
    await runBluesky({...args,windowHours:config.blueskyWindowHours}).catch(e=>errors.push(`bluesky:${e.message}`));
    state.errors=errors;
  }
  // Write only on change, so idle runs do not add commits to main.
  if(snapshot()!==before){
    state.updatedAt=now.toISOString();
    await writeFile(statePath,JSON.stringify(state,null,2)+'\n','utf8');
  }
  const bad=Object.entries(state.posts).filter(([,r])=>['failed','unknown'].includes(r.status)).map(([k])=>k);
  return {status:(state.errors?.length||bad.length)?'attention':'ok',bad,errors:state.errors||[]};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const result=await run();
  console.log(JSON.stringify(result,null,2));
  if(result.status==='attention')process.exitCode=1;
}
