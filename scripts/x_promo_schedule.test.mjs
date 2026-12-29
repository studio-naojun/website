import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import {
  buildTrackedUrl,
  isSelfContainedQuestion,
  loadQuestionPool,
  run,
  validatePost,
} from './x_promo_schedule.mjs';
import {xWeight} from './x_social_publish.mjs';

const REPO_ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const NOW=new Date('2026-12-29T07:00:00Z'); // 2026-12-29 16:00 JST

const BASE_CONFIG={
  schemaVersion:1,
  enabled:true,
  account:'naojun_security',
  timezone:'Asia/Tokyo',
  horizonHours:48,
  maxScheduled:6,
  bufferQueueLimit:10,
  samePathCooldownHours:72,
  questionSamePathCooldownHours:24,
  bufferConflictMinutes:60,
  aidevOverrideHours:36,
  retentionDays:60,
  slots:[
    {id:'morning_works',timeJst:'07:40',lane:'works',utmCampaign:'xp_works'},
    {id:'noon_cert',timeJst:'12:15',lane:'cert',utmCampaign:'xp_cert'},
    {
      id:'night_claude',
      timeJst:'21:00',
      lane:'claude',
      utmCampaign:'xp_claude',
      overrideLane:'aidev',
      overrideUtmCampaign:'xp_aidev',
      overrideWithinHours:36,
    },
  ],
};

const BASE_CATALOG={
  schemaVersion:1,
  works:[
    {id:'w1',workId:'ametsuta',url:'https://naojun.jp/works/ametsuta/',text:'無料ブラウザゲーム「アメツタ」の案内です。押して離すだけで遊べます。'},
    {id:'w2',workId:'ametsuta',url:'https://naojun.jp/works/ametsuta/',text:'雨の鳥居の前で葉から葉へ渡る「アメツタ」。スマホでもPCでも遊べます。'},
    {id:'w3',workId:'3lines',url:'https://naojun.jp/tools/3lines/',text:'長い文章を3つの要点にまとめる無料ツール「究極の3行」。ブラウザでそのまま使えます。'},
    {id:'w4',workId:'jan',url:'https://naojun.jp/tools/jan/',text:'JANコードや型番から14の販売店を横断検索できる無料ツールです。'},
  ],
  aidev:[
    {
      id:'aidev_20261228',
      entryId:'daily-2026-12-28',
      url:'https://naojun.jp/ai-dev/daily/2026-12-28/',
      text:'AI開発・セキュリティ日報（2026年12月28日号）を公開しています。悪性パッケージと障害の確認手順を整理しました。',
    },
  ],
  aidevTemplates:[
    {id:'t1',format:'{title}\n{summary}'},
  ],
};

function makeExamSet(questions){
  return {
    set:1,
    cases:[{id:1,title:'Case 1',role:'Engineer',context:['Context line']}],
    questions:questions.map((q,idx)=>({
      id:idx+1,
      case:1,
      domain:'D1',
      skill:'Skill',
      q,
      options:['A','B','C','D'],
      answer:[0],
      why:'Why',
      notes:['n0','n1','n2','n3'],
      tip:'Tip',
    })),
  };
}

async function createFixture({
  config={},
  catalog=BASE_CATALOG,
  state=null,
  agyState=null,
  oneoffState=null,
  socialState=null,
  aidevFeed={entries:[]},
  certQuestions=['AIの透明性（transparency）の原則に沿う対応として最も適切なものはどれですか。','同じ食材を尋ねても答えがばらつくとき、temperature設定で最初に試す変更はどれですか。'],
  claudeQuestions=['長いチャットで旧構成が混ざるようになりました。現在の決定事項は明確です。最も適切な対処はどれですか？','出力の形式を毎回そろえたいときに、最初にプロンプトへ加える工夫はどれですか？'],
}={}){
  const root=await mkdtemp(join(tmpdir(),'x-promo-'));
  await mkdir(join(root,'content'),{recursive:true});
  await mkdir(join(root,'cert/data/ai-901'),{recursive:true});
  await mkdir(join(root,'claude-cert/data/ccao-f'),{recursive:true});
  await mkdir(join(root,'ai-dev'),{recursive:true});

  await writeFile(join(root,'content/x-promo-config.json'),JSON.stringify({...BASE_CONFIG,...config},null,2));
  await writeFile(join(root,'content/x-promo-catalog.json'),JSON.stringify(catalog,null,2));
  if(state){
    await writeFile(join(root,'content/x-promo-state.json'),JSON.stringify(state,null,2));
  }
  if(agyState){
    await writeFile(join(root,'content/x-agy-state.json'),JSON.stringify(agyState,null,2));
  }
  if(oneoffState){
    await writeFile(join(root,'content/x-oneoff-state.json'),JSON.stringify(oneoffState,null,2));
  }
  if(socialState){
    await writeFile(join(root,'content/x-social-state.json'),JSON.stringify(socialState,null,2));
  }
  await writeFile(join(root,'ai-dev/feed.json'),JSON.stringify(aidevFeed,null,2));

  await writeFile(join(root,'cert/data/ai-901/meta.json'),JSON.stringify({
    code:'AI-901',sets:[1],domains:[{id:'D1',count:certQuestions.length}],
  }));
  await writeFile(join(root,'cert/data/ai-901/set1.json'),JSON.stringify(makeExamSet(certQuestions)));

  await writeFile(join(root,'claude-cert/data/ccao-f/meta.json'),JSON.stringify({
    code:'CCAO-F',sets:[1],domains:[{id:'D1',count:claudeQuestions.length}],
  }));
  await writeFile(join(root,'claude-cert/data/ccao-f/set1.json'),JSON.stringify(makeExamSet(claudeQuestions)));

  return root;
}

function makeFakeBuffer({
  scheduled=[],
  sent=[],
  onCreate=null,
  onDelete=null,
  httpError=null,
}={}){
  const state={
    scheduled:scheduled.map(p=>({...p})),
    sent:sent.map(p=>({...p})),
    calls:[],
    created:[],
    deleted:[],
  };
  let nextId=100;

  const fetchImpl=async(url,options)=>{
    const body=JSON.parse(options.body);
    const q=body.query;
    const vars=body.variables||{};
    state.calls.push({url,query:q,variables:vars});

    if(httpError){
      return {ok:false,status:httpError,text:async()=>JSON.stringify({error:'failed'})};
    }

    const ok=data=>({ok:true,status:200,text:async()=>JSON.stringify({data})});

    if(q.includes('GetAccountOrganizations')){
      return ok({account:{id:'acc_1',organizations:[{id:'org_1',name:'NAOJUN'}]}});
    }
    if(q.includes('GetOrgChannels')){
      return ok({
        channels:[
          {id:'ch_sec',name:'naojun_security',displayName:'@naojun_security',service:'twitter'},
          {id:'ch_mkt',name:'naojun_markets',displayName:'@naojun_markets',service:'twitter'},
        ],
      });
    }
    if(q.includes('GetChannelPosts')){
      const st=vars?.input?.filter?.status?.[0];
      const list=st==='sent'?state.sent:state.scheduled;
      return ok({
        posts:{
          edges:list.map(node=>({node})),
          pageInfo:{hasNextPage:false,endCursor:null},
        },
      });
    }
    if(q.includes('CreateScheduledPost')){
      if(onCreate){
        const custom=await onCreate(vars.input,state);
        if(custom)return custom;
      }
      const post={
        id:`buf_${++nextId}`,
        text:vars.input.text,
        status:'scheduled',
        dueAt:vars.input.dueAt,
        sentAt:null,
        externalLink:null,
        channelId:vars.input.channelId,
      };
      state.scheduled.push(post);
      state.created.push(post);
      return ok({createPost:{__typename:'PostActionSuccess',post}});
    }
    if(q.includes('DeleteScheduledPost')){
      if(onDelete){
        const custom=await onDelete(vars.input,state);
        if(custom)return custom;
      }
      const idx=state.scheduled.findIndex(p=>p.id===vars.input.id);
      if(idx>=0)state.scheduled.splice(idx,1);
      state.deleted.push(vars.input.id);
      return ok({deletePost:{__typename:'DeletePostSuccess',id:vars.input.id}});
    }
    throw new Error('Unexpected GraphQL query: '+q);
  };

  return {fetchImpl,state};
}

test('repository config, catalog (>=30 works), and question pools satisfy all constraints',async()=>{
  const cfg=JSON.parse(await readFile(join(REPO_ROOT,'content/x-promo-config.json'),'utf8'));
  assert.equal(typeof cfg.enabled,'boolean'); // on/off is an operating choice, not a fixed value
  assert.equal(cfg.horizonHours,48);
  assert.equal(cfg.slots.length,3);

  const cat=JSON.parse(await readFile(join(REPO_ROOT,'content/x-promo-catalog.json'),'utf8'));
  assert.ok(cat.works.length>=30,`expected >=30 works, got ${cat.works.length}`);
  const seenIds=new Set();
  const seenText=new Set();
  for(const item of cat.works){
    assert.ok(!seenIds.has(item.id),`duplicate id ${item.id}`);
    seenIds.add(item.id);
    assert.ok(!seenText.has(item.text),`duplicate text ${item.id}`);
    seenText.add(item.text);
    const url=buildTrackedUrl(item.url,'xp_works');
    const res=validatePost(item.text,url);
    assert.deepEqual(res.problems,[],`catalog ${item.id}: ${res.problems.join(',')}`);
    assert.ok(res.weight<=280);
  }

  const pools=await loadQuestionPool(REPO_ROOT);
  assert.ok(pools.cert.length>=300,`expected substantial cert pool, got ${pools.cert.length}`);
  assert.ok(pools.claude.length>=100,`expected substantial claude pool, got ${pools.claude.length}`);
  for(const q of [...pools.cert,...pools.claude]){
    assert.ok(q.text.includes('非公式'));
    assert.ok(xWeight(q.text)<=280);
  }
});

test('validatePost enforces 280 weight, forbidden characters, single trailing URL, and unofficial label',()=>{
  const url=buildTrackedUrl('https://naojun.jp/works/ametsuta/','xp_works');
  assert.equal(validatePost('無料ゲーム「アメツタ」を公開しています。',url).ok,true);
  assert.ok(validatePost('長'.repeat(130),url).problems.includes('too-long'));
  assert.ok(validatePost('おすすめ @someone です',url).problems.includes('mention-or-hashtag'));
  assert.ok(validatePost('おすすめ #AI です',url).problems.includes('mention-or-hashtag'));
  assert.ok(validatePost('おすすめ ＃AI です',url).problems.includes('mention-or-hashtag'));
  assert.ok(validatePost('株価 $NVDA の話',url).problems.includes('cashtag'));
  assert.ok(validatePost('詳しくは example.com を参照',url).problems.includes('link-in-text'));
  assert.ok(validatePost('詳しくは https://naojun.jp/ を参照',url).problems.includes('link-in-text'));
  assert.ok(validatePost('見えない文字\u200bあり',url).problems.includes('control-character'));
  assert.ok(validatePost('問題文だけです。',url,{requireUnofficial:true}).problems.includes('missing-unofficial'));
  assert.equal(validatePost('【AI-901 非公式練習問題】\n問題文です。',url,{requireUnofficial:true}).ok,true);
});

test('isSelfContainedQuestion rejects case-dependent and multiline questions',()=>{
  assert.equal(isSelfContainedQuestion({q:'この仕組みをagentとして作る理由はどれですか。'}),false);
  assert.equal(isSelfContainedQuestion({q:'候補のmodelが4つ残りました。この会社の予定を考えて確認すべき点はどれですか。'}),false);
  assert.equal(isSelfContainedQuestion({q:'次のcodeの空欄はどれですか。\nresult = ok'}),false);
  assert.equal(isSelfContainedQuestion({q:'AIの透明性の原則に沿う対応として最も適切なものはどれですか。'}),true);
});

test('disabled config does nothing in dry-run and schedule modes with zero API calls',async()=>{
  const root=await createFixture({config:{enabled:false}});
  const fake=makeFakeBuffer();
  const r1=await run({mode:'dry-run',root,now:NOW,env:{NAOJUN_BUFFER_API_KEY:'secret'},fetchImpl:fake.fetchImpl,log:()=>{}});
  const r2=await run({mode:'schedule',root,now:NOW,env:{NAOJUN_BUFFER_API_KEY:'secret'},fetchImpl:fake.fetchImpl,log:()=>{}});
  assert.equal(r1.status,'disabled');
  assert.equal(r2.status,'disabled');
  assert.equal(fake.state.calls.length,0);
});

test('schedule fails cleanly when Buffer API key is missing or API rejects',async()=>{
  const root=await createFixture({config:{enabled:true}});
  const fake=makeFakeBuffer();
  await assert.rejects(
    run({mode:'schedule',root,now:NOW,env:{},fetchImpl:fake.fetchImpl,log:()=>{}}),
    /missing_buffer_api_key/
  );
  assert.equal(fake.state.calls.length,0);

  const denied=makeFakeBuffer({httpError:403});
  await assert.rejects(
    run({mode:'schedule',root,now:NOW,env:{NAOJUN_BUFFER_API_KEY:'bad'},fetchImpl:denied.fetchImpl,log:()=>{}}),
    /Buffer API HTTP 403/
  );
  assert.equal(denied.state.created.length,0);
});

test('deduplication blocks duplicate text, duplicate question, 72h path cooldown, 24h question path cooldown, and external X states',async()=>{
  // External security post for /works/ametsuta/ 10h ago must block w1 and w2 (72h cooldown),
  // while juken post for /tools/3lines/ must NOT block @naojun_security.
  const tenHoursAgo=new Date(NOW.getTime()-10*3600000).toISOString();
  const root=await createFixture({
    oneoffState:{schemaVersion:1,published:[{canonicalUrl:'https://naojun.jp/works/ametsuta/',publishedAt:tenHoursAgo}],uncertain:[]},
    socialState:{
      schemaVersion:1,
      published:[{account:'juken',canonicalUrl:'https://naojun.jp/tools/3lines/',publishedAt:tenHoursAgo}],
      uncertain:[],
    },
  });
  const fake=makeFakeBuffer();
  const res=await run({mode:'schedule',root,now:NOW,env:{NAOJUN_BUFFER_API_KEY:'k'},fetchImpl:fake.fetchImpl,log:()=>{}});
  assert.equal(res.status,'scheduled');
  // 48h horizon from 2026-12-29 16:00 JST covers 6 slots:
  // 12/29 21:00 (claude), 12/30 07:40 (works), 12/30 12:15 (cert), 12/30 21:00 (claude), 12/31 07:40 (works), 12/31 12:15 (cert)
  assert.equal(res.scheduled.length,6);
  const worksPosts=res.scheduled.filter(i=>i.lane==='works');
  assert.equal(worksPosts.length,2);
  // First works slot skips /works/ametsuta/ (72h cooldown from oneoff) and picks /tools/3lines/
  assert.equal(worksPosts[0].canonicalPath,'/tools/3lines/');
  // Second works slot picks /tools/jan/ (cannot repeat /works/ametsuta/ or /tools/3lines/ within 72h)
  assert.equal(worksPosts[1].canonicalPath,'/tools/jan/');

  // Cert questions: 2 different questions on same /cert/ai-901/ are 24h apart (12/30 12:15 & 12/31 12:15), both allowed!
  const certPosts=res.scheduled.filter(i=>i.lane==='cert');
  assert.equal(certPosts.length,2);
  assert.notEqual(certPosts[0].questionKey,certPosts[1].questionKey);
  assert.notEqual(certPosts[0].textSha256,certPosts[1].textSha256);

  // Run again 2 days later with NO new cert questions -> must NOT reuse already-used questions!
  const later=new Date(NOW.getTime()+48*3600000);
  const res2=await run({mode:'schedule',root,now:later,env:{NAOJUN_BUFFER_API_KEY:'k'},fetchImpl:fake.fetchImpl,log:()=>{}});
  const certScheduledAgain=res2.scheduled.filter(i=>i.lane==='cert');
  assert.equal(certScheduledAgain.length,0);
  assert.ok(res2.skipped.some(s=>s.lane==='cert'&&s.reason==='no-eligible-candidate'));
});

test('skips slot when Buffer has another post within +-60 minutes and respects Buffer queue limit 10',async()=>{
  // 2026-12-29 21:00 JST is 2026-12-29T12:00:00.000Z. Put a Dot post at 11:30Z (30 min before).
  const root=await createFixture();
  const dotPost={
    id:'dot_oneoff_1',
    text:'Dot single scheduled post https://naojun.jp/other/',
    status:'scheduled',
    dueAt:'2026-12-29T11:30:00.000Z',
    sentAt:null,
    externalLink:null,
    channelId:'ch_sec',
  };
  // Add 7 more distant posts so total existing Buffer queue is 8 (only 2 slots left before limit 10).
  const distant=Array.from({length:7},(_,i)=>({
    id:`other_${i}`,
    text:`Manual post ${i}`,
    status:'scheduled',
    dueAt:`2027-01-${String(10+i).padStart(2,'0')}T00:00:00.000Z`,
    sentAt:null,
    externalLink:null,
    channelId:'ch_sec',
  }));
  const fake=makeFakeBuffer({scheduled:[dotPost,...distant]});
  const res=await run({mode:'schedule',root,now:NOW,env:{NAOJUN_BUFFER_API_KEY:'k'},fetchImpl:fake.fetchImpl,log:()=>{}});
  assert.equal(res.skipped[0].id,'xp_20261229_2100_night_claude');
  assert.equal(res.skipped[0].reason,'buffer-time-conflict');
  assert.equal(res.scheduled.length,2);
  assert.ok(res.skipped.some(s=>s.reason==='buffer-queue-limit'));
  assert.equal(fake.state.scheduled.length,10);
});

test('21:00 slot switches to aidev when a daily article was published within 36 hours',async()=>{
  const root=await createFixture({
    aidevFeed:{
      entries:[
        {
          id:'daily-2026-12-28',
          type:'daily',
          updated_at:'2026-12-28T14:19:57+09:00',
          title:'AI開発・セキュリティ日報｜2026年12月28日号',
          summary:'悪性パッケージの対処を整理。',
          path:'daily/2026-12-28/',
        },
      ],
    },
  });
  const res=await run({mode:'dry-run',root,now:NOW,log:()=>{}});
  const night1=res.planned.find(i=>i.id==='xp_20261229_2100_night_claude');
  const night2=res.planned.find(i=>i.id==='xp_20261230_2100_night_claude');
  assert.equal(night1.lane,'aidev');
  assert.ok(night1.url.includes('utm_campaign=xp_aidev'));
  assert.equal(night2.lane,'claude');
  assert.ok(night2.url.includes('utm_campaign=xp_claude'));
});

test('reconciles sent posts separately and records permalink without re-creating',async()=>{
  const existingItem={
    id:'xp_20261229_0740_morning_works',
    slot:'07:40',
    lane:'works',
    dueAt:'2026-12-28T22:40:00.000Z',
    url:'https://naojun.jp/works/ametsuta/?utm_source=x&utm_medium=organic_social&utm_campaign=xp_works',
    canonicalPath:'/works/ametsuta/',
    text:'無料ブラウザゲーム「アメツタ」の案内です。押して離すだけで遊べます。\nhttps://naojun.jp/works/ametsuta/?utm_source=x&utm_medium=organic_social&utm_campaign=xp_works',
    textSha256:'abc',
    bufferPostId:'buf_sent_1',
    status:'scheduled',
    sentAt:null,
    permalink:null,
    reason:null,
    updatedAt:'2026-12-28T10:00:00.000Z',
  };
  const root=await createFixture({
    state:{schemaVersion:1,updatedAt:null,lastRunAt:null,lastMode:null,enabled:true,items:[existingItem],usedTextSha256:[],usedQuestionKeys:[],usedCatalogIds:[]},
  });
  const fake=makeFakeBuffer({
    scheduled:[],
    sent:[{
      id:'buf_sent_1',
      text:existingItem.text,
      status:'sent',
      dueAt:existingItem.dueAt,
      sentAt:'2026-12-28T22:40:05.000Z',
      externalLink:'https://x.com/naojun_security/status/999999',
      channelId:'ch_sec',
    }],
  });
  const res=await run({mode:'schedule',root,now:NOW,env:{NAOJUN_BUFFER_API_KEY:'k'},fetchImpl:fake.fetchImpl,log:()=>{}});
  assert.equal(res.reconciled.length,1);
  assert.equal(res.reconciled[0].status,'sent');
  assert.equal(res.reconciled[0].permalink,'https://x.com/naojun_security/status/999999');

  const saved=JSON.parse(await readFile(join(root,'content/x-promo-state.json'),'utf8'));
  const updated=saved.items.find(i=>i.id===existingItem.id);
  assert.equal(updated.status,'sent');
  assert.equal(updated.permalink,'https://x.com/naojun_security/status/999999');
  assert.equal(updated.sentAt,'2026-12-28T22:40:05.000Z');
});

test('uncertain createPost response never double-schedules on retry and reconciles when later observed',async()=>{
  const root=await createFixture({config:{horizonHours:12,maxScheduled:1}});
  let attempts=0;
  const fake=makeFakeBuffer({
    onCreate:async()=>{
      attempts++;
      return {ok:false,status:502,text:async()=>'Bad Gateway'};
    },
  });
  const first=await run({mode:'schedule',root,now:NOW,env:{NAOJUN_BUFFER_API_KEY:'k'},fetchImpl:fake.fetchImpl,log:()=>{}});
  assert.equal(first.status,'uncertain');
  assert.equal(first.unknown.length,1);
  assert.equal(attempts,1);

  // Second run must NOT call createPost again for the uncertain slot!
  const second=await run({mode:'schedule',root,now:NOW,env:{NAOJUN_BUFFER_API_KEY:'k'},fetchImpl:fake.fetchImpl,log:()=>{}});
  assert.equal(attempts,1);
  assert.equal(second.scheduled.length,0);

  // Suppose the post actually landed on Buffer and appears in Buffer scheduled list on a third run:
  const unknownItem=first.unknown[0];
  fake.state.scheduled.push({
    id:'buf_recovered_1',
    text:unknownItem.text,
    status:'scheduled',
    dueAt:unknownItem.dueAt,
    sentAt:null,
    externalLink:null,
    channelId:'ch_sec',
  });
  const third=await run({mode:'schedule',root,now:NOW,env:{NAOJUN_BUFFER_API_KEY:'k'},fetchImpl:fake.fetchImpl,log:()=>{}});
  assert.equal(attempts,1);
  assert.equal(third.reconciled.length,1);
  assert.equal(third.reconciled[0].bufferPostId,'buf_recovered_1');
});

test('mode=clear deletes ONLY unsent scheduled posts created by this scheduler, preserving Dot and sent posts',async()=>{
  const root=await createFixture({
    config:{enabled:false}, // clear must still work after kill switch is flipped to false
    state:{
      schemaVersion:1,
      updatedAt:NOW.toISOString(),
      lastRunAt:NOW.toISOString(),
      lastMode:'schedule',
      enabled:false,
      items:[
        {
          id:'xp_owned_scheduled',
          slot:'07:40',
          lane:'works',
          dueAt:'2026-12-30T22:40:00.000Z',
          url:'https://naojun.jp/works/ametsuta/?utm_source=x&utm_medium=organic_social&utm_campaign=xp_works',
          text:'owned scheduled',
          textSha256:'h1',
          bufferPostId:'buf_ours_1',
          status:'scheduled',
          sentAt:null,
          permalink:null,
          reason:null,
          updatedAt:NOW.toISOString(),
        },
        {
          id:'xp_owned_sent',
          slot:'12:15',
          lane:'cert',
          dueAt:'2026-12-28T03:15:00.000Z',
          url:'https://naojun.jp/cert/ai-901/?set=1&q=1&utm_source=x&utm_medium=organic_social&utm_campaign=xp_cert',
          text:'owned sent',
          textSha256:'h2',
          bufferPostId:'buf_ours_sent',
          status:'sent',
          sentAt:'2026-12-28T03:15:02.000Z',
          permalink:'https://x.com/naojun_security/status/1',
          reason:null,
          updatedAt:NOW.toISOString(),
        },
      ],
      usedTextSha256:['h1','h2'],
      usedQuestionKeys:[],
      usedCatalogIds:[],
    },
  });
  const fake=makeFakeBuffer({
    scheduled:[
      {id:'buf_ours_1',text:'owned scheduled',status:'scheduled',dueAt:'2026-12-30T22:40:00.000Z',channelId:'ch_sec'},
      {id:'buf_dot_99',text:'Dot manual post',status:'scheduled',dueAt:'2026-12-31T00:00:00.000Z',channelId:'ch_sec'},
    ],
    sent:[
      {id:'buf_ours_sent',text:'owned sent',status:'sent',dueAt:'2026-12-28T03:15:00.000Z',channelId:'ch_sec'},
    ],
  });
  const res=await run({mode:'clear',root,now:NOW,env:{NAOJUN_BUFFER_API_KEY:'k'},fetchImpl:fake.fetchImpl,log:()=>{}});
  assert.equal(res.status,'cleared');
  assert.deepEqual(fake.state.deleted,['buf_ours_1']);
  assert.equal(fake.state.scheduled.length,1);
  assert.equal(fake.state.scheduled[0].id,'buf_dot_99');

  const saved=JSON.parse(await readFile(join(root,'content/x-promo-state.json'),'utf8'));
  const clearedItem=saved.items.find(i=>i.id==='xp_owned_scheduled');
  assert.equal(clearedItem.status,'skipped');
  assert.equal(clearedItem.reason,'cleared-manually');
  assert.equal(clearedItem.bufferPostId,null);
  const sentItem=saved.items.find(i=>i.id==='xp_owned_sent');
  assert.equal(sentItem.status,'sent');
});

test('practice.js opens ?set=N&q=M without wiping existing localStorage learning records',async()=>{
  const code=await readFile(join(REPO_ROOT,'claude-cert/assets/practice.js'),'utf8');
  const storage=new Map([
    ['naojun_ai_901_v1_set','1'],
    ['naojun_ai_901_v1_set2_v1',JSON.stringify({
      mode:'practice',
      examSubmitted:false,
      currentIndex:0,
      selections:{1:[2]},
      committed:{1:true},
      flags:{1:true},
      strikes:{},
      remainingSec:2700,
    })],
  ]);

  const nodes=new Map();
  const makeNode=(id)=>{
    const attrs={};
    const classes=new Set();
    const node={
      id,
      dataset:id==='main'?{code:'ai-901'}:{},
      children:[],
      style:{},
      value:'ALL',
      textContent:'',
      disabled:false,
      className:'',
      classList:{
        add:(c)=>classes.add(c),
        remove:(c)=>classes.delete(c),
        toggle:(c,on)=>{if(on)classes.add(c);else classes.delete(c);},
      },
      setAttribute:(k,v)=>{attrs[k]=String(v);},
      getAttribute:(k)=>attrs[k],
      appendChild:(child)=>{node.children.push(child);return child;},
      addEventListener:()=>{},
      querySelector:(sel)=>sel==='small'?makeNode('small'):null,
      querySelectorAll:()=>[],
      scrollIntoView:()=>{},
      showModal:()=>{},
      close:()=>{},
      focus:()=>{},
    };
    return node;
  };
  const getEl=(id)=>{
    if(!nodes.has(id))nodes.set(id,makeNode(id));
    return nodes.get(id);
  };

  const sandbox={
    URLSearchParams,
    console,
    setInterval:()=>1,
    clearInterval:()=>{},
    setTimeout:()=>1,
    fetch:async(url)=>{
      if(url.endsWith('meta.json')){
        return {
          ok:true,
          status:200,
          json:async()=>({
            code:'AI-901',
            minutes:45,
            pass:700,
            floor:0,
            sets:[1,2],
            domains:[{id:'D1',name_ja:'原則',count:3}],
          }),
        };
      }
      if(url.endsWith('set2.json')){
        return {
          ok:true,
          status:200,
          json:async()=>({
            set:2,
            cases:[{id:1,title:'Case 1',role:'Role',context:['Line 1']}],
            questions:[
              {id:1,case:1,domain:'D1',skill:'S',q:'Q1',options:['a','b','c','d'],answer:[2],why:'w',notes:['0','1','2','3'],tip:'t'},
              {id:2,case:1,domain:'D1',skill:'S',q:'Q2',options:['a','b','c','d'],answer:[1],why:'w',notes:['0','1','2','3'],tip:'t'},
              {id:3,case:1,domain:'D1',skill:'S',q:'Q3',options:['a','b','c','d'],answer:[0],why:'w',notes:['0','1','2','3'],tip:'t'},
            ],
          }),
        };
      }
      throw new Error('Unexpected fetch: '+url);
    },
    document:{
      getElementById:getEl,
      createElement:(tag)=>makeNode(tag),
      createTextNode:(t)=>({textContent:t}),
      addEventListener:()=>{},
      querySelector:()=>null,
    },
    navigator:{},
    window:{
      innerWidth:1200,
      location:{search:'?set=2&q=3&utm_source=x&utm_medium=organic_social&utm_campaign=xp_cert'},
      localStorage:{
        getItem:(k)=>storage.has(k)?storage.get(k):null,
        setItem:(k,v)=>{storage.set(k,String(v));},
      },
      addEventListener:()=>{},
      scrollTo:()=>{},
    },
  };
  sandbox.globalThis=sandbox;
  vm.runInNewContext(code,sandbox);
  // Flush microtasks for meta.json + set2.json promises
  await new Promise(r=>setImmediate(r));
  await new Promise(r=>setImmediate(r));

  assert.equal(getEl('qNumTag').textContent,'第2回　問3 / 3');
  assert.equal(getEl('qText').children[0].textContent,'Q3');
  // Existing saved set pointer and set2 learning record remain completely intact!
  assert.equal(storage.get('naojun_ai_901_v1_set'),'1');
  const savedSet2=JSON.parse(storage.get('naojun_ai_901_v1_set2_v1'));
  assert.deepEqual(savedSet2.selections,{1:[2]});
  assert.deepEqual(savedSet2.flags,{1:true});
  assert.equal(savedSet2.currentIndex,0);
});
