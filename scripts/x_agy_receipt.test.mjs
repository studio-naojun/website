import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeReceipt, failureAlert} from './x_agy_receipt.mjs';

const meta={runId:'123456789',runAttempt:'1',headSha:'a'.repeat(40),mode:'publish-one'};
const workflowRun={id:123456789,run_attempt:1,event:'schedule',head_branch:'main',repository:{full_name:'studio-naojun/website'},
  path:'.github/workflows/x-agy-queue.yml',status:'completed',conclusion:'failure'};
const publisherStep={name:'Publish the queued post once',conclusion:'failure'};
const context={workflowRun,publisherStep};
const postId='agy_example_001';

test('confirmed X API denial is a sanitized, deduplicated failure',()=>{
  const receipt=makeReceipt({status:'rejected',id:postId,problems:['x-api-http-403'],text:'private',receipt:{secret:'fake'}},meta);
  assert.deepEqual(receipt,{schemaVersion:1,runId:'123456789',runAttempt:1,headSha:'a'.repeat(40),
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
  assert.equal(failureAlert(receipt,{...context,publisherStep:{...publisherStep,conclusion:'skipped'}}),null);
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
    env:{X_AGY_MODE:'publish-one',X_AGY_RECEIPT:path,GITHUB_RUN_ID:'123456789',GITHUB_RUN_ATTEMPT:'1',X_AGY_CHECKOUT_SHA:'a'.repeat(40)},
    encoding:'utf8',timeout:5000,
  });
  assert.equal(p.status,0,p.stderr);
  const body=JSON.parse(await readFile(path,'utf8'));
  assert.equal(body.status,'no-post');assert.equal(body.failure,null);
  assert.equal(failureAlert(body,context),null);
  await writeFile(join(root,'content/x-agy-config.json'),JSON.stringify({enabled:false}));
  const disabled=spawnSync(process.execPath,[join(root,'scripts/x_agy_publish.mjs')],{
    env:{X_AGY_MODE:'publish-one',X_AGY_RECEIPT:path,GITHUB_RUN_ID:'123456789',GITHUB_RUN_ATTEMPT:'1',X_AGY_CHECKOUT_SHA:'a'.repeat(40)},
    encoding:'utf8',timeout:5000,
  });
  assert.equal(disabled.status,0,disabled.stderr);
  const off=JSON.parse(await readFile(path,'utf8'));
  assert.equal(off.status,'disabled');assert.equal(off.failure,null);
});

test('confirmed enabled queue fetch execution failure is not an X delivery rejection',()=>{
  const receipt=makeReceipt({status:'queue-fetch-error'},meta);
  const queueStep={name:'Read the queued post from the fork, as data only',conclusion:'failure'};
  const alert=failureAlert(receipt,{...context,publisherStep:{...publisherStep,conclusion:'skipped'},queueStep});
  assert.equal(receipt.failure,'queue-fetch-error');
  assert.equal(alert.kind,'queue-fetch-error');
  assert.equal(alert.episodeKey,'x-agy:queue-fetch-error');
  assert.equal(failureAlert(receipt,context),null);
  assert.equal(failureAlert(receipt,{...context,queueStep:{...queueStep,conclusion:'success'}}),null);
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
      GITHUB_RUN_ID:meta.runId,GITHUB_RUN_ATTEMPT:meta.runAttempt,X_AGY_MODE:meta.mode,X_AGY_RECEIPT:receiptPath,
      FAKE_HTTP:code,FAKE_CURL_EXIT:String(curlExit),
    },encoding:'utf8',timeout:5000});
    assert.equal(result.status,expected,result.stderr+' '+result.stdout);
    if(enabled)await access(join(fixture,'curl-called'));else await assert.rejects(access(join(fixture,'curl-called')),e=>e.code==='ENOENT');
    if(expected===1){const body=JSON.parse(await readFile(receiptPath,'utf8'));assert.equal(body.failure,'queue-fetch-error');}
    else await assert.rejects(access(receiptPath),e=>e.code==='ENOENT');
  }
});
