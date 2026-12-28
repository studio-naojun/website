"""Materialize the shared NAOJUN STUDIOS chrome, shelves and article shell into static HTML; --check never writes.

Sources of truth: content/works.json (every public work), content/site.json (official links),
_partials/ (header and footer) and each series' feed.json. Nothing here is edited by hand in HTML.
"""
import argparse
import html
import json
import re
from pathlib import Path
from urllib.parse import urlsplit

ROOT=Path(__file__).resolve().parents[1]
VERSION='20261225c'

SECTIONS={'investment':'投資レポート','admissions':'中学受験レポート','ai-dev':'AI開発・セキュリティ日報'}
ISSUE_TYPES={'weekly':'週刊','monthly':'月刊','special':'特集','daily':'日報'}
# The five fixed shelves: id, name, works.json category and one-line promise. Order is the display order.
SHELVES=[
    ('game','ゲーム','game','ブラウザを開けば、すぐに遊べます。'),
    ('app','アプリ','companion','パソコンに入れて、長く使うソフトウェア。'),
    ('tool','ツール','tool','調べる、比べる、まとめる。ブラウザで使える道具。'),
    ('report','レポート','research','一次資料にあたり、根拠とともに記録する定期レポート。'),
    ('film','映像','film','作品と制作の映像。'),
]
CATEGORIES={category for _,_,category,_ in SHELVES}
HOME_ROWS=4          # rows shown under a lead on the home page (five without a lead)
FOOTER_REPORTS=4     # further series collapse into /reports/
RECENT_ISSUES=10
SHARED_CSS=('ns','site')
RETIRED_BODY={'studio-site','studio-interior','studio-article','studio-index','edition-investment','edition-admissions','edition-ai-dev'}
ARTICLE=r'<article class="(?:investment|admissions|ai-dev)-article(?: ns-prose)?"'

def esc(value):
    return html.escape(str(value),quote=True)

def title(value):
    """Escaped heading text; "S&P 500" and the like stay on one line."""
    return re.sub(r'(?<=[A-Za-z]) (?=\d)','\u00a0',esc(value))

def feed_entries(root,section):
    return sorted(json.loads((root/section/'feed.json').read_text(encoding='utf-8'))['entries'],key=lambda e:(e['published_at'],e['path']),reverse=True)

def issue_href(section,item):
    return f'/{section}/{item["path"].strip("/")}/'

def issue_row(section,item,heading='h3',series=False,href=None):
    """One published issue as the shared row component."""
    note=SECTIONS[section] if series else ISSUE_TYPES.get(item.get('type'),'')
    return (f'<li class="ns-row ns-row--issue"><{heading} class="ns-row__name ns-h3"><a class="ns-row__link" href="{esc(href or issue_href(section,item))}">{title(item["title"])}</a></{heading}>'
            f'<p class="ns-row__desc">{esc(item["summary"])}</p>'
            f'<p class="ns-row__meta ns-meta"><time datetime="{esc(item["published_at"])}">{esc(item["published_at"])}</time><br>{esc(note)}</p></li>')

# --- Registry -------------------------------------------------------------------------------------

def validate_works(items):
    ids=set()
    for item in items:
        if not re.fullmatch(r'[a-z0-9-]+',item['id']) or item['id'] in ids:
            raise ValueError('Invalid or duplicate work id: '+item['id'])
        ids.add(item['id'])
        href=item['href'];u=urlsplit(href)
        if not ((href.startswith('/') and not href.startswith('//') and not u.netloc) or (u.scheme=='https' and u.netloc)):
            raise ValueError('Work URL must be a local absolute path or HTTPS: '+href)
        if item['category'] not in CATEGORIES:
            raise ValueError('Unknown work category: '+item['category'])
        for key in ['title','summary','status']:
            if not isinstance(item.get(key),str) or not item[key].strip():raise ValueError('Missing '+key)
        if not isinstance(item.get('featured'),bool):raise ValueError('featured must be boolean')
        if 'specimen' in item:
            image=item['specimen']
            if not (isinstance(image,dict) and re.fullmatch(r'/[a-z0-9/_.-]+\.(?:webp|png|jpg)',str(image.get('src',''))) and isinstance(image.get('width'),int) and isinstance(image.get('height'),int) and str(image.get('alt','')).strip()):
                raise ValueError('specimen needs a local image src, integer width/height and alt: '+item['id'])
            if 'focus' in image and not re.fullmatch(r'\d{1,3}% \d{1,3}%',str(image['focus'])):
                raise ValueError('specimen focus must look like "50% 62%": '+item['id'])

def load_works(root):
    items=json.loads((root/'content/works.json').read_text(encoding='utf-8'))
    validate_works(items)
    for item in items:
        if item['href'].startswith('/') and not (root/item['href'].strip('/')/'index.html').exists():
            raise ValueError('Work destination does not exist: '+item['href'])
        if 'specimen' in item and not (root/item['specimen']['src'].lstrip('/')).is_file():
            raise ValueError('Specimen image does not exist: '+item['specimen']['src'])
    return items

def series_latest(root,item):
    """(section, newest feed entry) for a report series, or (None, None) when it has no feed."""
    section=item['href'].strip('/')
    if section not in SECTIONS:return None,None
    entries=feed_entries(root,section)
    return (section,entries[0]) if entries else (None,None)

def shelf_items(root,items,category):
    found=[item for item in items if item['category']==category]
    if category!='research':return found
    # Reports: newest issue first; series without a feed keep registry order at the end.
    dated=[(series_latest(root,item)[1],item) for item in found]
    fresh=sorted((pair for pair in dated if pair[0]),key=lambda pair:pair[0]['published_at'],reverse=True)
    return [item for _,item in fresh]+[item for latest,item in dated if not latest]

# --- Shelves --------------------------------------------------------------------------------------

def link_attrs(href):
    return ' target="_blank" rel="noopener noreferrer"' if href.startswith('https://') else ''

def link_tail(href):
    return '<span aria-hidden="true">↗</span><span class="ns-sr">（新しいタブ）</span>' if href.startswith('https://') else ''

def work_data(item):
    return f'data-work data-work-id="{esc(item["id"])}" data-category="{esc(item["category"])}"'

def work_row(root,item,heading='h3'):
    href=item['href'];section,latest=series_latest(root,item)
    if latest:
        return (f'<li class="ns-row ns-row--series" {work_data(item)}><{heading} class="ns-row__name ns-h3"><a href="{esc(href)}">{esc(item["title"])}</a></{heading}>'
                f'<div class="ns-row__desc"><a href="{esc(issue_href(section,latest))}">{title(latest["title"])}</a></div>'
                f'<p class="ns-row__meta ns-meta"><time datetime="{esc(latest["published_at"])}">{esc(latest["published_at"])}</time><br>{esc(item["status"])}</p></li>')
    return (f'<li class="ns-row" {work_data(item)}><{heading} class="ns-row__name ns-h3"><a class="ns-row__link" href="{esc(href)}"{link_attrs(href)}>{esc(item["title"])}{link_tail(href)}</a></{heading}>'
            f'<p class="ns-row__desc">{esc(item["summary"])}</p><p class="ns-row__meta ns-meta">{esc(item["status"])}</p></li>')

def work_lead(item):
    image=item['specimen'];href=item['href']
    focus=f' style="--ns-focus:{esc(image["focus"])}"' if image.get('focus') else ''
    return (f'<article class="ns-lead" {work_data(item)}>\n'
            f'<figure class="ns-lead__media"><img src="{esc(image["src"])}" width="{image["width"]}" height="{image["height"]}" alt="{esc(image["alt"])}" loading="lazy" decoding="async"{focus}></figure>\n'
            f'<div class="ns-lead__body"><h3 class="ns-h2"><a class="ns-lead__title" href="{esc(href)}"{link_attrs(href)}>{esc(item["title"])}{link_tail(href)}</a></h3>'
            f'<p>{esc(item["summary"])}</p><p class="ns-meta">{esc(item["status"])}</p></div>\n</article>')

def lead_of(items):
    candidates=[item for item in items if 'specimen' in item and item['category']!='research']
    return next((item for item in candidates if item['featured']),candidates[0] if candidates else None)

def render_shelves(root,items,home):
    """Every shelf that has at least one work. The home page shortens long shelves; /works/ never does."""
    out=[]
    for key,name,category,promise in SHELVES:
        found=shelf_items(root,items,category)
        if not found:continue
        lead=lead_of(found)
        rows=[item for item in found if item is not lead]
        shown=rows[:HOME_ROWS if lead else HOME_ROWS+1] if home else rows
        anchor='journal' if home and key=='report' else key
        parts=[f'<section class="ns-shelf" id="{anchor}" data-shelf="{category}" aria-labelledby="shelf-{key}">',
               f'<div class="ns-line ns-line--{key}" aria-hidden="true"><i></i></div>','<div class="ns-wrap">',
               f'<div class="ns-shelf__head"><h2 class="ns-h2" id="shelf-{key}">{name}</h2><p>{promise}</p></div>']
        if lead:parts.append(work_lead(lead))
        if shown:parts+=['<ul class="ns-rows">',*[work_row(root,item) for item in shown],'</ul>']
        if home and key=='report':parts.append('<p class="ns-shelf__more"><a class="ns-link" href="/reports/">レポート一覧へ</a></p>')
        elif home and len(shown)<len(rows):parts.append(f'<p class="ns-shelf__more"><a class="ns-link" href="/works/#{key}">{name}をすべて見る（{len(found)}件）</a></p>')
        parts+=['</div>','</section>'];out.append('\n'.join(parts))
    return '\n'.join(out)

def render_hero(spotlight):
    verb='遊ぶ' if spotlight['category']=='game' else '見る'
    return ('<h1 class="ns-display ns-hero__title" id="studio-title">日々に、<br>小さな発明を。</h1>\n'
            '<div class="ns-hero__line" aria-hidden="true"><svg viewBox="0 0 64 64"><path d="M-600 32H8A8 8 0 0 0 16 24V12A8 8 0 0 1 32 12V52A8 8 0 0 0 48 52V40A8 8 0 0 1 56 32H124"/></svg></div>\n'
            '<div class="ns-hero__body"><p class="ns-lede">NAOJUN STUDIOSは、ゲーム、アプリ、ツールの制作と、調査レポートの発行を行うクリエイティブスタジオです。</p>'
            f'<div class="ns-actions"><a class="ns-btn" href="/works/">作品を見る</a><a class="ns-btn ns-btn--line" href="{esc(spotlight["href"])}">{esc(spotlight["title"])}を{verb}</a></div></div>')

def cert_entry_links():
    """Direct, crawlable routes for the three existing groups of certification practice."""
    links=(('/cert/ai-901/','Microsoft AI-901'),('/cert/genai-leader/','Google Cloud Generative AI Leader'),('/claude-cert/','Claude認定試験（5試験）'))
    return '<div class="ns-actions">'+''.join(f'<a class="ns-link" href="{href}">{esc(label)}</a>' for href,label in links)+'</div>'


def cert_entry_description():
    return '<p>7試験・2,375問。全選択肢解説と模試。無料・登録不要の非公式教材。</p>'+cert_entry_links()


def render_cert_related(items):
    item=next(item for item in items if item['id']=='cert')
    return (f'<ul class="ns-rows"><li class="ns-row" {work_data(item)}>'
            f'<h3 class="ns-row__name ns-h3"><a class="ns-btn ns-btn--line" href="{esc(item["href"])}">{esc(item["title"])}</a></h3>'
            f'<div class="ns-row__desc">{cert_entry_description()}</div>'
            '<p class="ns-row__meta ns-meta">無料 / 登録不要</p></li></ul>'
            '<p class="ns-shelf__more"><a class="ns-link" href="/works/#tool">ツール一覧へ</a></p>')

def render_pickup(items,config):
    """The one featured work under the home hero, chosen by site.json pickup_id. Empty when unset."""
    chosen=config.get('pickup_id')
    if not chosen:return ''
    item=next((item for item in items if item['id']==chosen),None)
    if not item:raise ValueError('pickup_id is not a registered work: '+chosen)
    href=item['href']
    if chosen=='cert':
        return ('<section class="ns-pickup" aria-labelledby="pickup-title"><div class="ns-wrap ns-pickup__inner">'
                '<p class="ns-pickup__label">一押し</p>'
                f'<h2 class="ns-h2 ns-pickup__title" id="pickup-title">{esc(item["title"])}</h2>'
                f'<div class="ns-pickup__desc">{cert_entry_description()}</div>'
                f'<p class="ns-pickup__go"><a class="ns-btn ns-btn--line" href="{esc(href)}">全試験へ<span class="ns-sr">：{esc(item["title"])}</span></a></p></div></section>')
    return ('<section class="ns-pickup" aria-labelledby="pickup-title"><div class="ns-wrap ns-pickup__inner">'
            '<p class="ns-pickup__label">一押し</p>'
            f'<h2 class="ns-h2 ns-pickup__title" id="pickup-title">{esc(item["title"])}</h2>'
            f'<p class="ns-pickup__desc">{esc(item["summary"])}</p>'
            f'<p class="ns-pickup__go"><a class="ns-btn ns-btn--line" href="{esc(href)}"{link_attrs(href)}>開く{link_tail(href)}<span class="ns-sr">：{esc(item["title"])}</span></a></p></div></section>')

def render_film_note(items,youtube):
    if any(item['category']=='film' for item in items):return ''
    return ('<div class="ns-wrap ns-section"><ul class="ns-rows"><li class="ns-row"><h2 class="ns-row__name ns-h3">映像</h2>'
            '<p class="ns-row__desc">作品の映像は公式YouTubeで公開しています。</p>'
            f'<p class="ns-row__meta ns-meta"><a class="ns-row__link" href="{esc(youtube)}" target="_blank" rel="noopener noreferrer">YouTubeチャンネルへ<span aria-hidden="true">↗</span><span class="ns-sr">（新しいタブ）</span></a></p></li></ul></div>')

def render_filter(items):
    present=[(category,name) for _,name,category,_ in SHELVES if any(item['category']==category for item in items)]
    return ('<div class="ns-filter" role="group" aria-label="作品の種類で絞り込む" hidden><button type="button" data-filter="all" aria-pressed="true">すべて</button>'
            +''.join(f'<button type="button" data-filter="{category}" aria-pressed="false">{name}</button>' for category,name in present)+'</div>'
            f'<p class="ns-meta ns-count" role="status" aria-live="polite">{len(items)}件</p>')

def render_recent(root):
    merged=[(section,entry) for section in SECTIONS for entry in feed_entries(root,section)]
    merged.sort(key=lambda pair:(pair[1]['published_at'],pair[0]),reverse=True)
    return '<ul class="ns-rows">\n'+'\n'.join(issue_row(section,entry,'h3',True) for section,entry in merged[:RECENT_ISSUES])+'\n</ul>'

def render_latest(root,section):
    entries=feed_entries(root,section)
    if not entries:return '<p>初回の記事は未公開です。公開が確認された記事から掲載します。</p>'
    item=entries[0]
    return (f'<article class="ns-latest"><p class="ns-meta">最新号　{ISSUE_TYPES.get(item.get("type"),"")}　<time datetime="{esc(item["published_at"])}">{esc(item["published_at"])}</time></p>'
            f'<h2 class="ns-h2"><a href="{esc(item["path"])}">{title(item["title"])}</a></h2><p class="ns-lede">{esc(item["summary"])}</p>'
            f'<div class="ns-actions"><a class="ns-btn" href="{esc(item["path"])}">この号を読む</a></div></article>')

def render_issues(root,section):
    """Every earlier issue as static HTML, grouped by month of publication."""
    months={}
    for item in feed_entries(root,section)[1:]:months.setdefault(item['published_at'][:7],[]).append(item)
    if not months:return '<p>バックナンバーはまだありません。</p>'
    return '\n'.join(f'<h3 class="ns-h3 ns-month">{month[:4]}年{int(month[5:])}月</h3>\n<ul class="ns-rows">\n'
                     +'\n'.join(issue_row(section,item,'h4',href=item['path']) for item in items)+'\n</ul>' for month,items in months.items())

def render_related(root,items,href):
    """Up to three neighbours on the same shelf (matching subpages by longest work prefix); falls back to featured works."""
    here=next((item for item in items if item['href']==href),None)
    if not here:
        local_matches=[item for item in items if item['href'].startswith('/') and href.startswith(item['href'])]
        here=max(local_matches,key=lambda item:len(item['href']),default=None)
    if not here:raise ValueError('Related works need a registered work: '+href)
    others=[item for item in items if item is not here and item['category']==here['category'] and item['href'].startswith('/')]
    if not others:others=sorted((item for item in items if item is not here and item['category']!='research' and item['href'].startswith('/')),key=lambda item:not item['featured'])
    else:
        # Surface newest flagship local tools (stay / claude-cert) alongside sibling utilities.
        priority={'stay':0,'claude-cert':1,'jan':2,'3lines':3}
        others=sorted(others,key=lambda item:(priority.get(item['id'],10),not item['featured']))
    key=next(key for key,_,category,_ in SHELVES if category==here['category'])
    rows='\n'.join(work_row(root,item) for item in others[:3])
    return (f'<div class="ns-wrap ns-section"><h2 class="ns-h2 ns-blockhead">ほかの作品</h2>\n<ul class="ns-rows">\n{rows}\n</ul>'
            f'<p class="ns-shelf__more"><a class="ns-link" href="/works/#{key}">作品一覧へ</a></p></div>')

# --- Chrome ---------------------------------------------------------------------------------------

def site_config(root):
    config=json.loads((root/'content/site.json').read_text(encoding='utf-8'))
    youtube=urlsplit(config['youtube_url']);store=urlsplit(config['store_url'])
    if youtube.hostname!='www.youtube.com' or youtube.scheme!='https':raise ValueError('Official YouTube URL must use https://www.youtube.com/')
    if store.scheme!='https' or store.hostname!='naojun-studios.stores.jp':raise ValueError('Official store URL must use https://naojun-studios.stores.jp/')
    return config

def chrome(root,current=None):
    """The shared (header, footer) markup. current is the URL of the page itself, for aria-current."""
    config=site_config(root);items=load_works(root)
    # Registry order, not issue order: a new weekly issue must not rewrite every footer.
    works=''.join(f'<a href="/works/#{key}">{name}</a>' for key,name,category,_ in SHELVES if category!='research' and any(item['category']==category for item in items))
    series=[item for item in items if item['category']=='research']
    reports=''.join(f'<a href="{esc(item["href"])}">{esc(item["title"])}</a>' for item in series[:FOOTER_REPORTS])
    if len(series)>FOOTER_REPORTS:reports+='<a href="/reports/">すべてのレポート</a>'
    values={'{{STORE_URL}}':esc(config['store_url']),'{{YOUTUBE_URL}}':esc(config['youtube_url']),'{{WORK_LINKS}}':works,'{{REPORT_LINKS}}':reports}
    parts=[]
    for name in ['header','footer']:
        markup=(root/f'_partials/{name}.html').read_text(encoding='utf-8').strip()
        for key,value in values.items():markup=markup.replace(key,value)
        parts.append(markup)
    header,footer=parts
    if current in {'/works/','/reports/','/about/','/contact/'}:header=header.replace(f'href="{current}"',f'href="{current}" aria-current="page"',1)
    return header,footer

def with_chrome(source,rel,header,footer):
    for tag,css,markup in [('header','site-header',header),('footer','site-footer',footer)]:
        marker=f'<!-- studio:{tag}:start -->'
        if marker in source:source=replace_block(source,tag,markup);continue
        pattern=r'<'+tag+r'\b(?=[^>]*\bclass=["\'][^"\']*\b'+css+r'\b)[^>]*>.*?</'+tag+'>'
        if len(re.findall(pattern,source,re.S))!=1:raise ValueError(rel+': expected exactly one shared '+tag)
        source=re.sub(pattern,lambda m:markup,source,count=1,flags=re.S)
    return source

def with_shared_assets(source):
    """ns.css and site.css first, page sheets after them, retired sheets out, one cache key for all."""
    source=re.sub(r'[ \t]*<link rel="stylesheet" href="[^"]*assets/css/(?:style|studio|ns|site)\.css(?:\?v=[^"]*)?">\n?','',source)
    links=''.join(f'  <link rel="stylesheet" href="/assets/css/{name}.css?v={VERSION}">\n' for name in SHARED_CSS)
    # Before the page's own sheets, else before the generated metadata: the same spot on every run.
    first=re.search(r'[ \t]*<link rel="stylesheet" |<!-- naojun-discovery:start -->|</head>',source)
    at=first.start()
    source=source[:at]+links+source[at:]
    source=re.sub(r'(<link rel="stylesheet" href="(?!https?:)[^"?]+\.css)(?:\?v=[^"]*)?"',lambda m:f'{m[1]}?v={VERSION}"',source)
    if '<meta name="theme-color"' in source:source=re.sub(r'<meta name="theme-color" content="[^"]*">','<meta name="theme-color" content="#ffffff">',source)
    else:source=source.replace('<title>','<meta name="theme-color" content="#ffffff">\n  <title>',1)
    return source

# Home-screen (app icon) tags. site.webmanifest has no start_url on purpose: each page opens itself.
APP_HEAD=('  <!-- studio:app:start -->\n'
          '  <link rel="apple-touch-icon" href="/apple-touch-icon.png">\n'
          '  <link rel="manifest" href="/site.webmanifest">\n'
          '  <meta name="apple-mobile-web-app-title" content="NAOJUN">\n'
          '  <!-- studio:app:end -->')

def with_app_head(source):
    source=re.sub(r'\n[ \t]*<!-- studio:app:start -->.*?<!-- studio:app:end -->','',source,flags=re.S)
    return re.sub(r'<meta name="theme-color" content="[^"]*">',lambda m:m[0]+'\n'+APP_HEAD,source,count=1)

def with_body_class(source,required):
    def body(match):
        tag=match[0];classes=re.search(r'\bclass=(["\'])(.*?)\1',tag)
        if not classes:return tag[:-1]+' class="'+' '.join(required)+'">'
        kept=[c for c in classes[2].split() if c not in RETIRED_BODY and c not in required]
        return tag[:classes.start(2)]+' '.join(required+kept)+tag[classes.end(2):]
    return re.sub(r'<body\b[^>]*>',body,source,count=1)

def with_scripts(source):
    # One analytics and one enhancement script, versioned together across generated pages.
    source=re.sub(r'(assets/js/main\.js)(?:\?v=[^"\s]+)?',r'\g<1>?v=20261025a',source)
    source=re.sub(r'<script src="/assets/js/threads\.js[^"]*" defer></script>','',source)
    if '/assets/js/studio.js' not in source:source=source.replace('</body>','  <script src="/assets/js/studio.js" defer></script>\n</body>',1)
    return re.sub(r'/assets/js/studio\.js(?:\?v=[^"\s]+)?','/assets/js/studio.js?v='+VERSION,source)

# --- Articles -------------------------------------------------------------------------------------

def masthead(section,parts):
    """Series, issue type and dates in one line, from the publisher's own eyebrow text."""
    issue=parts[-1]
    for old,new in [('WEEKLY','週刊'),('MONTHLY','月刊'),('SPECIAL','特集'),('DAILY','日報'),(' INVESTMENT',''),(' UPDATE',' 更新版'),(' BACKFILL',' ／ 遅延公開')]:issue=issue.replace(old,new)
    issue=re.sub(r'\s*/\s*(\d{4}-\d\d-\d\d)T(\d\d:\d\d)(?::\d\d)?\+09:00',r' / 更新 \1 \2 JST',issue)
    issue=re.sub(r'\s*[/／]\s*','　',issue.strip())
    return f'<p class="ns-meta ns-issue">{SECTIONS[section]}　{issue}</p>'

def article_head(section,source):
    """Turn a publisher's hero header (old or new markup) into the shared page head; text is untouched."""
    pattern=r'<header class="(?P<kind>(?:investment|admissions|ai-dev)-article-hero)(?: ns-pagehead ns-articlehead)?">(?P<body>.*?)</header>'
    def head(match):
        body=match['body']
        for key in ['coverart','covernav','crumbs']:
            body=re.sub(rf'\n?<!-- studio:{key}:start -->.*?<!-- studio:{key}:end -->\n?','',body,flags=re.S)
        body=re.sub(r'<div class="(?:container|ns-wrap)[^"]*">','<div class="ns-wrap">',body,count=1)
        eyebrows=re.findall(r'<div class="eyebrow">(.*?)</div>',body,re.S)
        previous=re.search(r'<div class="issue-masthead">(.*?)</div>',body,re.S)
        if eyebrows:body=re.sub(r'(?:<div class="eyebrow">.*?</div>\s*)+',lambda m:masthead(section,eyebrows)+'\n',body,count=1,flags=re.S)
        elif previous:body=body.replace(previous[0],masthead(section,re.findall(r'<span>(.*?)</span>',previous[1],re.S)),1)
        body=body.replace('<span class="issue-title-unit">日報</span>','日報')
        crumbs=(f'\n<!-- studio:crumbs:start --><nav class="ns-crumbs" aria-label="パンくず"><a href="/">ホーム</a><span aria-hidden="true">/</span>'
                f'<a href="/reports/">レポート</a><span aria-hidden="true">/</span><a href="/{section}/">{SECTIONS[section]}</a></nav><!-- studio:crumbs:end -->\n')
        body=re.sub(r'<div class="ns-wrap">\n?',lambda m:'<div class="ns-wrap">'+crumbs,body,count=1)
        return f'<header class="{match["kind"]} ns-pagehead ns-articlehead">\n{body.lstrip(chr(10))}</header>'
    source=re.sub(r'[ \t]*<nav class="article-breadcrumb[^>]*>.*?</nav>\n?','',source,flags=re.S)
    source=re.sub(r'[ \t]*<!-- (?:Cover spread \(|パンくず・目次|sync_studio\.py builds).*?-->\n?','',source,flags=re.S)
    return re.sub(pattern,head,source,count=1,flags=re.S)

def accessible_tables(source):
    index=0
    def table(match):
        nonlocal index
        index+=1;tag=match[0]
        if not re.search(r'\btabindex=',tag):tag=tag[:-1]+' tabindex="0">'
        if not re.search(r'\baria-label(?:ledby)?=',tag):tag=tag[:-1]+f' aria-label="表{index}（横にスクロールできます）">'
        return tag
    return re.sub(r'<table\b[^>]*>',table,source)

def article_shell(root,section,rel,source):
    # Remove only our generated shell before rebuilding. Published prose stays intact.
    source=re.sub(r'<!-- studio:reading:start -->.*?<!-- studio:reading:body -->\n?','',source,flags=re.S)
    source=re.sub(r'\n?<!-- studio:reading:tail -->.*?<!-- studio:reading:end -->','',source,flags=re.S)
    source=article_head(section,source)
    match=re.search(ARTICLE+r'[^>]*>(.*?)</article>',source,re.S)
    if not match:return source
    ids=set(re.findall(r'\bid=["\']([^"\']+)',source));headings=[]
    def heading(m):
        attrs,text=m[1],m[2];existing=re.search(r'\bid=["\']([^"\']+)',attrs)
        if existing:anchor=existing[1]
        else:
            n=len(headings)+1;anchor=f'reading-section-{n}'
            while anchor in ids:n+=1;anchor=f'reading-section-{n}'
            ids.add(anchor);attrs+=f' id="{anchor}"'
        headings.append((anchor,html.unescape(re.sub('<[^>]+>','',text)).strip()))
        return '<h2'+attrs+'>'+text+'</h2>'
    article=re.sub(r'<h2([^>]*)>(.*?)</h2>',heading,match[0],flags=re.S)
    article=re.sub(r'^<article class="([a-z-]+-article)(?: ns-prose)?"',r'<article class="\1 ns-prose"',article)
    links=''.join(f'<li><a href="#{esc(a)}">{html.escape(t)}</a></li>' for a,t in headings)
    toc=(f'<aside class="ns-toc"><details class="reading-toc" id="reading-toc" open><summary>目次</summary>'
         f'<nav aria-label="記事の目次"><ol>{links}</ol></nav></details></aside>') if headings else ''
    feed=feed_entries(root,section)
    at=lambda e:f'{section}/{e["path"].strip("/")}/index.html'==rel
    current=next((e for e in feed if at(e)),None);others=[e for e in feed if not at(e)]
    older=[e for e in others if current and e['published_at']<=current['published_at']]
    previous=(older or others)[:1]
    label='前の号' if older else 'ほかの号'
    tail=(f'<footer class="ns-nextissue"><h2 class="ns-h3">{label}</h2><ul class="ns-rows">'+''.join(issue_row(section,e) for e in previous)+'</ul>' if previous else '<footer class="ns-nextissue">')
    tail+=f'<p class="ns-shelf__more"><a class="ns-link" href="/{section}/">{SECTIONS[section]}一覧へ</a></p></footer>'
    shell='<!-- studio:reading:start -->\n<div class="ns-reading ns-wrap">'+toc+'\n<!-- studio:reading:body -->\n'+article+'\n<!-- studio:reading:tail -->\n'+tail+'</div>\n<!-- studio:reading:end -->'
    return source[:match.start()]+shell+source[match.end():]

# --- Pages ----------------------------------------------------------------------------------------

def replace_block(source,key,body):
    start=f'<!-- studio:{key}:start -->';end=f'<!-- studio:{key}:end -->'
    pattern=re.escape(start)+r'.*?'+re.escape(end)
    if not re.search(pattern,source,re.S):raise ValueError('Missing managed block '+key)
    return re.sub(pattern,lambda m:start+'\n'+body+'\n'+end,source,flags=re.S)

def page_kind(path,source):
    """article: a published issue; page: a full studio page; app: a standalone app that only borrows marked chrome."""
    if '<!-- studio:header:start -->' in source:return 'app'
    return 'article' if re.search(ARTICLE,source) and '_templates' not in path.parts else 'page'

def sync_page(root,path,source):
    rel=path.relative_to(root).as_posix()
    kind=page_kind(path.relative_to(root),source)
    url='/' if rel=='index.html' else '/'+rel.removesuffix('index.html')
    source=with_chrome(source,rel,*chrome(root,url))
    if kind=='app':
        # The app owns its document; only shared chrome and the shared sheet's cache key are managed.
        return re.sub(r'/assets/css/ns\.css(?:\?v=[^"\s]+)?',f'/assets/css/ns.css?v={VERSION}',source)
    if kind=='article':
        section=rel.split('/')[0]
        source=with_body_class(source,['ns-page','ns-article'])
        source=accessible_tables(source)
        source=article_shell(root,section,rel,source)
    else:source=with_body_class(source,['ns-page'])
    source=re.sub(r'<main(?![^>]*\bid=)([^>]*)>',r'<main id="main"\1>',source,count=1)
    source=source.replace('class="skip-link"','class="ns-skip"')
    if 'class="ns-skip"' not in source:source=re.sub(r'(<body[^>]*>)',r'\1\n<a class="ns-skip" href="#main">本文へスキップ</a>',source,count=1)
    source=with_shared_assets(source)
    # FUTURECAST pages are rebuilt byte-for-byte by tools/futurecast; they use the root icon fallback.
    if not rel.startswith('futurecast/'):source=with_app_head(source)
    # Pages that promise to run without any script keep that promise.
    if not re.search(r'<body\b[^>]*\bns-static\b',source):source=with_scripts(source)
    if '_templates' in Path(rel).parts:return source
    items=load_works(root);config=site_config(root)
    spotlight=next(w for w in items if w['id']==config['spotlight_id'])
    blocks={
        'hero':lambda:render_hero(spotlight),
        'pickup':lambda:render_pickup(items,config),
        'shelves':lambda:render_shelves(root,items,rel=='index.html'),
        'film':lambda:render_film_note(items,config['youtube_url']),
        'filter':lambda:render_filter(items),
        'series':lambda:'<ul class="ns-rows">\n'+'\n'.join(work_row(root,item,'h2') for item in shelf_items(root,items,'research'))+'\n</ul>',
        'recent':lambda:render_recent(root),
        'related':lambda:render_related(root,items,url),
        'cert-related':lambda:render_cert_related(items),
        'latest':lambda:render_latest(root,rel.split('/')[0]),
        'issues':lambda:render_issues(root,rel.split('/')[0]),
    }
    required={'index.html':['hero','pickup','shelves','film'],'works/index.html':['filter','shelves'],'reports/index.html':['series','recent'],
              **{f'{section}/index.html':['latest','issues'] for section in SECTIONS}}.get(rel,[])
    for key,render in blocks.items():
        if key in required or f'<!-- studio:{key}:start -->' in source:source=replace_block(source,key,render())
    return source

def templates(root):
    return sorted(path for pattern in ['*/_templates/*.html'] for path in root.glob(pattern))

def pages(root):
    """Every page that shows the shared chrome, plus every published issue."""
    paths=set()
    for path in root.rglob('*.html'):
        rel=path.relative_to(root)
        if any(p in {'.git','node_modules','tests','_partials','_templates'} for p in rel.parts):continue
        source=path.read_text(encoding='utf-8')
        if re.search(r'<header\b[^>]*\bsite-header\b',source) or '<!-- studio:header:start -->' in source or re.search(ARTICLE,source):paths.add(path)
    for section in SECTIONS:
        for item in json.loads((root/section/'feed.json').read_text(encoding='utf-8'))['entries']:
            path=root/section/item['path'].strip('/')/'index.html'
            if not path.is_file():raise ValueError('Missing article '+str(path))
            paths.add(path)
    return sorted(paths)

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--check',action='store_true');args=parser.parse_args()
    load_works(ROOT);changed=[];targets=pages(ROOT)+templates(ROOT)
    for path in targets:
        source=path.read_text(encoding='utf-8');desired=sync_page(ROOT,path,source)
        if source!=desired:
            changed.append(path.relative_to(ROOT).as_posix())
            if not args.check:path.write_text(desired,encoding='utf-8',newline='\n')
    print(json.dumps({'changed':changed,'count':len(changed),'checked':len(targets)},ensure_ascii=False))
    if args.check and changed:raise SystemExit('Run python scripts/sync_studio.py and commit the generated HTML.')

if __name__=='__main__':main()
