#!/usr/bin/env python3
"""Offline distribution-plan shape checks; never grants approval or makes a request."""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import pathlib
import re
import sys
import urllib.parse

KINDS = {'new', 'material', 'correction', 'minor', 'technical', 'hiatus', 'private'}
TOPICS = {'ai-dev', 'admissions', 'investment', 'certification', 'environment', 'works', 'other'}
SKIP = {'correction', 'minor', 'technical', 'hiatus', 'private'}
NO_PUBLIC = {'hiatus', 'private'}
X_ACCOUNT = {'ai-dev':'@naojun_security', 'certification':'@naojun_security',
             'admissions':'@naojun_juken', 'investment':'@naojun_markets'}
ACCOUNTS = {'bluesky':'@naojun.jp', 'note':'@naojunjp', 'zenn':'@naojunjp', 'youtube':'@naojunjp'}
FORMATS = {'bluesky':{'post'}, 'x':{'post'}, 'note':{'article'}, 'zenn':{'article'},
           'youtube':{'community', 'description'}}
STATES = {'planned', 'approved', 'pending_live', 'scheduled', 'published', 'failed', 'unknown', 'skipped'}
METRICS = {'site_pv', 'landing', 'utm_landings', 'referrer_landings', 'browser_estimate',
           'gsc_impressions', 'gsc_clicks', 'gsc_ctr', 'bing_impressions', 'bing_clicks',
           'video_views', 'video_watch_minutes', 'video_average_view_seconds', 'video_impressions',
           'video_ctr', 'video_likes', 'video_playlist_adds', 'note_views', 'zenn_views', 'social_likes',
           'social_reposts', 'outbound_clicks'}
TOP = {'schema_version','template','release_id','kind','topic','owner','audience','user_value','canonical_url',
       'web_only','skip_reason','max_extra_cost_yen','live','discovery','channels','measurement'}
LIVE = {'main_sha','pages_head_sha','pages_run_id','pages_status','http_status','canonical_url','expected_sha256',
        'live_sha256','checked_at_jst','additional_targets'}
CHANNEL = {'medium','account','format','state','copy','utm_url','not_before_jst','approval','receipt','reason'}
TOKEN = re.compile(r'^[a-z0-9][a-z0-9_-]{1,63}$')


def load_json(raw: str):
    def unique(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise ValueError('duplicate JSON field: '+key)
            result[key] = value
        return result
    return json.loads(raw, object_pairs_hook=unique, parse_constant=lambda _: (_ for _ in ()).throw(ValueError('non-finite JSON number')))


def text(value):
    return isinstance(value, str) and bool(value.strip()) and len(value) <= 10000 and not any(ord(c)<32 and c not in '\n\t' for c in value)


def is_jst(value):
    if not isinstance(value,str) or not re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?\+09:00',value):
        return None
    try:return dt.datetime.fromisoformat(value)
    except ValueError:return None


def sha(value, n):
    return isinstance(value,str) and re.fullmatch(r'[0-9a-f]{'+str(n)+r'}',value) is not None


def canonical(value):
    if not isinstance(value,str) or not value.startswith('https://naojun.jp/') or any(c.isspace() or ord(c)<32 for c in value):
        return False
    try:
        p = urllib.parse.urlsplit(value)
        decoded = urllib.parse.unquote(p.path)
        return (p.scheme=='https' and p.netloc=='naojun.jp' and not p.query and not p.fragment and
                '?' not in value and '#' not in value and '%' not in p.path and '\\' not in decoded and
                '//' not in decoded and all(x not in ('.','..') for x in decoded.split('/')) and
                re.fullmatch(r'/(?:[A-Za-z0-9._-]+/)*',p.path) is not None)
    except ValueError:return False


def utm_valid(value, target, medium):
    if not isinstance(value,str) or not canonical(target):return False
    try:
        p=urllib.parse.urlsplit(value)
        if urllib.parse.urlunsplit((p.scheme,p.netloc,p.path,'',''))!=target or p.fragment or '%' in p.query or '+' in p.query: return False
        pairs=urllib.parse.parse_qsl(p.query, keep_blank_values=True, strict_parsing=True)
        fields=dict(pairs)
        if len(pairs)!=3 or set(fields)!={'utm_source','utm_medium','utm_campaign'}:return False
        return (fields['utm_source']==medium and bool(re.fullmatch(r'[a-z0-9_-]{1,32}',fields['utm_medium'])) and
                bool(re.fullmatch(r'[a-z0-9_-]{1,64}',fields['utm_campaign'])))
    except ValueError:return False


def standing_identity(plan):
    """Only canonical first-publication feed identities have existing standing distribution."""
    topic=plan['topic']; url=plan['canonical_url']
    if not canonical(url):return False
    patterns={'ai-dev':r'daily/(\d{4}-\d{2}-\d{2})/', 'admissions':r'weekly/(\d{4}-\d{2}-\d{2})/',
              'investment':r'(weekly/\d{4}-\d{2}-\d{2}|monthly/\d{4}-\d{2})/'}
    if topic not in patterns:return False
    prefix='https://naojun.jp/'+topic+'/'
    pattern=re.fullmatch(patterns[topic],url.removeprefix(prefix)) if url.startswith(prefix) else None
    if not pattern:return False
    relative=url.removeprefix(prefix).rstrip('/').replace('/','-')
    date_part=relative.split('-',1)[1]
    try:dt.date.fromisoformat(date_part+'-01' if relative.startswith('monthly-') else date_part)
    except ValueError:return False
    return plan['release_id']==topic+'-'+relative


def payload_digest(plan, channel):
    """Bind approval to the exact destination, caption, target, schedule and release identity."""
    fields={k:channel.get(k) for k in ('medium','account','format','copy','utm_url','not_before_jst')}
    fields.update({k:plan.get(k) for k in ('release_id','kind','topic','canonical_url','web_only','max_extra_cost_yen')})
    return hashlib.sha256(json.dumps(fields,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode('utf-8')).hexdigest()


def public_receipt_ok(url, item):
    if not isinstance(url,str):return False
    try:
        p=urllib.parse.urlsplit(url); account=item.get('account','').removeprefix('@'); medium=item.get('medium')
        if p.scheme!='https' or p.username or p.password or p.fragment or p.port is not None:return False
        if medium=='bluesky':return p.netloc=='bsky.app' and bool(re.fullmatch('/profile/'+re.escape(account)+r'/post/[a-z0-9-]+',p.path)) and not p.query
        if medium=='x':return p.netloc=='x.com' and bool(re.fullmatch('/'+re.escape(account)+r'/status/[0-9]+',p.path,re.I)) and not p.query
        if medium=='note':return p.netloc=='note.com' and bool(re.fullmatch('/'+re.escape(account)+r'/n/[a-z0-9]+',p.path)) and not p.query
        if medium=='zenn':return p.netloc=='zenn.dev' and bool(re.fullmatch('/'+re.escape(account)+r'/articles/[a-z0-9_-]+',p.path)) and not p.query
        if medium=='youtube':
            if p.netloc not in {'youtube.com','www.youtube.com'}:return False
            if item.get('format')=='community':return bool(re.fullmatch(r'/post/[A-Za-z0-9_-]+',p.path)) and not p.query
            return p.path=='/watch' and bool(re.fullmatch(r'v=[A-Za-z0-9_-]{11}',p.query))
    except (ValueError,AttributeError):return False
    return False


def validate(plan, *, allow_template=False):
    errors=[]
    def check(condition,message):
        if not condition:errors.append(message)
    def shape(value,fields,label):
        ok=isinstance(value,dict) and set(value)==set(fields)
        check(ok,label+' fields do not match schema')
        return ok
    if not shape(plan,TOP,'plan'):return errors
    check(type(plan['schema_version']) is int and plan['schema_version']==1,'schema_version must be 1')
    check(type(plan['template']) is bool and plan['template']==allow_template,'template is not an actual release plan; --template only for examples')
    check(isinstance(plan['release_id'],str) and TOKEN.fullmatch(plan['release_id']) is not None,'release_id lower-case stable token required')
    if not allow_template:check(plan['release_id']!='example-plan-only','template release id cannot be used')
    kind,topic=plan['kind'],plan['topic']; target=plan['canonical_url']
    check(isinstance(kind,str) and kind in KINDS,'kind invalid');check(isinstance(topic,str) and topic in TOPICS,'topic invalid')
    if not isinstance(kind,str) or not isinstance(topic,str):return errors
    for key in ('owner','audience','user_value'):check(text(plan[key]),key+' is required')
    check(type(plan['web_only']) is bool,'web_only must be boolean')
    check(plan['skip_reason'] is None or text(plan['skip_reason']),'skip_reason invalid')
    check(type(plan['max_extra_cost_yen']) is int and plan['max_extra_cost_yen']==0,'zero extra cost required by this template')
    if kind in NO_PUBLIC:check(target is None,'canonical_url must be null for private or hiatus')
    else:check(canonical(target),'canonical_url must be an owned HTTPS canonical page without query, fragment or alias')
    live=plan['live']; live_time=None; verified_targets={}
    if live is not None:
        if kind in NO_PUBLIC:errors.append('live. proof is unavailable for private or hiatus')
        if shape(live,LIVE,'live'):
            prior=len(errors)
            check(sha(live['main_sha'],40) and live['pages_head_sha']==live['main_sha'],'live. main SHA must equal Pages head SHA')
            check(type(live['pages_run_id']) is int and live['pages_run_id']>0 and live['pages_status']=='success','live. successful Pages run required')
            check(type(live['http_status']) is int and live['http_status']==200 and canonical(live['canonical_url']) and live['canonical_url']==target,'live. HTTP 200 and exact canonical required')
            check(sha(live['expected_sha256'],64) and live['live_sha256']==live['expected_sha256'],'live. expected and actual artifact bytes must match')
            check(is_jst(live['checked_at_jst']) is not None,'live. real JST readback time required')
            if len(errors)==prior and kind not in NO_PUBLIC:
                live_time=is_jst(live['checked_at_jst']); verified_targets[target]=live_time
            extra=live['additional_targets']
            if not isinstance(extra,list):errors.append('live.additional_targets must be a list')
            else:
                for t in extra:
                    if not shape(t,{'canonical_url','http_status','expected_sha256','live_sha256','checked_at_jst'},'live.additional'):continue
                    when=is_jst(t['checked_at_jst']);u=t['canonical_url']
                    correct=(canonical(u) and u!=target and u not in verified_targets and type(t['http_status']) is int and t['http_status']==200 and sha(t['expected_sha256'],64) and t['live_sha256']==t['expected_sha256'] and when is not None and live_time is not None and when>=live_time)
                    check(correct,'live.additional target needs unique canonical and exact artifact/time after Pages proof')
                    if correct:verified_targets[u]=when
    # Discovery is independent of promotional publication. Accepted is not indexed.
    d=plan['discovery']
    if shape(d,{'mode','changed_urls','reason','indexnow_receipt','gsc','google_request'},'discovery'):
        valid_urls=isinstance(d['changed_urls'],list) and all(canonical(u) for u in d['changed_urls'])
        check(valid_urls and len(set(d['changed_urls']))==len(d['changed_urls']),'discovery.changed URLs must be unique canonical pages')
        check(d['mode'] in ('changed_urls','skip'),'discovery mode invalid')
        if d['mode']=='changed_urls':
            check(kind not in NO_PUBLIC and kind not in {'minor','technical'},'discovery changed URLs require public substantial update')
            check(valid_urls and bool(d['changed_urls']) and target in d['changed_urls'],'discovery changed URLs must include changed canonical page')
        else:
            check(d['changed_urls']==[] and text(d['reason']),'discovery skip requires explicit reason/no URLs')
            check(d['indexnow_receipt'] is None and d['google_request'] is None,'discovery skip cannot contain submission receipts')
        if d['reason'] is not None:check(text(d['reason']),'discovery reason invalid')
        if d['indexnow_receipt'] is not None:
            check(live_time is not None,'IndexNow requires verified LIVE')
            r=d['indexnow_receipt']
            if shape(r,{'http_status','checked_at_jst','urls'},'indexnow receipt'):
                check(type(r['http_status']) is int and r['http_status'] in (200,202),'IndexNow receipt must have HTTP 200/202 (accepted, not indexed)')
                check(valid_urls and r['urls']==d['changed_urls'],'IndexNow receipt must match exact changed URLs')
                when=is_jst(r['checked_at_jst']);check(when is not None and live_time is not None and when>=live_time,'IndexNow readback time must follow LIVE')
                check(valid_urls and when is not None and all(u in verified_targets and verified_targets[u]<=when for u in d['changed_urls']),'all notified URLs need exact LIVE proof before submission')
        g=d['gsc']
        if shape(g,{'verdict','checked_at_jst'},'gsc'):
            check(g['verdict'] in ('unknown','not_applicable','unrecognized','discovered_not_indexed','crawled_not_indexed','indexed'),'gsc.verdict invalid; IndexNow acceptance is not index status')
            if g['verdict'] not in ('unknown','not_applicable') or g['checked_at_jst'] is not None:
                check(is_jst(g['checked_at_jst']) is not None,'gsc.checked_at_jst required for a concrete verdict')
            if kind in NO_PUBLIC:check(g['verdict'] in ('unknown','not_applicable'),'gsc verdict cannot disclose private or hiatus URLs')
        if d['google_request'] is not None:
            check(live_time is not None,'Google request requires verified LIVE')
            r=d['google_request']
            if shape(r,{'method','requested_at_jst','approval_reference','urls'},'google_request'):
                check(r['method']=='search_console_ui','Google owner UI request only; ordinary pages cannot use Indexing API')
                when=is_jst(r['requested_at_jst']);check(when is not None and live_time is not None and when>=live_time and text(r['approval_reference']),'Google request needs existing owner approval and actual post-LIVE time')
                requested=r['urls']; good=isinstance(requested,list) and bool(requested) and all(canonical(u) for u in requested)
                check(good and len(set(requested))==len(requested) and valid_urls and set(requested)<=set(d['changed_urls']) and when is not None and all(u in verified_targets and verified_targets[u]<=when for u in requested),'Google requested URLs need unique changed canonical LIVE proofs')
    channels=plan['channels']
    if not isinstance(channels,list):errors.append('channels must be a list');channels=[]
    active=[c for c in channels if isinstance(c,dict) and c.get('state')!='skipped']
    must_skip=kind in SKIP or plan['web_only'] is True
    if must_skip:check(not active,'this release must skip external promotion')
    if must_skip or not active:check(text(plan['skip_reason']),'explicit skip reason required without an active promotion plan')
    seen=set()
    for item in channels:
        if not shape(item,CHANNEL,'channel'):continue
        medium,state=item['medium'],item['state']
        if not isinstance(medium,str) or medium not in FORMATS:errors.append('channel.medium invalid');continue
        check(medium not in seen,'duplicate medium; one campaign per release/channel');seen.add(medium)
        if not isinstance(state,str) or state not in STATES:errors.append('channel.state invalid');continue
        if state=='skipped':
            check(text(item['reason']) and item['approval'] is None and item['receipt'] is None,'skipped channel requires reason, no approval or receipt')
            continue
        expected=X_ACCOUNT.get(topic) if medium=='x' else ACCOUNTS[medium]
        check(expected is not None and item['account']==expected,'topic/account mismatch')
        check(isinstance(item['format'],str) and item['format'] in FORMATS[medium],'channel.format invalid')
        check(text(item['copy']),'channel.copy must be useful, nonempty approved copy or draft')
        check(utm_valid(item['utm_url'],target,medium),'utm_url must match canonical, channel source and exactly 3 valid campaign keys')
        planned=is_jst(item['not_before_jst'])
        check(item['not_before_jst'] is None or planned is not None,'channel.not_before_jst malformed')
        if item['reason'] is not None:check(text(item['reason']),'channel.reason invalid')
        if state in ('failed','unknown'):
            check(text(item['reason']),'failed/unknown state requires reason; reconcile without blind retry')
            check(live_time is not None,'attempted failed/unknown delivery requires verified LIVE')
        approval_time=None
        if state=='planned':check(item['approval'] is None and item['receipt'] is None,'planned channel may not claim approval or receipt')
        else:
            a=item['approval']
            if shape(a,{'authority','reference','approved_at_jst','payload_sha256'},'approval'):
                check(text(a['reference']),'private approval reference required; not authority by itself')
                if a['authority']=='jun':
                    approval_time=is_jst(a['approved_at_jst']);check(approval_time is not None,'approval timestamp required')
                elif a['authority']=='standing_series':
                    check(medium=='bluesky' and kind=='new' and not plan['web_only'] and standing_identity(plan),'standing policy applies only to new existing series Bluesky issue identity')
                    check(a['approved_at_jst'] is None or is_jst(a['approved_at_jst']) is not None,'standing policy timestamp malformed')
                else:errors.append('approval authority invalid')
                check(a['payload_sha256']==payload_digest(plan,item),'approval digest must match exact immutable target/text/time/authority scope')
        if state in ('scheduled','published'):
            check(live_time is not None,'scheduled/published channel requires verified LIVE')
            r=item['receipt']
            if shape(r,{'id','readback_at_jst','scheduled_for_jst','public_url','published_at_jst'},'receipt'):
                seen_at=is_jst(r['readback_at_jst']);check(text(r['id']) and seen_at is not None and live_time is not None and seen_at>=live_time,'actual receipt ID/time after LIVE required')
                check(approval_time is None or (seen_at is not None and seen_at>=approval_time),'receipt cannot precede approval time')
                scheduled=is_jst(r['scheduled_for_jst']);published=is_jst(r['published_at_jst'])
                if state=='scheduled':
                    check(planned is not None and scheduled==planned and r['public_url'] is None and r['published_at_jst'] is None,'scheduled receipt must match approved date; not a public receipt')
                    check(scheduled is not None and live_time is not None and scheduled>=live_time,'scheduled time must follow LIVE')
                    check(approval_time is None or (scheduled is not None and scheduled>=approval_time),'schedule cannot precede approval time')
                else:
                    check(public_receipt_ok(r['public_url'],item) and published is not None and live_time is not None and published>=live_time and seen_at is not None and seen_at>=published,'public receipt needs matching official permalink and actual published/readback time')
                    check(planned is None or (scheduled==planned and published is not None and published>=planned),'published receipt may not precede approved schedule')
                    check(approval_time is None or (published is not None and published>=approval_time),'publication cannot precede approval time')
        elif item['receipt'] is not None:
            # An uncertain external response belongs in the private receipt ledger, not a claimed publication.
            check(False,'unverified receipt cannot claim delivery; preserve uncertain evidence separately')
    m=plan['measurement']
    if shape(m,{'coverage','reason','baseline_at_jst','checks'},'measurement'):
        check(m['coverage'] in ('tracked','excluded','unknown'),'measurement coverage invalid')
        if m['coverage']!='tracked':check(text(m['reason']),'measurement exclusion/unknown requires reason')
        if kind in NO_PUBLIC:check(m['coverage']=='excluded','private/hiatus measurement must be excluded')
        base=is_jst(m['baseline_at_jst']);check(m['baseline_at_jst'] is None or base is not None,'measurement baseline time malformed')
        if not isinstance(m['checks'],list):errors.append('measurement checks must be a list')
        else:
            check([c.get('days') for c in m['checks'] if isinstance(c,dict)]==[7,28],'measurement requires 7 and 28-day review')
            for c in m['checks']:
                if not shape(c,{'days','status','observed_at_jst','metrics','reason'},'measurement check'):continue
                check(type(c['days']) is int and c['days'] in (7,28),'measurement days malformed')
                check(c['status'] in ('planned','unknown','observed','excluded'),'measurement status invalid')
                vals=c['metrics'];valid=isinstance(vals,dict) and bool(vals) and set(vals)<=METRICS
                check(valid,'measurement metrics invalid')
                if not valid:continue
                numeric=lambda x:type(x) in (int,float) and x>=0 and x!=float('inf')
                check(all(x is None or numeric(x) for x in vals.values()),'measurement values must be nonnegative or null')
                if c['status']!='observed':
                    check(all(x is None for x in vals.values()),'unknown/planned/excluded measurement is null, not zero or observed values')
                    if c['status'] in ('unknown','excluded'):check(text(c['reason']),'unknown/excluded measurement requires reason')
                    check(c['observed_at_jst'] is None or is_jst(c['observed_at_jst']) is not None,'measurement timestamp malformed')
                else:
                    when=is_jst(c['observed_at_jst']);check(base is not None and when is not None,'observed measurement requires actual baseline and timestamp')
                    if base is not None and when is not None and type(c['days']) is int:check(when>=base+dt.timedelta(days=c['days']),'observed measurement cannot precede due window')
                    check(any(numeric(x) for x in vals.values()),'observed measurement needs actual value')
                    if any(x is None for x in vals.values()):check(text(c['reason']),'partial unknown measurement requires reason')
                if m['coverage']=='excluded':check(c['status']=='excluded','excluded coverage cannot claim metrics')
    if plan['template']:
        check(plan['release_id']=='example-plan-only' and live is None and all(isinstance(c,dict) and c.get('state')=='planned' and c.get('approval') is None and c.get('receipt') is None for c in channels),'template must remain synthetic and unapproved')
    return errors


def main(argv=None):
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('file',type=pathlib.Path)
    parser.add_argument('--template',action='store_true',help='Validate the synthetic example only; never approve it')
    a=parser.parse_args(argv)
    try:errors=validate(load_json(a.file.read_text(encoding='utf-8')),allow_template=a.template)
    except (OSError,ValueError,TypeError,KeyError) as e:errors=['invalid plan: '+type(e).__name__]
    if errors:
        for e in errors:print(e,file=sys.stderr)
        return 1
    print('VALID SHAPE ONLY — no authority, deployment, upload, scheduling or publication verified or performed.')
    return 0


if __name__=='__main__':raise SystemExit(main())
