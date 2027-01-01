"""Offline release evidence classification. No real network or publishing."""
import io
import http.client
import json
import pathlib
import sys
import unittest
import urllib.error
from unittest.mock import patch
from email.message import Message

ROOT=pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
import release_gate as g
from test_social_release_gate import Repo, ENV, api, response, B

LIST='/deployments?environment=github-pages&per_page=1'
DEPS='/deployments/12/statuses'
RUN='/actions/runs/34'
SECRET='private-example-token-NEVER-RECORD'

class Response:
    def __init__(self,url,body=b'{}',status=200,headers=None):
        self.url=url
        self.status=status
        self.headers=headers or Message()
        self.body=io.BytesIO(body)
    def read(self,n=-1):return self.body.read(n)
    def __enter__(self):return self
    def __exit__(self,*_):pass

def headers(**kwargs):
    h=Message()
    for k,v in kwargs.items():h[k.replace('_','-')]=str(v)
    return h

def http_error(path,status,h=None):
    return urllib.error.HTTPError(g.API+path,status,SECRET,h or Message(),io.BytesIO(SECRET.encode()))

class ReleaseMetadataAuthentication(unittest.TestCase):
    def sent(self,env):
        with patch.dict(g.os.environ,env,clear=True),patch.object(g.urllib.request,'build_opener') as opener:
            opener.return_value.open.return_value=Response(g.API+LIST,b'[]')
            self.assertEqual(g.github_api(LIST),[])
            return opener.call_args[0],opener.return_value.open.call_args[0][0]
    def test_job_token_is_sent_only_to_the_api_and_never_redirected(self):
        handlers,request=self.sent({'GITHUB_TOKEN':SECRET})
        self.assertEqual(request.full_url,g.API+LIST)
        self.assertTrue(request.full_url.startswith('https://api.github.com/'))
        self.assertEqual(request.unredirected_hdrs.get('Authorization'),'Bearer '+SECRET)
        self.assertNotIn('Authorization',request.headers)
        self.assertIsInstance(handlers[0],g.NoRedirect)
    def test_without_token_reads_stay_anonymous(self):
        for env in ({},{'GITHUB_TOKEN':''}):
            _,request=self.sent(env)
            self.assertIsNone(request.get_header('Authorization'))

class ReleaseMetadataDiagnostics(unittest.TestCase):
    def issue(self,path,side_effect,expect,not_expected=()):
        with patch.object(g.urllib.request,'build_opener') as opener:
            opener.return_value.open.side_effect=side_effect if isinstance(side_effect,Exception) else None
            if not isinstance(side_effect,Exception):opener.return_value.open.return_value=side_effect
            with self.assertRaises(g.PendingLive) as ctx:g.github_api(path)
            message=str(ctx.exception)
            self.assertFalse(ctx.exception.expected_wait)
            for fragment in expect:self.assertIn(fragment,message)
            for forbidden in (SECRET,'https://','per_page','?','Authorization',*not_expected):self.assertNotIn(forbidden,message)
            self.assertEqual(opener.return_value.open.call_count,1)
            req=opener.return_value.open.call_args.args[0]
            self.assertEqual(req.get_method(),'GET')
            self.assertNotIn('Authorization',req.headers)
            self.assertEqual(req.full_url,g.API+path)
            return message

    def test_rate_limited_get_is_classified_once_and_sanitized(self):
        h=headers(x_ratelimit_remaining='0',x_ratelimit_reset='1798600466',location='https://example.test/?token='+SECRET)
        self.issue(LIST,http_error(LIST,403,h),('endpoint=deployment_list','category=http_status','http_status=403','rate_remaining=0','rate_reset=1798600466'))
        # Malformed/intentionally hostile metadata is omitted entirely.
        h=headers(x_ratelimit_remaining=SECRET,x_ratelimit_reset='abc'+SECRET)
        self.issue(DEPS,http_error(DEPS,429,h),('endpoint=deployment_status','category=http_status','http_status=429'),('rate_remaining=','rate_reset='))

    def test_statuses_5xx_do_not_blindly_repeat_or_assume_a_normal_wait(self):
        self.issue(RUN,http_error(RUN,503),('endpoint=pages_run','category=http_status','http_status=503'))

    def test_redirect_does_not_disclose_destination_or_follow(self):
        h=headers(location='https://example.test/?token='+SECRET)
        self.issue(DEPS,http_error(DEPS,302,h),('endpoint=deployment_status','category=redirect','http_status=302'))
        self.issue(DEPS,Response('https://example.test/?token='+SECRET),('endpoint=deployment_status','category=redirect','http_status=200'))

    def test_timeout_and_network_error_are_distinct_without_raw_exception(self):
        self.issue(RUN,TimeoutError(SECRET),('endpoint=pages_run','category=timeout'))
        self.issue(LIST,urllib.error.URLError(TimeoutError(SECRET)),('endpoint=deployment_list','category=timeout'))
        self.issue(DEPS,urllib.error.URLError(SECRET),('endpoint=deployment_status','category=network_error'))

    def test_partial_body_and_body_timeout_classify_known_status_without_body(self):
        for error,category in ((http.client.IncompleteRead(SECRET.encode()),'network_error'),(TimeoutError(SECRET),'timeout')):
            with self.subTest(category=category):
                r=Response(g.API+RUN,headers=headers(x_ratelimit_remaining='8'))
                def failed_read(_):raise error
                r.read=failed_read
                self.issue(RUN,r,('endpoint=pages_run','category='+category,'http_status=200','rate_remaining=8'))

    def test_invalid_and_oversized_metadata_have_safe_reasons(self):
        self.issue(RUN,Response(g.API+RUN,SECRET.encode()),('endpoint=pages_run','category=invalid_json'))
        self.issue(RUN,Response(g.API+RUN,b'x'*(1024*1024+1)),('endpoint=pages_run','category=oversize_response'))

    def test_good_json_request_stays_unauthenticated_and_unchanged(self):
        with patch.object(g.urllib.request,'build_opener') as opener:
            opener.return_value.open.return_value=Response(g.API+RUN,b'{"id":34}')
            self.assertEqual(g.github_api(RUN),{'id':34})
            req=opener.return_value.open.call_args.args[0]
            self.assertEqual(req.get_method(),'GET')
            self.assertNotIn('Authorization',req.headers)

    def test_missing_app_metadata_never_authorizes_live_or_delivery(self):
        for value in (None,{},'unknown',{'slug':'unknown'}):
            for missing in (False,True):
                paths=[]
                def injected(path):
                    paths.append(path)
                    d=api(B)(path)
                    if path==LIST:
                        if missing:d[0].pop('performed_via_github_app')
                        else:d[0]['performed_via_github_app']=value
                    return d
                with self.assertRaises(g.PendingLive) as ctx:
                    g.Gate.open(Repo(),ENV,injected,lambda _:self.fail('must not access live'))
                message=str(ctx.exception)
                self.assertIn('endpoint=deployment_list',message)
                expected='app_identity_missing' if missing or value is None or value=={} else 'app_identity_untrusted'
                self.assertIn('category='+expected,message)
                self.assertFalse(ctx.exception.expected_wait)
                self.assertEqual(paths,[LIST])

    def test_unexpected_path_is_not_requested_or_logged(self):
        with patch.object(g.urllib.request,'build_opener') as opener:
            with self.assertRaises(g.PendingLive) as ctx:g.github_api('/deployments?token='+SECRET)
            self.assertNotIn(SECRET,str(ctx.exception))
            opener.assert_not_called()

if __name__=='__main__':unittest.main()
