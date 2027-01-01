"""Read-only trusted Pages release gate (no credential or sending authority).

The official public deployment is resolved by its GitHub Pages app + exact
successful dynamic workflow run. A previous deployment is usable only across
document/code-only commits; the actual target and its approved source artifact
must still byte-match both trees and the live site. No untrusted checkout.
"""
from __future__ import annotations

import hashlib
import http.client
import html.parser
import json
import os
import re
import subprocess
import urllib.error
import urllib.request
import urllib.parse
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
REPOSITORY='studio-naojun/website'
SITE='https://naojun.jp'
API='https://api.github.com/repos/'+REPOSITORY
SHA=re.compile(r'[0-9a-f]{40}')
HASH=re.compile(r'[0-9a-f]{64}')
PAGE=re.compile(r'https://naojun\.jp/(?:[A-Za-z0-9._-]+/)*')
MAX_BYTES=16*1024*1024
SITEMAP_NS='{http://www.sitemaps.org/schemas/sitemap/0.9}'
# Prior site-only release contract: do not add any outbound discovery/announcement.
SITE_ONLY={SITE+'/ai-shiritori/'}
SHARED_SCRIPTS={'assets/js/main.js','assets/js/studio.js'}
SOURCE_FILES={'content/social.json','admissions/feed.json','investment/feed.json','ai-dev/feed.json','sitemap.xml','feed.xml'}


class PendingLive(RuntimeError):
    """No verified release; caller records pending and never sends."""
    def __init__(self,message,*,expected_wait=False):
        super().__init__(message);self.expected_wait=expected_wait


def digest(data):return hashlib.sha256(data).hexdigest()


def valid_url(url):
    return (isinstance(url,str) and PAGE.fullmatch(url) is not None
            and all(part not in ('.','..') for part in url.removeprefix(SITE).split('/')))


def page_path(url):
    if not valid_url(url):raise PendingLive('not an owned canonical page')
    return url.removeprefix(SITE+'/')+'index.html'


def safe_artifact(path):
    return (isinstance(path,str) and re.fullmatch(r'(?:[A-Za-z0-9._-]+/)*[A-Za-z0-9._-]+',path)
            and all(p not in ('.','..') for p in path.split('/')))


class Metadata(html.parser.HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True);self.canonical=[];self.og=[];self.scripts=[];self.indexable=True
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag=='script' and a.get('src'):self.scripts.append(a['src'])
        if tag=='link' and 'canonical' in str(a.get('rel','')).lower().split():self.canonical.append(a.get('href'))
        if tag=='meta' and str(a.get('property','')).lower()=='og:image':self.og.append(a.get('content'))
        if tag=='meta' and str(a.get('name','')).lower() in ('robots','googlebot','bingbot') and re.search(r'\b(?:noindex|none)\b',str(a.get('content','')),re.I):self.indexable=False
        if tag=='meta' and str(a.get('http-equiv','')).lower()=='refresh':self.indexable=False


def metadata(data,url):
    try:
        m=Metadata();m.feed(data.decode('utf-8'));m.close()
    except (UnicodeError,ValueError) as exc:raise PendingLive('invalid HTML artifact') from exc
    if m.canonical!=[url] or not m.indexable:raise PendingLive('canonical/private/redirect artifact mismatch')
    return m


def sitemap(data):
    if data is None:raise PendingLive('missing sitemap')
    try:root=ET.fromstring(data)
    except ET.ParseError as exc:raise PendingLive('invalid sitemap') from exc
    if root.tag!=SITEMAP_NS+'urlset':raise PendingLive('invalid sitemap root')
    urls=[n.text for n in root.findall(SITEMAP_NS+'url/'+SITEMAP_NS+'loc')]
    if not urls or len(urls)!=len(set(urls)) or not all(valid_url(x) for x in urls):raise PendingLive('invalid or duplicate public canonical sitemap URL')
    return set(urls)


def semantic_sha(data,url):
    """Hash editorial bytes, not known shared chrome or resource/cache-busting tags.

    Preserve body, headings, titles, internal/content links, canonical/OGP, JSON-LD.
    HTML edits not in explicitly shared portions remain meaningful by default.
    Actual public GET verification always uses the complete artifact hash.
    """
    metadata(data,url)
    source=data.decode('utf-8')
    source=re.sub(r'<!-- studio:(header|footer|app|crumbs):start -->.*?<!-- studio:\1:end -->','',source,flags=re.S)
    # Generated 'other issues' footer changes when a different report is
    # released. It is navigation, not a revision of the original article.
    if source.count('<!-- studio:reading:tail -->')==1 and source.count('<!-- studio:reading:end -->')==1:
        source=re.sub(r'<!-- studio:reading:tail -->.*?<!-- studio:reading:end -->','',source,flags=re.S)
    source=re.sub(r'<(header|footer)\b[^>]*\bclass=["\']site-(?:header|footer)(?:\s[^"\']*)?["\'][^>]*>.*?</\1\s*>','',source,flags=re.S|re.I)
    source=re.sub(r'<link\b(?=[^>]*\brel=["\'](?:stylesheet|preload|modulepreload|preconnect|dns-prefetch|icon)["\'])[^>]*>','',source,flags=re.I)
    def script_ref(match):
        tag=match.group(0)
        attr=re.search(r'\bsrc=["\']([^"\']+)["\']',tag,re.I)
        resolved=urllib.parse.urlsplit(urllib.parse.urljoin(url,attr.group(1)))
        owned=resolved.scheme=='https' and resolved.netloc=='naojun.jp'
        if owned and resolved.path.lstrip('/') in SHARED_SCRIPTS and not re.search(r'\bdata-',tag,re.I):return ''
        # Preserve page-specific script/configuration, ignoring only the literal
        # cache-busting version; its actual committed bytes are hashed separately.
        if owned and re.fullmatch(r'v=[A-Za-z0-9._-]+',resolved.query):
            return tag[:attr.start(1)]+attr.group(1).split('?',1)[0]+tag[attr.end(1):]
        return tag
    source=re.sub(r'<script\b(?=[^>]*\bsrc=["\'])[^>]*>\s*</script\s*>',script_ref,source,flags=re.I|re.S)
    # Ignore generated dateModified timestamps when they alone change; publication
    # dates, content and source changes still remain in the hash.
    source=re.sub(r'<!-- naojun-discovery:start -->.*?<!-- naojun-discovery:end -->',lambda m:re.sub(r'("dateModified"\s*:\s*)"[^"]*"',r'\1""',m.group(0)),source,flags=re.S)
    source=source.strip()
    return digest(source.encode('utf-8'))


def dependencies(repo,commit,url,data):
    """Public material artifacts referenced by a page, not whole-site assets.

    Preserve page-local JS and the actual separate exam bank JSON datasets.
    Shared navigation/analytics JS and CSS changes are not SEO content changes.
    """
    m=metadata(data,url);paths=set()
    for src in m.scripts:
        target=urllib.parse.urlsplit(urllib.parse.urljoin(url,src))
        path=target.path.lstrip('/')
        if target.scheme=='https' and target.netloc=='naojun.jp' and path not in SHARED_SCRIPTS and safe_artifact(path):
            paths.add(path)
    # Current question banks use the common practice engine with an exam-code
    # data directory, not literal JSON links in HTML. Keep the scope explicit.
    exam=re.fullmatch(r'https://naojun\.jp/(cert|claude-cert)/([a-z0-9-]+)/',url)
    if exam:
        prefix=exam.group(1)+'/data/'+exam.group(2)+'/'
        for path in repo.tree_paths(commit,prefix):
            if path.startswith(prefix) and safe_artifact(path) and re.fullmatch(r'(?:meta|set[0-9]+|cases[0-9]+)\.json',path.removeprefix(prefix)):
                paths.add(path)
    results={}
    for path in sorted(paths):
        blob=repo.blob(commit,path)
        if blob is None:raise PendingLive('owned page dependency missing')
        results[path]=digest(blob)
    return results


def page_fingerprint(repo,commit,url,data):
    base=semantic_sha(data,url);deps=dependencies(repo,commit,url,data)
    return digest(json.dumps({'html':base,'dependencies':deps},sort_keys=True,separators=(',',':')).encode('utf-8'))



class GitRepo:
    def __init__(self,root=ROOT):self.root=Path(root)
    def run(self,*args,input=None,check=True):
        return subprocess.run(['git','-C',str(self.root),*args],input=input,stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=check,timeout=45)
    def head(self):return self.run('rev-parse','HEAD').stdout.decode().strip()
    def main(self):
        origin=self.run('remote','get-url','origin').stdout.decode().strip()
        if origin not in ('https://github.com/'+REPOSITORY,'https://github.com/'+REPOSITORY+'.git'):
            raise PendingLive('unexpected origin remote')
        result=self.run('ls-remote','--exit-code','origin','refs/heads/main').stdout.decode().strip().split()
        if len(result)!=2 or result[1]!='refs/heads/main' or not SHA.fullmatch(result[0]):raise PendingLive('current main unavailable')
        return result[0]
    def ancestor(self,old,new):return self.run('merge-base','--is-ancestor',old,new,check=False).returncode==0
    def clean(self):return not self.run('status','--porcelain','--untracked-files=no').stdout
    def commit_time(self,commit):
        if not SHA.fullmatch(commit):raise PendingLive('invalid timestamp revision')
        return self.run('show','-s','--format=%cI',commit).stdout.decode().strip()
    def blob(self,commit,path):
        if not SHA.fullmatch(commit) or not safe_artifact(path):raise PendingLive('invalid artifact reference')
        result=self.run('show',commit+':'+path,check=False)
        return result.stdout if result.returncode==0 else None
    def tree_paths(self,commit,prefix):
        if not SHA.fullmatch(commit) or not safe_artifact(prefix.rstrip('/')):raise PendingLive('invalid source path')
        return self.run('ls-tree','-r','--name-only','-z',commit,'--',prefix).stdout.decode().strip('\0').split('\0')
    def history_complete(self):
        return self.run('rev-parse','--is-shallow-repository').stdout.decode().strip()=='false'
    def identity_changes(self,commit,path,identity):
        if not SHA.fullmatch(commit) or not safe_artifact(path) or not re.fullmatch(r'[a-zA-Z0-9_-]{1,120}',identity):raise PendingLive('invalid historical identity')
        pattern=r'"id"[[:space:]]*:[[:space:]]*"'+identity+r'"'
        return self.run('log','--first-parent','--format=%H','-G',pattern,commit,'--',path).stdout.decode().splitlines()
    def path_history(self,old,new,paths,limit):
        if not SHA.fullmatch(old) or not SHA.fullmatch(new) or not paths or not all(safe_artifact(p) for p in paths) or type(limit) is not int or not 1<=limit<=100:
            raise PendingLive('invalid pending history scope')
        return self.run('log','--first-parent','--format=%H','-n',str(limit),old+'..'+new,'--',*paths).stdout.decode().splitlines()
    def historical_changes(self,first,commit,*paths):
        if not SHA.fullmatch(first) or not SHA.fullmatch(commit) or not all(safe_artifact(p) for p in paths):raise PendingLive('invalid historical scope')
        return self.run('log','--first-parent','--format=%H',first+'..'+commit,'--',*paths).stdout.decode().splitlines()
    def parent(self,commit):
        if not SHA.fullmatch(commit):raise PendingLive('invalid historical revision')
        result=self.run('rev-parse',commit+'^1',check=False)
        return result.stdout.decode().strip() if result.returncode==0 else None
    def changed_paths(self,old,new):
        return self.run('diff','--name-only','-z',old,new).stdout.decode().strip('\0').split('\0')


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):return None


def get_bytes(url,*,limit=MAX_BYTES):
    opener=urllib.request.build_opener(NoRedirect())
    req=urllib.request.Request(url,headers={'User-Agent':'NaoJun-Release-Verification/1.0','Accept-Encoding':'identity','Cache-Control':'no-cache'})
    try:
        with opener.open(req,timeout=12) as r:
            data=r.read(limit+1)
            if len(data)>limit:raise PendingLive('oversize public artifact')
            return r.status,r.url,data
    except urllib.error.HTTPError as exc:
        return exc.code,exc.url,b''


def metadata_unavailable(endpoint,category,*,status=None,headers=None):
    # Receipt.reason remains a string. Only internal labels, numeric status
    # and strictly numeric rate metadata are included: no URL, response body,
    # header values of other kinds, exception text, credential, or redirect target.
    fields=['official deployment metadata unavailable',f'endpoint={endpoint}',f'category={category}']
    if type(status) is int and 100<=status<=599:fields.append(f'http_status={status}')
    if headers is not None:
        for header,label,limit in (('X-RateLimit-Remaining','rate_remaining',10),('X-RateLimit-Reset','rate_reset',12)):
            value=headers.get(header)
            if isinstance(value,str) and re.fullmatch(r'[0-9]{1,'+str(limit)+r'}',value):
                fields.append(f'{label}={int(value)}')
    return PendingLive('; '.join(fields))


def github_api(path):
    # All endpoints below are public read-only metadata. The job's own
    # short-lived GITHUB_TOKEN, when provided, only moves these reads off the
    # anonymous per-IP quota shared by hosted runners. The only callers are
    # the three exact Page-evidence lookups. Classify the failing lookup
    # without exposing IDs/URLs, following redirects or replaying requests.
    # The existing natural slot is the next attempt.
    if path=='/deployments?environment=github-pages&per_page=1':endpoint='deployment_list'
    elif re.fullmatch(r'/deployments/[0-9]+/statuses',path):endpoint='deployment_status'
    elif re.fullmatch(r'/actions/runs/[0-9]+',path):endpoint='pages_run'
    else:raise PendingLive('unexpected metadata endpoint')
    url=API+path
    opener=urllib.request.build_opener(NoRedirect())
    req=urllib.request.Request(url,headers={'User-Agent':'NaoJun-Release-Verification/1.0','Accept-Encoding':'identity','Cache-Control':'no-cache'})
    token=os.environ.get('GITHUB_TOKEN')
    # url is always the fixed API origin; unredirected headers are never
    # forwarded to another location.
    if token:req.add_unredirected_header('Authorization','Bearer '+token)
    status=None;headers=None
    try:
        with opener.open(req,timeout=12) as r:
            status=r.status;headers=r.headers
            if r.url!=url or 300<=status<400:
                raise metadata_unavailable(endpoint,'redirect',status=status,headers=headers)
            if status!=200:
                raise metadata_unavailable(endpoint,'http_status',status=status,headers=headers)
            data=r.read(1024*1024+1)
            if len(data)>1024*1024:
                raise metadata_unavailable(endpoint,'oversize_response',status=status,headers=headers)
    except urllib.error.HTTPError as exc:
        error=metadata_unavailable(endpoint,'redirect' if 300<=exc.code<400 else 'http_status',status=exc.code,headers=exc.headers)
        exc.close()
        raise error from None
    except urllib.error.URLError as exc:
        category='timeout' if isinstance(exc.reason,TimeoutError) else 'network_error'
        raise metadata_unavailable(endpoint,category,status=status,headers=headers) from None
    except TimeoutError:
        raise metadata_unavailable(endpoint,'timeout',status=status,headers=headers) from None
    except (OSError,http.client.HTTPException):
        raise metadata_unavailable(endpoint,'network_error',status=status,headers=headers) from None
    try:return json.loads(data)
    except ValueError:raise metadata_unavailable(endpoint,'invalid_json',status=status,headers=headers) from None


def pages_bot_actor(actor):
    """The GitHub-owned Pages bot account. Workflow tokens act as
    github-actions[bot] and users as themselves, so neither matches."""
    return (isinstance(actor,dict) and actor.get('login')=='github-pages[bot]' and actor.get('type')=='Bot'
            and type(actor.get('id')) is int and actor['id']==52472962)


def delivery_only(path):
    return (path in ('AGENTS.md','README.md') or path.endswith('/PUBLISHER.md')
            or path.startswith(('docs/','scripts/','tests/','.github/')))


class Gate:
    def __init__(self,repo,current,deployed,deployment_id,run_id,fetch):
        self.repo=repo;self.main_sha=current;self.deployed_sha=deployed;self.deployment_id=deployment_id;self.run_id=run_id;self.fetch=fetch
        self.urls=sitemap(self.repo.blob(current,'sitemap.xml'))
        if self.repo.blob(current,'sitemap.xml')!=self.repo.blob(deployed,'sitemap.xml'):
            raise PendingLive('deployed sitemap differs from current main')
    @classmethod
    def open(cls,repo=None,environ=None,api=github_api,fetch=get_bytes):
        repo=repo or GitRepo();env=os.environ if environ is None else environ
        try:
            if env.get('GITHUB_ACTIONS')!='true' or env.get('GITHUB_REPOSITORY')!=REPOSITORY or env.get('GITHUB_REF')!='refs/heads/main' or env.get('GITHUB_EVENT_NAME') not in ('push','schedule','workflow_dispatch'):
                raise PendingLive('not trusted repository/main event')
            current=repo.head()
            if not SHA.fullmatch(current) or current!=env.get('GITHUB_SHA') or current!=repo.main() or not repo.clean():
                raise PendingLive('checked-out tree is not exact current main')
            deployments=api('/deployments?environment=github-pages&per_page=1')
            if not isinstance(deployments,list) or len(deployments)!=1:raise PendingLive('no latest official Pages deployment')
            dep=deployments[0];deployed=dep['sha'];dep_id=dep['id']
            if (type(dep_id) is not int or not SHA.fullmatch(deployed) or dep['ref']!='main' or dep['environment']!='github-pages'
                or not repo.ancestor(deployed,current)):
                raise PendingLive('untrusted Pages deployment')
            app=dep.get('performed_via_github_app')
            # Pages builds triggered by a bot-pushed commit report an explicit
            # null app; GitHub still records its own Pages bot as the creator.
            pages_bot=('performed_via_github_app' in dep and app is None and pages_bot_actor(dep.get('creator')))
            if not pages_bot:
                if app is None or isinstance(app,dict) and not app.get('slug'):
                    raise metadata_unavailable('deployment_list','app_identity_missing')
                if not isinstance(app,dict) or app.get('slug')!='github-pages':
                    raise metadata_unavailable('deployment_list','app_identity_untrusted')
            states=api(f'/deployments/{dep_id}/statuses')
            state=states[0] if isinstance(states,list) and states else {}
            if pages_bot and state and not pages_bot_actor(state.get('creator')):
                raise metadata_unavailable('deployment_status','app_identity_untrusted')
            if state.get('state')!='success' or state.get('environment')!='github-pages' or state.get('environment_url')!=SITE+'/':
                # A verified official deployment can be in its natural build
                # wait. A failure, absent metadata, or wrong environment is
                # not proof that a deployment is merely waiting.
                waiting=state.get('state') in ('queued','pending','in_progress') and state.get('environment')=='github-pages'
                raise PendingLive('latest Pages deployment not successful',expected_wait=waiting)
            match=re.fullmatch(r'https://github.com/'+re.escape(REPOSITORY)+r'/actions/runs/(\d+)/job/\d+',state.get('log_url',''))
            if not match:raise PendingLive('official Pages run missing')
            run_id=int(match.group(1));run=api(f'/actions/runs/{run_id}')
            if (run['id']!=run_id or run['path']!='dynamic/pages/pages-build-deployment' or run['event']!='dynamic' or run['head_branch']!='main'
                or run['head_sha']!=deployed or run['status']!='completed' or run['conclusion']!='success'
                or run['head_repository']['full_name']!=REPOSITORY or run['repository']['full_name']!=REPOSITORY):
                raise PendingLive('untrusted or unsuccessful Pages run')
            if deployed!=current and not all(delivery_only(p) for p in repo.changed_paths(deployed,current)):
                raise PendingLive('current public changes not yet deployed',expected_wait=True)
            return cls(repo,current,deployed,dep_id,run_id,fetch)
        except PendingLive:raise
        except (KeyError,TypeError,ValueError,AttributeError,IndexError,OSError,subprocess.SubprocessError,urllib.error.URLError) as exc:
            raise PendingLive('deployment/checkout evidence unavailable') from exc
    def ensure_current(self):
        try:
            if self.repo.main()!=self.main_sha or self.repo.head()!=self.main_sha or not self.repo.clean():
                raise PendingLive('main changed after verification')
        except (OSError,subprocess.SubprocessError) as exc:raise PendingLive('main evidence unavailable') from exc
    def verify_artifact(self,path):
        if not safe_artifact(path):raise PendingLive('invalid artifact path')
        expected=self.repo.blob(self.main_sha,path)
        if expected is None:raise PendingLive('expected source artifact missing')
        if self.repo.blob(self.deployed_sha,path)!=expected:raise PendingLive('deployed artifact differs from main',expected_wait=True)
        url=SITE+'/'+path
        if path.endswith('/index.html') or path=='index.html':url=SITE+'/'+path.removesuffix('index.html')
        try:status,final,actual=self.fetch(url)
        except (OSError,urllib.error.URLError,TimeoutError) as exc:raise PendingLive('public artifact unavailable') from exc
        if status!=200 or final!=url or actual!=expected:raise PendingLive('public artifact bytes/status mismatch')
        return expected
    def verify_page(self,url,*,source_path=None,include_card=False):
        if not valid_url(url) or url not in self.urls or url in SITE_ONLY:raise PendingLive('not an eligible public canonical target')
        data=self.verify_artifact(page_path(url));m=metadata(data,url)
        deps=dependencies(self.repo,self.main_sha,url,data)
        for path,expected in deps.items():
            if digest(self.verify_artifact(path))!=expected:raise PendingLive('public page dependency mismatch')
        if source_path is not None:
            if source_path not in SOURCE_FILES:raise PendingLive('untrusted campaign artifact')
            self.verify_artifact(source_path)
        if include_card:
            if len(m.og)!=1 or not isinstance(m.og[0],str) or not m.og[0].startswith(SITE+'/'):raise PendingLive('owned card evidence missing')
            image=m.og[0].removeprefix(SITE+'/')
            self.verify_artifact(image)
        return {'deployment_sha':self.deployed_sha,'main_sha':self.main_sha,'deployment_id':self.deployment_id,'run_id':self.run_id,'http_status':200,'sha256':digest(data),'dependency_count':len(deps),'dependency_manifest_sha256':digest(json.dumps(deps,sort_keys=True).encode())}
    def verify_removed(self,url,previous_sha,previous_artifact_sha):
        if (not valid_url(url) or url in SITE_ONLY or url in self.urls or not self.repo.ancestor(previous_sha,self.main_sha)
            or url not in sitemap(self.repo.blob(previous_sha,'sitemap.xml'))):
            raise PendingLive('not a previously public removed canonical target')
        old=self.repo.blob(previous_sha,page_path(url))
        if old is None or digest(old)!=previous_artifact_sha:raise PendingLive('previous canonical evidence missing')
        metadata(old,url)
        if self.repo.blob(self.main_sha,page_path(url)) is not None or self.repo.blob(self.deployed_sha,page_path(url)) is not None:
            raise PendingLive('removed URL still has a source artifact')
        try:status,final,_=self.fetch(url)
        except (OSError,urllib.error.URLError,TimeoutError) as exc:raise PendingLive('deleted URL unavailable') from exc
        if status not in (404,410) or final!=url:raise PendingLive('removed URL lacks exact 404/410 proof')
        return {'deployment_sha':self.deployed_sha,'main_sha':self.main_sha,'deployment_id':self.deployment_id,'run_id':self.run_id,'http_status':status,'sha256':None}
