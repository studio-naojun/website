"""Differential IndexNow/WebSub publisher with durable pre-POST receipts.

Only existing public, exact deployed pages; no new external credentials, no
all-sitemap fallback and no alternative endpoint or blind uncertain retry.
Checkpoint lives on one dedicated non-main ref using the existing Actions
contents:write permission. It contains hashes, public URLs and status only.
"""
from __future__ import annotations

import datetime as dt
import email.utils
import json
import os
import subprocess
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from dataclasses import dataclass
from pathlib import Path

from build_discovery import INDEXNOW_KEY
from release_gate import (Gate, GitRepo, PendingLive, SITE, SITE_ONLY, SHA, HASH,
                          digest, page_path, page_fingerprint, sitemap, valid_url, NoRedirect)

# This was the last verified Pages deployment before Phase 2; historical URLs
# are seeded as baseline (NOT falsely claimed as accepted). New changes are
# found from this baseline, including skipped intermediate push events.
SEED_COMMIT='3c2e951dbda4631b92028caebd2170ce594ab9cd'
CHECKPOINT_REF='refs/heads/naojun-discovery-checkpoint'
MAX_BATCH=20
MIN_COOLDOWN_SECONDS=3600


class CheckpointError(RuntimeError):pass


@dataclass(frozen=True)
class Outcome:
    status: int | None
    retry_after: int | None=None


def iso(when):return when.astimezone(dt.timezone.utc).isoformat()


def time_value(value):
    try:
        when=dt.datetime.fromisoformat(value)
        return when if when.tzinfo is not None else None
    except (ValueError,TypeError):return None


def hash_ok(value,expr=HASH):return isinstance(value,str) and expr.fullmatch(value) is not None


def read_state(raw):
    def unique(pairs):
        out={}
        for key,value in pairs:
            if key in out:raise CheckpointError('duplicate checkpoint field')
            out[key]=value
        return out
    try:return json.loads(raw,object_pairs_hook=unique)
    except (UnicodeError,ValueError,TypeError) as exc:raise CheckpointError('invalid checkpoint JSON') from exc


def validate_state(state,seed):
    def require(test):
        if not test:raise CheckpointError('checkpoint schema invalid')
    def entry(e,feed=False):
        require(isinstance(e,dict) and set(e)=={'commit','semantic','artifact','status'})
        require(hash_ok(e['commit'],SHA) and e['status'] in ('baseline','accepted','deleted'))
        if e['status']=='deleted':require(not feed and e['semantic'] is None and e['artifact'] is None)
        else:require(hash_ok(e['semantic']) and hash_ok(e['artifact']))
    def attempt(a):
        require(isinstance(a,dict) and set(a)=={'signature','artifact','deployment_sha','main_sha','live_http','status','http_status','observed_at','retry_at'})
        require(a['signature']=='deleted' or hash_ok(a['signature']))
        require(a['artifact'] is None if a['signature']=='deleted' else hash_ok(a['artifact']))
        require(hash_ok(a['deployment_sha'],SHA) and hash_ok(a['main_sha'],SHA))
        require(type(a['live_http']) is int and (a['live_http'] in (404,410) if a['signature']=='deleted' else a['live_http']==200))
        require(a['status'] in ('inflight','unknown','retry','blocked','accepted','pending'))
        require(a['http_status'] is None or type(a['http_status']) is int and 100<=a['http_status']<=599)
        require(time_value(a['observed_at']) is not None and (a['retry_at'] is None or time_value(a['retry_at']) is not None))
        require(a['status']!='retry' or a['http_status']==429 and a['retry_at'] is not None)
        require(a['status']!='accepted' or a['http_status'] is not None and 200<=a['http_status']<300)
    require(isinstance(state,dict) and set(state)=={'schema_version','seed','pages','attempts','feed','feed_attempt'})
    require(type(state['schema_version']) is int and state['schema_version']==1 and state['seed']==seed and hash_ok(seed,SHA))
    require(isinstance(state['pages'],dict) and isinstance(state['attempts'],dict))
    for u,e in state['pages'].items():require(valid_url(u) and u not in SITE_ONLY);entry(e)
    for u,a in state['attempts'].items():require(valid_url(u) and u not in SITE_ONLY);attempt(a)
    entry(state['feed'],feed=True)
    if state['feed_attempt'] is not None:attempt(state['feed_attempt'])


def snapshot(repo,commit):
    urls=sitemap(repo.blob(commit,'sitemap.xml'))-SITE_ONLY
    result={}
    for url in sorted(urls):
        data=repo.blob(commit,page_path(url))
        if data is None:raise PendingLive('sitemap source artifact missing')
        result[url]={'commit':commit,'semantic':page_fingerprint(repo,commit,url,data),'artifact':digest(data),'status':'baseline'}
    feed=repo.blob(commit,'feed.xml')
    if feed is None:raise PendingLive('feed source missing')
    feed_hash=digest(feed)
    return result,{'commit':commit,'semantic':feed_hash,'artifact':feed_hash,'status':'baseline'}


def seed_state(repo,seed):
    pages,feed=snapshot(repo,seed)
    state={'schema_version':1,'seed':seed,'pages':pages,'attempts':{},'feed':feed,'feed_attempt':None}
    validate_state(state,seed)
    return state


class GitCheckpoint:
    """Orphan JSON ref, compare-and-swap via ordinary fast-forward only.

    Remote reads/claims are authoritative; no force push. If the push response
    is lost, exact readback is required. Any unconfirmed claim prevents POST.
    """
    def __init__(self,repo):self.repo=repo
    def remote(self):
        result=self.repo.run('ls-remote','--exit-code','origin',CHECKPOINT_REF,check=False)
        if result.returncode==2 and not result.stdout:return None
        parts=result.stdout.decode().strip().split()
        if result.returncode or len(parts)!=2 or not hash_ok(parts[0],SHA) or parts[1]!=CHECKPOINT_REF:
            raise CheckpointError('checkpoint ref unavailable')
        return parts[0]
    def load(self):
        try:
            current=self.remote()
            if current is None:return None,None
            self.repo.run('fetch','--quiet','--no-tags','origin',CHECKPOINT_REF)
            if self.repo.run('rev-parse','FETCH_HEAD').stdout.decode().strip()!=current or self.remote()!=current:
                raise CheckpointError('checkpoint changed during read')
            if self.repo.run('ls-tree','--name-only',current).stdout.decode().strip()!='checkpoint.json':
                raise CheckpointError('unexpected checkpoint tree')
            raw=self.repo.blob(current,'checkpoint.json')
            if not raw or len(raw)>4*1024*1024:raise CheckpointError('checkpoint file invalid')
            return current,read_state(raw)
        except (OSError,subprocess.SubprocessError) as exc:raise CheckpointError('checkpoint read failed') from exc
    def confirm(self,expected):
        if self.remote()!=expected:raise CheckpointError('checkpoint claim ownership lost')
    def save(self,expected,state):
        validate_state(state,state['seed'])
        try:
            if self.remote()!=expected:raise CheckpointError('checkpoint compare-and-swap conflict')
            blob=self.repo.run('hash-object','-w','--stdin',input=(json.dumps(state,sort_keys=True,separators=(',',':'))+'\n').encode()).stdout.decode().strip()
            tree=self.repo.run('mktree',input=f'100644 blob {blob}\tcheckpoint.json\n'.encode()).stdout.decode().strip()
            parents=['-p',expected] if expected is not None else []
            candidate=self.repo.run('-c','user.name=github-actions[bot]','-c','user.email=41898282+github-actions[bot]@users.noreply.github.com','commit-tree',tree,*parents,'-m','Record NAOJUN discovery checkpoint '+uuid.uuid4().hex).stdout.decode().strip()
            if not hash_ok(candidate,SHA):raise CheckpointError('checkpoint candidate invalid')
            # Even if the command reports a failure, only exact remote readback
            # permits the caller to use this claim. Never reset or force a ref.
            self.repo.run('push','origin',candidate+':'+CHECKPOINT_REF,check=False)
            if self.remote()!=candidate:raise CheckpointError('checkpoint save unconfirmed or conflict')
            return candidate
        except (OSError,subprocess.SubprocessError) as exc:raise CheckpointError('checkpoint write failed') from exc


def claim(signature,artifact,deploy,main,live_http,now):
    return {'signature':signature,'artifact':artifact,'deployment_sha':deploy,'main_sha':main,'live_http':live_http,'status':'inflight','http_status':None,'observed_at':iso(now),'retry_at':None}


def outcome_status(outcome,channel):
    status=outcome.status
    accepted=(status in (200,202)) if channel=='indexnow' else (type(status) is int and 200<=status<300)
    if accepted:return 'accepted'
    if status==429:return 'retry'
    if isinstance(status,int) and 400<=status<500:return 'blocked'
    # Network failures and 5xx can be indeterminate after a POST. No blind replay.
    return 'unknown'


def settle(attempt,outcome,channel,now):
    attempt['status']=outcome_status(outcome,channel)
    attempt['http_status']=outcome.status
    attempt['observed_at']=iso(now)
    if attempt['status']=='retry':
        attempt['retry_at']=iso(now+dt.timedelta(seconds=max(MIN_COOLDOWN_SECONDS,outcome.retry_after or 0)))
    return attempt


def channel_hold(attempts,now):
    for a in attempts:
        if a['status']=='blocked':return 'http_rejected',a
        if a['status']=='retry' and time_value(a['retry_at'])>now:return 'rate_limited',a
    return None,None


def target_hold(attempt,now):
    if attempt is None:return None
    if attempt['status'] in ('inflight','unknown'):return 'unknown_previous_post'
    if attempt['status']=='blocked':return 'http_rejected'
    if attempt['status']=='retry' and time_value(attempt['retry_at'])>now:return 'rate_limited'
    return None


def process(gate,store,*,seed=SEED_COMMIT,now=None,send_index=None,send_feed=None):
    """Compute latest-vs-last-accepted, then preclaim each distinct POST."""
    clock=(lambda: now) if now is not None else (lambda:dt.datetime.now(dt.timezone.utc))
    now=clock()
    send_index=send_index or indexnow_post;send_feed=send_feed or websub_post
    gate.ensure_current()
    gate.verify_artifact('sitemap.xml')
    if not gate.repo.ancestor(seed,gate.main_sha):raise CheckpointError('untrusted seed ancestry')
    current,feed=snapshot(gate.repo,gate.main_sha)
    version,state=store.load()
    if state is None:
        if version is not None:raise CheckpointError('missing existing checkpoint')
        state=seed_state(gate.repo,seed)
        # A missing ref is safe to initialize only while public content equals
        # the pinned seed. Otherwise it could be a lost checkpoint; do not
        # replay old sends. Release procedure may create the exact seed first.
        if ({u:e['semantic'] for u,e in current.items()} != {u:e['semantic'] for u,e in state['pages'].items()}
                or feed['semantic']!=state['feed']['semantic']):
            raise CheckpointError('absent checkpoint with changed published content')
        version=store.save(version,state)
    validate_state(state,seed)
    result={'status':'up_to_date','main_sha':gate.main_sha,'deployment_sha':gate.deployed_sha,'indexnow':{'accepted':[],'pending':[],'held':[],'http_status':None},'websub':{'status':'unchanged','http_status':None},'new_delivery_failure':False}
    idx=result['indexnow']
    if hasattr(gate,'deployment_id'):result['deployment_id']=gate.deployment_id;result['run_id']=gate.run_id
    # Compare against last successful acceptance/seed, not the current push's
    # before SHA. Nothing falls through when intermediate push events disappear.
    changed={}
    for u,e in current.items():
        previous=state['pages'].get(u)
        if previous is None or previous['semantic']!=e['semantic']:changed[u]=e
    for u,e in state['pages'].items():
        if u not in current and e['status']!='deleted':
            changed[u]={'commit':gate.main_sha,'semantic':None,'artifact':None,'status':'deleted'}
    channel,channel_attempt=channel_hold(state['attempts'].values(),now)
    ready={}
    deadline=time.monotonic()+90
    for u,e in sorted(changed.items()):
        prior_attempt=state['attempts'].get(u)
        hold=channel or target_hold(prior_attempt,now)
        if hold:
            evidence=channel_attempt or prior_attempt
            idx['held'].append({'url':u,'reason':hold,'http_status':evidence['http_status'],'observed_at':evidence['observed_at'],'retry_at':evidence['retry_at']});continue
        if len(ready)>=MAX_BATCH or time.monotonic()>deadline:
            idx['pending'].append({'url':u,'reason':'next_bounded_batch'});continue
        try:
            if e['status']=='deleted':
                prev=state['pages'][u]
                proof=gate.verify_removed(u,prev['commit'],prev['artifact'])
            else:
                proof=gate.verify_page(u)
                if proof['sha256']!=e['artifact']:raise PendingLive('unexpected snapshot hash')
            ready[u]=(e,proof['http_status'])
        except PendingLive:
            idx['pending'].append({'url':u,'reason':'pending_live'})
    if ready:
        try:
            actual_key=gate.verify_artifact(INDEXNOW_KEY+'.txt')
            if actual_key.decode('ascii').strip()!=INDEXNOW_KEY:raise PendingLive('IndexNow key artifact mismatch')
        except (PendingLive,UnicodeError,AttributeError):
            idx['pending'].extend({'url':u,'reason':'indexnow_key_pending_live'} for u in ready)
            ready={}
    if ready:
        gate.ensure_current()
        for u,(e,live_http) in ready.items():
            state['attempts'][u]=claim(e['semantic'] or 'deleted',e['artifact'],gate.deployed_sha,gate.main_sha,live_http,now)
        version=store.save(version,state)
        try:gate.ensure_current()
        except PendingLive:
            for u in ready:state['attempts'][u]['status']='pending'
            store.save(version,state)
            raise
        store.confirm(version)
        try:outcome=send_index(list(ready))
        except (OSError,urllib.error.URLError,TimeoutError):outcome=Outcome(None)
        idx['http_status']=outcome.status
        if outcome_status(outcome,'indexnow')!='accepted':result['new_delivery_failure']=True
        for u,(e,_) in ready.items():
            a=settle(state['attempts'][u],outcome,'indexnow',clock())
            if a['status']=='accepted':
                state['pages'][u]={**e,'status':'deleted' if e['status']=='deleted' else 'accepted'}
                idx['accepted'].append(u)
            else:idx['held'].append({'url':u,'reason':a['status'],'http_status':a['http_status'],'observed_at':a['observed_at'],'retry_at':a['retry_at']})
        version=store.save(version,state)
    if feed['semantic']!=state['feed']['semantic']:
        hold=target_hold(state['feed_attempt'],now)
        if hold:result['websub']={'status':hold,'http_status':state['feed_attempt']['http_status'],'observed_at':state['feed_attempt']['observed_at'],'retry_at':state['feed_attempt']['retry_at']}
        else:
            try:
                actual=gate.verify_artifact('feed.xml')
                if digest(actual)!=feed['artifact']:raise PendingLive('feed mismatch')
                gate.ensure_current()
            except PendingLive:result['websub']['status']='pending_live'
            else:
                state['feed_attempt']=claim(feed['semantic'],feed['artifact'],gate.deployed_sha,gate.main_sha,200,now)
                version=store.save(version,state)
                try:gate.ensure_current()
                except PendingLive:
                    state['feed_attempt']['status']='pending'
                    store.save(version,state)
                    raise
                store.confirm(version)
                try:outcome=send_feed()
                except (OSError,urllib.error.URLError,TimeoutError):outcome=Outcome(None)
                attempt=settle(state['feed_attempt'],outcome,'websub',clock())
                result['websub']={'status':attempt['status'],'http_status':outcome.status}
                if attempt['status']!='accepted':result['new_delivery_failure']=True
                if attempt['status']=='accepted':state['feed']={**feed,'status':'accepted'}
                store.save(version,state)
    if idx['held'] or result['websub']['status'] in ('unknown','unknown_previous_post','blocked','http_rejected','retry','rate_limited'):result['status']='delivery_pending' if result['new_delivery_failure'] else 'held_previous'
    elif idx['pending'] or result['websub']['status']=='pending_live':result['status']='pending_live'
    elif idx['accepted'] or result['websub']['status']=='accepted':result['status']='accepted'
    # Accepted means delivery to discovery endpoint, never indexing or traffic.
    return result


def retry_after(value,now):
    if value is None:return None
    try:return max(0,int(value))
    except ValueError:
        try:return max(0,int((email.utils.parsedate_to_datetime(value)-now).total_seconds()))
        except (ValueError,TypeError,OverflowError):return None


def post(url,content_type,data):
    req=urllib.request.Request(url,data=data,headers={'Content-Type':content_type,'User-Agent':'NaoJun-Discovery/2.0'},method='POST')
    try:
        with urllib.request.build_opener(NoRedirect()).open(req,timeout=30) as response:
            return Outcome(int(response.status))
    except urllib.error.HTTPError as exc:
        return Outcome(int(exc.code),retry_after(exc.headers.get('Retry-After') if exc.headers else None,dt.datetime.now(dt.timezone.utc)))
    except (OSError,urllib.error.URLError,TimeoutError):return Outcome(None)


def indexnow_post(urls):
    if not urls or len(urls)>MAX_BATCH or len(set(urls))!=len(urls) or not all(valid_url(x) and x not in SITE_ONLY for x in urls):
        raise CheckpointError('invalid differential submission')
    payload={'host':'naojun.jp','key':INDEXNOW_KEY,'keyLocation':f'{SITE}/{INDEXNOW_KEY}.txt','urlList':urls}
    return post('https://api.indexnow.org/indexnow','application/json; charset=utf-8',json.dumps(payload).encode('utf-8'))


def websub_post():
    return post('https://pubsubhubbub.appspot.com/','application/x-www-form-urlencoded',urllib.parse.urlencode({'hub.mode':'publish','hub.url':SITE+'/feed.xml'}).encode())


def write_receipt(result):
    receipt=Path(os.environ.get('NAOJUN_DISCOVERY_RECEIPT','/tmp/naojun-discovery-result.json'))
    receipt.parent.mkdir(parents=True,exist_ok=True)
    temporary=receipt.with_name(receipt.name+'.tmp')
    temporary.write_text(json.dumps(result,ensure_ascii=False,sort_keys=True)+'\n',encoding='utf-8')
    temporary.replace(receipt)
    print(json.dumps(result,ensure_ascii=False))


def main():
    try:
        gate=Gate.open()
        result=process(gate,GitCheckpoint(gate.repo))
    except PendingLive as exc:
        result={'status':'pending_live','reason':str(exc)}
    except CheckpointError as exc:
        result={'status':'checkpoint_pending','reason':str(exc)}
    except Exception as exc:
        # No raw responses, secrets or command output in the public receipt.
        result={'status':'delivery_pending','error_type':type(exc).__name__}
    result['observed_at']=iso(dt.datetime.now(dt.timezone.utc))
    write_receipt(result)
    return 0 if result['status'] in ('up_to_date','accepted','pending_live','held_previous') else 1


if __name__=='__main__':raise SystemExit(main())
