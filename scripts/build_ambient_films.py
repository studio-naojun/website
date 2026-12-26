"""Generate the ambient series landing from evidenced, already-public films.

content/works.json is the canonical registry. Run before sync_studio.py and
build_discovery.py. No embeds, network calls or publishing happen here.
"""
import html
import json
import re
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SERIES_PATH = '/works/ambient-sounds/'


def esc(value):
    return html.escape(str(value), quote=True)


def duration(seconds):
    h, remainder = divmod(seconds, 3600)
    m, s = divmod(remainder, 60)
    return (f'{h}時間' if h else '') + (f'{m}分' if m else '') + (f'{s}秒' if s else '')


def watch_url(video):
    return 'https://www.youtube.com/watch?v=' + video['youtube_id']


def validate_video(video, now):
    try:
        published = datetime.fromisoformat(video['published_at'])
    except (KeyError, TypeError, ValueError) as exc:
        raise ValueError('A verified publication timestamp is required') from exc
    if (video.get('visibility') != 'public' or not published.tzinfo or published > now or
            not re.fullmatch(r'[A-Za-z0-9_-]{11}', str(video.get('youtube_id', '')))):
        raise ValueError('Only already-public, valid YouTube films may be listed')
    seconds = video.get('duration_seconds')
    if type(seconds) is not int or seconds <= 0 or not all(str(video.get(k, '')).strip() for k in ('title', 'summary', 'visual_format')):
        raise ValueError('Verified duration, title, description and visual format are required')
    uses = video.get('uses', [])
    if not isinstance(uses, list) or not all(isinstance(x, str) and x.strip() for x in uses):
        raise ValueError('Usage suggestions must be nonempty text entries')
    im = video['specimen']
    if (not re.fullmatch(re.escape(SERIES_PATH) + r'assets/[a-z0-9_.-]+\.(?:jpg|png|webp)', im['src']) or
            any(type(im.get(k)) is not int or im[k] <= 0 for k in ('width', 'height')) or
            not im.get('alt', '').strip()):
        raise ValueError('Verified local thumbnail, real dimensions and alt required')
    return published


def render(item, template, now):
    videos = item['ambient_videos']
    if item['category'] != 'film' or item['href'] != SERIES_PATH or not videos:
        raise ValueError('Ambient series requires its canonical route and public videos')
    published = [validate_video(v, now) for v in videos]
    if len({v['youtube_id'] for v in videos}) != len(videos):
        raise ValueError('Duplicate video ID')
    first = videos[0]
    image = first['specimen']
    if item['specimen'] != image:
        raise ValueError('The series shelf image must match the first public video')
    values = {
        'DESCRIPTION': item['summary'] + ' ' + first['summary'], 'TITLE': item['title'], 'SUMMARY': first['summary'],
        'STATUS': f'{first["title"]}｜{published[0]:%Y-%m-%d} 公開',
        'PRIMARY_URL': watch_url(first), 'PRIMARY_LABEL': 'YouTubeで聴く',
        'SCREEN_SRC': image['src'], 'SCREEN_WIDTH': image['width'], 'SCREEN_HEIGHT': image['height'],
        'SCREEN_ALT': image['alt'], 'SCREEN_CAPTION': f'公式YouTubeのサムネイル。再生時間：{duration(first["duration_seconds"])}／画面：{first["visual_format"]}。',
        'REQUIREMENTS_HTML': 'YouTubeを再生できる端末',
        'PRICE_HTML': 'YouTubeで公開中。視聴条件や広告表示はYouTubeの仕様によります。',
        'DATA_HTML': 'このページにはYouTubeプレイヤーを埋め込んでいません。動画はリンク先で再生します。',
        'TERMS_HTML': '動画の再生には通信が発生します。音量は小さめからお好みに合わせて調整してください。',
    }
    tail='<span aria-hidden="true">↗</span><span class="ns-sr">（新しいタブ）</span>'
    result = template.replace('<a class="ns-btn" href="{{PRIMARY_URL}}">{{PRIMARY_LABEL}}</a>',
       '<a class="ns-btn" href="{{PRIMARY_URL}}" target="_blank" rel="noopener noreferrer">{{PRIMARY_LABEL}}'+tail+'</a>')
    for key, value in values.items():
        result = result.replace('{{'+key+'}}', esc(value))
    uses = first.get('uses', [])
    benefits = '<ul>' + ''.join(f'<li>{esc(use)}</li>' for use in uses) + '</ul>' if uses else '<p>お好みの場面で再生してください。</p>'
    result = result.replace('{{BENEFITS_HTML}}', benefits).replace('{{DEMO_HTML}}', '<p>上の「YouTubeで聴く」から動画を開き、再生してください。気に入った音はYouTubeの保存機能で後から聴き直せます。</p>')
    result = result.replace('>できること</h2>', '>こんな場面に</h2>').replace('>動作環境とデータ</h2>', '>視聴について</h2>')
    if len(videos) > 1:
        rows = []
        for v in videos[1:]:
            rows.append(f'<li class="ns-row"><h3 class="ns-row__name ns-h3"><a class="ns-row__link" href="{esc(watch_url(v))}" target="_blank" rel="noopener noreferrer">{esc(v["title"])}{tail}</a></h3><p class="ns-row__desc">{esc(v["summary"])}</p><p class="ns-row__meta ns-meta">{esc(duration(v["duration_seconds"]))}／{esc(v["visual_format"])}</p></li>')
        block = '<section class="ns-wrap ns-section"><h2 class="ns-h2 ns-blockhead">ほかの公開映像</h2><ul class="ns-rows">' + '\n'.join(rows) + '</ul></section>\n'
        result = result.replace('<!-- studio:related:start -->', block+'<!-- studio:related:start -->')
    result = re.sub(r'<!-- (?:実画面|できること|台帳に登録).*?-->\n', '', result)
    if '{{' in result:
        raise ValueError('Unresolved template token')
    return result


def main():
    items = json.loads((ROOT/'content/works.json').read_text(encoding='utf-8'))
    series = [item for item in items if 'ambient_videos' in item]
    if len(series) != 1:
        raise ValueError('Exactly one ambient film series expected')
    item = series[0]
    template = (ROOT/'works/_templates/project-template.html').read_text(encoding='utf-8')
    page = render(item, template, datetime.now(timezone.utc))
    for v in item['ambient_videos']:
        if not (ROOT/v['specimen']['src'].lstrip('/')).is_file():
            raise ValueError('Official thumbnail missing')
    path = ROOT / SERIES_PATH.strip('/') / 'index.html'
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(page, encoding='utf-8', newline='\n')
    print(json.dumps({'generated': str(path.relative_to(ROOT)), 'public_videos': len(item['ambient_videos'])}, ensure_ascii=False))


if __name__ == '__main__':
    main()
