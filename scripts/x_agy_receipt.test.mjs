import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeReceipt, failureAlert} from './x_agy_receipt.mjs';

const meta={runId:'123456789',runAttempt:'1',triggerSha:'a'.repeat(40),headSha:'a'.repeat(40),mode:'publish-one'};
const workflowRun={id:123456789,run_attempt:1,event:'schedule',head_branch:'main',head_sha:meta.triggerSha,repository:{id:1383531821,full_name:'studio-naojun/website'},head_repository:{id:1383531821,full_name:'studio-naojun/website'},
  path:'.github/workflows/x-agy-queue.yml',status:'completed',conclusion:'failure'};
const publisherStep={name:'Publish the queued post once',status:'completed',conclusion:'failure'};
const artifactStep={name:'Keep sanitized AGY publication receipt',status:'completed',conclusion:'success'};
const persistStep={name:'Persist the result',status:'completed',conclusion:'success'};
const queueStep={name:'Read the queued post from the fork, as data only',status:'completed',conclusion:'success'};
const job={id:234,name:'publish',status:'completed',conclusion:'failure',run_id:workflowRun.id,run_attempt:1,head_sha:meta.triggerSha,steps:[queueStep,publisherStep,persistStep,artifactStep]};
const artifact={id:99,name:'x-agy-receipt-123456789-1',expired:false,digest:'sha256:'+'c'.repeat(64),workflow_run:{id:workflowRun.id,repository_id:1383531821,head_repository_id:1383531821,head_sha:meta.triggerSha,head_branch:'main'}};
const api='https://api.github.com/repos/studio-naojun/website';
const proofFor=(sha,mainSha=sha)=>({repository:'studio-naojun/website',checkoutSha:sha,mainSha,mainRef:{ref:'refs/heads/main',url:api+'/git/refs/heads/main',object:{type:'commit',sha:mainSha}},compare:{url:api+'/compare/'+sha+'...'+mainSha,status:sha===mainSha?'identical':'ahead',base_commit:{sha},merge_base_commit:{sha}}});
const checkoutProof=proofFor(meta.headSha);
const context={workflowRun,job,artifact,artifactDigest:artifact.digest,checkoutProof};
const withSteps=(...steps)=>({...context,job:{...job,steps:[...steps,persistStep,artifactStep]}});
const postId='agy_example_001';

test('confirmed X API denial is a sanitized, deduplicated failure',()=>{
  const receipt=makeReceipt({status:'rejected',id:postId,problems:['x-api-http-403'],text:'private',receipt:{secret:'fake'}},meta);
  assert.deepEqual(receipt,{schemaVersion:1,runId:'123456789',runAttempt:1,triggerSha:'a'.repeat(40),headSha:'a'.repeat(40),
    mode:'publish-one',status:'rejected',id:postId,failure:'x-api-http-403'});
  const alert=failureAlert(receipt,context);
  assert.equal(alert.key,'x-agy:123456789');
  assert.equal(alert.episodeKey,'x-agy:agy_example_001:x-api-http-403');
  assert.equal(failureAlert(receipt,{...context,notifiedKeys:[alert.key]}),null);
  assert.equal(failureAlert(receipt,{...context,notifiedKeys:[alert.episodeKey]}),null);
});
test('normal skips and uncertain outcome never classify as actual failure',()=>{
  for(const status of ['disabled','no-post','already-published','expired','rejected-before','blocked-uncertain',
    'daily-limit','target-not-live','rate-limited','uncertain','posted','reconciled','dry-run']){
    const receipt=makeReceipt({status,id:postId,problems:['x-api-http-403']},meta);
    assert.equal(failureAlert(receipt,context),null,status);
  }
  for(const reason of ['url-already-posted','web-only-page','bad-text','x-api-http-429','x-api-http-500']){
    assert.equal(failureAlert(makeReceipt({status:'rejected',id:postId,problems:[reason]},meta),context),null,reason);
  }
});
test('publisher exceptions are operational failures without asserting delivery failure',()=>{
  const receipt=makeReceipt({status:'publisher-error',message:'secret provider error'},meta);
  assert.equal(receipt.failure,'publisher-error');
  assert.equal(receipt.id,null);
  assert.equal(failureAlert(receipt,context).kind,'publisher-error');
  assert.equal(JSON.stringify(receipt).includes('secret'),false);
});
test('other lane, manual dispatch, cancelled, missing receipt and wrong attempt fail closed',()=>{
  const receipt=makeReceipt({status:'rejected',id:postId,problems:['x-api-http-401']},meta);
  for(const patch of [{repository:{full_name:'ffz2bpjyj4/website'}},{path:'.github/workflows/x-promo-schedule.yml'},{event:'workflow_dispatch'},
    {head_branch:'agy/x-post'},{status:'in_progress'},{conclusion:'cancelled'},{id:111},{run_attempt:2}]){
    assert.equal(failureAlert(receipt,{...context,workflowRun:{...workflowRun,...patch}}),null);
  }
  assert.equal(failureAlert(receipt,withSteps(queueStep,{...publisherStep,conclusion:'skipped'})),null);
  assert.equal(failureAlert(null,context),null);
  assert.equal(failureAlert({...receipt,failure:'x-api-http-429'},context),null);
  assert.equal(failureAlert({...receipt,mode:'dry-run'},context),null);
});
test('workflow stores run-bound receipt without enabling publication or adding a scheduler',async()=>{
  const src=await readFile(new URL('../.github/workflows/x-agy-queue.yml',import.meta.url),'utf8');
  assert.match(src,/X_AGY_RECEIPT: \$\{\{ runner.temp \}\}\/x-agy-receipt\.json/);
  assert.match(src,/name: x-agy-receipt-\$\{\{ github.run_id \}\}-\$\{\{ github.run_attempt \}\}/);
  assert.match(src,/if: always\(\) && env\.X_AGY_MODE == 'publish-one'\n        uses: actions\/upload-artifact@v4/);
  assert.deepEqual([...src.matchAll(/cron: '([^']+)'/g)].map(r=>r[1]),['17 22,23,0-13 * * *']);
  assert.equal((src.match(/git push/g)||[]).length,1);
});

test('actual publish CLI records a no-post result without X account secrets',async()=>{
  const {mkdtemp,cp,mkdir,writeFile,realpath}=await import('node:fs/promises');
  const {tmpdir}=await import('node:os');
  const {join}=await import('node:path');
  const {spawnSync}=await import('node:child_process');
  const {fileURLToPath}=await import('node:url');
  const root=await realpath(await mkdtemp(join(tmpdir(),'x-agy-receipt-test-')));
  const path=join(root,'result.json');
  await cp(fileURLToPath(new URL('./',import.meta.url)),join(root,'scripts'),{recursive:true});
  await mkdir(join(root,'content'));
  await writeFile(join(root,'content/x-agy-config.json'),JSON.stringify({enabled:true}));
  const p=spawnSync(process.execPath,[join(root,'scripts/x_agy_publish.mjs')],{
    env:{X_AGY_MODE:'publish-one',X_AGY_RECEIPT:path,GITHUB_RUN_ID:'123456789',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:meta.triggerSha,X_AGY_CHECKOUT_SHA:'a'.repeat(40)},
    encoding:'utf8',timeout:5000,
  });
  assert.equal(p.status,0,p.stderr);
  const body=JSON.parse(await readFile(path,'utf8'));
  assert.equal(body.status,'no-post');assert.equal(body.failure,null);assert.equal(body.triggerSha,meta.triggerSha);assert.equal(body.headSha,meta.headSha);
  assert.equal(failureAlert(body,context),null);
  await writeFile(join(root,'content/x-agy-config.json'),JSON.stringify({enabled:false}));
  const disabled=spawnSync(process.execPath,[join(root,'scripts/x_agy_publish.mjs')],{
    env:{X_AGY_MODE:'publish-one',X_AGY_RECEIPT:path,GITHUB_RUN_ID:'123456789',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:meta.triggerSha,X_AGY_CHECKOUT_SHA:'a'.repeat(40)},
    encoding:'utf8',timeout:5000,
  });
  assert.equal(disabled.status,0,disabled.stderr);
  const off=JSON.parse(await readFile(path,'utf8'));
  assert.equal(off.status,'disabled');assert.equal(off.failure,null);
});

test('confirmed enabled queue fetch execution failure is not an X delivery rejection',()=>{
  const receipt=makeReceipt({status:'queue-fetch-error'},meta);
  const failedQueue={...queueStep,conclusion:'failure'};
  const alert=failureAlert(receipt,withSteps(failedQueue,{...publisherStep,conclusion:'skipped'}));
  assert.equal(receipt.failure,'queue-fetch-error');
  assert.equal(alert.kind,'queue-fetch-error');
  assert.equal(alert.episodeKey,'x-agy:queue-fetch-error');
  assert.equal(failureAlert(receipt,context),null);
  assert.equal(failureAlert(receipt,withSteps(queueStep,{...publisherStep,conclusion:'skipped'})),null);
});

test('actual queue-fetch shell with no network: disabled skips, 404 is normal, curl/HTTP failures leave receipt',async()=>{
  const {mkdtemp,mkdir,writeFile,copyFile,realpath,access}=await import('node:fs/promises');
  const {tmpdir}=await import('node:os');
  const {join,dirname}=await import('node:path');
  const {spawnSync}=await import('node:child_process');
  const {fileURLToPath}=await import('node:url');
  const root=await realpath(await mkdtemp(join(tmpdir(),'x-agy-queue-test-')));
  const src=await readFile(new URL('../.github/workflows/x-agy-queue.yml',import.meta.url),'utf8');
  const section=src.split('      - name: Read the queued post from the fork, as data only\n')[1].split('\n      - name: Preview')[0];
  const script=section.split('        run: |\n')[1].split('\n').map(line=>line.slice(10)).join('\n');
  for(const [enabled,code,curlExit,expected] of [[false,'503',0,0],[true,'404',0,0],[true,'503',0,1],[true,'000',28,1]]){
    const fixture=await mkdtemp(join(root,'case-'));
    for(const dir of ['bin','scripts','content'])await mkdir(join(fixture,dir));
    await copyFile(fileURLToPath(new URL('./x_agy_receipt.mjs',import.meta.url)),join(fixture,'scripts/x_agy_receipt.mjs'));
    await writeFile(join(fixture,'content/x-agy-config.json'),JSON.stringify({enabled}));
    await writeFile(join(fixture,'bin/git'),'#!/bin/sh\necho '+meta.headSha+'\n',{mode:0o755});
    await writeFile(join(fixture,'bin/curl'),'#!/bin/sh\ntouch "$RUNNER_TEMP/curl-called"\nprintf %s "$FAKE_HTTP"\nexit "$FAKE_CURL_EXIT"\n',{mode:0o755});
    const receiptPath=join(fixture,'receipt.json');
    const result=spawnSync('/bin/bash',['-e','-o','pipefail','-c',script],{cwd:fixture,env:{
      PATH:join(fixture,'bin')+':'+dirname(process.execPath)+':/usr/bin:/bin',RUNNER_TEMP:fixture,GITHUB_ENV:join(fixture,'env'),
      GITHUB_RUN_ID:meta.runId,GITHUB_RUN_ATTEMPT:meta.runAttempt,GITHUB_SHA:meta.triggerSha,X_AGY_MODE:meta.mode,X_AGY_RECEIPT:receiptPath,
      FAKE_HTTP:code,FAKE_CURL_EXIT:String(curlExit),
    },encoding:'utf8',timeout:5000});
    assert.equal(result.status,expected,result.stderr+' '+result.stdout);
    if(enabled)await access(join(fixture,'curl-called'));else await assert.rejects(access(join(fixture,'curl-called')),e=>e.code==='ENOENT');
    if(expected===1){const body=JSON.parse(await readFile(receiptPath,'utf8'));assert.equal(body.failure,'queue-fetch-error');assert.equal(body.triggerSha,meta.triggerSha);assert.equal(body.headSha,meta.headSha);}
    else await assert.rejects(access(receiptPath),e=>e.code==='ENOENT');
  }
});

test('trigger SHA differs from checkout but only official trigger and proved main ancestry qualify',()=>{
  const triggerSha='b'.repeat(40), checkoutSha='a'.repeat(40);
  const r=makeReceipt({status:'rejected',id:postId,problems:['x-api-http-403']},{...meta,triggerSha});
  const run={...workflowRun,head_sha:triggerSha,repository:{id:1383531821,full_name:'studio-naojun/website'},head_repository:{id:1383531821,full_name:'studio-naojun/website'}};
  const job={id:234,name:'publish',status:'completed',conclusion:'failure',run_id:run.id,run_attempt:1,head_sha:triggerSha,steps:[queueStep,{...publisherStep,status:'completed'},persistStep,artifactStep]};
  const artifact={id:99,name:'x-agy-receipt-123456789-1',expired:false,digest:'sha256:'+'c'.repeat(64),workflow_run:{id:run.id,repository_id:1383531821,head_repository_id:1383531821,head_sha:triggerSha,head_branch:'main'}};
  const checkoutProof=proofFor(checkoutSha,'d'.repeat(40));
  const proof={workflowRun:run,publisherStep,job,artifact,artifactDigest:artifact.digest,checkoutProof};
  assert.equal(r.triggerSha,triggerSha);
  assert.ok(failureAlert(r,proof));
  assert.equal(failureAlert({...r,triggerSha:'e'.repeat(40)},proof),null);
  assert.equal(failureAlert(r,{...proof,checkoutProof:null}),null);
  assert.equal(failureAlert(r,{...proof,checkoutProof:{...checkoutProof,compare:{...checkoutProof.compare,status:'diverged'}}}),null);
  assert.equal(failureAlert(r,{...proof,artifact:{...artifact,name:'x-agy-receipt-123456789-2'}}),null);
  assert.equal(failureAlert(r,{...proof,artifactDigest:'sha256:'+'e'.repeat(64)}),null);
  assert.equal(failureAlert(r,{...proof,job:{...job,run_attempt:2}}),null);
  for(const status of ['posted','reconciled']){
    const published=makeReceipt({status,id:postId},{...meta,triggerSha});
    const persistFailed={...job,steps:[queueStep,{...publisherStep,status:'completed',conclusion:'success'},{...persistStep,conclusion:'failure'},artifactStep]};
    const alert=failureAlert(published,{...proof,job:persistFailed});
    assert.equal(alert.kind,'state-persistence-error');
    assert.equal(alert.deliveryOutcome,'possibly-posted');
    assert.equal(failureAlert(published,{...proof,job:{...persistFailed,steps:[queueStep,persistFailed.steps[1],persistStep,artifactStep]}}),null);
  }
});

test('receipt provenance cannot be asserted by detached steps, wrong artifact binding or an unverified compare target',()=>{
  const r=makeReceipt({status:'rejected',id:postId,problems:['x-api-http-403']},meta);
  assert.ok(failureAlert(r,context));
  const cases=[
    {...context,artifact:null},
    {...context,artifact:{...artifact,expired:true}},
    {...context,artifact:{...artifact,workflow_run:{...artifact.workflow_run,id:987}}},
    {...context,artifact:{...artifact,workflow_run:{...artifact.workflow_run,repository_id:1}}},
    {...context,artifact:{...artifact,workflow_run:{...artifact.workflow_run,head_sha:'b'.repeat(40)}}},
    {...context,workflowRun:{...workflowRun,head_sha:'b'.repeat(40)}},
    {...context,job:{...job,head_sha:'b'.repeat(40)}},
    {...context,job:{...job,steps:[queueStep,publisherStep,publisherStep,persistStep,artifactStep]}},
    {...context,job:{...job,steps:[queueStep,publisherStep,persistStep]}},
    {...context,job:{...job,steps:[{...queueStep,conclusion:'failure'},publisherStep,persistStep,artifactStep]}},
    {...context,checkoutProof:{...checkoutProof,mainRef:null}},
    {...context,checkoutProof:{...checkoutProof,compare:{...checkoutProof.compare,url:api+'/compare/'+meta.headSha+'...'+('b'.repeat(40))}}},
    {...context,checkoutProof:{...checkoutProof,mainRef:{...checkoutProof.mainRef,object:{type:'commit',sha:'b'.repeat(40)}}}},
    {...context,job:null,publisherStep},
  ];
  for(const c of cases)assert.equal(failureAlert(r,c),null);
});
