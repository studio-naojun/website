// Sanitized result for the existing Dot monitor. No queue body, URLs, exception text or credentials.
import {writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const ID=/^agy_[a-z0-9_-]{4,56}$/;
const RUN=/^[1-9]\d{0,19}$/;
const HASH=/^[a-f0-9]{40}$/;
const DIGEST=/^sha256:[a-f0-9]{64}$/;
const REPOSITORY='studio-naojun/website';
const API='https://api.github.com/repos/'+REPOSITORY;
const STATUSES=new Set(['disabled','no-post','already-published','expired','rejected','rejected-before',
  'blocked-uncertain','daily-limit','target-not-live','rate-limited','uncertain','posted','reconciled',
  'dry-run','publisher-error','queue-fetch-error']);
const apiRefusal=code=>typeof code==='string'&&/^x-api-http-4\d{2}$/.test(code)&&code!=='x-api-http-429';
const cleanId=id=>typeof id==='string'&&ID.test(id)?id:null;

export function makeReceipt(result,{runId,runAttempt,triggerSha,headSha,mode}){
  if(typeof runId!=='string'||!RUN.test(runId)||!RUN.test(String(runAttempt))||
    !Number.isSafeInteger(Number(runAttempt))||!HASH.test(triggerSha)||!HASH.test(headSha)||
    !['publish-one','dry-run'].includes(mode)||!STATUSES.has(result?.status))
    throw Error('invalid_x_agy_receipt');
  const status=result.status;
  const id=cleanId(result.id??result.receipt?.id);
  // Rejected queue content or intentional holds are not X API delivery failures.
  const failure=status==='rejected'&&Array.isArray(result.problems)&&
    result.problems.length===1&&apiRefusal(result.problems[0])&&id
      ?result.problems[0]:['publisher-error','queue-fetch-error'].includes(status)?status:null;
  return {schemaVersion:1,runId,runAttempt:Number(runAttempt),triggerSha,headSha,mode,status,id,failure};
}

// The monitor obtains main's SHA and the exact checkout...main comparison from
// the upstream GitHub API. A different trigger and checkout can be legitimate;
// they each need their own evidence, and an unknown ancestry fails closed.
function trustedCheckout(sha,proof){
  return proof?.repository===REPOSITORY&&proof.checkoutSha===sha&&HASH.test(proof.mainSha)&&
    proof.mainRef?.ref==='refs/heads/main'&&proof.mainRef.url===API+'/git/refs/heads/main'&&
    proof.mainRef.object?.type==='commit'&&proof.mainRef.object.sha===proof.mainSha&&
    proof.compare?.url===API+'/compare/'+sha+'...'+proof.mainSha&&proof.compare.base_commit?.sha===sha&&proof.compare.merge_base_commit?.sha===sha&&
    proof.compare.status===(sha===proof.mainSha?'identical':'ahead');
}
function stepConclusion(job,name){
  const matches=Array.isArray(job.steps)?job.steps.filter(step=>step.name===name):[];
  return matches.length===1&&matches[0].status==='completed'?matches[0].conclusion:null;
}
export function failureAlert(receipt,{workflowRun,job,artifact,artifactDigest,checkoutProof,notifiedKeys=[]}={}){
  // Official upstream run, attempt-specific job, artifact metadata and verified
  // download digest are mandatory; never accept an isolated receipt/step object.
  const repositoryId=workflowRun?.repository?.id;
  if(!receipt||receipt.schemaVersion!==1||receipt.mode!=='publish-one'||
    !HASH.test(receipt.triggerSha)||!HASH.test(receipt.headSha)||typeof receipt.runId!=='string'||!RUN.test(receipt.runId)||
    !Number.isSafeInteger(receipt.runAttempt)||receipt.runAttempt<1||
    workflowRun?.repository?.full_name!==REPOSITORY||!Number.isSafeInteger(repositoryId)||repositoryId<1||
    workflowRun.head_repository?.full_name!==REPOSITORY||workflowRun.head_repository.id!==repositoryId||
    workflowRun.path!=='.github/workflows/x-agy-queue.yml'||workflowRun.event!=='schedule'||
    workflowRun.head_branch!=='main'||workflowRun.status!=='completed'||workflowRun.conclusion!=='failure'||
    !Number.isSafeInteger(workflowRun.id)||String(workflowRun.id)!==receipt.runId||workflowRun.run_attempt!==receipt.runAttempt||
    workflowRun.head_sha!==receipt.triggerSha||!trustedCheckout(receipt.headSha,checkoutProof)||
    job?.name!=='publish'||!Number.isSafeInteger(job.id)||job.id<1||job.status!=='completed'||job.conclusion!=='failure'||
    String(job.run_id)!==receipt.runId||job.run_attempt!==receipt.runAttempt||job.head_sha!==receipt.triggerSha||
    !Number.isSafeInteger(artifact?.id)||artifact.id<1||artifact.expired!==false||
    artifact.name!=='x-agy-receipt-'+receipt.runId+'-'+receipt.runAttempt||
    !DIGEST.test(artifact.digest)||artifactDigest!==artifact.digest||
    String(artifact.workflow_run?.id)!==receipt.runId||
    artifact.workflow_run.repository_id!==repositoryId||artifact.workflow_run.head_repository_id!==repositoryId||
    artifact.workflow_run.head_branch!=='main'||artifact.workflow_run.head_sha!==receipt.triggerSha||
    stepConclusion(job,'Keep sanitized AGY publication receipt')!=='success')return null;
  const publish=stepConclusion(job,'Publish the queued post once');
  const queue=stepConclusion(job,'Read the queued post from the fork, as data only');
  const publisherFailed=queue==='success'&&publish==='failure';
  const queueFailed=publish==='skipped'&&queue==='failure';
  const exactRefusal=publisherFailed&&receipt.status==='rejected'&&apiRefusal(receipt.failure)&&cleanId(receipt.id);
  const pipelineError=publisherFailed&&receipt.status==='publisher-error'&&receipt.failure==='publisher-error'&&receipt.id===null;
  const queueError=queueFailed&&receipt.status==='queue-fetch-error'&&receipt.failure==='queue-fetch-error'&&receipt.id===null;
  const persistenceError=queue==='success'&&publish==='success'&&stepConclusion(job,'Persist the result')==='failure'&&
    ['posted','reconciled'].includes(receipt.status)&&receipt.failure===null&&cleanId(receipt.id);
  if(!exactRefusal&&!pipelineError&&!queueError&&!persistenceError)return null;
  const key='x-agy:'+receipt.runId;
  const failure=persistenceError?'state-persistence-error':receipt.failure;
  const episodeKey=exactRefusal||persistenceError?'x-agy:'+receipt.id+':'+failure:'x-agy:'+failure;
  if(notifiedKeys.includes(key)||notifiedKeys.includes(episodeKey))return null;
  return {key,episodeKey,kind:exactRefusal?'x-api-rejected':failure,failure,
    ...(persistenceError?{deliveryOutcome:'possibly-posted'}:{})};
}

// The queue-fetch shell step uses this only after a real failed curl result.
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  if(process.argv[2]!=='queue-fetch-error'||!process.env.X_AGY_RECEIPT)throw Error('invalid_x_agy_queue_receipt');
  const receipt=makeReceipt({status:'queue-fetch-error'},{
    runId:process.env.GITHUB_RUN_ID,runAttempt:process.env.GITHUB_RUN_ATTEMPT,triggerSha:process.env.GITHUB_SHA,
    headSha:process.env.X_AGY_CHECKOUT_SHA,mode:process.env.X_AGY_MODE||'dry-run',
  });
  await writeFile(process.env.X_AGY_RECEIPT,JSON.stringify(receipt,null,2)+'\n','utf8');
}
