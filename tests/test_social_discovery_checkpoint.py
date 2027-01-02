"""Offline checkpoint and differential notification acceptance tests."""
import copy
import datetime as dt
import io
import json
import pathlib
import subprocess
import sys
import tempfile
import unittest
import urllib.error
from unittest.mock import patch
ROOT=pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
import release_gate as g
import notify_discovery as n

A='a'*40;B='b'*40;C='c'*40;D='d'*40;E='e'*40
U='https://naojun.jp/';V=U+'second/';W=U+'third/'
NOW=dt.datetime(2026,12,28,9,tzinfo=dt.timezone.utc)

def html(url,value):
    return f'<html><head><link rel="canonical" href="{url}"></head><main>{value}</main></html>'.encode()

def files(pages,feed=b'<feed>old</feed>'):
    result={n.INDEXNOW_KEY+'.txt':n.INDEXNOW_KEY.encode(),'sitemap.xml':('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+''.join('<url><loc>'+u+'</loc></url>' for u in pages)+'</urlset>').encode(),'feed.xml':feed}
    result.update({g.page_path(u):html(u,v) for u,v in pages.items()})
    return result

class Repo:
    def __init__(self):
        self.versions={A:files({U:'A',V:'A'}),B:files({U:'B',V:'A'}),C:files({U:'B',V:'C',W:'new'},b'<feed>new</feed>'),D:files({U:'D',V:'C',W:'new'},b'<feed>newer</feed>'),E:files({U:'B',V:'C',W:'new'},b'<feed>new</feed>')}
    def ancestor(self,a,b):return a in self.versions and b in self.versions
    def history_complete(self):return True
    def path_history(self,old,new,paths,limit):
        if old==new:return []
        return [new]
    def commit_time(self,sha):return n.iso(NOW)
    def blob(self,sha,path):return self.versions[sha].get(path)

class Gate:
    def __init__(self,repo,sha):
        self.repo=repo;self.main_sha=sha;self.deployed_sha=sha;self.block=set();self.current=True;self.waiting=False
    def ensure_current(self):
        if not self.current:raise g.PendingLive('stale main')
    def verify_artifact(self,path):return self.repo.blob(self.main_sha,path)
    def verify_page(self,url):
        if url in self.block:raise g.PendingLive('not live',expected_wait=self.waiting)
        return {'http_status':200,'sha256':g.digest(self.repo.blob(self.main_sha,g.page_path(url)))}
    def verify_removed(self,url,previous_sha,previous_artifact_sha):
        if url in self.block:raise g.PendingLive('not removed')
        return {'http_status':404,'sha256':None}

class MemoryStore:
    def __init__(self):self.value=None;self.rev=0;self.fail_at=None
    def load(self):return (f'{self.rev:040x}' if self.value is not None else None),copy.deepcopy(self.value)
    def confirm(self,expected):
        if self.load()[0]!=expected:raise n.CheckpointError('ownership lost')
    def save(self,expected,value):
        if self.load()[0]!=expected or self.fail_at==self.rev+1:raise n.CheckpointError('CAS failed')
        self.rev+=1;self.value=copy.deepcopy(value);return f'{self.rev:040x}'

class NotifyTests(unittest.TestCase):
    def setUp(self):self.repo=Repo();self.store=MemoryStore();self.calls=[]
    def index(self,urls):self.calls.append(('index',urls));return n.Outcome(200)
    def web(self):self.calls.append(('web',None));return n.Outcome(204)
    def go(self,sha,**kw):return n.process(Gate(self.repo,sha),self.store,seed=A,now=kw.pop('now',NOW),send_index=kw.pop('index',self.index),send_feed=kw.pop('web',self.web),**kw)
    def test_seed_no_existing_urls_or_feed_notification(self):
        self.go(A)
        self.assertEqual(self.calls,[])
        self.assertEqual(set(self.store.value['pages']),{U,V})
        self.assertEqual(self.store.value['pages'][U]['status'],'baseline')
    def test_key_mismatch_never_notifies_but_feed_independent(self):
        self.go(A);self.repo.versions[C][n.INDEXNOW_KEY+'.txt']=b'bad'
        self.go(C);self.assertEqual(self.calls,[('web',None)])
    def test_missing_checkpoint_after_content_change_fails_closed(self):
        with self.assertRaises(n.CheckpointError):self.go(C)
        self.assertEqual(self.calls,[])
    def test_only_changed_and_feed_never_resent(self):
        self.go(A);self.go(B);self.go(C)
        self.assertEqual(self.calls,[('index',[U]),('index',[V,W]),('web',None)])
        self.go(C);self.assertEqual(len(self.calls),3)
    def test_before_after_gap_recovers_intermediate_unnotified_difference(self):
        self.go(A);self.go(C)
        self.assertEqual(self.calls,[('index',[U,V,W]),('web',None)])
    def test_pending_live_does_not_mark_accepted_and_newer_release_recovers(self):
        self.go(A);gate=Gate(self.repo,B);gate.block={U}
        n.process(gate,self.store,seed=A,now=NOW,send_index=self.index,send_feed=self.web)
        self.assertEqual(self.calls,[]);self.go(C);self.assertEqual(self.calls,[('index',[U,V,W]),('web',None)])
    def test_unknown_and_crash_never_resend_same_target_or_feed_success(self):
        self.go(A)
        def unknown(urls):self.calls.append(('unknown',urls));return n.Outcome(None)
        failed=self.go(B,index=unknown);held=self.go(C)
        self.assertEqual(failed['status'],'delivery_pending')
        self.assertTrue(failed['new_delivery_failure'])
        self.assertEqual(held['status'],'held_previous')
        self.assertFalse(held['new_delivery_failure'])
        self.assertEqual(self.calls,[('unknown',[U]),('index',[V,W]),('web',None)])
        self.go(C);self.assertEqual(len(self.calls),3)
    def test_claim_lost_before_post_stops_all_sends(self):
        self.go(A)
        self.store.confirm=lambda expected: (_ for _ in ()).throw(n.CheckpointError('lost CAS ownership'))
        with self.assertRaises(n.CheckpointError):self.go(B)
        self.assertEqual(self.calls,[])
    def test_pre_post_checkpoint_failure_stops_all_sends(self):
        self.go(A);self.store.fail_at=self.store.rev+1
        with self.assertRaises(n.CheckpointError):self.go(B)
        self.assertEqual(self.calls,[])
    def test_lost_success_receipt_stops_repost(self):
        self.go(A);self.store.fail_at=self.store.rev+2
        with self.assertRaises(n.CheckpointError):self.go(B)
        self.assertEqual(self.calls,[('index',[U])]);self.store.fail_at=None
        self.go(C);self.assertEqual(self.calls,[('index',[U]),('index',[V,W]),('web',None)])
    def test_index_success_websub_unknown_not_repeated(self):
        self.go(A)
        def unknown():self.calls.append(('webunknown',None));return n.Outcome(None)
        self.go(C,web=unknown);self.go(C)
        self.assertEqual(self.calls,[('index',[U,V,W]),('webunknown',None)])
    def test_429_no_endpoint_bypass_and_natural_retry_after_cooldown(self):
        self.go(A)
        def limited(urls):self.calls.append(('429',urls));return n.Outcome(429,7200)
        self.go(B,index=limited);self.go(C,now=NOW+dt.timedelta(hours=1))
        self.assertEqual(self.calls,[('429',[U]),('web',None)])
        self.go(C,now=NOW+dt.timedelta(hours=3))
        self.assertEqual(self.calls[-1],('index',[U,V,W]))
    def test_403_422_block_channel_without_blocking_feed(self):
        for status in (403,422):
            with self.subTest(status=status):
                self.store=MemoryStore();self.calls=[];self.go(A)
                self.go(B,index=lambda urls:n.Outcome(status));self.go(C)
                self.assertEqual(self.calls,[('web',None)])
    def test_deletion_only_prior_public_and_new_version_not_repeat(self):
        self.go(A);self.repo.versions[B]=files({U:'A'})
        self.go(B);self.go(B)
        self.assertEqual(self.calls,[('index',[V])])
        self.assertEqual(self.store.value['pages'][V]['status'],'deleted')
    def signature(self,sha,url=U):
        pages,feed=n.snapshot(self.repo,sha)
        return (feed if url==g.SITE+'/feed.xml' else pages[url])['semantic']
    def recover(self,sha,action,url=U,**kw):
        channel='websub' if url==g.SITE+'/feed.xml' else 'indexnow'
        request=n.Recovery(action,channel,url,self.signature(sha,url),self.store.load()[0])
        return self.go(sha,recovery=request,**kw)
    def test_unknown_signature_does_not_poison_a_new_version_or_allow_old_reversion(self):
        for status in (500,None):
            with self.subTest(status=status):
                self.store=MemoryStore();self.calls=[];self.go(A)
                def fail_index(urls):self.calls.append(('index_unknown',urls));return n.Outcome(status)
                def fail_feed():self.calls.append(('feed_unknown',None));return n.Outcome(status)
                self.go(C,index=fail_index,web=fail_feed)
                self.go(C);self.go(C)
                self.assertEqual(self.calls,[('index_unknown',[U,V,W]),('feed_unknown',None)])
                self.go(D);self.go(D);self.go(E)
                self.assertEqual(self.calls,[('index_unknown',[U,V,W]),('feed_unknown',None),('index',[U]),('web',None)])
    def test_stale_unknown_and_pending_live_are_not_success(self):
        self.go(A);first=self.go(B,index=lambda urls:n.Outcome(500))
        self.assertEqual(n.result_exit_code(first),1)
        held=self.go(B,now=NOW+dt.timedelta(hours=3))
        self.assertEqual(held['status'],'held_previous')
        self.assertTrue(held['attention_required']);self.assertEqual(n.result_exit_code(held),1)
        gate=Gate(self.repo,C);gate.block={V,W}
        pending=n.process(gate,self.store,seed=A,now=NOW,send_index=self.index,send_feed=self.web)
        self.assertEqual(n.result_exit_code(pending),1)
        self.assertFalse(pending['delivery_complete'])
    def test_http_403_422_unproven_scope_fail_closed_and_stay_visible(self):
        for status in (403,422):
            with self.subTest(status=status):
                self.store=MemoryStore();self.calls=[];self.go(A)
                self.go(B,index=lambda urls:n.Outcome(status))
                held=self.go(D,now=NOW+dt.timedelta(hours=3))
                self.assertEqual(n.result_exit_code(held),1)
                self.assertTrue(held['attention_required'])
                self.assertEqual(self.calls,[('web',None)])
                self.assertTrue(all(x['scope']=='channel' for x in held['indexnow']['held']))
    def test_exact_target_rejection_is_not_a_channel_rejection(self):
        self.go(A)
        self.go(B,index=lambda urls:n.Outcome(422,target_rejection=U))
        self.go(C);self.assertEqual(self.calls,[('index',[V,W]),('web',None)])
        self.go(D);self.assertEqual(self.calls[-2:],[('index',[U]),('web',None)])
    def test_release_only_abandons_exact_signature_and_performs_no_post(self):
        self.go(A);self.go(B,index=lambda urls:n.Outcome(403));self.calls=[]
        result=self.recover(B,'release')
        self.assertEqual(result['status'],'released');self.assertEqual(self.calls,[])
        self.go(B);self.assertEqual(self.calls,[])
        self.go(C);self.assertEqual(self.calls,[('index',[V,W]),('web',None)])
        self.go(D);self.assertEqual(self.calls[-2:],[('index',[U]),('web',None)])
    def test_release_only_does_not_send_new_unrelated_work_or_feed(self):
        self.go(A);self.go(B,index=lambda urls:n.Outcome(None));self.calls=[]
        self.recover(C,'release');self.assertEqual(self.calls,[])
        self.go(C);self.assertEqual(self.calls,[('index',[V,W]),('web',None)])
    def test_retry_once_claim_is_durable_before_post_and_never_automatically_replays(self):
        self.go(A);self.go(B,index=lambda urls:n.Outcome(403));self.calls=[]
        signature=self.signature(B)
        def retry(urls):
            entry=self.store.value['attempts'][U][signature]
            self.assertTrue(entry['retry_used']);self.assertEqual(entry['events'][-1]['record']['status'],'inflight')
            self.calls.append(('one_retry',urls));return n.Outcome(500)
        self.recover(B,'retry_once',index=retry)
        self.assertEqual(self.calls,[('one_retry',[U])]);self.go(B)
        with self.assertRaises(n.CheckpointError):self.recover(B,'retry_once')
        self.assertEqual(self.calls,[('one_retry',[U])])
    def test_aggregate_refusal_survives_unknown_manual_retry_until_release(self):
        for status in (None,500):
            with self.subTest(status=status):
                self.store=MemoryStore();self.calls=[];self.go(A);self.go(B,index=lambda u:n.Outcome(403))
                self.recover(B,'retry_once',index=lambda u:n.Outcome(status))
                self.calls=[];result=self.go(C)
                self.assertEqual(self.calls,[('web',None)])
                self.assertEqual(result['indexnow']['channel_hold']['http_status'],403);self.assertEqual(n.result_exit_code(result),1)
                self.recover(C,'release');self.go(C)
                self.assertEqual(self.calls,[('web',None),('index',[V,W])])
    def test_aggregate_refusal_can_clear_only_on_actual_success_for_that_signature(self):
        self.go(A);self.go(B,index=lambda u:n.Outcome(403));self.recover(B,'retry_once');self.calls=[]
        self.go(C);self.assertEqual(self.calls,[('index',[V,W]),('web',None)])
    def test_retry_once_429_cannot_be_replayed_after_cooldown(self):
        self.go(A);self.go(B,index=lambda urls:n.Outcome(None));self.calls=[]
        self.recover(B,'retry_once',index=lambda urls:(self.calls.append(('one_retry',urls)) or n.Outcome(429)))
        self.go(B,now=NOW+dt.timedelta(hours=4));self.assertEqual(self.calls,[('one_retry',[U])])
    def test_recovery_cas_conflict_stops_before_any_post(self):
        self.go(A);self.go(B,index=lambda urls:n.Outcome(None));self.calls=[]
        req=n.Recovery('retry_once','indexnow',U,self.signature(B),self.store.load()[0]);self.store.fail_at=self.store.rev+1
        with self.assertRaises(n.CheckpointError):self.go(B,recovery=req)
        self.assertEqual(self.calls,[])
    def test_recovery_must_match_checkpoint_and_exact_current_signature(self):
        self.go(A);self.go(B,index=lambda urls:n.Outcome(None));self.calls=[]
        req=n.Recovery('retry_once','indexnow',U,self.signature(B),'0'*40)
        with self.assertRaises(n.CheckpointError):self.go(B,recovery=req)
        stale=n.Recovery('retry_once','indexnow',U,self.signature(B),self.store.load()[0])
        with self.assertRaises(n.CheckpointError):self.go(D,recovery=stale)
        self.assertEqual(self.calls,[])
    def test_websub_retry_once_and_release_have_exact_signature_scope(self):
        url=g.SITE+'/feed.xml';self.go(A);self.go(C,web=lambda:n.Outcome(None));self.calls=[]
        self.recover(C,'retry_once',url,web=lambda:(self.calls.append(('one_feed',None)) or n.Outcome(500)))
        self.go(C);self.assertEqual(self.calls,[('one_feed',None)])
        with self.assertRaises(n.CheckpointError):self.recover(C,'retry_once',url)
        self.recover(C,'release',url);self.go(C)
        self.assertEqual(self.calls,[('one_feed',None)])
    def refuse_three(self):
        self.go(A);self.go(C,index=lambda urls:n.Outcome(403,error_code='UserForbiddedToAccessSite'));self.calls=[]
    def test_retry_batch_sends_one_refused_post_once_and_clears_the_hold(self):
        self.refuse_three()
        result=self.recover(C,'retry_batch')
        self.assertEqual(self.calls,[('index',[U,V,W])])
        self.assertEqual((result['status'],result['post_count'],result['retried'],result['abandoned']),('accepted',1,3,0))
        self.assertEqual(result['remaining_channel_holds'],[]);self.assertEqual(n.result_exit_code(result),0)
        self.calls=[];self.go(C);self.assertEqual(self.calls,[])
    def test_retry_batch_refused_again_keeps_hold_reports_code_and_is_one_shot(self):
        self.refuse_three()
        result=self.recover(C,'retry_batch',index=lambda urls:n.Outcome(403,error_code='SiteNotVerified'))
        self.assertEqual((result['status'],result['http_status'],result['provider_error']),('delivery_pending',403,'SiteNotVerified'))
        self.assertEqual(n.result_exit_code(result),1)
        self.assertNotIn('SiteNotVerified',str(self.store.value))
        self.go(C);self.assertEqual(self.calls,[])
        with self.assertRaises(n.CheckpointError):self.recover(C,'retry_batch')
        released=self.recover(C,'release_batch')
        self.assertEqual((released['status'],released['abandoned'],released['post_count']),('released',3,0))
        self.assertEqual(released['remaining_channel_holds'],[]);self.assertEqual(self.calls,[])
        self.go(C);self.assertEqual(self.calls,[])
        self.go(D);self.assertEqual(self.calls,[('index',[U]),('web',None)])
    def test_retry_batch_abandons_only_superseded_versions(self):
        self.refuse_three()
        req=n.Recovery('retry_batch','indexnow',V,self.signature(C,V),self.store.load()[0])
        old=self.signature(C)
        result=self.go(D,recovery=req)
        self.assertEqual(self.calls,[('index',[V,W])])
        self.assertEqual((result['retried'],result['abandoned']),(2,1))
        self.assertIsNotNone(self.store.value['attempts'][U][old]['released_at'])
        self.calls=[];self.go(D);self.assertEqual(self.calls[0],('index',[U]))
    def test_batch_recovery_never_touches_another_refused_post(self):
        self.refuse_three()
        other=self.store.value['attempts'][U][self.signature(C)]['events'][-1]['record']
        other['observed_at']=n.iso(NOW-dt.timedelta(hours=1))
        result=self.recover(C,'release_batch',V)
        self.assertEqual(result['abandoned'],2)
        self.assertIsNone(self.store.value['attempts'][U][self.signature(C)]['released_at'])
        self.assertEqual(result['remaining_channel_holds'][0]['reason'],'http_rejected')
        self.go(C);self.assertEqual(self.calls,[])
    def test_batch_recovery_requires_an_indexnow_channel_refusal(self):
        self.go(A);self.go(B,index=lambda urls:n.Outcome(500));self.calls=[]
        with self.assertRaises(n.CheckpointError):self.recover(B,'retry_batch')
        with self.assertRaises(n.CheckpointError):self.recover(B,'release_batch',g.SITE+'/feed.xml')
        self.assertEqual(self.calls,[])
    def test_http_error_keeps_only_a_bounded_code(self):
        secret='free text that must not be kept'
        cases=[(json.dumps({'code':'UserForbiddedToAccessSite','message':secret}).encode(),'UserForbiddedToAccessSite'),
               (json.dumps({'error':{'code':'KeyNotFound'}}).encode(),'KeyNotFound'),
               (b'<html>'+secret.encode()+b'</html>','unrecognized_body'),
               (json.dumps({'code':secret}).encode(),'unrecognized_body'),
               (json.dumps({'code':'x'*65}).encode(),'unrecognized_body'),(b'[1]','unrecognized_body'),(b'','empty_body')]
        for raw,expected in cases:
            with self.subTest(expected=expected,raw=raw[:20]),patch.object(n.urllib.request,'build_opener') as opener:
                opener.return_value.open.side_effect=urllib.error.HTTPError('https://api.indexnow.org/indexnow',403,'x',{},io.BytesIO(raw))
                outcome=n.post('https://api.indexnow.org/indexnow','application/json',b'{}')
                self.assertEqual((outcome.status,outcome.error_code),(403,expected))
                self.assertNotIn(secret,repr(outcome))
    def test_indexnow_posts_once_to_the_approved_endpoint_without_fallback(self):
        for status in (200,403):
            with self.subTest(status=status),patch.object(n,'post',return_value=n.Outcome(status)) as sent:
                self.assertEqual(n.indexnow_post([U]).status,status)
                self.assertEqual([c.args[0] for c in sent.call_args_list],['https://yandex.com/indexnow'])
                payload=json.loads(sent.call_args.args[2])
                self.assertEqual((payload['host'],payload['urlList']),('naojun.jp',[U]))
                self.assertEqual(payload['keyLocation'],f'{g.SITE}/{n.INDEXNOW_KEY}.txt')
    def test_refusal_receipt_carries_code_without_changing_the_checkpoint(self):
        self.go(A);result=self.go(B,index=lambda urls:n.Outcome(403,error_code='SiteNotVerified'))
        self.assertEqual(result['indexnow']['provider_error'],'SiteNotVerified')
        self.assertNotIn('SiteNotVerified',str(self.store.value))
    def test_schema1_migration_preserves_exact_old_receipt_and_baseline(self):
        self.go(A)
        pages,feed=n.snapshot(self.repo,A);current,_=n.snapshot(self.repo,B)
        old=n.claim(current[U]['semantic'],current[U]['artifact'],B,B,200,NOW)
        old=n.settle(old,n.Outcome(403),'indexnow',NOW)
        legacy={'schema_version':1,'seed':A,'pages':pages,'attempts':{U:old},'feed':feed,'feed_attempt':None}
        self.store.value=copy.deepcopy(legacy)
        result=self.go(B)
        self.assertEqual(self.calls,[]);self.assertEqual(n.result_exit_code(result),1)
        migrated=n.upgrade_state(legacy,A)
        self.assertEqual(migrated['pages'],pages);self.assertEqual(migrated['feed'],feed)
        self.assertEqual(migrated['attempts'][U][old['signature']]['events'][0]['record'],old)
        self.assertEqual(self.store.value,legacy)  # natural hold did not write/mutate old ref

    def test_channel_refusal_remains_visible_after_source_reverts(self):
        self.go(A);self.go(B,index=lambda urls:n.Outcome(403));self.calls=[]
        result=self.go(A)
        self.assertEqual(result['indexnow']['channel_hold']['http_status'],403)
        self.assertFalse(result['delivery_complete']);self.assertEqual(n.result_exit_code(result),1)
        self.assertEqual(self.calls,[])
    def test_releasing_cooldown_does_not_evade_provider_retry_after(self):
        self.go(A);self.go(B,index=lambda urls:n.Outcome(429,7200));self.calls=[]
        self.recover(B,'release');self.go(C,now=NOW+dt.timedelta(hours=1))
        self.assertEqual(self.calls,[('web',None)])
        self.go(C,now=NOW+dt.timedelta(hours=3));self.assertEqual(self.calls[-1],('index',[V,W]))
    def test_manual_retry_cannot_evade_another_targets_cooldown(self):
        self.go(A);self.go(B,index=lambda urls:n.Outcome(None));self.go(C,index=lambda urls:n.Outcome(429,7200));self.calls=[]
        with self.assertRaises(n.CheckpointError):self.recover(C,'retry_once')
        self.assertEqual(self.calls,[])
    def test_normal_short_pending_and_stale_pending_have_distinct_exit_codes(self):
        self.go(A);gate=Gate(self.repo,B);gate.block={U};gate.waiting=True
        self.repo.commit_time=lambda sha:n.iso(NOW)
        fresh=n.process(gate,self.store,seed=A,now=NOW+dt.timedelta(minutes=5),send_index=self.index,send_feed=self.web)
        stale=n.process(gate,self.store,seed=A,now=NOW+dt.timedelta(hours=2),send_index=self.index,send_feed=self.web)
        self.assertFalse(fresh['delivery_complete']);self.assertEqual(fresh['pending_age_seconds'],300);self.assertEqual(n.result_exit_code(fresh),0)
        self.assertFalse(stale['delivery_complete']);self.assertEqual(stale['pending_age_seconds'],7200);self.assertEqual(n.result_exit_code(stale),1)
        gate.waiting=False
        unavailable=n.process(gate,self.store,seed=A,now=NOW+dt.timedelta(minutes=5),send_index=self.index,send_feed=self.web)
        self.assertEqual(n.result_exit_code(unavailable),1);self.assertFalse(unavailable['expected_wait'])
        self.assertEqual(self.calls,[])
    def test_schema1_last_accepted_signature_preserved_even_when_latest_attempt_differs(self):
        pages,feed=n.snapshot(self.repo,B);pages[U]['status']='accepted'
        latest_pages,_=n.snapshot(self.repo,D)
        old=n.settle(n.claim(latest_pages[U]['semantic'],latest_pages[U]['artifact'],D,D,200,NOW),n.Outcome(None),'indexnow',NOW)
        self.store.value={'schema_version':1,'seed':A,'pages':pages,'attempts':{U:old},'feed':feed,'feed_attempt':None};self.store.rev=1
        self.go(C);self.calls=[]
        # New version A may be sent; back to B must not replay historical success.
        self.go(A);sent=list(self.calls);self.go(B)
        self.assertEqual(self.calls,sent)
        self.assertEqual(self.store.value['legacy_accepted_pages'][U],pages[U])

    def test_invalid_checkpoint_fields_fail_closed(self):
        self.go(A);self.store.value['raw_response']='must not store'
        with self.assertRaises(n.CheckpointError):self.go(B)
        self.assertEqual(self.calls,[])


class RecoveryEntryTests(unittest.TestCase):
    def env(self,action='release'):
        return {'GITHUB_EVENT_NAME':'workflow_dispatch','GITHUB_ACTOR':n.RECOVERY_ACTOR,'GITHUB_TRIGGERING_ACTOR':n.RECOVERY_ACTOR,
                'NAOJUN_DISCOVERY_RECOVERY':json.dumps({'action':action,'channel':'indexnow','url':U,'signature':'1'*64,'checkpoint':'2'*40})}
    def test_only_owner_dispatch_can_supply_exact_recovery_request(self):
        env=self.env();self.assertEqual(n.recovery_request(env).action,'release')
        for field,value in (('GITHUB_EVENT_NAME','schedule'),('GITHUB_ACTOR','other'),('GITHUB_TRIGGERING_ACTOR','other')):
            with self.subTest(field=field),self.assertRaises(n.CheckpointError):n.recovery_request({**env,field:value})
        for field,value in (('url','https://other.example/'),('signature','wrong'),('checkpoint','anything'),('action','reset'),('channel','other')):
            with self.subTest(field=field),self.assertRaises(n.CheckpointError):
                request=json.loads(env['NAOJUN_DISCOVERY_RECOVERY']);request[field]=value;n.recovery_request({**env,'NAOJUN_DISCOVERY_RECOVERY':json.dumps(request)})
        self.assertIsNone(n.recovery_request({}))
    def test_main_pending_live_fresh_stale_untrusted_are_distinguished(self):
        class PendingRepo(Repo):
            def head(self):return B
            def main(self):return B
            def clean(self):return True
            def __init__(self,when):super().__init__();self.when=when;self.versions[n.SEED_COMMIT]=self.versions[A]
            def commit_time(self,sha):return self.when
        env={'GITHUB_ACTIONS':'true','GITHUB_REPOSITORY':'studio-naojun/website','GITHUB_REF':'refs/heads/main','GITHUB_EVENT_NAME':'schedule','GITHUB_SHA':B}
        current=dt.datetime.now(dt.timezone.utc)
        for when,expected in ((n.iso(current-dt.timedelta(minutes=5)),0),(n.iso(current-dt.timedelta(hours=3)),1),(None,1)):
            repo=PendingRepo(when);store=MemoryStore();store.value=n.seed_state(repo,n.SEED_COMMIT)
            with self.subTest(expected=expected),patch.dict(n.os.environ,env,clear=True),patch.object(n,'GitRepo',return_value=repo),patch.object(n,'GitCheckpoint',return_value=store),patch.object(n.Gate,'open',side_effect=g.PendingLive('deployment pending',expected_wait=True)),patch.object(n,'write_receipt') as receipt:
                self.assertEqual(n.main(),expected)
                body=receipt.call_args.args[0];self.assertEqual(body['status'],'pending_live');self.assertFalse(body['delivery_complete']);self.assertEqual(body['attention_required'],bool(expected))
        untrusted=n.pending_result(PendingRepo(n.iso(current)),{**env,'GITHUB_SHA':C},current,'deployment pending')
        self.assertEqual(n.result_exit_code(untrusted),1);self.assertIsNone(untrusted['pending_since'])

class GitCheckpointTests(unittest.TestCase):
    def test_pending_public_signature_age_survives_unrelated_public_and_docs_commits(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=pathlib.Path(tmp);subprocess.run(['git','init',str(root)],check=True,capture_output=True)
            def commit(source,when):
                for path,data in source.items():
                    out=root/path;out.parent.mkdir(parents=True,exist_ok=True);out.write_bytes(data)
                env={**n.os.environ,'GIT_AUTHOR_DATE':n.iso(when),'GIT_COMMITTER_DATE':n.iso(when)}
                subprocess.run(['git','-C',str(root),'add','.'],check=True,capture_output=True)
                subprocess.run(['git','-C',str(root),'-c','user.name=fixture','-c','user.email=fixture@example.invalid','commit','-m','fixture'],check=True,capture_output=True,env=env)
                return subprocess.check_output(['git','-C',str(root),'rev-parse','HEAD'],text=True).strip()
            baseline=commit(files({U:'A',V:'A'}),NOW-dt.timedelta(hours=5))
            old=commit(files({U:'B',V:'A'}),NOW-dt.timedelta(hours=3))
            unrelated=commit(files({U:'B',V:'new'}),NOW-dt.timedelta(minutes=10))
            newest=commit({'docs/fixture.md':b'unrelated note'},NOW-dt.timedelta(minutes=2))
            class LocalRepo(g.GitRepo):
                def main(self):return newest  # offline local fixture only
            repo=LocalRepo(root);store=MemoryStore();store.value=n.seed_state(repo,baseline)
            current,_=n.snapshot(repo,newest);state=store.value
            self.assertEqual(n.time_value(n.pending_signature_since(repo,state,newest,U,current[U])),NOW-dt.timedelta(hours=3))
            self.assertEqual(n.time_value(n.pending_signature_since(repo,state,newest,V,current[V])),NOW-dt.timedelta(minutes=10))
            env={'GITHUB_ACTIONS':'true','GITHUB_REPOSITORY':'studio-naojun/website','GITHUB_REF':'refs/heads/main','GITHUB_EVENT_NAME':'schedule','GITHUB_SHA':newest}
            result=n.pending_result(repo,env,NOW,'verified deploy waiting',expected_wait=True,store=store,seed=baseline)
            self.assertEqual(result['pending_age_seconds'],10800);self.assertEqual(n.result_exit_code(result),1);self.assertEqual(store.rev,0)
            # Confirm a previously blocked channel cannot disappear during a
            # fresh unrelated deploy wait; no state writes or network calls.
            current_u=current[U];state['schema_version']=1;state.pop('legacy_accepted_pages');state.pop('legacy_accepted_feed');state['feed_attempt']=None
            state['attempts']={U:n.settle(n.claim(current_u['semantic'],current_u['artifact'],old,old,200,NOW-dt.timedelta(hours=3)),n.Outcome(403),'indexnow',NOW-dt.timedelta(hours=3))}
            held=n.pending_result(repo,env,NOW,'verified deploy waiting',expected_wait=True,store=store,seed=baseline)
            self.assertEqual(held['previous_channel_holds'][0]['http_status'],403);self.assertEqual(n.result_exit_code(held),1)
    def test_manual_claim_is_persistent_and_replayed_dispatch_does_not_post(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=pathlib.Path(tmp);remote=root/'remote.git';local=root/'local'
            subprocess.run(['git','init','--bare',str(remote)],check=True,capture_output=True)
            subprocess.run(['git','init',str(local)],check=True,capture_output=True)
            subprocess.run(['git','-C',str(local),'remote','add','origin',str(remote)],check=True,capture_output=True)
            repo=Repo();store=n.GitCheckpoint(g.GitRepo(local));calls=[]
            def go(sha,**kw):return n.process(Gate(repo,sha),store,seed=A,now=NOW,send_index=kw.pop('index',lambda urls:(calls.append(urls) or n.Outcome(200))),send_feed=lambda:n.Outcome(204),**kw)
            go(A);go(B,index=lambda urls:n.Outcome(None))
            version,state=store.load();signature=n.snapshot(repo,B)[0][U]['semantic'];request=n.Recovery('retry_once','indexnow',U,signature,version)
            def one(urls):
                _,persisted=store.load();ledger=persisted['attempts'][U][signature]
                self.assertTrue(ledger['retry_used']);self.assertEqual(ledger['events'][-1]['record']['status'],'inflight')
                calls.append(urls);return n.Outcome(500)
            go(B,recovery=request,index=one)
            with self.assertRaises(n.CheckpointError):go(B,recovery=request)
            with self.assertRaises(n.CheckpointError):go(B,recovery=n.Recovery('retry_once','indexnow',U,signature,store.load()[0]))
            go(B);self.assertEqual(calls,[[U]])

    def test_actual_concurrent_create_has_only_one_owner(self):
        import concurrent.futures
        import threading
        with tempfile.TemporaryDirectory() as tmp:
            root=pathlib.Path(tmp);remote=root/'remote.git';local=root/'local'
            subprocess.run(['git','init','--bare',str(remote)],check=True,capture_output=True)
            subprocess.run(['git','init',str(local)],check=True,capture_output=True)
            subprocess.run(['git','-C',str(local),'remote','add','origin',str(remote)],check=True,capture_output=True)
            barrier=threading.Barrier(2)
            class RaceRepo(g.GitRepo):
                def run(self,*args,**kw):
                    if args[0]=='push':barrier.wait(timeout=10)
                    return super().run(*args,**kw)
            def contender(_):
                c=n.GitCheckpoint(RaceRepo(local))
                try:return c.save(None,n.seed_state(Repo(),A))
                except n.CheckpointError:return None
            with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
                results=list(pool.map(contender,[1,2]))
            self.assertEqual(sum(r is not None for r in results),1)
            self.assertEqual(n.GitCheckpoint(g.GitRepo(local)).remote(),next(r for r in results if r))
    def test_create_ref_cas_and_only_checkpoint_file_no_main_touch(self):
        with tempfile.TemporaryDirectory() as tmp:
            from pathlib import Path
            root=Path(tmp);remote=root/'remote.git';local=root/'local'
            subprocess.run(['git','init','--bare',str(remote)],check=True,capture_output=True)
            subprocess.run(['git','init',str(local)],check=True,capture_output=True)
            subprocess.run(['git','-C',str(local),'remote','add','origin',str(remote)],check=True,capture_output=True)
            repo=g.GitRepo(local);one=n.GitCheckpoint(repo);two=n.GitCheckpoint(repo)
            old,state=one.load();other,_=two.load();self.assertIsNone(old);self.assertIsNone(state)
            seed=n.seed_state(Repo(),A)
            first=one.save(old,seed)
            with self.assertRaises(n.CheckpointError):two.save(other,seed)
            self.assertEqual(one.load(),(first,seed))
            updated=copy.deepcopy(seed);new=one.save(first,updated)
            self.assertNotEqual(first,new);self.assertEqual(one.load(),(new,updated))
            refs=subprocess.check_output(['git','--git-dir',str(remote),'for-each-ref','--format=%(refname)'],text=True).splitlines()
            self.assertEqual(refs,[n.CHECKPOINT_REF])
            self.assertEqual(repo.run('ls-tree','--name-only',new).stdout.decode().strip(),'checkpoint.json')

if __name__=='__main__':unittest.main()
