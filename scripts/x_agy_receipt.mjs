// Sanitized result for the existing Dot monitor. No queue body, URLs, exception text or credentials.
import {writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const ID=/^agy_[a-z0-9_-]{4,56}$/;
const RUN=/^[1-9]\d{0,19}$/;
const HASH=/^[a-f0-9]{40}$/;
const STATUSES=new Set(['disabled','no-post','already-published','expired','rejected','rejected-before',
  'blocked-uncertain','daily-limit','target-not-live','rate-limited','uncertain','posted','reconciled',
  'dry-run','publisher-error','queue-fetch-error']);
const apiRefusal=code=>typeof code==='string'&&/^x-api-http-4\d{2}$/.test(code)&&code!=='x-api-http-429';
const cleanId=id=>typeof id==='string'&&ID.test(id)?id:null;

export function makeReceipt(result,{runId,runAttempt,headSha,mode}){
  if(typeof runId!=='string'||!RUN.test(runId)||!RUN.test(String(runAttempt))||
    !Number.isSafeInteger(Number(runAttempt))||!HASH.test(headSha)||
    !['publish-one','dry-run'].includes(mode)||!STATUSES.has(result?.status))
    throw Error('invalid_x_agy_receipt');
  const status=result.status;
  const id=cleanId(result.id??result.receipt?.id);
  // Rejected queue content or intentional holds are not X API delivery failures.
  const failure=status==='rejected'&&Array.isArray(result.problems)&&
    result.problems.length===1&&apiRefusal(result.problems[0])&&id
      ?result.problems[0]:['publisher-error','queue-fetch-error'].includes(status)?status:null;
  return {schemaVersion:1,runId,runAttempt:Number(runAttempt),headSha,mode,status,id,failure};
}

export function failureAlert(receipt,{workflowRun,publisherStep,queueStep,notifiedKeys=[]}={}){
  // Official upstream workflow metadata and actual publish-step conclusion must be bound
  // to this receipt. Missing/contradictory evidence isn't a failure alert.
  if(!receipt||receipt.schemaVersion!==1||receipt.mode!=='publish-one'||
    !HASH.test(receipt.headSha)||typeof receipt.runId!=='string'||!RUN.test(receipt.runId)||
    !Number.isSafeInteger(receipt.runAttempt)||receipt.runAttempt<1||
    workflowRun?.repository?.full_name!=='studio-naojun/website'||
    workflowRun.path!=='.github/workflows/x-agy-queue.yml'||workflowRun.event!=='schedule'||
    workflowRun.head_branch!=='main'||workflowRun.status!=='completed'||workflowRun.conclusion!=='failure'||
    String(workflowRun.id)!==receipt.runId||workflowRun.run_attempt!==receipt.runAttempt)return null;
  const publisherFailed=publisherStep?.name==='Publish the queued post once'&&publisherStep.conclusion==='failure';
  const queueFailed=queueStep?.name==='Read the queued post from the fork, as data only'&&queueStep.conclusion==='failure'&&publisherStep?.name==='Publish the queued post once'&&publisherStep.conclusion==='skipped';
  const exactRefusal=publisherFailed&&receipt.status==='rejected'&&apiRefusal(receipt.failure)&&cleanId(receipt.id);
  const pipelineError=publisherFailed&&receipt.status==='publisher-error'&&receipt.failure==='publisher-error'&&receipt.id===null;
  const queueError=queueFailed&&receipt.status==='queue-fetch-error'&&receipt.failure==='queue-fetch-error'&&receipt.id===null;
  if(!exactRefusal&&!pipelineError&&!queueError)return null;
  const key='x-agy:'+receipt.runId;
  const episodeKey=exactRefusal?'x-agy:'+receipt.id+':'+receipt.failure:'x-agy:'+receipt.failure;
  if(notifiedKeys.includes(key)||notifiedKeys.includes(episodeKey))return null;
  return {key,episodeKey,kind:exactRefusal?'x-api-rejected':receipt.failure,failure:receipt.failure};
}

// The queue-fetch shell step uses this only after a real failed curl result.
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  if(process.argv[2]!=='queue-fetch-error'||!process.env.X_AGY_RECEIPT)throw Error('invalid_x_agy_queue_receipt');
  const receipt=makeReceipt({status:'queue-fetch-error'},{
    runId:process.env.GITHUB_RUN_ID,runAttempt:process.env.GITHUB_RUN_ATTEMPT,
    headSha:process.env.X_AGY_CHECKOUT_SHA,mode:process.env.X_AGY_MODE||'dry-run',
  });
  await writeFile(process.env.X_AGY_RECEIPT,JSON.stringify(receipt,null,2)+'\n','utf8');
}
