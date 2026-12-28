"""Real first-issue/actual correction fixture and offline reservation edits."""
import datetime as dt
import json
from pathlib import Path
import subprocess
import tempfile
import unittest
import sys
import xml.etree.ElementTree as ET
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
import social_publish as p
import release_gate as g
INITIAL='685ae5f2a3a7aaf7e7b6c9b80804001b58fd866f'
CORRECTED='1faf7816c3729d6f56fbadf7e383ba85019453ca'
ADMISSIONS='9af338cd29e31c4e140e35d0753328f83adb517d'
INVESTMENT='08bc28b83c68c1c9c23bc29ccc3a896fd42d6386'
ATH='https://naojun.jp/ai-dev/daily/2026-12-28/'
NOW=dt.datetime(2026,12,29,11,tzinfo=dt.timezone.utc)
ITEM={'id':'fixture-20261228','url':'https://naojun.jp/works/example/','title':'Title','text':'Approved copy','not_before':'2026-12-28T18:30:00+09:00'}
class ActualHistoryTests(unittest.TestCase):
    def get(self,repo,sha,section):
        row=json.loads(repo.blob(sha,section+'/feed.json'))['entries'][0]
        return row,'https://naojun.jp/'+section+'/'+row['path']
    def test_actual_ai_dev_first_edition_and_same_id_correction_not_by_timestamp(self):
        repo=g.GitRepo(ROOT)
        a,u=self.get(repo,INITIAL,'ai-dev');b,v=self.get(repo,CORRECTED,'ai-dev')
        self.assertEqual(u,v);self.assertEqual(u,ATH)
        self.assertEqual(a['id'],b['id'])
        self.assertEqual(a['first_published_at'],b['first_published_at'])
        self.assertGreater(p.dt(a['updated_at']),p.dt(a['first_published_at']))
        self.assertEqual(p.PublicationHistory(repo,INITIAL).standing('ai-dev',a,u)['_record_anchor'],'2026-12-28')
        self.assertIsNone(p.PublicationHistory(repo,CORRECTED).standing('ai-dev',b,u))
        ns='{http://www.w3.org/2005/Atom}'
        def atom(sha):
            result=ET.fromstring(repo.blob(sha,'feed.xml'))
            return [e.findtext(ns+'published') for e in result.findall(ns+'entry') if e.findtext(ns+'id')==ATH]
        self.assertEqual(len(atom(INITIAL)),1);self.assertEqual(len(atom(CORRECTED)),1)
        self.assertNotEqual(atom(INITIAL),atom(CORRECTED))  # renderer's known issue, not new campaign.
    def test_real_admissions_and_investment_first_edition_still_eligible(self):
        r=g.GitRepo(ROOT)
        for rev,section in ((ADMISSIONS,'admissions'),(INVESTMENT,'investment')):
            row,url=self.get(r,rev,section)
            with self.subTest(section=section):self.assertIsNotNone(p.PublicationHistory(r,rev).standing(section,row,url))

class ExplicitHistoryTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.root=Path(self.temp.name);self.repo=g.GitRepo(self.root)
        self.git('init');self.git('config','user.name','fixture');self.git('config','user.email','fixture@example.invalid')
        (self.root/'content').mkdir()
    def tearDown(self):self.temp.cleanup()
    def git(self,*args):return self.repo.run(*args).stdout.decode().strip()
    def commit(self,item):
        (self.root/'content/social.json').write_text(json.dumps({'items':[item]},indent=2))
        self.git('add','content/social.json');self.git('commit','-m','fixture change')
        return self.git('rev-parse','HEAD')
    def test_schedule_change_preserves_original_key_and_reconciles_legacy_before_post(self):
        self.commit(ITEM);changed={**ITEM,'not_before':'2026-12-29T18:30:00+09:00'};head=self.commit(changed)
        bound=p.PublicationHistory(self.repo,head).explicit(changed)
        self.assertEqual(p.record_key(bound),p.record_key(ITEM))
        legacy=p.record_key(changed);self.assertNotEqual(legacy,p.record_key(bound))
        self.assertIn(changed['not_before'],bound['_legacy_anchors'])
        self.assertEqual(p.select_pending([bound],[],dt.datetime(2026,12,29,9,tzinfo=dt.timezone.utc)),[])
        calls=[]
        def request(endpoint,payload=None,token=None):
            calls.append(endpoint)
            if 'getRecord?' in endpoint and legacy in endpoint:
                return {'uri':'at://did:plc:test/'+p.COLLECTION+'/'+legacy,'value':{'text':'Existing '+ITEM['url']}}
            if 'getRecord?' in endpoint:raise p.RecordMissing()
            raise AssertionError('new post forbidden')
        result=p.publish_one(p.Client('https://fixture.invalid',request=request),'t','did:plc:test',bound,NOW)
        self.assertEqual(result['status'],'already_published')
        self.assertEqual(len(calls),2)
        self.assertTrue(all('getRecord?' in c for c in calls))
    def test_changed_canonical_or_current_payload_or_incomplete_history_holds(self):
        first=self.commit(ITEM)
        h=p.PublicationHistory(self.repo,first)
        with self.assertRaises(p.PublicationUncertain):h.explicit({**ITEM,'text':'unapproved change'})
        corrected={**ITEM,'url':'https://naojun.jp/works/other/'}
        head=self.commit(corrected)
        with self.assertRaises(p.PublicationUncertain):p.PublicationHistory(self.repo,head).explicit(corrected)
        from unittest.mock import patch
        with patch.object(self.repo,'history_complete',return_value=False):
            with self.assertRaises(p.PublicationUncertain):p.PublicationHistory(self.repo,head).explicit(corrected)

if __name__=='__main__':unittest.main()
