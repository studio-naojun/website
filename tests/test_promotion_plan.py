import copy
import json
import pathlib
import unittest
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'docs' / 'promotion'))
import validate_plan as v

DATE = '2026-12-28T14:30:00+09:00'
CANONICAL = 'https://naojun.jp/works/example/'


def plan():
    return {
        'schema_version': 1, 'template': False, 'release_id': 'example-20261228',
        'kind': 'new', 'topic': 'works', 'owner': 'Dot', 'audience': 'Example readers',
        'user_value': 'One concrete useful task', 'canonical_url': CANONICAL,
        'web_only': False, 'skip_reason': None, 'max_extra_cost_yen': 0,
        'live': None,
        'discovery': {'mode':'changed_urls','changed_urls':[CANONICAL], 'reason':None,
                      'indexnow_receipt':None, 'gsc':{'verdict':'unknown','checked_at_jst':None},
                      'google_request':None},
        'channels': [{'medium':'bluesky','account':'@naojun.jp','format':'post',
                      'state':'planned','copy':'Example-only helpful introduction',
                      'utm_url':CANONICAL+'?utm_source=bluesky&utm_medium=organic_social&utm_campaign=example-20261228',
                      'not_before_jst':None,'approval':None,'receipt':None,'reason':None}],
        'measurement': {'coverage':'tracked','reason':None,'baseline_at_jst':None,'checks':[
            {'days':7,'status':'planned','observed_at_jst':None,'metrics':{'site_pv':None,'utm_landings':None},'reason':None},
            {'days':28,'status':'planned','observed_at_jst':None,'metrics':{'site_pv':None,'utm_landings':None},'reason':None}]}
    }


def live(p):
    p['live']={'main_sha':'a'*40,'pages_head_sha':'a'*40,'pages_run_id':123,'pages_status':'success',
               'http_status':200,'canonical_url':p['canonical_url'],'expected_sha256':'b'*64,'live_sha256':'b'*64,
               'checked_at_jst':DATE, 'additional_targets':[]}
    return p


def approve(p):
    item=p['channels'][0];item['state']='approved';item['approval']={
        'authority':'jun','reference':'example-private-reference','approved_at_jst':DATE,
        'payload_sha256':v.payload_digest(p,item)}
    return p


class PromotionPlanTests(unittest.TestCase):
    def assertInvalid(self, p, message):
        errors=v.validate(p)
        self.assertTrue(any(message in e for e in errors),errors)

    def test_draft_requires_no_publication_or_permission(self):
        self.assertEqual(v.validate(plan()),[])

    def test_incomplete_plan_requires_explicit_skip(self):
        p=plan();p['channels']=[];self.assertInvalid(p,'explicit skip')
        p['skip_reason']='No suitable audience';self.assertEqual(v.validate(p),[])

    def test_default_skip_classes_and_web_only_never_schedule(self):
        for kind in ('correction','minor','technical','hiatus','private'):
            p=plan();p['kind']=kind
            with self.subTest(kind=kind):self.assertInvalid(p,'must skip external')
        p=plan();p['web_only']=True;self.assertInvalid(p,'must skip external')
        p['channels']=[];p['skip_reason']='Site only';self.assertEqual(v.validate(p),[])

    def test_private_hiatus_explicitly_skip_and_do_not_record_private_url(self):
        p=plan();p.update(kind='private',canonical_url=None,channels=[],skip_reason='Private only')
        p['discovery']={'mode':'skip','changed_urls':[],'reason':'Private only','indexnow_receipt':None,'gsc':{'verdict':'not_applicable','checked_at_jst':None},'google_request':None}
        p['measurement']['coverage']='excluded';p['measurement']['reason']='Not public'
        for c in p['measurement']['checks']:c.update(status='excluded',reason='Not public')
        self.assertEqual(v.validate(p),[])
        p['canonical_url']='https://private.example.org/';self.assertInvalid(p,'canonical_url must be null')

    def test_only_owned_canonical_without_alias_or_parameters(self):
        for url in ('http://naojun.jp/','https://naojun.jp.evil.test/','https://person@naojun.jp/','https://naojun.jp/x/?utm_source=x',
                    'https://naojun.jp/x/#y','https://naojun.jp/x/../y/','https://naojun.jp/x/%2e%2e/y/','https://naojun.jp/x//y/','https://naojun.jp/x/<bad>/','https://naojun.jp/x/\u007f/'):
            p=plan();p['canonical_url']=url
            with self.subTest(url=url):self.assertInvalid(p,'canonical_url')

    def test_exact_utm_and_channel_account_required(self):
        p=plan();p['channels'][0]['utm_url']=CANONICAL+'?utm_source=x&utm_medium=organic_social&utm_campaign=x';self.assertInvalid(p,'utm_url')
        p=plan();p['channels'][0]['utm_url']+='&utm_source=bluesky';self.assertInvalid(p,'utm_url')
        p=plan();p['channels'][0]['utm_url']=p['channels'][0]['utm_url'].replace('bluesky','blues%6by');self.assertInvalid(p,'utm_url')
        p=plan();p['channels'][0]['account']='@other.jp';self.assertInvalid(p,'account')
        p=plan();p['channels'][0].update(medium='x',account='@naojun_security');self.assertInvalid(p,'topic/account')

    def test_no_duplicate_medium_even_with_different_utm(self):
        p=plan();p['channels'].append(copy.deepcopy(p['channels'][0]));p['channels'][1]['utm_url']=p['channels'][1]['utm_url'].replace('example-20261228','different-campaign');self.assertInvalid(p,'duplicate medium')

    def test_preapproval_does_not_equate_to_release(self):
        p=approve(plan());self.assertEqual(v.validate(p),[])
        p['channels'][0]['state']='scheduled';self.assertInvalid(p,'verified LIVE')
        p['channels'][0]['state']='published';self.assertInvalid(p,'verified LIVE')

    def test_exact_live_sha_canonical_and_bytes(self):
        p=live(approve(plan()));self.assertEqual(v.validate(p),[])
        for key,bad in [('main_sha','c'*40),('live_sha256','d'*64),('http_status',404),('pages_status','failure'),('canonical_url','https://naojun.jp/other/')]:
            q=copy.deepcopy(p);q['live'][key]=bad
            with self.subTest(key=key):self.assertInvalid(q,'live.')

    def test_approval_content_scope_and_time_bound(self):
        p=approve(plan());self.assertEqual(v.validate(p),[])
        p['channels'][0]['copy']+=' changed';self.assertInvalid(p,'approval digest')
        p=approve(plan());p['channels'][0]['not_before_jst']='2026-12-29T12:00:00+09:00';self.assertInvalid(p,'approval digest')
        p=plan();p['channels'][0]['state']='approved';self.assertInvalid(p,'approval')

    def test_standing_authority_only_existing_series_bsky_new_issue(self):
        p=plan();p.update(topic='ai-dev',release_id='ai-dev-daily-2026-12-28',canonical_url='https://naojun.jp/ai-dev/daily/2026-12-28/')
        p['discovery']['changed_urls']=[p['canonical_url']];c=p['channels'][0];c['utm_url']=p['canonical_url']+'?utm_source=bluesky&utm_medium=organic_social&utm_campaign=ai-dev-daily-2026-12-28';c['state']='approved';c['approval']={'authority':'standing_series','reference':'existing-series-bluesky-policy','approved_at_jst':None,'payload_sha256':v.payload_digest(p,c)}
        self.assertEqual(v.validate(p),[])
        p['topic']='works';self.assertInvalid(p,'standing policy')
        p['topic']='ai-dev';p['canonical_url']='https://naojun.jp/ai-dev/other/';self.assertInvalid(p,'standing policy')
        p['canonical_url']='https://naojun.jp/ai-dev/daily/2026-12-28/';p['release_id']='wrong-issue';self.assertInvalid(p,'standing policy')
        p['canonical_url']='https://naojun.jp/ai-dev/daily/2026-99-99/';p['release_id']='ai-dev-daily-2026-99-99';self.assertInvalid(p,'standing policy')

    def test_scheduled_and_published_need_real_distinct_receipt_shape(self):
        p=live(approve(plan()));c=p['channels'][0];c['state']='scheduled';self.assertInvalid(p,'receipt')
        c['not_before_jst']='2026-12-29T18:30:00+09:00';c['approval']['payload_sha256']=v.payload_digest(p,c)
        c['receipt']={'id':'example-queue-id','readback_at_jst':DATE,'scheduled_for_jst':c['not_before_jst'],'public_url':None,'published_at_jst':None}
        self.assertEqual(v.validate(p),[])
        c['state']='published';self.assertInvalid(p,'public receipt')
        c['receipt'].update(public_url='https://bsky.app/profile/naojun.jp/post/example',published_at_jst='2026-12-29T18:30:00+09:00',readback_at_jst='2026-12-29T18:31:00+09:00');self.assertEqual(v.validate(p),[])
        c['receipt']['public_url']='https://example.net/unrelated';self.assertInvalid(p,'public receipt')
        c['receipt']['public_url']='https://bsky.app/profile/other.example/post/example';self.assertInvalid(p,'public receipt')

    def test_unknown_delivery_requires_reason_not_another_send(self):
        p=approve(plan());p['channels'][0]['state']='unknown';p['channels'][0]['reason']='Lost response';self.assertInvalid(p,'verified LIVE')
        p=live(approve(plan()));p['channels'][0]['state']='unknown';self.assertInvalid(p,'reason')
        p['channels'][0]['reason']='Response lost, reconcile existing post before retry';self.assertEqual(v.validate(p),[])

    def test_discovery_receipt_means_accepted_not_indexed(self):
        p=plan();p['discovery']['indexnow_receipt']={'http_status':200,'checked_at_jst':DATE,'urls':[CANONICAL]};self.assertInvalid(p,'verified LIVE')
        live(p);self.assertEqual(v.validate(p),[]);p['discovery']['indexnow_receipt']['urls']=['https://naojun.jp/other/'];self.assertInvalid(p,'changed URLs')
        p=plan();p['discovery']['gsc']['verdict']='indexed';self.assertInvalid(p,'gsc.checked_at_jst')
        p['discovery']['gsc']['checked_at_jst']=DATE;self.assertEqual(v.validate(p),[])

    def test_google_request_is_owner_ui_only_once_after_live(self):
        p=plan();p['discovery']['google_request']={'method':'indexing_api','requested_at_jst':DATE,'approval_reference':'example','urls':[CANONICAL]};self.assertInvalid(p,'owner UI')
        p['discovery']['google_request']['method']='search_console_ui';self.assertInvalid(p,'verified LIVE')
        live(p);self.assertEqual(v.validate(p),[]);p['discovery']['google_request']['urls']=[CANONICAL,CANONICAL];self.assertInvalid(p,'requested URLs')

    def test_every_notified_url_needs_exact_live_artifact(self):
        p=live(plan());extra='https://naojun.jp/other/'
        p['discovery']['changed_urls'].append(extra)
        p['discovery']['indexnow_receipt']={'http_status':202,'checked_at_jst':DATE,'urls':[CANONICAL,extra]}
        self.assertInvalid(p,'all notified URLs')
        p['live']['additional_targets']=[{'canonical_url':extra,'http_status':200,'expected_sha256':'c'*64,'live_sha256':'c'*64,'checked_at_jst':DATE}]
        self.assertEqual(v.validate(p),[])
        p['live']['additional_targets'][0]['live_sha256']='d'*64;self.assertInvalid(p,'live.additional')

    def test_explicit_approval_cannot_post_before_actual_approval(self):
        p=live(approve(plan()));c=p['channels'][0];c['state']='published'
        c['approval']['approved_at_jst']='2026-12-29T18:00:00+09:00'
        c['receipt']={'id':'example-id','readback_at_jst':DATE,'scheduled_for_jst':None,'public_url':'https://bsky.app/profile/naojun.jp/post/example','published_at_jst':DATE}
        self.assertInvalid(p,'approval time')

    def test_free_cost_and_observation_unknown_not_zero(self):
        p=plan();p['max_extra_cost_yen']=1;self.assertInvalid(p,'zero extra cost')
        p=plan();check=p['measurement']['checks'][0];check.update(status='unknown',reason='Metric not accessible',metrics={'site_pv':0});self.assertInvalid(p,'unknown')
        check['metrics']['site_pv']=None;self.assertEqual(v.validate(p),[])
        check.update(status='observed',observed_at_jst=DATE,metrics={'site_pv':0},reason=None);self.assertInvalid(p,'baseline')

    def test_template_is_not_an_actual_release_plan(self):
        p=json.loads((ROOT/'docs/promotion/distribution-plan.template.json').read_text());self.assertInvalid(p,'template');self.assertEqual(v.validate(p,allow_template=True),[]); self.assertTrue(v.validate(plan(),allow_template=True))

    def test_duplicate_json_fields_rejected(self):
        with self.assertRaises(ValueError):v.load_json('{"kind":"new","kind":"private"}')


if __name__=='__main__':unittest.main()
