"""Offline contract for the public-only ambient film series."""
import importlib.util
import unittest
from datetime import datetime, timezone
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]

def module(name):
    spec = importlib.util.spec_from_file_location(name, ROOT / 'scripts' / (name + '.py'))
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result

class AmbientFilmTest(unittest.TestCase):
    def setUp(self):
        self.now = datetime(2026, 12, 26, 13, tzinfo=timezone.utc)
        image={'src':'/works/ambient-sounds/assets/fixture.jpg','width':1280,'height':720,'alt':'公式サムネイル'}
        self.video={'youtube_id':'xxxxxxxxxxx','visibility':'public','published_at':'2026-12-26T19:30:15+09:00','duration_seconds':7200,'visual_format':'黒画面','uses':['読書の時間に'],'title':'環境音 & 読書','summary':'説明','specimen':image}
        self.item={'id':'ambient-sounds','title':'環境音・作業用BGM','summary':'シリーズ説明','href':'/works/ambient-sounds/','category':'film','status':'YouTube / 公開映像','featured':True,'specimen':image,'ambient_videos':[self.video]}
        self.template=(ROOT/'works/_templates/project-template.html').read_text()
    def test_public_video_only_links_and_real_thumbnail(self):
        page=module('build_ambient_films').render(self.item,self.template,self.now)
        self.assertIn('環境音 &amp; 読書',page)
        self.assertEqual(page.count('https://www.youtube.com/watch?v=xxxxxxxxxxx'),1)
        self.assertIn('target="_blank" rel="noopener noreferrer"',page)
        self.assertIn('1280',page);self.assertIn('720',page);self.assertIn('黒画面',page)
        self.assertNotIn('<iframe',page);self.assertNotIn('{{',page)
    def test_nonpublic_future_or_invalid_id_are_rejected(self):
        builder=module('build_ambient_films')
        for field,bad in [('visibility','unlisted'),('visibility','private'),('published_at','2026-12-27T00:00:00+09:00'),('youtube_id','not/a/video')]:
            with self.subTest(field=field,bad=bad):
                self.item['ambient_videos']=[{**self.video,field:bad}]
                with self.assertRaises(ValueError):builder.render(self.item,self.template,self.now)
    def test_multiple_public_films_are_visible_on_one_page(self):
        self.item['ambient_videos'].append({**self.video,'youtube_id':'yyyyyyyyyyy','title':'2本目の試験映像','specimen':{**self.video['specimen'],'src':'/works/ambient-sounds/assets/second.jpg'}})
        page=module('build_ambient_films').render(self.item,self.template,self.now)
        self.assertEqual(page.count('https://www.youtube.com/watch?v=xxxxxxxxxxx'),1)
        self.assertEqual(page.count('https://www.youtube.com/watch?v=yyyyyyyyyyy'),1)
        self.assertIn('2本目の試験映像',page)
    def test_film_og_preserves_real_image_size_and_other_defaults(self):
        discovery=module('build_discovery')
        block=discovery.discovery_block('https://naojun.jp'+self.item['href'],'題','説明',None,film_image=self.item['specimen'])
        self.assertIn('https://naojun.jp/works/ambient-sounds/assets/fixture.jpg',block)
        self.assertIn('property="og:image:width" content="1280"',block);self.assertIn('property="og:image:height" content="720"',block)
        default=discovery.discovery_block('https://naojun.jp/stay/','題','説明',None)
        self.assertIn('/assets/og/stay.png',default);self.assertIn('property="og:image:width" content="1200"',default)
if __name__=='__main__':unittest.main()
