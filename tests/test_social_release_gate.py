"""Offline adversarial tests; no real public requests or sending."""
import json
import pathlib
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT=pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
import release_gate as g

A='a'*40
B='b'*40
URL='https://naojun.jp/example/'
OG='https://naojun.jp/assets/og/example.png'
HTML=f'<html><head><link rel="canonical" href="{URL}"><meta property="og:image" content="{OG}"><title>Title</title></head><body><header class="site-header">Shared A</header><main>Content A</main></body></html>'.encode()
SITEMAP=b'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://naojun.jp/example/</loc><lastmod>2026-12-28</lastmod></url><url><loc>https://naojun.jp/</loc></url></urlset>'
FEED=b'<feed/>'
QUEUE=b'{"items":[]}'
ENV={'GITHUB_ACTIONS':'true','GITHUB_REPOSITORY':g.REPOSITORY,'GITHUB_REF':'refs/heads/main','GITHUB_EVENT_NAME':'schedule','GITHUB_SHA':B}

class Repo:
    root=ROOT
    def __init__(self):
        files={'example/index.html':HTML,'sitemap.xml':SITEMAP,'feed.xml':FEED,'content/social.json':QUEUE,'assets/og/example.png':b'png'}
        self.files={A:dict(files),B:dict(files)}
        self.remote=B
        self.changed=['docs/maintenance.md']
    def head(self):return B
    def main(self):return self.remote
    def ancestor(self,old,new):return old in (A,B) and new==B
    def clean(self):return True
    def blob(self,commit,path):return self.files[commit].get(path)
    def changed_paths(self,old,new):return self.changed
    def tree_paths(self,commit,prefix):return [p for p in self.files[commit] if p.startswith(prefix)]

def api(deploy=A, state='success', *, slug='github-pages', workflow_path='dynamic/pages/pages-build-deployment', head_repo=g.REPOSITORY, event='dynamic'):
    def request(path):
        if path.startswith('/deployments?'):
            return [{'id':12,'sha':deploy,'ref':'main','environment':'github-pages','performed_via_github_app':{'slug':slug}}]
        if path=='/deployments/12/statuses':
            return [{'state':state,'environment':'github-pages','environment_url':'https://naojun.jp/','log_url':'https://github.com/'+g.REPOSITORY+'/actions/runs/34/job/56'}]
        if path=='/actions/runs/34':
            return {'id':34,'path':workflow_path,'event':event,'head_branch':'main','head_sha':deploy,'status':'completed','conclusion':'success','head_repository':{'full_name':head_repo},'repository':{'full_name':g.REPOSITORY}}
        raise AssertionError(path)
    return request

def response(url):
    return 200,url,{URL:HTML,OG:b'png','https://naojun.jp/content/social.json':QUEUE,'https://naojun.jp/feed.xml':FEED,'https://naojun.jp/sitemap.xml':SITEMAP}[url]

PAGES_BOT={'login':'github-pages[bot]','id':52472962,'type':'Bot'}
ACTIONS_BOT={'login':'github-actions[bot]','id':41898282,'type':'Bot'}
HUMAN={'login':'someone','id':1,'type':'User'}
LOOKALIKES=(ACTIONS_BOT,HUMAN,{**PAGES_BOT,'id':1},{**PAGES_BOT,'type':'User'},{**PAGES_BOT,'login':'github-pages'},None)

def bot_api(*, creator=PAGES_BOT, status_creator=PAGES_BOT, app=None, omit_app=False, **kw):
    base=api(B,**kw)
    def request(path):
        value=base(path)
        if path.startswith('/deployments?'):
            value[0]['performed_via_github_app']=app;value[0]['creator']=creator
            if omit_app:del value[0]['performed_via_github_app']
        elif path.endswith('/statuses'):value[0]['creator']=status_creator
        return value
    return request

class PagesBotDeploymentTests(unittest.TestCase):
    """A bot-pushed commit yields a Pages deployment with a null app."""
    def blocked(self,request,text):
        with self.assertRaisesRegex(g.PendingLive,text):g.Gate.open(Repo(),ENV,request,response)
    def test_pages_bot_deployment_with_null_app_is_verified(self):
        p=g.Gate.open(Repo(),ENV,bot_api(),response)
        self.assertEqual(p.verify_page(URL)['sha256'],g.digest(HTML))
    def test_null_app_from_any_other_creator_stays_blocked(self):
        for creator in LOOKALIKES:
            with self.subTest(creator=creator):self.blocked(bot_api(creator=creator),'app_identity_missing')
    def test_absent_app_field_and_foreign_app_stay_blocked(self):
        self.blocked(bot_api(omit_app=True),'app_identity_missing')
        self.blocked(bot_api(app={}),'app_identity_missing')
        self.blocked(bot_api(app={'slug':'github-actions'}),'app_identity_untrusted')
    def test_status_added_by_another_actor_is_rejected(self):
        for creator in LOOKALIKES:
            with self.subTest(creator=creator):self.blocked(bot_api(status_creator=creator),'app_identity_untrusted')
    def test_run_evidence_is_still_required(self):
        self.blocked(bot_api(workflow_path='.github/workflows/fake.yml'),'Pages run')
        self.blocked(bot_api(head_repo='fork/website'),'Pages run')
        self.blocked(bot_api(event='push'),'Pages run')
        self.blocked(bot_api(state='failure'),'not successful')

class ReleaseGateTests(unittest.TestCase):
    def test_exact_source_live_and_official_deploy(self):
        p=g.Gate.open(Repo(),ENV,api(B),response)
        self.assertEqual(p.deployed_sha,B)
        proof=p.verify_page(URL,source_path='content/social.json',include_card=True)
        self.assertEqual(proof['sha256'],g.digest(HTML))
        self.assertEqual(proof['deployment_id'],12)
    def test_docs_only_equivalence_accepts_earlier_official_deploy(self):
        p=g.Gate.open(Repo(),ENV,api(A),response)
        self.assertEqual(p.deployed_sha,A)
        self.assertEqual(p.verify_page(URL)['sha256'],g.digest(HTML))
    def test_predeploy_and_old_git_head_block(self):
        r=Repo();r.changed=['example/index.html'];r.files[B]['example/index.html']=HTML.replace(b'Content A',b'Content B')
        with self.assertRaises(g.PendingLive):g.Gate.open(r,ENV,api(A),response)
        r=Repo();r.remote=A
        with self.assertRaises(g.PendingLive):g.Gate.open(r,ENV,api(B),response)
    def test_fork_manual_other_branch_and_untrusted_event_block_before_api(self):
        for bad in ({'GITHUB_REPOSITORY':'fork/website'},{'GITHUB_REF':'refs/heads/fork'},{'GITHUB_EVENT_NAME':'workflow_run'},{'GITHUB_EVENT_NAME':'pull_request'},{'GITHUB_SHA':A}):
            with self.subTest(bad=bad):
                with self.assertRaises(g.PendingLive):
                    g.Gate.open(Repo(),{**ENV,**bad},lambda _:self.fail('unexpected API'),response)
    def test_wrong_deploy_app_workflow_or_run_or_pending_rejected(self):
        for a in (api(A,state='in_progress'),api(A,slug='unknown'),api(A,workflow_path='.github/workflows/fake.yml'),api(A,head_repo='fork/website'),api(A,event='workflow_dispatch')):
            with self.assertRaises(g.PendingLive):g.Gate.open(Repo(),ENV,a,response)
    def test_normal_wait_requires_actual_deployment_evidence_not_unknown_failure(self):
        r=Repo();r.changed=['example/index.html'];r.files[B]['example/index.html']=HTML.replace(b'Content A',b'Content B')
        for actual,expected in ((api(A),True),(api(B,state='in_progress'),True),(api(A,state='failure'),False),(api(A,slug='unknown'),False),(api(A,workflow_path='.github/workflows/fake.yml'),False)):
            with self.subTest(expected=expected),self.assertRaises(g.PendingLive) as error:
                g.Gate.open(r,ENV,actual,response)
            self.assertEqual(error.exception.expected_wait,expected)
        p=g.Gate.open(Repo(),ENV,api(B),lambda url:(200,url,b'old'))
        with self.assertRaises(g.PendingLive) as error:p.verify_page(URL)
        self.assertFalse(error.exception.expected_wait)
    def test_wrong_old_200_or_redirect_or_404_never_pass(self):
        for bad in ((200,URL,HTML.replace(b'Content A',b'OLD')),(200,URL+'alias/',HTML),(301,URL,HTML),(404,URL,b'')):
            with self.subTest(bad=bad[:2]):
                p=g.Gate.open(Repo(),ENV,api(B),lambda url:bad)
                with self.assertRaises(g.PendingLive):p.verify_page(URL)
    def test_bad_canonical_and_non_sitemap_private(self):
        r=Repo();r.files[B]['example/index.html']=HTML.replace(URL.encode(),b'https://naojun.jp/other/')
        p=g.Gate.open(r,ENV,api(B),lambda url:(200,url,r.files[B]['example/index.html']))
        with self.assertRaises(g.PendingLive):p.verify_page(URL)
        p=g.Gate.open(Repo(),ENV,api(B),response)
        with self.assertRaises(g.PendingLive):p.verify_page('https://naojun.jp/private/')
    def test_changed_queue_feed_and_card_must_read_back(self):
        for broken in ('content/social.json','assets/og/example.png'):
            p=g.Gate.open(Repo(),ENV,api(B),lambda url: (200,url,b'old') if url.endswith(broken) else response(url))
            with self.assertRaises(g.PendingLive):p.verify_page(URL,source_path='content/social.json',include_card=True)
    def test_new_main_between_live_and_send_blocks(self):
        r=Repo();p=g.Gate.open(r,ENV,api(B),response);p.verify_page(URL);r.remote=A
        with self.assertRaises(g.PendingLive):p.ensure_current()
    def test_delete_only_real_404_or_410_removed_source(self):
        for status in (404,410):
            r=Repo();r.files[B].pop('example/index.html');r.files[B]['sitemap.xml']=SITEMAP.replace(b'<url><loc>https://naojun.jp/example/</loc><lastmod>2026-12-28</lastmod></url>',b'')
            p=g.Gate.open(r,ENV,api(B),lambda u:(status,u,b''))
            self.assertEqual(p.verify_removed(URL,A,g.digest(HTML))['http_status'],status)
        for status in (200,301):
            with self.subTest(status=status):
                p=g.Gate.open(r,ENV,api(B),lambda u:(status,u,b''))
                with self.assertRaises(g.PendingLive):p.verify_removed(URL,A,g.digest(HTML))
        p=g.Gate.open(Repo(),ENV,api(B),lambda u:(404,u,b''))
        with self.assertRaises(g.PendingLive):p.verify_removed(URL,A,g.digest(HTML))
    def test_page_script_and_exam_data_changes_are_not_lost(self):
        r=Repo()
        url='https://naojun.jp/cert/ai-901/'
        html=HTML.replace(URL.encode(),url.encode()).replace(b'<title>',b'<script src="/assets/js/main.js?v=1"></script><script src="/cert/practice.js?v=1" data-count="250"></script><title>')
        for commit in (A,B):
            r.files[commit].update({'cert/ai-901/index.html':html,'cert/practice.js':b'practice','cert/data/ai-901/set1.json':b'original','assets/js/main.js':b'common'})
        base=g.page_fingerprint(r,A,url,html)
        r.files[B]['assets/js/main.js']=b'common changed'
        self.assertEqual(base,g.page_fingerprint(r,B,url,html))
        r.files[B]['cert/data/ai-901/set1.json']=b'new question'
        self.assertNotEqual(base,g.page_fingerprint(r,B,url,html))
        r.files[B]['cert/data/ai-901/set1.json']=b'original'
        self.assertNotEqual(base,g.page_fingerprint(r,B,url,html.replace(b'data-count="250"',b'data-count="260"')))
        r.files[B]['cert/practice.js']=b'new function'
        self.assertNotEqual(base,g.page_fingerprint(r,B,url,html))
    def test_other_issue_navigation_does_not_change_original_edition(self):
        page=HTML.replace(b'</body>',b'<!-- studio:reading:tail --><footer>old adjacent issue</footer><!-- studio:reading:end --></body>')
        self.assertEqual(g.semantic_sha(page,URL),g.semantic_sha(page.replace(b'old adjacent issue',b'new adjacent issue'),URL))
        self.assertNotEqual(g.semantic_sha(page,URL),g.semantic_sha(page.replace(b'Content A',b'Corrected source'),URL))
    def test_content_signature_ignores_chrome_css_and_mtime_not_content(self):
        h=g.semantic_sha(HTML,URL)
        self.assertEqual(h,g.semantic_sha(HTML.replace(b'Shared A',b'Shared B'),URL))
        self.assertEqual(h,g.semantic_sha(HTML.replace(b'<title>',b'<link rel="stylesheet" href="/style.css?v=2"><title>'),URL))
        self.assertNotEqual(h,g.semantic_sha(HTML.replace(b'Content A',b'Content B'),URL))
        self.assertNotEqual(h,g.semantic_sha(HTML.replace(b'<title>Title',b'<title>New Title'),URL))

if __name__=='__main__':unittest.main()
