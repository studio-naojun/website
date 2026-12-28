import datetime
import json
import pathlib
import sys
import tempfile
import unittest
from unittest.mock import patch
from urllib.error import URLError
ROOT=pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
import social_publish as p
from release_gate import PendingLive

NOW=datetime.datetime(2026,12,28,8,tzinfo=datetime.timezone.utc)
U='https://naojun.jp/works/example/'
ITEM={'id':'approved-example','url':U,'title':'Title','text':'Useful text','topic':'works'}

class SocialGateTests(unittest.TestCase):
    def test_no_auth_or_post_when_deployment_not_verified(self):
        with patch.object(p.Gate,'open',side_effect=PendingLive('old deployment')),patch.object(p,'Client') as client,patch.object(p,'write_result') as receipt:
            code=p.main([],environ={'BSKY_HANDLE':'example','BSKY_APP_PASSWORD':'test'},root=ROOT,now=NOW)
            self.assertEqual(code,0);client.assert_not_called()
            self.assertEqual(receipt.call_args.args[0]['status'],'pending_live')
    def test_explicit_and_standing_sources_only_and_correction_hiatus_excluded(self):
        with tempfile.TemporaryDirectory() as temp:
            r=pathlib.Path(temp)
            (r/'content').mkdir();(r/'admissions').mkdir();(r/'ai-dev').mkdir();(r/'investment').mkdir()
            blocked='https://naojun.jp/ai-dev/daily/2026-12-28/'
            (r/'content/social.json').write_text(json.dumps({'items':[ITEM,{**ITEM,'id':'correction-test','url':blocked}]}))
            row={'id':'daily-2026-12-28','path':'daily/2026-12-28/','title':'Correction','published_at':'2026-12-28','first_published_at':'2026-12-28','updated_at':'2026-12-28T14:00:00+09:00','correction':True}
            (r/'ai-dev/feed.json').write_text(json.dumps({'entries':[row]}))
            (r/'investment/feed.json').write_text(json.dumps({'entries':[{'id':'weekly-hold','path':'weekly/hold/','title':'Hold','published_at':'2026-12-28','status':'hiatus'}]}))
            (r/'admissions/feed.json').write_text(json.dumps({'entries':[{'id':'weekly-2026-12-28','path':'weekly/2026-12-28/','title':'First','published_at':'2026-12-28','summary':'Details'}]}))
            result=p.load_candidates(r,NOW)
            self.assertEqual({x['id'] for x in result},{ITEM['id'],'admissions-weekly-2026-12-28'})
            self.assertEqual({x['_source_path'] for x in result},{'content/social.json','admissions/feed.json'})
    def test_canonical_legacy_slash_index_and_utm_dedup_preserves_key(self):
        key=p.record_key(ITEM)
        for old in (U.rstrip('/'),U+'index.html',U+'?utm_source=x#tab',U.replace('https:','http:')):
            rows=[{'uri':'at://did/x/old','value':{'text':'Old '+old,'createdAt':'2026-12-27T10:00:00Z'}}]
            self.assertEqual(p.select_pending([ITEM],rows,NOW),[])
        self.assertEqual(p.record_key(ITEM),key)
    def test_exact_card_and_source_gate_before_single_post(self):
        from unittest.mock import Mock
        gate=Mock();gate.verify_page.side_effect=PendingLive('old public artifact')
        client=Mock();client.request.return_value={'did':p.OWNER_DID,'accessJwt':'fixture'};client.history.return_value=[]
        item={**ITEM,'_source_path':'content/social.json'}
        with patch.object(p.Gate,'open',return_value=gate),patch.object(p,'Client',return_value=client),patch.object(p,'load_candidates',return_value=[item]),patch.object(p,'publish_one') as send,patch.object(p,'write_result') as receipt:
            p.main([],environ={'BSKY_HANDLE':'example','BSKY_APP_PASSWORD':'fixture'},root=ROOT,now=NOW)
            send.assert_not_called();gate.verify_page.assert_called_once_with(U,source_path='content/social.json',include_card=True)
            self.assertEqual(receipt.call_args.args[0]['status'],'pending_live')
        gate=Mock();gate.verify_page.return_value={'run_id':1,'sha256':'a'*64};client=Mock();client.request.return_value={'did':p.OWNER_DID,'accessJwt':'fixture'};client.history.return_value=[]
        with patch.object(p.Gate,'open',return_value=gate),patch.object(p,'Client',return_value=client),patch.object(p,'load_candidates',return_value=[item]),patch.object(p,'publish_one',return_value={'status':'published'}) as send,patch.object(p,'write_result') as receipt:
            p.main([],environ={'BSKY_HANDLE':'example','BSKY_APP_PASSWORD':'fixture'},root=ROOT,now=NOW)
            send.assert_called_once()
            self.assertEqual(send.call_args.kwargs['prewrite'],gate.ensure_current)
            self.assertEqual(receipt.call_args.args[0]['status'],'published')
    def test_future_explicit_and_hiatus_are_not_eligible(self):
        self.assertEqual(p.select_pending([{**ITEM,'published_at':'2026-12-29'}],[],NOW),[])
        self.assertFalse(p.valid_item({**ITEM,'status':'hiatus'}))
        self.assertTrue(p.valid_item({**ITEM,'updated_at':'2026-12-28T15:00:00+09:00'})) # time field alone is not correction proof
    def test_unapproved_arbitrary_page_or_missing_history_never_posts(self):
        from unittest.mock import Mock
        gate=Mock()
        client=Mock();client.request.return_value={'did':p.OWNER_DID,'accessJwt':'fixture'};client.history.return_value=[]
        env={'BSKY_HANDLE':'example','BSKY_APP_PASSWORD':'fixture'}
        with patch.object(p.Gate,'open',return_value=gate),patch.object(p,'Client',return_value=client),patch.object(p,'load_candidates',return_value=[ITEM]),patch.object(p,'publish_one') as send,patch.object(p,'write_result'):
            p.main([],environ=env,root=ROOT,now=NOW)
            send.assert_not_called();gate.verify_page.assert_not_called()
        for response in ({}, {'records':[{'uri':'at://other','value':{}}]}):
            with self.assertRaises(p.PublicationUncertain):p.Client('https://fixture.invalid',request=lambda *a,**k:response).history(p.OWNER_DID,'token')
        with self.assertRaises(p.PublicationUncertain):p.publication_slot([{'value':{}}],NOW)
    def test_existing_record_wrong_id_or_target_stops_without_post(self):
        calls=[]
        def request(endpoint,payload=None,token=None):
            calls.append(endpoint)
            return {'uri':'at://did:plc:test/'+p.COLLECTION+'/'+p.record_key(ITEM),'value':{'text':'Wrong https://naojun.jp/other/'}}
        with self.assertRaises(p.PublicationUncertain):p.publish_one(p.Client('https://fixture.invalid',request=request),'t','did:plc:test',ITEM,NOW)
        self.assertEqual(len(calls),1)
    def test_recheck_after_deterministic_record_before_post(self):
        calls=[]
        def request(endpoint,payload=None,token=None):
            calls.append(endpoint)
            if 'getRecord?' in endpoint:raise p.RecordMissing()
            raise AssertionError('must not POST')
        def stale():raise PendingLive('main changed')
        with self.assertRaises(PendingLive):p.publish_one(p.Client('https://example.invalid',request=request),'t','did:plc:test',ITEM,NOW,prewrite=stale)
        self.assertEqual(len(calls),1)

if __name__=='__main__':unittest.main()
