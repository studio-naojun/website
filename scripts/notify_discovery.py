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
import re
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
                          digest, page_path, page_fingerprint, dependencies, sitemap, valid_url, NoRedirect)

# This was the last verified Pages deployment before Phase 2; historical URLs
# are seeded as baseline (NOT falsely claimed as accepted). New changes are
# found from this baseline, including skipped intermediate push events.
SEED_COMMIT='3c2e951dbda4631b92028caebd2170ce594ab9cd'
CHECKPOINT_REF='refs/heads/naojun-discovery-checkpoint'
MAX_BATCH=20
MIN_COOLDOWN_SECONDS=3600
ATTENTION_SECONDS=2*3600
FEED_URL=SITE+'/feed.xml'
RECOVERY_ACTOR='ffz2bpjyj4'


class CheckpointError(RuntimeError):pass


@dataclass(frozen=True)
class Outcome:
    status: int | None
    retry_after: int | None=None
    # Only a documented, exact per-target provider rejection may qualify. The
    # current HTTP adapters report aggregate status and never populate this.
    target_rejection: str | None=None
    # Bounded diagnostic label from an HTTP error body. Reporting only: it
    # never changes classification, holds or the checkpoint.
    error_code: str | None=None


BATCH_ACTIONS=('retry_batch','release_batch')
# Ledgers written by one refused POST are settled within this window.
SAME_POST=dt.timedelta(seconds=5)


@dataclass(frozen=True)
class Recovery:
    action: str
    channel: str
    url: str
    signature: str
    checkpoint: str


def recovery_request(environ):
    raw=environ.get('NAOJUN_DISCOVERY_RECOVERY','')
    if not raw:return None
    if (environ.get('GITHUB_EVENT_NAME')!='workflow_dispatch'
            or environ.get('GITHUB_ACTOR')!=RECOVERY_ACTOR
            or environ.get('GITHUB_TRIGGERING_ACTOR')!=RECOVERY_ACTOR):
        raise CheckpointError('recovery requires the owner-approved dispatch')
    if len(raw)>1200:raise CheckpointError('invalid recovery request')
    obj=read_state(raw)
    if not isinstance(obj,dict) or set(obj)!={'action','channel','url','signature','checkpoint'}:
        raise CheckpointError('invalid recovery request')
    request=Recovery(**obj)
    validate_recovery(request)
    return request


def validate_recovery(request):
    if (not isinstance(request,Recovery) or request.action not in ('release','retry_once')+BATCH_ACTIONS
            or request.channel not in ('indexnow','websub')
            or request.action in BATCH_ACTIONS and request.channel!='indexnow'
            or not hash_ok(request.checkpoint,SHA)
            or not (hash_ok(request.signature) or request.channel=='indexnow' and request.signature=='deleted')
            or not (request.url==FEED_URL if request.channel=='websub' else valid_url(request.url) and request.url not in SITE_ONLY)):
        raise CheckpointError('invalid recovery request')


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
    def ledger(l,signature,feed=False):
        require(isinstance(l,dict) and set(l)=={'events','released_at','retry_used'})
        require(type(l['retry_used']) is bool and isinstance(l['events'],list) and len(l['events'])>0)
        require(l['released_at'] is None or time_value(l['released_at']) is not None)
        manual=0
        for e in l['events']:
            require(isinstance(e,dict) and set(e)=={'record','scope','kind'})
            attempt(e['record']);a=e['record']
            require(a['signature']==signature and (not feed or signature!='deleted'))
            require(e['kind'] in ('legacy','automatic','manual_retry'))
            require(e['scope'] in (None,'channel','target'))
            require((a['status']=='blocked')==(e['scope'] is not None))
            # Authentication/global ambiguity must never be narrowed by an
            # unsupported assertion. 422 may be target-specific only when the
            # sender supplied exact documented per-target proof.
            require(e['scope']!='target' or not feed and a['http_status']==422)
            if e['kind']=='manual_retry':manual+=1
        require(manual==int(l['retry_used']))
        require(not l['retry_used'] or l['events'][-1]['kind']=='manual_retry')
        require(l['released_at'] is None or l['events'][-1]['record']['status'] in ('inflight','unknown','blocked','retry') or l['retry_used'] and l['events'][-1]['record']['status']=='pending')
    require(isinstance(state,dict) and type(state.get('schema_version')) is int and state['schema_version'] in (1,2))
    keys={'schema_version','seed','pages','attempts','feed','feed_attempt'}
    require(set(state)==(keys if state['schema_version']==1 else keys|{'legacy_accepted_pages','legacy_accepted_feed'}))
    require(state['seed']==seed and hash_ok(seed,SHA))
    require(isinstance(state['pages'],dict) and isinstance(state['attempts'],dict))
    for u,e in state['pages'].items():require(valid_url(u) and u not in SITE_ONLY);entry(e)
    entry(state['feed'],feed=True)
    if state['schema_version']==1:
        for u,a in state['attempts'].items():require(valid_url(u) and u not in SITE_ONLY);attempt(a)
        if state['feed_attempt'] is not None:attempt(state['feed_attempt']);require(state['feed_attempt']['signature']!='deleted')
    else:
        require(isinstance(state['legacy_accepted_pages'],dict))
        for u,e in state['legacy_accepted_pages'].items():
            require(valid_url(u) and u not in SITE_ONLY);entry(e);require(e['status'] in ('accepted','deleted'))
        if state['legacy_accepted_feed'] is not None:entry(state['legacy_accepted_feed'],feed=True);require(state['legacy_accepted_feed']['status']=='accepted')
        for u,entries in state['attempts'].items():
            require(valid_url(u) and u not in SITE_ONLY and isinstance(entries,dict) and bool(entries))
            for sig,l in entries.items():ledger(l,sig)
        require(isinstance(state['feed_attempt'],dict))
        for sig,l in state['feed_attempt'].items():ledger(l,sig,feed=True)


def upgrade_state(state,seed):
    """Schema 1 stays readable; copy exact old records, not new receipts.

    Merely reading an old held checkpoint never writes/migrates its live ref.
    A new normal CAS claim or separately approved recovery may persist v2.
    """
    validate_state(state,seed)
    if state['schema_version']==2:return state
    def old_entry(a):
        return {'events':[{'record':a.copy(),'scope':'channel' if a['status']=='blocked' else None,'kind':'legacy'}], 'released_at':None,'retry_used':False}
    upgraded={**state,'schema_version':2,
              'attempts':{u:{a['signature']:old_entry(a)} for u,a in state['attempts'].items()},
              'feed_attempt':{state['feed_attempt']['signature']:old_entry(state['feed_attempt'])} if state['feed_attempt'] is not None else {},
              'legacy_accepted_pages':{u:e.copy() for u,e in state['pages'].items() if e['status'] in ('accepted','deleted')},
              'legacy_accepted_feed':state['feed'].copy() if state['feed']['status']=='accepted' else None}
    validate_state(upgraded,seed)
    return upgraded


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
    state={'schema_version':2,'seed':seed,'pages':pages,'attempts':{},'feed':feed,'feed_attempt':{},'legacy_accepted_pages':{},'legacy_accepted_feed':None}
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
            raw=(json.dumps(state,sort_keys=True,separators=(',',':'))+'\n').encode()
            if len(raw)>4*1024*1024:raise CheckpointError('checkpoint file invalid')
            blob=self.repo.run('hash-object','-w','--stdin',input=raw).stdout.decode().strip()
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


def latest(ledger):return ledger['events'][-1]


def new_claim(entries,signature,artifact,gate,live_http,now,manual=False):
    ledger=entries.setdefault(signature,{'events':[],'released_at':None,'retry_used':False})
    if manual:ledger['retry_used']=True
    event={'record':claim(signature,artifact,gate.deployed_sha,gate.main_sha,live_http,now),
           'scope':None,'kind':'manual_retry' if manual else 'automatic'}
    ledger['events'].append(event)
    return event


def settle_event(event,outcome,channel,now,targets):
    a=settle(event['record'],outcome,channel,now)
    if a['status']=='blocked':
        # 403/422 and other aggregate HTTP errors do not identify an invalid
        # URL. The current adapters deliberately return no per-target proof.
        # A typed exact single-target 422 is supported only at this boundary.
        target=channel=='indexnow' and outcome.status==422 and len(targets)==1 and outcome.target_rejection==targets[0]
        event['scope']='target' if target else 'channel'
    return a


def channel_cooldown(ledgers,now):
    rate=None
    for ledger in ledgers:
        event=latest(ledger);a=event['record']
        # Even an approved abandonment cannot evade provider Retry-After.
        if a['status']=='retry' and time_value(a['retry_at'])>now and (rate is None or time_value(a['retry_at'])>time_value(rate['record']['retry_at'])):rate=event
    return rate


def channel_hold(ledgers,now):
    for ledger in ledgers:
        if ledger['released_at'] is not None:continue
        event=latest(ledger)
        if event['record']['status']=='accepted':continue
        # A failed/unknown manual retry is not proof that a prior aggregate
        # refusal was resolved. Carry that evidence until a successful receipt
        # or an explicit abandonment of this exact ledger.
        for previous in reversed(ledger['events']):
            if previous['record']['status']=='blocked' and previous['scope']=='channel':return 'http_rejected',previous
    rate=channel_cooldown(ledgers,now)
    return ('rate_limited',rate) if rate else (None,None)


def prior_accepted_signature(entry,signature):
    return entry is not None and (entry['semantic'] or 'deleted')==signature


def target_hold(ledger,now):
    if ledger is None:return None
    if ledger['released_at'] is not None:return 'abandoned'
    a=latest(ledger)['record']
    if a['status']=='accepted':return 'accepted_previous_signature'
    if a['status'] in ('inflight','unknown'):return 'unknown_previous_post'
    if a['status']=='blocked':return 'http_rejected'
    if a['status']=='retry' and time_value(a['retry_at'])>now:return 'rate_limited'
    if ledger['retry_used']:return 'manual_retry_consumed'
    return None


def hold_evidence(reason,event):
    a=event['record']
    return {'reason':reason,'http_status':a['http_status'],'observed_at':a['observed_at'],'retry_at':a['retry_at'],'scope':event['scope'],'signature':a['signature']}


def all_index_ledgers(state):
    return [l for entries in state['attempts'].values() for l in entries.values()]


def result_exit_code(result):
    return 1 if result.get('attention_required',True) or result['status'] not in ('up_to_date','accepted','pending_live','held_previous','abandoned_previous','released') else 0


AGE_HISTORY_LIMIT=40


def changed_entries(state,current,main_sha):
    changes={}
    for u,e in current.items():
        previous=state['pages'].get(u)
        if previous is None or previous['semantic']!=e['semantic']:changes[u]=e
    for u,e in state['pages'].items():
        if u not in current and e['status']!='deleted':changes[u]={'commit':main_sha,'semantic':None,'artifact':None,'status':'deleted'}
    return changes


def pending_signature_since(repo,state,sha,url,e):
    """Find the uninterrupted current public signature in first-parent history.

    A newer unrelated commit or shared chrome does not restart its age. Bound
    the lookup; absent/incomplete proof means unknown age, never a fresh wait.
    """
    try:
        prev=state['feed'] if url==FEED_URL else state['pages'].get(url)
        base=prev['commit'] if prev else state['seed']
        if not repo.history_complete() or not repo.ancestor(base,sha):return None
        signature=e['semantic'] or 'deleted';check_sitemap=prev is None or signature=='deleted'
        if url==FEED_URL:paths=['feed.xml']
        else:
            path=page_path(url);paths=[path]
            data=repo.blob(sha,path)
            if data is not None:paths.extend(dependencies(repo,sha,url,data))
            if check_sitemap:paths.append('sitemap.xml')
        revisions=repo.path_history(base,sha,sorted(set(paths)),AGE_HISTORY_LIMIT+1)
        earliest=None;boundary=False
        for rev in revisions[:AGE_HISTORY_LIMIT]:
            if url==FEED_URL:
                data=repo.blob(rev,'feed.xml');sig=digest(data) if data is not None else None
            elif check_sitemap and url not in sitemap(repo.blob(rev,'sitemap.xml')):sig='deleted'
            else:
                data=repo.blob(rev,page_path(url));sig=page_fingerprint(repo,rev,url,data) if data is not None else 'deleted'
            if sig!=signature:boundary=True;break
            earliest=rev
        if earliest is None or len(revisions)>AGE_HISTORY_LIMIT and not boundary:return None
        return repo.commit_time(earliest)
    except (AttributeError,OSError,ValueError,TypeError,subprocess.SubprocessError,PendingLive):return None


def pending_age(repo,sha,now,anchors=()):
    try:
        # Only if there is no pending public signature is the exact current
        # commit itself a suitable anchor for a short deployment-only wait.
        dates=[time_value(x) for x in anchors] if anchors else [time_value(repo.commit_time(sha))]
        when=min(dates) if dates and all(x is not None and x<=now for x in dates) else None
    except (AttributeError,OSError,ValueError,TypeError,subprocess.SubprocessError,PendingLive):when=None
    if when is None:return {'pending_since':None,'pending_age_seconds':None,'attention_required':True}
    age=int((now-when).total_seconds())
    return {'pending_since':iso(when),'pending_age_seconds':age,'attention_required':age>=ATTENTION_SECONDS}


def hold_attention(h,now):
    when=time_value(h.get('observed_at'))
    return (h['reason'] in ('blocked','http_rejected','manual_retry_consumed') or when is None or when>now or (now-when).total_seconds()>=ATTENTION_SECONDS)


def annotate_result(result,gate,now,state,changed,feed):
    idx=result['indexnow'];web=result['websub']
    held=list(idx['held'])
    if idx.get('channel_hold'):held.append(idx['channel_hold'])
    if web.get('channel_hold'):held.append(web['channel_hold'])
    if web['status'] in ('unknown','unknown_previous_post','blocked','http_rejected','retry','rate_limited','manual_retry_consumed'):
        held.append({**web,'reason':web['status']})
    pending=bool(idx['pending'] or web['status']=='pending_live')
    abandoned=bool(idx['abandoned'] or web['status']=='abandoned')
    # A refusal requires attention now. For uncertain delivery or expected
    # cooldown use two existing hourly opportunities, not a fresh sliding age.
    result['attention_required']=result['new_delivery_failure'] or any(hold_attention(h,now) for h in held)
    if pending:
        waits=list(idx['pending'])+([web] if web['status']=='pending_live' else [])
        result['expected_wait']=all(p.get('expected_wait') is True for p in waits)
        anchors=[pending_signature_since(gate.repo,state,gate.main_sha,p['url'],changed[p['url']]) if i<MAX_BATCH else None for i,p in enumerate(idx['pending'])]
        if web['status']=='pending_live':anchors.append(pending_signature_since(gate.repo,state,gate.main_sha,FEED_URL,feed))
        info=pending_age(gate.repo,gate.main_sha,now,anchors)
        result.update({k:v for k,v in info.items() if k!='attention_required'})
        result['attention_required']|=info['attention_required'] or not result['expected_wait']
    result['delivery_complete']=not (held or pending or abandoned)
    if held:result['status']='delivery_pending' if result['new_delivery_failure'] else 'held_previous'
    elif pending:result['status']='pending_live'
    elif abandoned:result['status']='abandoned_previous'
    elif idx['accepted'] or web['status']=='accepted':result['status']='accepted'
    return result


def verify_index_target(gate,state,url,e):
    if e['status']=='deleted':
        prev=state['pages'][url]
        proof=gate.verify_removed(url,prev['commit'],prev['artifact'])
    else:
        proof=gate.verify_page(url)
        if proof['sha256']!=e['artifact']:raise PendingLive('unexpected snapshot hash')
    return proof['http_status']


def verify_index_key(gate):
    try:
        actual_key=gate.verify_artifact(INDEXNOW_KEY+'.txt')
        if actual_key.decode('ascii').strip()!=INDEXNOW_KEY:raise PendingLive('IndexNow key artifact mismatch')
    except (UnicodeError,AttributeError) as exc:raise PendingLive('IndexNow key artifact mismatch') from exc


def verify_feed(gate,feed):
    actual=gate.verify_artifact('feed.xml')
    if digest(actual)!=feed['artifact']:raise PendingLive('feed mismatch')
    return 200


def deliver(gate,store,version,state,targets,sender,channel,clock,manual=False):
    """Claim exact signatures, commit CAS, ensure current, confirm CAS, POST once.

    targets is [(url, current entry, live_http)]. A manual retry consumes its
    one-shot allowance in the same durable CAS as the inflight claim; no
    second invocation or lost response can restore it.
    """
    events={};gate.ensure_current()
    for url,e,http in targets:
        entries=state['attempts'].setdefault(url,{}) if channel=='indexnow' else state['feed_attempt']
        events[url]=new_claim(entries,e['semantic'] or 'deleted',e['artifact'],gate,http,clock(),manual)
    version=store.save(version,state)
    try:gate.ensure_current()
    except PendingLive:
        for event in events.values():event['record']['status']='pending'
        store.save(version,state)
        raise
    store.confirm(version)
    try:outcome=sender([u for u,_,_ in targets]) if channel=='indexnow' else sender()
    except (OSError,urllib.error.URLError,TimeoutError):outcome=Outcome(None)
    for url,e,_ in targets:
        record=settle_event(events[url],outcome,channel,clock(),[u for u,_,_ in targets])
        if record['status']=='accepted':
            accepted={**e,'status':'deleted' if e['status']=='deleted' else 'accepted'}
            if channel=='indexnow':state['pages'][url]=accepted
            else:state['feed']=accepted
    version=store.save(version,state)
    return version,events,outcome


def recovery_once(request,gate,store,version,state,changed,feed,send_index,send_feed,clock):
    validate_recovery(request)
    if request.checkpoint!=version:raise CheckpointError('recovery checkpoint has changed')
    if request.action in BATCH_ACTIONS:return recovery_batch(request,gate,store,version,state,changed,send_index,clock)
    entries=state['attempts'].get(request.url,{}) if request.channel=='indexnow' else state['feed_attempt']
    ledger=entries.get(request.signature)
    if (not ledger or ledger['released_at'] is not None or (latest(ledger)['record']['status'] not in ('inflight','unknown','blocked','retry') and not (request.action=='release' and ledger['retry_used'] and latest(ledger)['record']['status']=='pending'))):
        raise CheckpointError('recovery target is not an unresolved exact attempt')
    now=clock();a=latest(ledger)['record']
    result={'status':'released','action':request.action,'channel':request.channel,'url':request.url,'signature':request.signature,
            'main_sha':gate.main_sha,'deployment_sha':gate.deployed_sha,'previous_http_status':a['http_status'],'post_count':0,'scope':'one_recovery_target','delivery_complete':False,'attention_required':False}
    if request.action=='release':
        gate.ensure_current();ledger['released_at']=iso(now);store.save(version,state)
        remaining=[]
        for channel,ledgers in (('indexnow',all_index_ledgers(state)),('websub',list(state['feed_attempt'].values()))):
            reason,event=channel_hold(ledgers,now)
            if reason:remaining.append({'channel':channel,**hold_evidence(reason,event)})
        result['remaining_channel_holds']=remaining
        result['attention_required']=any(x['reason']=='http_rejected' for x in remaining)
        return result  # Release alone is administrative: no other pending work.
    if ledger['retry_used']:raise CheckpointError('one-shot retry already consumed')
    active_ledgers=all_index_ledgers(state) if request.channel=='indexnow' else list(state['feed_attempt'].values())
    if channel_cooldown(active_ledgers,now):raise CheckpointError('provider cooldown remains active')
    # An explicit one-shot retry cannot re-submit an older/accepted version.
    e=changed.get(request.url) if request.channel=='indexnow' else (feed if feed['semantic']!=state['feed']['semantic'] else None)
    legacy=state['legacy_accepted_pages'].get(request.url) if request.channel=='indexnow' else state['legacy_accepted_feed']
    if e is None or (e['semantic'] or 'deleted')!=request.signature or prior_accepted_signature(legacy,request.signature):raise CheckpointError('recovery target is not the current unaccepted signature')
    if request.channel=='indexnow':http=verify_index_target(gate,state,request.url,e);verify_index_key(gate)
    else:http=verify_feed(gate,e)
    _,events,outcome=deliver(gate,store,version,state,[(request.url,e,http)],send_index if request.channel=='indexnow' else send_feed,request.channel,clock,manual=True)
    accepted=events[request.url]['record']['status']=='accepted'
    result.update(status='accepted' if accepted else 'delivery_pending',post_count=1,http_status=outcome.status,
                  delivery_complete=accepted,attention_required=not accepted,retry_used=True)
    if outcome.error_code:result['provider_error']=outcome.error_code
    return result


def refused_post(state,url,signature):
    """Unreleased channel refusals created by the same POST as this ledger."""
    def refusal(ledger):
        if ledger is None or ledger['released_at'] is not None:return None
        event=latest(ledger)
        return event['record'] if event['record']['status']=='blocked' and event['scope']=='channel' else None
    anchor=refusal(state['attempts'].get(url,{}).get(signature))
    if anchor is None:raise CheckpointError('recovery target is not an unresolved channel refusal')
    batch=[]
    for u,entries in sorted(state['attempts'].items()):
        for sig,ledger in sorted(entries.items()):
            a=refusal(ledger)
            if (a is not None and all(a[k]==anchor[k] for k in ('main_sha','deployment_sha','http_status'))
                    and abs(time_value(a['observed_at'])-time_value(anchor['observed_at']))<=SAME_POST):
                batch.append((u,sig,ledger))
    return anchor,batch


def recovery_batch(request,gate,store,version,state,changed,send_index,clock):
    """Owner-approved recovery of one refused request as a whole.

    release_batch abandons those exact signatures without sending. retry_batch
    sends the still-current ones once, in one POST, and abandons only versions
    that newer content has already replaced.
    """
    anchor,batch=refused_post(state,request.url,request.signature)
    now=clock()
    result={'status':'released','action':request.action,'channel':'indexnow','url':request.url,'signature':request.signature,
            'main_sha':gate.main_sha,'deployment_sha':gate.deployed_sha,'previous_http_status':anchor['http_status'],'post_count':0,
            'scope':'one_refused_request','refused':len(batch),'retried':0,'abandoned':0,'delivery_complete':False,'attention_required':False}
    if request.action=='release_batch':
        gate.ensure_current()
        for _,_,ledger in batch:ledger['released_at']=iso(now)
        version=store.save(version,state);result['abandoned']=len(batch)
    else:
        if channel_cooldown(all_index_ledgers(state),now):raise CheckpointError('provider cooldown remains active')
        targets=[];superseded=[]
        for url,signature,ledger in batch:
            e=changed.get(url)
            if (e is None or (e['semantic'] or 'deleted')!=signature
                    or prior_accepted_signature(state['legacy_accepted_pages'].get(url),signature)):
                superseded.append(ledger);continue
            if ledger['retry_used']:raise CheckpointError('one-shot retry already consumed')
            targets.append((url,e,verify_index_target(gate,state,url,e)))
        if not targets:raise CheckpointError('no current refused version to retry')
        if len(targets)>MAX_BATCH:raise CheckpointError('refused request exceeds one batch')
        verify_index_key(gate)
        for ledger in superseded:ledger['released_at']=iso(now)
        version,events,outcome=deliver(gate,store,version,state,targets,send_index,'indexnow',clock,manual=True)
        accepted=all(event['record']['status']=='accepted' for event in events.values())
        result.update(status='accepted' if accepted else 'delivery_pending',post_count=1,http_status=outcome.status,
                      retried=len(targets),abandoned=len(superseded),retry_used=True,attention_required=not accepted)
        if outcome.error_code:result['provider_error']=outcome.error_code
    reason,event=channel_hold(all_index_ledgers(state),clock())
    result['remaining_channel_holds']=[{'channel':'indexnow',**hold_evidence(reason,event)}] if reason else []
    result['attention_required']|=reason=='http_rejected'
    return result


def process(gate,store,*,seed=SEED_COMMIT,now=None,send_index=None,send_feed=None,recovery=None):
    """Compute latest-vs-last-accepted, then preclaim each distinct signature."""
    clock=(lambda: now) if now is not None else (lambda:dt.datetime.now(dt.timezone.utc))
    now=clock();send_index=send_index or indexnow_post;send_feed=send_feed or websub_post
    gate.ensure_current();gate.verify_artifact('sitemap.xml')
    if not gate.repo.ancestor(seed,gate.main_sha):raise CheckpointError('untrusted seed ancestry')
    current,feed=snapshot(gate.repo,gate.main_sha)
    version,state=store.load()
    if state is None:
        if recovery is not None or version is not None:raise CheckpointError('missing existing checkpoint')
        state=seed_state(gate.repo,seed)
        if ({u:e['semantic'] for u,e in current.items()} != {u:e['semantic'] for u,e in state['pages'].items()}
                or feed['semantic']!=state['feed']['semantic']):
            raise CheckpointError('absent checkpoint with changed published content')
        version=store.save(version,state)
    state=upgrade_state(state,seed)
    changed=changed_entries(state,current,gate.main_sha)
    if recovery is not None:return recovery_once(recovery,gate,store,version,state,changed,feed,send_index,send_feed,clock)
    result={'status':'up_to_date','main_sha':gate.main_sha,'deployment_sha':gate.deployed_sha,
            'indexnow':{'accepted':[],'accepted_previous':[],'abandoned':[],'pending':[],'held':[],'http_status':None},
            'websub':{'status':'unchanged','http_status':None},'new_delivery_failure':False}
    idx=result['indexnow']
    if hasattr(gate,'deployment_id'):result['deployment_id']=gate.deployment_id;result['run_id']=gate.run_id
    channel,channel_event=channel_hold(all_index_ledgers(state),now)
    ready=[];deadline=time.monotonic()+90
    for u,e in sorted(changed.items()):
        signature=e['semantic'] or 'deleted';ledger=state['attempts'].get(u,{}).get(signature)
        target=target_hold(ledger,now)
        if prior_accepted_signature(state['legacy_accepted_pages'].get(u),signature):target='accepted_previous_signature'
        if target=='accepted_previous_signature':idx['accepted_previous'].append(u);continue
        if target=='abandoned':idx['abandoned'].append({'url':u,'signature':signature,'released_at':ledger['released_at']});continue
        hold=channel or target
        if hold:
            evidence=channel_event or latest(ledger)
            idx['held'].append({'url':u,**hold_evidence(hold,evidence)});continue
        if len(ready)>=MAX_BATCH or time.monotonic()>deadline:
            idx['pending'].append({'url':u,'reason':'next_bounded_batch','expected_wait':True});continue
        try:ready.append((u,e,verify_index_target(gate,state,u,e)))
        except PendingLive as exc:idx['pending'].append({'url':u,'reason':'pending_live','expected_wait':exc.expected_wait})
    if ready:
        try:verify_index_key(gate)
        except PendingLive as exc:idx['pending'].extend({'url':u,'reason':'indexnow_key_pending_live','expected_wait':exc.expected_wait} for u,_,_ in ready);ready=[]
    if ready:
        version,events,outcome=deliver(gate,store,version,state,ready,send_index,'indexnow',clock)
        idx['http_status']=outcome.status
        if outcome.error_code:idx['provider_error']=outcome.error_code
        if outcome_status(outcome,'indexnow')!='accepted':result['new_delivery_failure']=True
        for u,event in events.items():
            a=event['record']
            if a['status']=='accepted':idx['accepted'].append(u)
            else:idx['held'].append({'url':u,**hold_evidence(a['status'],event)})
    if feed['semantic']!=state['feed']['semantic']:
        ledger=state['feed_attempt'].get(feed['semantic']);target=target_hold(ledger,now)
        if prior_accepted_signature(state['legacy_accepted_feed'],feed['semantic']):target='accepted_previous_signature'
        if target=='accepted_previous_signature':result['websub']['status']='accepted_previous_signature'
        elif target=='abandoned':result['websub']={'status':'abandoned','signature':feed['semantic'],'released_at':ledger['released_at']}
        else:
            channel,channel_event=channel_hold(state['feed_attempt'].values(),now);hold=channel or target
            if hold:
                evidence=hold_evidence(hold,channel_event or latest(ledger));result['websub']={'status':hold,**evidence}
            else:
                try:http=verify_feed(gate,feed);gate.ensure_current()
                except PendingLive as exc:result['websub'].update(status='pending_live',expected_wait=exc.expected_wait)
                else:
                    _,events,outcome=deliver(gate,store,version,state,[(FEED_URL,feed,http)],send_feed,'websub',clock)
                    event=events[FEED_URL];a=event['record']
                    result['websub']={'status':a['status'],**hold_evidence(a['status'],event)}
                    if outcome.error_code:result['websub']['provider_error']=outcome.error_code
                    if a['status']!='accepted':result['new_delivery_failure']=True
    # An unresolved aggregate refusal remains visible even when the source
    # reverts to its accepted/baseline signature and no target is currently due.
    for result_lane,ledgers in ((idx,all_index_ledgers(state)),(result['websub'],list(state['feed_attempt'].values()))):
        reason,event=channel_hold(ledgers,clock())
        if reason:result_lane['channel_hold']=hold_evidence(reason,event)
    return annotate_result(result,gate,clock(),state,changed,feed)


def retry_after(value,now):
    if value is None:return None
    try:return max(0,int(value))
    except ValueError:
        try:return max(0,int((email.utils.parsedate_to_datetime(value)-now).total_seconds()))
        except (ValueError,TypeError,OverflowError):return None


def provider_error(exc):
    """A short machine code from an HTTP error body, never its free text."""
    try:raw=exc.read(4097)
    except Exception:return 'unreadable_body'
    if not raw:return 'empty_body'
    try:
        body=json.loads(raw)
        code=body.get('code') or body.get('errorCode') or (body.get('error') or {}).get('code')
    except (ValueError,TypeError,AttributeError,RecursionError):code=None
    return code if isinstance(code,str) and re.fullmatch(r'[A-Za-z][A-Za-z0-9_.-]{0,63}',code) else 'unrecognized_body'


def post(url,content_type,data):
    req=urllib.request.Request(url,data=data,headers={'Content-Type':content_type,'User-Agent':'NaoJun-Discovery/2.0'},method='POST')
    try:
        with urllib.request.build_opener(NoRedirect()).open(req,timeout=30) as response:
            return Outcome(int(response.status))
    except urllib.error.HTTPError as exc:
        return Outcome(int(exc.code),retry_after(exc.headers.get('Retry-After') if exc.headers else None,dt.datetime.now(dt.timezone.utc)),
                       error_code=provider_error(exc))
    except (OSError,urllib.error.URLError,TimeoutError):return Outcome(None)


# One participating endpoint, chosen by the owner after api.indexnow.org refused
# the site (403 UserForbiddedToAccessSite). Never a fallback between endpoints.
INDEXNOW_ENDPOINT='https://yandex.com/indexnow'


def indexnow_post(urls):
    if not urls or len(urls)>MAX_BATCH or len(set(urls))!=len(urls) or not all(valid_url(x) and x not in SITE_ONLY for x in urls):
        raise CheckpointError('invalid differential submission')
    payload={'host':'naojun.jp','key':INDEXNOW_KEY,'keyLocation':f'{SITE}/{INDEXNOW_KEY}.txt','urlList':urls}
    return post(INDEXNOW_ENDPOINT,'application/json; charset=utf-8',json.dumps(payload).encode('utf-8'))


def websub_post():
    return post('https://pubsubhubbub.appspot.com/','application/x-www-form-urlencoded',urllib.parse.urlencode({'hub.mode':'publish','hub.url':SITE+'/feed.xml'}).encode())


def write_receipt(result):
    receipt=Path(os.environ.get('NAOJUN_DISCOVERY_RECEIPT','/tmp/naojun-discovery-result.json'))
    receipt.parent.mkdir(parents=True,exist_ok=True)
    temporary=receipt.with_name(receipt.name+'.tmp')
    temporary.write_text(json.dumps(result,ensure_ascii=False,sort_keys=True)+'\n',encoding='utf-8')
    temporary.replace(receipt)
    print(json.dumps(result,ensure_ascii=False))


def pending_result(repo,environ,now,reason,*,expected_wait=False,store=None,seed=SEED_COMMIT):
    result={'status':'pending_live','reason':reason,'delivery_complete':False,'new_delivery_failure':False,
            'attention_required':True,'pending_since':None,'pending_age_seconds':None,'expected_wait':bool(expected_wait)}
    try:
        sha=environ.get('GITHUB_SHA','')
        if (environ.get('GITHUB_ACTIONS')=='true' and environ.get('GITHUB_REPOSITORY')=='studio-naojun/website'
                and environ.get('GITHUB_REF')=='refs/heads/main' and environ.get('GITHUB_EVENT_NAME') in ('push','schedule','workflow_dispatch')
                and hash_ok(sha,SHA) and repo.head()==sha and repo.main()==sha and repo.clean()):
            result['main_sha']=sha
            # The live gate has not authorized sending. Read-only checkpoint and
            # exact source history may still prove pending age and older holds;
            # never create/migrate/write a ref from this path.
            _,state=(store or GitCheckpoint(repo)).load()
            if state is None:return result
            state=upgrade_state(state,seed)
            current,feed=snapshot(repo,sha);changed=changed_entries(state,current,sha)
            anchors=[];target_holds=[]
            def consider(channel,url,e,ledger,legacy):
                signature=e['semantic'] or 'deleted';hold=target_hold(ledger,now)
                if hold in ('abandoned','accepted_previous_signature') or prior_accepted_signature(legacy,signature):return
                if hold:
                    target_holds.append({'channel':channel,'url':url,**hold_evidence(hold,latest(ledger))})
                # Bound history work. More than MAX_BATCH unaccepted signatures
                # means some ages are unknown, not an all-clear.
                anchors.append(pending_signature_since(repo,state,sha,url,e) if len(anchors)<MAX_BATCH else None)
            for url,e in changed.items():consider('indexnow',url,e,state['attempts'].get(url,{}).get(e['semantic'] or 'deleted'),state['legacy_accepted_pages'].get(url))
            if feed['semantic']!=state['feed']['semantic']:consider('websub',FEED_URL,feed,state['feed_attempt'].get(feed['semantic']),state['legacy_accepted_feed'])
            result.update(pending_age(repo,sha,now,anchors));result['attention_required']|=not expected_wait
            holds=[]
            for channel,ledgers in (('indexnow',all_index_ledgers(state)),('websub',list(state['feed_attempt'].values()))):
                reason,event=channel_hold(ledgers,now)
                if reason:holds.append({'channel':channel,**hold_evidence(reason,event)})
            result['previous_channel_holds']=holds;result['previous_target_holds']=target_holds
            result['attention_required']|=any(hold_attention(h,now) for h in holds+target_holds)
    except (OSError,ValueError,TypeError,subprocess.SubprocessError,PendingLive,AttributeError,CheckpointError):
        result.update(attention_required=True,pending_since=None,pending_age_seconds=None)
    return result


def main():
    repo=GitRepo();now=dt.datetime.now(dt.timezone.utc)
    try:
        recovery=recovery_request(os.environ)
        gate=Gate.open(repo=repo)
        result=process(gate,GitCheckpoint(gate.repo),recovery=recovery)
    except PendingLive as exc:
        result=pending_result(repo,os.environ,now,str(exc),expected_wait=exc.expected_wait)
        if os.environ.get('NAOJUN_DISCOVERY_RECOVERY'):
            result['attention_required']=True  # requested recovery not performed
    except CheckpointError as exc:
        result={'status':'checkpoint_pending','reason':str(exc),'delivery_complete':False,'attention_required':True}
    except Exception as exc:
        result={'status':'delivery_pending','error_type':type(exc).__name__,'delivery_complete':False,'attention_required':True}
    result['observed_at']=iso(dt.datetime.now(dt.timezone.utc))
    write_receipt(result)
    return result_exit_code(result)


if __name__=='__main__':raise SystemExit(main())
