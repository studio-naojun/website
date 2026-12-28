"""Regression checks for future content updates; no network or browser required."""
import copy
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]

class StudioContractTest(unittest.TestCase):
    def setUp(self):
        self.assertTrue((ROOT/'scripts/sync_studio.py').exists(), 'Shared studio synchronizer must exist')
        spec=importlib.util.spec_from_file_location('studio', ROOT/'scripts/sync_studio.py')
        self.module=importlib.util.module_from_spec(spec);spec.loader.exec_module(self.module)

    def test_new_work_updates_catalogue_count_and_home_consistently(self):
        data=self.module.load_works(ROOT)
        item=copy.deepcopy(next(w for w in data if w['category']=='game'))
        item.pop('specimen',None);item.update(id='future-work', title='新作 & 試作', featured=True)
        data.append(item)
        catalogue=self.module.render_shelves(ROOT,data,False)
        home=self.module.render_shelves(ROOT,data,True)
        self.assertIn('新作 &amp; 試作',catalogue)
        self.assertIn('新作 &amp; 試作',home)
        self.assertEqual(catalogue.count('data-work-id='),len(data))
        self.assertIn(f'>{len(data)}件</p>',self.module.render_filter(data))

    def test_pickup_follows_the_registry(self):
        data=self.module.load_works(ROOT)
        item=next(w for w in data if w['id']=='claude-cert')
        block=self.module.render_pickup(data,{'pickup_id':'claude-cert'})
        self.assertIn(f'href="{item["href"]}"',block)
        self.assertIn(item['title'],block)
        self.assertEqual(self.module.render_pickup(data,{}),'')
        with self.assertRaises(ValueError):self.module.render_pickup(data,{'pickup_id':'missing'})

    def test_cert_entry_uses_one_registry_pickup_and_four_clear_destinations(self):
        data=self.module.load_works(ROOT)
        config=self.module.site_config(ROOT)
        self.assertEqual(config['pickup_id'],'cert')
        block=self.module.render_pickup(data,config)
        self.assertEqual(block.count('class="ns-pickup"'),1)
        for href in ('/cert/','/cert/ai-901/','/cert/genai-leader/','/claude-cert/'):
            self.assertEqual(block.count(f'href="{href}"'),1)
            self.assertTrue((ROOT/href.strip('/')/'index.html').is_file())
        for term in ('7試験','2,375問','無料','登録不要','非公式','AI-901','Generative AI Leader','Claude'):
            self.assertIn(term,block)
        # Other registered pickups retain the existing single-destination component.
        other=self.module.render_pickup(data,{'pickup_id':'claude-cert'})
        self.assertNotIn('href="/cert/ai-901/"',other)

    def test_ai_dev_index_cert_entry_is_generated_without_extra_rows(self):
        path=ROOT/'ai-dev/index.html'
        source=path.read_text(encoding='utf-8')
        result=self.module.sync_page(ROOT,path,source)
        self.assertEqual(result,source)
        block=result.split('aria-labelledby="ai-dev-related-tools-title"',1)[1].split('</section>',1)[0]
        self.assertEqual(block.count('<li class="ns-row"'),1)
        for href in ('/cert/','/cert/ai-901/','/cert/genai-leader/','/claude-cert/'):
            self.assertEqual(block.count(f'href="{href}"'),1)
        for term in ('7試験','2,375問','無料','登録不要','非公式','AI-901','Generative AI Leader','Claude'):
            self.assertIn(term,block)
        self.assertIn('href="/works/#tool"',block)
        self.assertIn('<!-- studio:cert-related:start -->',source)

    def test_long_shelf_is_shortened_on_home_only(self):
        data=self.module.load_works(ROOT)
        base=next(w for w in data if w['category']=='tool')
        data+=[dict(base,id=f'future-tool-{n}',title=f'追加ツール{n}',featured=False) for n in range(12)]
        total=sum(w['category']=='tool' for w in data)
        catalogue=self.module.render_shelves(ROOT,data,False)
        home=self.module.render_shelves(ROOT,data,True)
        self.assertIn('追加ツール11',catalogue)
        self.assertNotIn('追加ツール11',home)
        self.assertIn(f'ツールをすべて見る（{total}件）',home)

    def test_article_body_is_preserved_and_sync_is_idempotent(self):
        path=ROOT/'investment/weekly/2026-10-03/index.html'
        source=path.read_text(encoding='utf-8')
        import re
        opening=r'<article class="investment-article(?: ns-prose)?"[^>]*>'
        body=re.split(opening,source)[1].split('</article>')[0]
        result=self.module.sync_page(ROOT,path,source)
        result_body=re.split(opening,result)[1].split('</article>')[0]
        # The only permitted article-body markup change is table accessibility attributes.
        self.assertEqual(re.sub(r'<table\b[^>]*>','<table>',body),re.sub(r'<table\b[^>]*>','<table>',result_body))
        self.assertTrue(all('tabindex="0"' in tag for tag in re.findall(r'<table\b[^>]*>',result_body)))
        self.assertIn('ns-article',result)
        site_config=json.loads((ROOT/'content/site.json').read_text(encoding='utf-8'))
        youtube_url=site_config['youtube_url']
        self.assertIn(youtube_url,result)
        self.assertIn(site_config['store_url'],result)
        self.assertEqual(result,self.module.sync_page(ROOT,path,result))

    def test_duplicate_id_and_unsafe_url_are_rejected(self):
        data=self.module.load_works(ROOT)
        with self.assertRaises(ValueError):self.module.validate_works(data+[data[0]])
        data[0]['href']='javascript:alert(1)'
        with self.assertRaises(ValueError):self.module.validate_works(data)

    def test_missing_chrome_fails_and_extra_header_class_is_normalized(self):
        path=ROOT/'about/index.html';source=path.read_text(encoding='utf-8')
        import re
        missing=re.sub(r'<header class="site-header">.*?</header>','',source,flags=re.S)
        with self.assertRaises(ValueError):self.module.sync_page(ROOT,path,missing)
        variant=source.replace('class="site-header"','class="site-header extra"')
        self.assertIn('<header class="site-header">',self.module.sync_page(ROOT,path,variant))

    def test_article_body_attributes_survive(self):
        path=ROOT/'investment/weekly/2026-10-03/index.html'
        import re
        source=re.sub(r'<body[^>]*>','<body class="special-report" id="report" data-mode="long" dir="ltr">',path.read_text(encoding='utf-8'),count=1)
        result=self.module.sync_page(ROOT,path,source)
        self.assertIn('special-report',result)
        self.assertIn('id="report" data-mode="long" dir="ltr"',result)
        self.assertEqual(result,self.module.sync_page(ROOT,path,result))

    def test_home_screen_tags_are_added_once_and_icons_exist(self):
        path=ROOT/'about/index.html';source=path.read_text(encoding='utf-8')
        result=self.module.sync_page(ROOT,path,source)
        self.assertEqual(result.count('rel="apple-touch-icon"'),1)
        self.assertEqual(result.count('rel="manifest"'),1)
        self.assertEqual(result,self.module.sync_page(ROOT,path,result))
        manifest=json.loads((ROOT/'site.webmanifest').read_text(encoding='utf-8'))
        self.assertNotIn('start_url',manifest)
        self.assertEqual(manifest['display'],'standalone')
        for icon in manifest['icons']+[{'src':'/apple-touch-icon.png'}]:
            self.assertTrue((ROOT/icon['src'].lstrip('/')).is_file(),icon['src'])

if __name__=='__main__':unittest.main()
