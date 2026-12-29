/* Scheduled X promo publisher via Buffer GraphQL API (@naojun_security only, 0 extra cost).
   Reads content/x-promo-config.json, content/x-promo-catalog.json, exam banks, and ai-dev/feed.json.
   Enforces strict deduplication, cooldowns, Buffer conflict checks, and kill switch (enabled: false). */
import {appendFile,readdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {xWeight} from './x_social_publish.mjs';

const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const BUFFER_API_URL='https://api.buffer.com';
const JST_OFFSET_MS=9*3600000;
const HOUR_MS=3600000;
const DAY_MS=86400000;
const MIN_LEAD_MS=60000;

export const BANNED_PATTERNS=[
  ['mention-or-hashtag',/[@＠#＃]/],
  ['cashtag',/[$＄][A-Za-z]/],
  ['link-in-text',/https?:|[\p{L}\p{N}_-][.．](?:[A-Za-z]{2,}|日本|みんな|コム)/u],
  ['control-character',/[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/],
];

const CASE_START_REF=/^(?:この|その|上記の|前述の|同社|当社|当店|同院|同校|当行|本ケース|本シナリオ|本案件|集まっている|提供された|提示された)/;
const CASE_BODY_REF=/(?:このケース|このシナリオ|この案件|この会社|この組織|この店舗|この病院|この学校|この企業|上記の|前述の|同社|当社|当店|同院|同校|当行|本ケース|本シナリオ|前問|前の問題|設定文|前提の|集まっている(?:data|データ))/;

const sha256=value=>createHash('sha256').update(String(value)).digest('hex');

async function readJson(filePath,fallback){
  try{
    return JSON.parse(await readFile(filePath,'utf8'));
  }catch(error){
    if(error.code==='ENOENT')return fallback;
    throw error;
  }
}

export function normalizeCanonicalPath(value){
  try{
    const u=new URL(value);
    if(u.protocol!=='https:'||u.hostname!=='naojun.jp')return null;
    const path=u.pathname.endsWith('/')?u.pathname:u.pathname+'/';
    return path;
  }catch{
    return null;
  }
}

export function extractSitePathsFromText(text){
  const urls=String(text||'').match(/https?:\/\/[^\s<>()]+/g)||[];
  const paths=[];
  for(const raw of urls){
    const cleaned=raw.replace(/[.,;:!?」』）\]]+$/,'');
    const path=normalizeCanonicalPath(cleaned);
    if(path&&!paths.includes(path))paths.push(path);
  }
  return paths;
}

export function buildTrackedUrl(baseUrl,utmCampaign,extraParams={}){
  const u=new URL(baseUrl);
  if(u.protocol!=='https:'||u.hostname!=='naojun.jp'||u.port||u.username||u.password||u.hash){
    throw new Error('invalid_target_url');
  }
  for(const [k,v] of Object.entries(extraParams)){
    if(v!==undefined&&v!==null)u.searchParams.set(k,String(v));
  }
  u.searchParams.set('utm_source','x');
  u.searchParams.set('utm_medium','organic_social');
  u.searchParams.set('utm_campaign',utmCampaign);
  return u.href;
}

export function validatePost(bodyText,trackedUrl,{requireUnofficial=false}={}){
  const problems=[];
  const body=typeof bodyText==='string'?bodyText.trim():'';
  if(!body)problems.push('empty-body');
  if(bodyText!==body)problems.push('untrimmed-body');
  for(const [name,pattern] of BANNED_PATTERNS){
    if(pattern.test(body))problems.push(name);
  }
  if(requireUnofficial&&!body.includes('非公式'))problems.push('missing-unofficial');

  let parsedUrl=null;
  try{
    parsedUrl=new URL(trackedUrl);
    if(parsedUrl.protocol!=='https:'||parsedUrl.hostname!=='naojun.jp'||parsedUrl.port||parsedUrl.username||parsedUrl.password||parsedUrl.hash){
      problems.push('invalid-url');
    }else if(
      parsedUrl.searchParams.get('utm_source')!=='x'||
      parsedUrl.searchParams.get('utm_medium')!=='organic_social'||
      !/^xp_[a-z0-9_]+$/.test(parsedUrl.searchParams.get('utm_campaign')||'')
    ){
      problems.push('invalid-utm');
    }
  }catch{
    problems.push('invalid-url');
  }

  const fullText=body+'\n'+trackedUrl;
  const weight=xWeight(fullText);
  if(weight>280)problems.push('too-long');
  const urlCount=(fullText.match(/https?:\/\/\S+/g)||[]).length;
  if(urlCount!==1||!fullText.endsWith(trackedUrl))problems.push('must-end-with-single-url');

  return {ok:problems.length===0,problems,fullText,weight,textSha256:sha256(fullText)};
}

export function isSelfContainedQuestion(question){
  const text=typeof question?.q==='string'?question.q.trim():'';
  if(!text||text.includes('\n'))return false;
  const unquoted=text.replace(/「[^」]*」/g,'');
  if(CASE_START_REF.test(unquoted)||CASE_BODY_REF.test(unquoted))return false;
  for(const [,pattern] of BANNED_PATTERNS){
    if(pattern.test(text))return false;
  }
  return true;
}

function jstParts(date){
  const d=new Date(date.getTime()+JST_OFFSET_MS);
  return {
    year:d.getUTCFullYear(),
    month:d.getUTCMonth()+1,
    day:d.getUTCDate(),
    hour:d.getUTCHours(),
    minute:d.getUTCMinutes(),
  };
}

function jstDateTimeToUtc(year,month,day,hour,minute){
  return new Date(Date.UTC(year,month-1,day,hour,minute,0,0)-JST_OFFSET_MS);
}

function pad2(n){return String(n).padStart(2,'0');}

export function formatJst(isoOrDate){
  const d=new Date(new Date(isoOrDate).getTime()+JST_OFFSET_MS);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth()+1)}-${pad2(d.getUTCDate())} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())} JST`;
}

export function makeSlotId(dueAt,slot){
  const d=new Date(dueAt.getTime()+JST_OFFSET_MS);
  const ymd=`${d.getUTCFullYear()}${pad2(d.getUTCMonth()+1)}${pad2(d.getUTCDate())}`;
  const hm=String(slot.timeJst).replace(':','');
  return `xp_${ymd}_${hm}_${slot.id}`;
}

export function generateUpcomingSlots(config,now,{horizonHours,maxSlots,days}={}){
  const slots=Array.isArray(config?.slots)?config.slots:[];
  const base=jstParts(now);
  const effectiveHours=days?days*24:(horizonHours??config.horizonHours??48);
  const endMs=now.getTime()+effectiveHours*HOUR_MS;
  const maxDays=Math.ceil(effectiveHours/24)+2;
  const out=[];
  for(let offset=0;offset<=maxDays;offset++){
    const dayDate=new Date(Date.UTC(base.year,base.month-1,base.day+offset));
    const y=dayDate.getUTCFullYear(),m=dayDate.getUTCMonth()+1,d=dayDate.getUTCDate();
    for(const slot of slots){
      const match=/^(\d{2}):(\d{2})$/.exec(String(slot.timeJst||''));
      if(!match)continue;
      const dueAt=jstDateTimeToUtc(y,m,d,Number(match[1]),Number(match[2]));
      if(dueAt.getTime()<=now.getTime()+MIN_LEAD_MS)continue;
      if(!days&&dueAt.getTime()>endMs)continue;
      out.push({
        id:makeSlotId(dueAt,slot),
        slotId:slot.id,
        slot:slot.timeJst,
        lane:slot.lane,
        utmCampaign:slot.utmCampaign,
        overrideLane:slot.overrideLane||null,
        overrideUtmCampaign:slot.overrideUtmCampaign||null,
        overrideWithinHours:slot.overrideWithinHours??config.aidevOverrideHours??36,
        dueAt:dueAt.toISOString(),
        dueMs:dueAt.getTime(),
      });
    }
  }
  out.sort((a,b)=>a.dueMs-b.dueMs);
  const limit=days?days*slots.length:(maxSlots??config.maxScheduled??6);
  return out.slice(0,limit);
}

async function listSubdirs(dirPath){
  try{
    const entries=await readdir(dirPath,{withFileTypes:true});
    return entries.filter(e=>e.isDirectory()).map(e=>e.name).sort();
  }catch(error){
    if(error.code==='ENOENT')return [];
    throw error;
  }
}

function interleaveGroups(groups){
  const queues=groups.map(g=>g.slice());
  const result=[];
  let active=true;
  while(active){
    active=false;
    for(const q of queues){
      if(q.length){
        result.push(q.shift());
        active=true;
      }
    }
  }
  return result;
}

export async function loadQuestionPool(root){
  const specs=[
    {lane:'cert',dir:'cert/data',urlPrefix:'https://naojun.jp/cert/',utmCampaign:'xp_cert'},
    {lane:'claude',dir:'claude-cert/data',urlPrefix:'https://naojun.jp/claude-cert/',utmCampaign:'xp_claude'},
  ];
  const pools={cert:[],claude:[]};
  for(const spec of specs){
    const baseDir=resolve(root,spec.dir);
    const exams=await listSubdirs(baseDir);
    const examBuckets=[];
    for(const exam of exams){
      const examDir=resolve(baseDir,exam);
      const meta=await readJson(resolve(examDir,'meta.json'),null);
      if(!meta||!meta.code)continue;
      const sets=Array.isArray(meta.sets)?meta.sets:[1];
      const setBuckets=[];
      for(const setNo of sets){
        const setData=await readJson(resolve(examDir,`set${setNo}.json`),null);
        if(!setData||!Array.isArray(setData.questions))continue;
        const bucket=[];
        for(let i=0;i<setData.questions.length;i++){
          const q=setData.questions[i];
          if(!isSelfContainedQuestion(q))continue;
          const idMatchesIndex=q.id===i+1;
          const header=idMatchesIndex
            ?`【${meta.code} 非公式練習問題】`
            :`【${meta.code} 非公式練習問題 第${setNo}回 問${i+1}】`;
          const bodyText=`${header}\n${q.q.trim()}`;
          const trackedUrl=buildTrackedUrl(
            `${spec.urlPrefix}${exam}/`,
            spec.utmCampaign,
            idMatchesIndex?{set:setNo,q:q.id}:{set:setNo}
          );
          const check=validatePost(bodyText,trackedUrl,{requireUnofficial:true});
          if(!check.ok)continue;
          bucket.push({
            lane:spec.lane,
            isQuestion:true,
            sourceKey:`question:${exam}:set${setNo}:q${q.id}`,
            questionKey:`${exam}:${setNo}:${q.id}`,
            exam,
            setNo,
            questionId:q.id,
            url:trackedUrl,
            canonicalPath:normalizeCanonicalPath(`${spec.urlPrefix}${exam}/`),
            text:check.fullText,
            textSha256:check.textSha256,
            weight:check.weight,
          });
        }
        if(bucket.length)setBuckets.push(bucket);
      }
      const merged=interleaveGroups(setBuckets);
      if(merged.length)examBuckets.push(merged);
    }
    pools[spec.lane]=interleaveGroups(examBuckets);
  }
  return pools;
}

export async function loadWebOnlyPaths(root){
  const blocked=new Set();
  for(const [feedFile,prefix] of [['admissions/feed.json','/admissions/'],['ai-dev/feed.json','/ai-dev/']]){
    const feed=await readJson(resolve(root,feedFile),{entries:[]});
    for(const row of Array.isArray(feed?.entries)?feed.entries:[]){
      if(row?.web_only===true&&row.path){
        blocked.add(prefix+String(row.path).replace(/^\/+|\/+$/g,'')+'/');
      }
    }
  }
  return blocked;
}

export async function loadAidevCandidates(root,catalog,dueMs,overrideWithinHours,webOnlyPaths){
  const feed=await readJson(resolve(root,'ai-dev/feed.json'),{entries:[]});
  const entries=Array.isArray(feed?.entries)?feed.entries:[];
  const windowMs=overrideWithinHours*HOUR_MS;
  const catalogByEntry=new Map();
  for(const item of Array.isArray(catalog?.aidev)?catalog.aidev:[]){
    if(item?.entryId)catalogByEntry.set(item.entryId,item);
  }
  const templates=Array.isArray(catalog?.aidevTemplates)&&catalog.aidevTemplates.length
    ?catalog.aidevTemplates
    :[{id:'default',format:'{title}\n{summary}'}];

  const out=[];
  for(const entry of entries){
    if(entry?.type!=='daily'||entry?.web_only===true||!entry.path)continue;
    const stampRaw=entry.updated_at||entry.published_at;
    const parsed=typeof stampRaw==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(stampRaw)
      ?Date.parse(stampRaw+'T09:00:00+09:00')
      :Date.parse(stampRaw);
    if(!Number.isFinite(parsed))continue;
    const ageMs=dueMs-parsed;
    if(ageMs<0||ageMs>windowMs)continue;
    const canonicalPath='/ai-dev/'+String(entry.path).replace(/^\/+|\/+$/g,'')+'/';
    if(webOnlyPaths.has(canonicalPath))continue;
    const baseUrl='https://naojun.jp'+canonicalPath;
    const trackedUrl=buildTrackedUrl(baseUrl,'xp_aidev');

    const manual=catalogByEntry.get(entry.id);
    if(manual&&typeof manual.text==='string'){
      const check=validatePost(manual.text,trackedUrl);
      if(check.ok){
        out.push({
          lane:'aidev',
          isQuestion:false,
          sourceKey:`aidev:${entry.id}`,
          catalogId:manual.id,
          url:trackedUrl,
          canonicalPath,
          text:check.fullText,
          textSha256:check.textSha256,
          weight:check.weight,
          publishedMs:parsed,
        });
        continue;
      }
    }

    for(const tpl of templates){
      const rawBody=String(tpl.format||'')
        .replace(/\{title\}/g,String(entry.title||'').trim())
        .replace(/\{summary\}/g,String(entry.summary||'').trim())
        .trim();
      const check=validatePost(rawBody,trackedUrl);
      if(check.ok){
        out.push({
          lane:'aidev',
          isQuestion:false,
          sourceKey:`aidev:${entry.id}`,
          catalogId:null,
          url:trackedUrl,
          canonicalPath,
          text:check.fullText,
          textSha256:check.textSha256,
          weight:check.weight,
          publishedMs:parsed,
        });
        break;
      }
    }
  }
  out.sort((a,b)=>b.publishedMs-a.publishedMs);
  return out;
}

export function loadWorksCandidates(catalog,utmCampaign,webOnlyPaths){
  const list=Array.isArray(catalog?.works)?catalog.works:[];
  const out=[];
  for(const item of list){
    if(!item?.id||!item?.url||!item?.text)continue;
    const canonicalPath=normalizeCanonicalPath(item.url);
    if(!canonicalPath||webOnlyPaths.has(canonicalPath))continue;
    const trackedUrl=buildTrackedUrl(item.url,utmCampaign);
    const check=validatePost(item.text,trackedUrl);
    if(!check.ok)continue;
    out.push({
      lane:'works',
      isQuestion:false,
      sourceKey:`catalog:${item.id}`,
      catalogId:item.id,
      url:trackedUrl,
      canonicalPath,
      text:check.fullText,
      textSha256:check.textSha256,
      weight:check.weight,
    });
  }
  return out;
}

export async function loadExternalXHistory(root){
  const history=[];
  const agy=await readJson(resolve(root,'content/x-agy-state.json'),{published:[],uncertain:[]});
  const oneoff=await readJson(resolve(root,'content/x-oneoff-state.json'),{published:[],uncertain:[]});
  const social=await readJson(resolve(root,'content/x-social-state.json'),{published:[],uncertain:[]});

  const add=(rows,source,{filterSecurity=false}={})=>{
    for(const r of Array.isArray(rows)?rows:[]){
      if(filterSecurity&&r?.account!=='security')continue;
      const at=Date.parse(r?.publishedAt||r?.attemptedAt||r?.sentAt||r?.dueAt||'');
      const path=normalizeCanonicalPath(r?.canonicalUrl||r?.url);
      history.push({
        source,
        path,
        atMs:Number.isFinite(at)?at:null,
        textSha256:r?.textSha256||null,
      });
    }
  };
  add(agy.published,'x-agy');
  add(agy.uncertain,'x-agy-uncertain');
  add(oneoff.published,'x-oneoff');
  add(oneoff.uncertain,'x-oneoff-uncertain');
  add(social.published,'x-social',{filterSecurity:true});
  add(social.uncertain,'x-social-uncertain',{filterSecurity:true});
  return history;
}

export function buildLedgerContext({state,externalHistory,bufferScheduled,bufferSent}){
  const ownedIds=new Set(
    (state.items||[]).map(i=>i.bufferPostId).filter(Boolean)
  );
  const usedHashes=new Set(state.usedTextSha256||[]);
  const usedQuestions=new Set(state.usedQuestionKeys||[]);
  const usedCatalogIds=new Set(state.usedCatalogIds||[]);

  for(const item of state.items||[]){
    if(['scheduled','sent','unknown'].includes(item.status)){
      if(item.textSha256)usedHashes.add(item.textSha256);
      if(item.questionKey)usedQuestions.add(item.questionKey);
      if(item.catalogId)usedCatalogIds.add(item.catalogId);
    }
  }
  for(const row of externalHistory||[]){
    if(row.textSha256)usedHashes.add(row.textSha256);
  }
  const bufferAll=[...(bufferScheduled||[]),...(bufferSent||[])];
  for(const post of bufferAll){
    if(post?.text)usedHashes.add(sha256(post.text));
  }
  return {ownedIds,usedHashes,usedQuestions,usedCatalogIds,bufferAll};
}

export function hasBufferTimeConflict(dueMs,bufferAll,ownedSlotPostId,conflictMinutes=60){
  const windowMs=conflictMinutes*60000;
  for(const post of bufferAll||[]){
    if(!post)continue;
    if(ownedSlotPostId&&post.id===ownedSlotPostId)continue;
    const t=Date.parse(post.dueAt||post.sentAt||'');
    if(!Number.isFinite(t))continue;
    if(Math.abs(t-dueMs)<=windowMs){
      return {conflict:true,postId:post.id||null,at:post.dueAt||post.sentAt};
    }
  }
  return {conflict:false};
}

export function isCandidateEligible(candidate,dueMs,context,{state,externalHistory,config}){
  if(context.usedHashes.has(candidate.textSha256))return {ok:false,reason:'duplicate-text'};
  if(candidate.questionKey&&context.usedQuestions.has(candidate.questionKey))return {ok:false,reason:'duplicate-question'};
  if(candidate.catalogId&&context.usedCatalogIds.has(candidate.catalogId))return {ok:false,reason:'duplicate-catalog'};

  const externalCooldownMs=(config.samePathCooldownHours??72)*HOUR_MS;
  const ownCooldownMs=(candidate.isQuestion
    ?(config.questionSamePathCooldownHours??24)
    :(config.samePathCooldownHours??72))*HOUR_MS;

  for(const row of externalHistory||[]){
    if(!row.path||row.path!==candidate.canonicalPath)continue;
    if(row.atMs!==null&&Math.abs(dueMs-row.atMs)<externalCooldownMs){
      return {ok:false,reason:'external-path-cooldown'};
    }
  }

  for(const post of context.bufferAll||[]){
    if(!post?.text)continue;
    const postPaths=extractSitePathsFromText(post.text);
    if(!postPaths.includes(candidate.canonicalPath))continue;
    const t=Date.parse(post.dueAt||post.sentAt||'');
    if(!Number.isFinite(t))continue;
    const isOwned=context.ownedIds.has(post.id);
    const limitMs=isOwned?ownCooldownMs:externalCooldownMs;
    if(Math.abs(dueMs-t)<limitMs){
      return {ok:false,reason:isOwned?'own-buffer-path-cooldown':'buffer-path-cooldown'};
    }
  }

  for(const item of state.items||[]){
    if(!['scheduled','sent','unknown'].includes(item.status))continue;
    const itemPath=item.canonicalPath||normalizeCanonicalPath(item.url);
    if(!itemPath||itemPath!==candidate.canonicalPath)continue;
    const t=Date.parse(item.dueAt||item.sentAt||'');
    if(!Number.isFinite(t))continue;
    if(Math.abs(dueMs-t)<ownCooldownMs){
      return {ok:false,reason:'own-state-path-cooldown'};
    }
  }

  return {ok:true,reason:null};
}

export function createBufferClient({apiKey,fetchImpl=fetch,apiUrl=BUFFER_API_URL}){
  if(!apiKey||!String(apiKey).trim())throw new Error('missing_buffer_api_key');
  async function request(query,variables={}){
    const res=await fetchImpl(apiUrl,{
      method:'POST',
      headers:{
        'Content-Type':'application/json',
        Authorization:`Bearer ${apiKey}`,
      },
      body:JSON.stringify({query,variables}),
      signal:AbortSignal.timeout(20000),
    });
    const raw=await res.text();
    let payload=null;
    try{payload=JSON.parse(raw);}catch{payload=null;}
    if(!res.ok){
      const err=new Error(`Buffer API HTTP ${res.status}`);
      err.httpStatus=res.status;
      err.payload=payload;
      throw err;
    }
    if(!payload||typeof payload!=='object'){
      throw new Error('Buffer API invalid JSON response');
    }
    if(Array.isArray(payload.errors)&&payload.errors.length){
      const msg=payload.errors.map(e=>e?.message||'GraphQL error').join('; ');
      const err=new Error(`Buffer GraphQL error: ${msg}`);
      err.graphqlErrors=payload.errors;
      throw err;
    }
    return payload.data;
  }

  async function resolveChannel(handle){
    const want=String(handle||'').replace(/^@/,'').toLowerCase();
    const accountData=await request(`
      query GetAccountOrganizations {
        account {
          id
          organizations {
            id
            name
          }
        }
      }
    `);
    const orgs=accountData?.account?.organizations;
    if(!Array.isArray(orgs)||!orgs.length)throw new Error('buffer_no_organizations');

    const matches=[];
    for(const org of orgs){
      const chData=await request(`
        query GetOrgChannels($input: ChannelsInput!) {
          channels(input: $input) {
            id
            name
            displayName
            service
          }
        }
      `,{input:{organizationId:org.id}});
      for(const ch of Array.isArray(chData?.channels)?chData.channels:[]){
        const service=String(ch?.service||'').toLowerCase();
        if(!['twitter','x'].includes(service))continue;
        const names=[ch.name,ch.displayName]
          .filter(Boolean)
          .map(v=>String(v).replace(/^@/,'').toLowerCase());
        if(names.includes(want)){
          matches.push({organizationId:org.id,channelId:ch.id,name:ch.name,displayName:ch.displayName,service});
        }
      }
    }
    if(matches.length!==1){
      throw new Error(matches.length===0?`buffer_channel_not_found:${want}`:`buffer_channel_ambiguous:${want}`);
    }
    return matches[0];
  }

  async function listPosts(organizationId,channelId,status){
    const posts=[];
    let after=null;
    for(let page=0;page<4;page++){
      const data=await request(`
        query GetChannelPosts($input: PostsInput!, $first: Int, $after: String) {
          posts(input: $input, first: $first, after: $after) {
            edges {
              node {
                id
                text
                status
                dueAt
                sentAt
                externalLink
                channelId
              }
            }
            pageInfo {
              hasNextPage
              endCursor
            }
          }
        }
      `,{
        first:50,
        after,
        input:{
          organizationId,
          filter:{
            status:[status],
            channelIds:[channelId],
          },
          sort:[{field:'dueAt',direction:'desc'}],
        },
      });
      const edges=data?.posts?.edges;
      if(!Array.isArray(edges))throw new Error(`buffer_invalid_posts_response:${status}`);
      for(const edge of edges){
        if(edge?.node)posts.push(edge.node);
      }
      if(!data?.posts?.pageInfo?.hasNextPage||!data?.posts?.pageInfo?.endCursor)break;
      after=data.posts.pageInfo.endCursor;
    }
    return posts;
  }

  async function createScheduledPost({channelId,text,dueAt}){
    const data=await request(`
      mutation CreateScheduledPost($input: CreatePostInput!) {
        createPost(input: $input) {
          __typename
          ... on PostActionSuccess {
            post {
              id
              text
              status
              dueAt
              sentAt
              externalLink
            }
          }
          ... on MutationError {
            message
          }
        }
      }
    `,{
      input:{
        channelId,
        text,
        schedulingType:'automatic',
        mode:'customScheduled',
        dueAt,
      },
    });
    const res=data?.createPost;
    if(res?.post?.id)return {ok:true,post:res.post};
    if(res?.message){
      return {ok:false,definite:true,message:res.message};
    }
    return {ok:false,definite:false,message:'uncertain_create_post_response'};
  }

  async function deletePost(id){
    const data=await request(`
      mutation DeleteScheduledPost($input: DeletePostInput!) {
        deletePost(input: $input) {
          __typename
          ... on DeletePostSuccess {
            id
          }
          ... on MutationError {
            message
          }
        }
      }
    `,{input:{id}});
    const res=data?.deletePost;
    if(res?.id)return {ok:true,id:res.id};
    return {ok:false,message:res?.message||'delete_post_failed'};
  }

  return {request,resolveChannel,listPosts,createScheduledPost,deletePost};
}

function matchBufferPost(item,posts){
  if(item.bufferPostId){
    const byId=posts.find(p=>p?.id===item.bufferPostId);
    if(byId)return byId;
  }
  const dueMs=Date.parse(item.dueAt||'');
  return posts.find(p=>{
    if(!p?.text)return false;
    const sameText=p.text===item.text||(item.textSha256&&sha256(p.text)===item.textSha256);
    if(!sameText)return false;
    const pMs=Date.parse(p.dueAt||p.sentAt||'');
    if(!Number.isFinite(dueMs)||!Number.isFinite(pMs))return true;
    return Math.abs(pMs-dueMs)<=5*60000;
  })||null;
}

export function reconcileState(state,bufferScheduled,bufferSent,now){
  const nowIso=now.toISOString();
  const changes=[];
  for(const item of state.items||[]){
    if(!['scheduled','unknown'].includes(item.status))continue;
    const sentMatch=matchBufferPost(item,bufferSent);
    if(sentMatch){
      item.bufferPostId=sentMatch.id;
      item.status='sent';
      item.sentAt=sentMatch.sentAt||sentMatch.dueAt||nowIso;
      item.permalink=sentMatch.externalLink||item.permalink||null;
      item.reason=null;
      item.updatedAt=nowIso;
      changes.push({id:item.id,status:'sent',permalink:item.permalink});
      continue;
    }
    const scheduledMatch=matchBufferPost(item,bufferScheduled);
    if(scheduledMatch){
      item.bufferPostId=scheduledMatch.id;
      item.status='scheduled';
      item.reason=null;
      item.updatedAt=nowIso;
      changes.push({id:item.id,status:'scheduled',bufferPostId:scheduledMatch.id});
      continue;
    }
    const dueMs=Date.parse(item.dueAt||'');
    if(item.status==='scheduled'&&Number.isFinite(dueMs)&&dueMs<now.getTime()-15*60000){
      item.status='unknown';
      item.reason='missing-from-buffer-after-due';
      item.updatedAt=nowIso;
      changes.push({id:item.id,status:'unknown',reason:item.reason});
    }
  }
  return changes;
}

function pruneState(state,now,retentionDays=60){
  const cutoffMs=now.getTime()-retentionDays*DAY_MS;
  state.items=(state.items||[]).filter(item=>{
    const t=Date.parse(item.dueAt||item.updatedAt||'');
    return !Number.isFinite(t)||t>=cutoffMs;
  });
}

function recordUsed(state,context,candidate){
  if(candidate.textSha256){
    context.usedHashes.add(candidate.textSha256);
    if(!state.usedTextSha256.includes(candidate.textSha256))state.usedTextSha256.push(candidate.textSha256);
  }
  if(candidate.questionKey){
    context.usedQuestions.add(candidate.questionKey);
    if(!state.usedQuestionKeys.includes(candidate.questionKey))state.usedQuestionKeys.push(candidate.questionKey);
  }
  if(candidate.catalogId){
    context.usedCatalogIds.add(candidate.catalogId);
    if(!state.usedCatalogIds.includes(candidate.catalogId))state.usedCatalogIds.push(candidate.catalogId);
  }
}

function defaultState(enabled=false){
  return {
    schemaVersion:1,
    updatedAt:null,
    lastRunAt:null,
    lastMode:null,
    enabled,
    items:[],
    usedTextSha256:[],
    usedQuestionKeys:[],
    usedCatalogIds:[],
  };
}

function normalizeState(raw,enabled){
  const s=raw&&typeof raw==='object'?raw:defaultState(enabled);
  if(s.schemaVersion!==1)throw new Error('invalid_promo_state');
  if(!Array.isArray(s.items))s.items=[];
  if(!Array.isArray(s.usedTextSha256))s.usedTextSha256=[];
  if(!Array.isArray(s.usedQuestionKeys))s.usedQuestionKeys=[];
  if(!Array.isArray(s.usedCatalogIds))s.usedCatalogIds=[];
  s.enabled=enabled===true;
  return s;
}

export function formatPreviewText(items,now){
  const lines=[
    `# X定時投稿 dry-run プレビュー（7日分 ${items.length}件）`,
    `生成基準時刻: ${formatJst(now)}`,
    '※ enabled: false のため実予約・投稿は行っていません。',
    '',
  ];
  items.forEach((item,idx)=>{
    lines.push(`--- [${idx+1}/${items.length}] ${formatJst(item.dueAt)} | lane: ${item.lane} | id: ${item.id} | weight: ${xWeight(item.text)}/280 ---`);
    lines.push(item.text);
    lines.push('');
  });
  return lines.join('\n');
}

export async function run({
  mode=process.env.X_PROMO_MODE||'dry-run',
  days=null,
  previewOut=null,
  ignoreDisabled=false,
  env=process.env,
  root=ROOT,
  fetchImpl=fetch,
  now=new Date(),
  log=console.log,
}={}){
  if(!['dry-run','schedule','clear','preview'].includes(mode)){
    throw new Error(`invalid_promo_mode:${mode}`);
  }
  const config=await readJson(resolve(root,'content/x-promo-config.json'),null);
  if(!config||config.schemaVersion!==1||!Array.isArray(config.slots)){
    throw new Error('invalid_promo_config');
  }
  const enabled=config.enabled===true;
  const statePath=resolve(root,'content/x-promo-state.json');
  const state=normalizeState(await readJson(statePath,defaultState(enabled)),enabled);

  if(mode==='clear'){
    const client=createBufferClient({apiKey:env.NAOJUN_BUFFER_API_KEY,fetchImpl});
    const channel=await client.resolveChannel(config.account||'naojun_security');
    const bufferScheduled=await client.listPosts(channel.organizationId,channel.channelId,'scheduled');
    const bufferScheduledIds=new Set(bufferScheduled.map(p=>p.id));
    const cleared=[];
    const failed=[];
    for(const item of state.items){
      if(item.status!=='scheduled'||!item.bufferPostId)continue;
      if(!bufferScheduledIds.has(item.bufferPostId))continue;
      const res=await client.deletePost(item.bufferPostId);
      if(res.ok){
        cleared.push({id:item.id,bufferPostId:item.bufferPostId});
        item.status='skipped';
        item.reason='cleared-manually';
        item.bufferPostId=null;
        item.updatedAt=now.toISOString();
      }else{
        failed.push({id:item.id,bufferPostId:item.bufferPostId,message:res.message});
      }
    }
    state.updatedAt=now.toISOString();
    state.lastRunAt=now.toISOString();
    state.lastMode='clear';
    pruneState(state,now,config.retentionDays??60);
    await writeFile(statePath,JSON.stringify(state,null,2)+'\n','utf8');
    return {status:'cleared',cleared,failed};
  }

  if(!enabled&&mode!=='preview'&&!ignoreDisabled){
    return {status:'disabled',enabled:false,mode,planned:[],scheduled:[],skipped:[]};
  }

  const catalog=await readJson(resolve(root,'content/x-promo-catalog.json'),{works:[],aidev:[]});
  const webOnlyPaths=await loadWebOnlyPaths(root);
  const worksPool=loadWorksCandidates(catalog,'xp_works',webOnlyPaths);
  const questionPools=await loadQuestionPool(root);
  const externalHistory=await loadExternalXHistory(root);

  let client=null,channel=null,bufferScheduled=[],bufferSent=[],reconciled=[];
  if(mode==='schedule'){
    client=createBufferClient({apiKey:env.NAOJUN_BUFFER_API_KEY,fetchImpl});
    channel=await client.resolveChannel(config.account||'naojun_security');
    bufferScheduled=await client.listPosts(channel.organizationId,channel.channelId,'scheduled');
    bufferSent=await client.listPosts(channel.organizationId,channel.channelId,'sent');
    reconciled=reconcileState(state,bufferScheduled,bufferSent,now);
  }

  const context=buildLedgerContext({state,externalHistory,bufferScheduled,bufferSent});
  const previewDays=mode==='preview'?(days||7):days;
  const slots=generateUpcomingSlots(config,now,{
    horizonHours:config.horizonHours??48,
    maxSlots:config.maxScheduled??6,
    days:previewDays,
  });

  const planned=[];
  const scheduled=[];
  const skipped=[];
  const failed=[];
  const unknown=[];
  let activeBufferQueueCount=bufferScheduled.length;
  const maxBufferQueue=config.bufferQueueLimit??10;

  for(const slot of slots){
    const existing=state.items.find(i=>i.id===slot.id&&['scheduled','sent','unknown'].includes(i.status));
    if(existing){
      continue;
    }

    const timeCheck=hasBufferTimeConflict(slot.dueMs,context.bufferAll,null,config.bufferConflictMinutes??60);
    if(timeCheck.conflict){
      const rec={
        id:slot.id,slot:slot.slot,lane:slot.lane,dueAt:slot.dueAt,
        url:null,text:null,textSha256:null,bufferPostId:null,
        status:'skipped',sentAt:null,permalink:null,
        reason:'buffer-time-conflict',updatedAt:now.toISOString(),
      };
      skipped.push(rec);
      if(mode==='schedule')state.items.push(rec);
      continue;
    }

    if(mode==='schedule'&&activeBufferQueueCount>=maxBufferQueue){
      const rec={
        id:slot.id,slot:slot.slot,lane:slot.lane,dueAt:slot.dueAt,
        url:null,text:null,textSha256:null,bufferPostId:null,
        status:'skipped',sentAt:null,permalink:null,
        reason:'buffer-queue-limit',updatedAt:now.toISOString(),
      };
      skipped.push(rec);
      state.items.push(rec);
      continue;
    }

    let candidate=null;
    if(slot.lane==='works'){
      candidate=worksPool.find(c=>isCandidateEligible(c,slot.dueMs,context,{state,externalHistory,config}).ok)||null;
    }else if(slot.lane==='cert'){
      candidate=questionPools.cert.find(c=>isCandidateEligible(c,slot.dueMs,context,{state,externalHistory,config}).ok)||null;
    }else if(slot.lane==='claude'){
      if(slot.overrideLane==='aidev'){
        const aidevList=await loadAidevCandidates(root,catalog,slot.dueMs,slot.overrideWithinHours,webOnlyPaths);
        candidate=aidevList.find(c=>isCandidateEligible(c,slot.dueMs,context,{state,externalHistory,config}).ok)||null;
      }
      if(!candidate){
        candidate=questionPools.claude.find(c=>isCandidateEligible(c,slot.dueMs,context,{state,externalHistory,config}).ok)||null;
      }
    }

    if(!candidate){
      const rec={
        id:slot.id,slot:slot.slot,lane:slot.lane,dueAt:slot.dueAt,
        url:null,text:null,textSha256:null,bufferPostId:null,
        status:'skipped',sentAt:null,permalink:null,
        reason:'no-eligible-candidate',updatedAt:now.toISOString(),
      };
      skipped.push(rec);
      if(mode==='schedule')state.items.push(rec);
      continue;
    }

    const baseRecord={
      id:slot.id,
      slot:slot.slot,
      lane:candidate.lane,
      dueAt:slot.dueAt,
      url:candidate.url,
      canonicalPath:candidate.canonicalPath,
      sourceKey:candidate.sourceKey,
      ...(candidate.questionKey?{questionKey:candidate.questionKey}:{}),
      ...(candidate.catalogId?{catalogId:candidate.catalogId}:{}),
      text:candidate.text,
      textSha256:candidate.textSha256,
      bufferPostId:null,
      status:'scheduled',
      sentAt:null,
      permalink:null,
      reason:null,
      updatedAt:now.toISOString(),
    };

    if(mode==='dry-run'||mode==='preview'){
      planned.push(baseRecord);
      // Simulate in-memory state updates so subsequent slots in dry-run/preview respect cooldowns & uniqueness.
      state.items.push(baseRecord);
      recordUsed(state,context,candidate);
      continue;
    }

    // Schedule mode: verify against Buffer once more, then call createPost.
    const alreadyOnBuffer=matchBufferPost(baseRecord,bufferScheduled)||matchBufferPost(baseRecord,bufferSent);
    if(alreadyOnBuffer){
      baseRecord.bufferPostId=alreadyOnBuffer.id;
      baseRecord.status=alreadyOnBuffer.status==='sent'?'sent':'scheduled';
      baseRecord.sentAt=alreadyOnBuffer.sentAt||null;
      baseRecord.permalink=alreadyOnBuffer.externalLink||null;
      state.items.push(baseRecord);
      recordUsed(state,context,candidate);
      scheduled.push(baseRecord);
      continue;
    }

    let created=null;
    let uncertainError=null;
    try{
      created=await client.createScheduledPost({
        channelId:channel.channelId,
        text:candidate.text,
        dueAt:slot.dueAt,
      });
    }catch(error){
      const httpStatus=Number(error?.httpStatus||0);
      if(httpStatus>=400&&httpStatus<500&&httpStatus!==408&&httpStatus!==429){
        created={ok:false,definite:true,message:error.message};
      }else{
        uncertainError=error;
      }
    }

    if(created?.ok&&created.post?.id){
      baseRecord.bufferPostId=created.post.id;
      baseRecord.status='scheduled';
      state.items.push(baseRecord);
      recordUsed(state,context,candidate);
      context.ownedIds.add(created.post.id);
      context.bufferAll.push(created.post);
      bufferScheduled.push(created.post);
      activeBufferQueueCount++;
      scheduled.push(baseRecord);
      continue;
    }

    if(created&&created.definite){
      baseRecord.status='failed';
      baseRecord.reason=String(created.message||'buffer-mutation-error').slice(0,180);
      state.items.push(baseRecord);
      failed.push(baseRecord);
      continue;
    }

    // Uncertain response: re-read Buffer scheduled list before deciding; never re-create blindly.
    let found=null;
    try{
      const refreshed=await client.listPosts(channel.organizationId,channel.channelId,'scheduled');
      bufferScheduled=refreshed;
      found=matchBufferPost(baseRecord,refreshed);
    }catch{
      found=null;
    }
    if(found){
      baseRecord.bufferPostId=found.id;
      baseRecord.status='scheduled';
      state.items.push(baseRecord);
      recordUsed(state,context,candidate);
      context.ownedIds.add(found.id);
      context.bufferAll.push(found);
      activeBufferQueueCount++;
      scheduled.push(baseRecord);
    }else{
      baseRecord.status='unknown';
      baseRecord.reason=String(uncertainError?.message||created?.message||'create-post-uncertain').slice(0,180);
      state.items.push(baseRecord);
      recordUsed(state,context,candidate);
      unknown.push(baseRecord);
    }
  }

  if(mode==='preview'||mode==='dry-run'){
    const previewText=formatPreviewText(planned,now);
    if(previewOut){
      await writeFile(resolve(root,previewOut),previewText,'utf8');
    }
    log(`X promo ${mode}: ${planned.length} planned, ${skipped.length} skipped`);
    return {status:mode,enabled,planned,skipped,previewText};
  }

  state.updatedAt=now.toISOString();
  state.lastRunAt=now.toISOString();
  state.lastMode='schedule';
  pruneState(state,now,config.retentionDays??60);
  await writeFile(statePath,JSON.stringify(state,null,2)+'\n','utf8');
  log(`X promo schedule: ${scheduled.length} scheduled, ${reconciled.length} reconciled, ${skipped.length} skipped, ${failed.length} failed, ${unknown.length} unknown`);
  return {
    status:unknown.length?'uncertain':(failed.length?'partial':'scheduled'),
    enabled,
    reconciled,
    scheduled,
    skipped,
    failed,
    unknown,
  };
}

function parseCliArgs(argv){
  const opts={};
  for(const arg of argv){
    if(arg.startsWith('--mode='))opts.mode=arg.slice('--mode='.length);
    else if(arg.startsWith('--days='))opts.days=Number(arg.slice('--days='.length));
    else if(arg.startsWith('--preview-out='))opts.previewOut=arg.slice('--preview-out='.length);
    else if(arg.startsWith('--now='))opts.now=new Date(arg.slice('--now='.length));
    else if(arg==='--ignore-disabled')opts.ignoreDisabled=true;
  }
  return opts;
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  const cli=parseCliArgs(process.argv.slice(2));
  run(cli).then(async result=>{
    const summary={...result};
    delete summary.previewText;
    console.log(JSON.stringify(summary));
    if(process.env.GITHUB_STEP_SUMMARY){
      await appendFile(
        process.env.GITHUB_STEP_SUMMARY,
        '## X Promo Schedule\n\n```json\n'+JSON.stringify(summary,null,2)+'\n```\n'
      );
    }
    if(result.status==='uncertain')process.exitCode=2;
    else if(result.status==='partial')process.exitCode=1;
  }).catch(error=>{
    console.error('X promo scheduler: '+error.message);
    process.exitCode=1;
  });
}
