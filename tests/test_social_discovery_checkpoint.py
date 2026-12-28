"""Offline checkpoint and differential notification acceptance tests."""
import copy
import datetime as dt
import pathlib
import subprocess
import sys
import tempfile
import unittest
ROOT=pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
import release_gate as g
import notify_discovery as n

A='a'*40;B='b'*40;C='c'*40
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
        self.versions={A:files({U:'A',V:'A'}),B:files({U:'B',V:'A'}),C:files({U:'B',V:'C',W:'new'},b'<feed>new</feed>')}
    def ancestor(self,a,b):return a in self.versions and b in self.versions
    def blob(self,sha,path):return self.versions[sha].get(path)

class Gate:
    def __init__(self,repo,sha):
        self.repo=repo;self.main_sha=sha;self.deployed_sha=sha;self.block=set();self.current=True
    def ensure_current(self):
        if not self.current:raise g.PendingLive('stale main')
    def verify_artifact(self,path):return self.repo.blob(self.main_sha,path)
    def verify_page(self,url):
        if url in self.block:raise g.PendingLive('not live')
        return {'http_status':200,'sha256':g.digest(self.repo.blob(self.main_sha,g.page_path(url)))}
    def verify_removed(self,url,previous_sha,previous_artifact_sha):
        if url in self.block:raise g.PendingLive('not removed')
        return {'http_status':404,'sha256':None}

class MemoryStore:
    def __init__(self):self.value=None;self.rev=0;self.fail_at=None
    def load(self):return (self.rev if self.value is not None else None),copy.deepcopy(self.value)
    def confirm(self,expected):
        if self.load()[0]!=expected:raise n.CheckpointError('ownership lost')
    def save(self,expected,value):
        if self.load()[0]!=expected or self.fail_at==self.rev+1:raise n.CheckpointError('CAS failed')
        self.rev+=1;self.value=copy.deepcopy(value);return self.rev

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
    def test_invalid_checkpoint_fields_fail_closed(self):
        self.go(A);self.store.value['raw_response']='must not store'
        with self.assertRaises(n.CheckpointError):self.go(B)
        self.assertEqual(self.calls,[])

class GitCheckpointTests(unittest.TestCase):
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
