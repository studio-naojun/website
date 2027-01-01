import test from 'node:test';
import assert from 'node:assert/strict';
import {cp,mkdtemp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {run,validate,tid} from './growth_posts.mjs';

const real=JSON.parse(await readFile(new URL('../content/growth-posts.json',import.meta.url),'utf8'));

async function sandbox(enabled=true){
  const root=await mkdtemp(join(tmpdir(),'growth-'));
  await mkdir(join(root,'content'));
  await writeFile(join(root,'content/growth-posts.json'),JSON.stringify({...real,enabled}));
  await writeFile(join(root,'content/growth-state.json'),JSON.stringify({schemaVersion:1,posts:{}}));
  return root;
}
const state=async root=>JSON.parse(await readFile(join(root,'content/growth-state.json'),'utf8')).posts;

function fake({buffer=[],records=new Map()}={}){
  const calls={created:[],bsky:[]};
  const json=(body,status=200)=>({ok:status<300,status,json:async()=>body,text:async()=>JSON.stringify(body)});
  const fetchImpl=async(url,opts={})=>{
    const body=opts.body?JSON.parse(opts.body):null;
    if(url.startsWith('https://api.buffer.com')){
      const q=body.query;
      if(q.includes('GetAccountOrganizations'))return json({data:{account:{id:'a',organizations:[{id:'o'}]}}});
      if(q.includes('GetOrgChannels'))return json({data:{channels:[{id:'c',name:'naojun_security',service:'twitter'}]}});
      if(q.includes('GetChannelPosts'))return json({data:{posts:{edges:buffer.filter(p=>p.status===body.variables.input.filter.status[0]).map(node=>({node})),pageInfo:{hasNextPage:false}}}});
      const post={id:`p${calls.created.length}`,status:'scheduled',...body.variables.input};
      calls.created.push(post);buffer.push(post);
      return json({data:{createPost:{post}}});
    }
    if(url.includes('createSession'))return json({did:'did:plc:i7bmtrkfyadjjakfdsqdjwqv',accessJwt:'t'});
    if(url.includes('getRecord')){const r=records.get(new URL(url).searchParams.get('rkey'));return r?json({value:r}):json({error:'RecordNotFound'},400);}
    if(url.includes('listRecords'))return json({records:[...records.values()].map(value=>({value}))});
    records.set(body.rkey,body.record);calls.bsky.push(body);
    return json({});
  };
  return {fetchImpl,calls,buffer,records};
}
const go=(root,f,at)=>run({mode:'run',root,fetchImpl:f.fetchImpl,env:{NAOJUN_BUFFER_API_KEY:'k'},now:new Date(at),sleep:async()=>{}});

test('every approved text passes validation and ids give distinct record keys',()=>{
  assert.equal(typeof real.enabled,'boolean');
  assert.equal(real.items.length,16);
  for(const item of real.items)assert.deepEqual(validate(item),[],item.id);
  assert.equal(new Set(real.items.map(tid)).size,16);
  for(const item of real.items)assert.match(tid(item),/^[2-7a-z]{13}$/);
});

test('kill switch makes no network call',async()=>{
  const root=await sandbox(false);
  const res=await run({mode:'run',root,fetchImpl:()=>{throw new Error('network');},now:new Date('2027-01-01T10:00:00Z')});
  assert.equal(res.status,'disabled');
});

test('X: schedules inside 48h once, answer after its question',async()=>{
  const root=await sandbox(), f=fake();
  await go(root,f,'2026-12-31T12:00:00+09:00');
  assert.equal(f.calls.created.length,1);
  await go(root,f,'2026-12-31T19:00:00+09:00');
  await go(root,f,'2026-12-31T19:10:00+09:00');
  assert.equal(f.calls.created.length,2);
  assert.ok(f.calls.created[1].text.includes('https://naojun.jp/cert/?utm_source=x'));
});

test('X: a nearby Buffer post skips the slot and its answer',async()=>{
  const root=await sandbox(), f=fake({buffer:[{id:'other',text:'x',status:'scheduled',dueAt:'2027-01-01T09:00:00.000Z'}]});
  await go(root,f,'2026-12-31T19:00:00+09:00');
  const s=await state(root);
  assert.equal(s['x:g1_rl_q'].status,'skipped');
  assert.equal(s['x:g1_rl_a'],undefined);
});

test('Bluesky: posts at due time, only once, answer next day with link facet',async()=>{
  const root=await sandbox(), f=fake();
  await go(root,f,'2027-01-01T18:37:00+09:00');
  await go(root,f,'2027-01-01T19:37:00+09:00');
  assert.equal(f.calls.bsky.length,1);
  await go(root,f,'2027-01-02T18:37:00+09:00');
  assert.equal(f.calls.bsky.length,2);
  const {record}=f.calls.bsky[1];
  const {byteStart,byteEnd}=record.facets[0].index;
  assert.equal(Buffer.from(record.text).subarray(byteStart,byteEnd).toString(),record.facets[0].features[0].uri);
});

test('Bluesky: respects the 4h gap and drops a post after the window',async()=>{
  const root=await sandbox(), f=fake();
  f.records.set('other',{createdAt:'2027-01-01T17:00:00+09:00'});
  await go(root,f,'2027-01-01T18:37:00+09:00');
  assert.equal(f.calls.bsky.length,0);
  await go(root,f,'2027-01-02T01:00:00+09:00');
  assert.equal((await state(root))['bluesky:g1_rl_q'].status,'missed');
});

test('frequent idle runs make no API call and write nothing',async()=>{
  const root=await sandbox(), f=fake();
  await go(root,f,'2026-12-31T19:00:00+09:00');
  const before=await readFile(join(root,'content/growth-state.json'),'utf8');
  const res=await run({mode:'run',root,env:{},fetchImpl:()=>{throw new Error('network');},now:new Date('2026-12-31T19:15:00+09:00'),sleep:async()=>{}});
  assert.equal(res.status,'ok');
  assert.deepEqual(res.errors,[]);
  assert.equal(await readFile(join(root,'content/growth-state.json'),'utf8'),before);
});
