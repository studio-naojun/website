"""Claude認定試験 対策室 (/claude-cert/) のHTMLを meta.json から作る。

全体の入口 (/cert/) とClaude以外の試験は build_cert.py が作る。build_cert.py を実行すればこのfileの分も作り直す。
演習の部品 (assets/) と page() / practice_body() は両方で共有している。手順は docs/CERT-GUIDE.md。

問題data (claude-cert/data/<code>/setN.json) の追加や差し替えだけなら実行は不要。
公式の版・比重・受験料や、このfileの文章を変えたときに実行し、続けて build_discovery.py を実行する。
"""
import hashlib
import html
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
SITE=ROOT/'claude-cert'
URL='https://naojun.jp/claude-cert/'
NAME='Claude認定試験 対策室'
CODES=['ccao-f','ccdv-f','ccdv-p','ccar-f','ccar-p']
CHECKED='2026年12月25日'
e=lambda v:html.escape(str(v),quote=True)
META={c:json.loads((SITE/'data'/c/'meta.json').read_text(encoding='utf-8')) for c in CODES}

# 公式ガイドの対象者・経験の記述を短く訳したもの
WHO={
 'ccao-f':('Claudeを仕事の主な道具として使う人','職種を問わず、Claudeを仕事の主な道具として使う人向け。日頃から仕事で使っていることが推奨されています（必須ではありません）。','プログラミングは問われません。指示の出し方、出力の確かめ方、機能の選び方、情報の守り方が中心です。'),
 'ccdv-f':('エージェントやワークフローを作る開発者','エージェントやワークフローを作る技術者向け。目安は、ソフトウェア開発1〜5年と、Claudeの実務6か月以上。','8分野と範囲が広く、Messages APIや連携を扱う「アプリケーションと統合」が20%で最も大きい試験です。'),
 'ccdv-p':('本番のClaudeシステムに責任を持つ開発者','本番で動くClaudeのシステムに責任を持つ技術者向け。目安は、ツールを使うエージェントを1つ以上、本番で作って動かした経験。','作る力に加えて、監視・障害対応・評価・コストなど、動かし続ける判断が問われます。'),
 'ccar-f':('Claudeで本番アプリを設計する人','Claudeを使った本番アプリを設計・実装するソリューションアーキテクト向け。目安は、Claude API、Agent SDK、Claude Code、MCPの実務6か月以上。','6つのシナリオから4つが無作為に選ばれて出題されます。どれが出ても解けるよう、6つとも準備が必要です。'),
 'ccar-p':('設計から提供までを担う中堅・上級の技術者','本番品質のAIを設計・構築・提供する中堅から上級の技術者向け。目安は、システム設計や基盤開発3年以上と、本番環境でのClaude実務6か月以上。','統合と設計に、評価、リスク管理、関係者との合意までが加わります。制約の中で何を選ぶかが問われます。'),
}

# 話題区分はこのサイトによる分類。公式の1分野を丸ごと1つの区分に入れるので、各列の合計は100%になる
TOPICS=[
 ('エージェント設計・全体設計',{'ccdv-f':['D1'],'ccdv-p':['D1'],'ccar-f':['D1'],'ccar-p':['D1']}),
 ('業務・システムへの統合',{'ccao-f':['D4'],'ccdv-f':['D2'],'ccdv-p':['D2'],'ccar-p':['D3']}),
 ('ツールとMCP',{'ccdv-f':['D8'],'ccar-f':['D2']}),
 ('Claude Codeと開発運用',{'ccdv-f':['D3'],'ccdv-p':['D8'],'ccar-f':['D3'],'ccar-p':['D7']}),
 ('プロンプト設計',{'ccao-f':['D1'],'ccdv-f':['D6'],'ccar-f':['D4'],'ccar-p':['D2']}),
 ('コンテキスト・ナレッジ管理',{'ccao-f':['D5'],'ccar-f':['D5']}),
 ('モデル・機能選択とコスト',{'ccao-f':['D3'],'ccdv-f':['D5'],'ccdv-p':['D6']}),
 ('評価・監視・デバッグ',{'ccao-f':['D2'],'ccdv-f':['D4'],'ccdv-p':['D3','D4','D5'],'ccar-p':['D4']}),
 ('安全・ガバナンス',{'ccao-f':['D6'],'ccdv-f':['D7'],'ccdv-p':['D7'],'ccar-p':['D5']}),
 ('関係者との合意・引き継ぎ',{'ccar-p':['D6']}),
]
RAMP=[(0,(222,233,252)),(18/34,(98,144,232)),(20/34,(60,106,206)),(1,(14,40,112))]  # 単一色相（青）の濃淡。中間は数字が読めるコントラストで選んだ段

PORTAL='認定試験 対策室'
# Claude以外の試験 (cert/data/<code>/meta.json)。置けば build_cert.py が頁を作る
OTHER={p.parent.name:json.loads(p.read_text(encoding='utf-8')) for p in sorted((ROOT/'cert'/'data').glob('*/meta.json'))}
# 引き継ぎURLを読むときに、記録の値を確かめる上限。どの頁からでも全試験の記録を移せるように、全試験を入れる
LIMITS={c:{'sets':m['sets'],'items':m['cases']*m['perCase'],'cases':m['cases'],'draw':m['draw'] or 0,'sec':m['minutes']*60} for c,m in {**META,**OTHER}.items()}

def domains(c):return {d['id']:d for d in META[c]['domains']}
def bank(c):return sum(d['count'] for d in META[c]['domains'])*len(META[c]['sets'])
def exam_items(c):m=META[c];return m['draw']*m['perCase'] if m['draw'] else sum(d['count'] for d in m['domains'])
def when(m):p=m['effective'].split('-');return f'{p[0]}年{int(p[1])}月'+(f'{int(p[2])}日' if len(p)>2 else '')
def ver(name):return hashlib.sha256((SITE/'assets'/name).read_bytes()).hexdigest()[:8]

def lum(rgb):
    f=lambda v:v/12.92 if v<=.03928 else ((v+.055)/1.055)**2.4
    r,g,b=(f(v/255) for v in rgb);return .2126*r+.7152*g+.0722*b
def shade(v,top):
    t=v/top;(p,a),(q,b)=next(x for x in zip(RAMP,RAMP[1:]) if t<=x[1][0])
    rgb=tuple(round(m+(n-m)*(t-p)/(q-p)) for m,n in zip(a,b));L=lum(rgb)
    ink,white=(L+.05)/(lum((8,12,26))+.05),1.05/(L+.05)
    assert max(ink,white)>=4.5,(v,ink,white)
    return '#%02x%02x%02x'%rgb,'#080c1a' if ink>=white else '#ffffff'

LOGO='<svg viewBox="0 0 34 22" aria-hidden="true"><g fill="none" stroke="#1c46b8" stroke-width="1.6"><ellipse cx="6" cy="11" rx="4.8" ry="8.6"/><ellipse cx="28" cy="11" rx="4.8" ry="8.6"/></g><ellipse cx="17" cy="11" rx="5.6" ry="9.4" fill="#1c46b8"/></svg>'
ARROW='<svg viewBox="0 0 12 26" aria-hidden="true"><path d="M6 1v22M1.5 18.5 6 23.5l4.5-5" fill="none" stroke="#1c46b8" stroke-width="1.6"/></svg>'

def crumbs(*pairs):return [{'@type':'ListItem','position':n,'name':a,'item':b} for n,(a,b) in enumerate(pairs,1)]
CLAUDE={
 'name':NAME,'url':URL,'home':'/claude-cert/','og_alt':f'{NAME}。非公式の練習問題と解説','og':URL+'assets/og.png',
 'nav':[(c,f'/claude-cert/{c}/',META[c]['code']) for c in CODES],
 'note':f'<b>{NAME}</b><p>NAOJUN STUDIOSが作る、非公式の学習サイトです。Anthropic・Pearson VUEとは関係ありません。「Claude」はAnthropicの商標です。</p>',
 'menu':[('/cert/','すべての試験'),('/claude-cert/#exams','5つの試験'),('/claude-cert/#coverage','出題範囲の違い'),('/claude-cert/#study','学習の進め方'),('/claude-cert/#made','問題の作り方')],
 'crumbs':[('ホーム','https://naojun.jp/'),('作品','https://naojun.jp/works/'),(PORTAL,'https://naojun.jp/cert/'),(NAME,URL)],
}
def page(path,title,desc,css,body,scripts,current=None,faq=None,about=None,site=CLAUDE):
    url=site['url']+(path+'/' if path else '')
    name=site['name']
    org={'@type':'Organization','@id':'https://naojun.jp/#organization','name':'NAOJUN STUDIOS','url':'https://naojun.jp/'}
    app={'@type':'WebApplication','name':title,'description':desc,'url':url,'applicationCategory':'EducationalApplication','operatingSystem':'Web','isAccessibleForFree':True,'offers':{'@type':'Offer','price':'0','priceCurrency':'JPY'},'inLanguage':'ja','isPartOf':{'@type':'WebSite','name':name,'url':site['url']},'publisher':org}
    if about:
        app['about']=[{'@type':'Thing','name':x} for x in about]
    trail=list(site['crumbs'])
    if current:
        trail.append((dict((k,l) for k,_,l in site['nav'])[current],url))
    graph=[app,{'@type':'BreadcrumbList','itemListElement':crumbs(*trail)}]
    if faq:
        graph.append({'@type':'FAQPage','mainEntity':[{'@type':'Question','name':q,'acceptedAnswer':{'@type':'Answer','text':a}} for q,a in faq]})
    ld={'@context':'https://schema.org','@graph':graph}
    nav=''.join(f'<a href="{h}"'+(' aria-current="page"' if k==current else '')+f'>{e(l)}</a>' for k,h,l in site['nav'])
    links=''.join(f'<link rel="stylesheet" href="/claude-cert/assets/{n}?v={ver(n)}">\n' for n in css)
    js=''.join(f'<script src="/claude-cert/assets/{n}?v={ver(n)}" defer></script>\n' for n in scripts)
    js+=f'<script src="/claude-cert/assets/transfer.js?v={ver("transfer.js")}" data-exams="{e(json.dumps(LIMITS,separators=(",",":")))}" defer></script>\n'
    menu=''.join(f'<li><a href="{h}">{t}</a></li>' for h,t in site['menu'])
    return f'''<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#ffffff">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<meta name="naojun-discovery" content="manual">
<link rel="canonical" href="{url}">
<link rel="icon" type="image/svg+xml" href="/claude-cert/assets/icon.svg">
<meta property="og:type" content="website">
<meta property="og:site_name" content="{name}">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{site['og']}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{site['og_alt']}">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">{json.dumps(ld,ensure_ascii=False,separators=(",",":"))}</script>
{links}{js}</head>
<body>
<a class="skip" href="#main">本文へスキップ</a>
<header class="head"><div class="wrap">
<div class="head__top"><a class="brand" href="{site['home']}">{LOGO}<span>{name}</span></a><a class="by" href="/">by NAOJUN STUDIOS</a></div>
<nav class="codes" style="--n:{len(site['nav'])}" aria-label="試験を選ぶ">{nav}</nav>
</div></header>
{body}
<footer class="foot"><div class="wrap">
<div>{site['note']}</div>
<nav aria-label="このサイト"><b>このサイト</b><ul>{menu}<li><button type="button" data-transfer hidden>記録の引き継ぎ</button></li></ul></nav>
<nav aria-label="NAOJUN STUDIOS"><b>NAOJUN STUDIOS</b><ul><li><a href="/">スタジオのトップ</a></li><li><a href="/contact/">誤りの報告・お問い合わせ</a></li><li><a href="/privacy/">プライバシー</a></li></ul></nav>
<p class="foot__end">© 2026 NAOJUN STUDIOS</p>
</div></footer>
<script src="/assets/js/main.js?v=20261025a" defer></script>
</body>
</html>
'''

def node(c):
    m=META[c]
    return (f'<a class="node" href="/claude-cert/{c}/"><span class="mark" aria-hidden="true">{m["level"][0]}</span><span><b>{e(m["code"])}</b>'
            f'<span>{e(WHO[c][0])}</span><span class="node__state" data-state="{c}">練習問題 {bank(c)}問</span></span></a>')
def track(name,ja,codes):
    link=f'<span class="link">{ARROW}<span>推奨の順。<wbr>必須ではない</span></span>' if len(codes)>1 else ''
    return f'<div class="track"><p class="track__name"><b>{name}</b>{ja}</p><div class="track__nodes">'+link.join(node(c) for c in codes)+'</div></div>'

def exam(c):
    m=META[c]
    scored=f'採点{m["scored"]}・採点外{m["unscored"]}' if m['scored'] else '採点外の数はガイドに記載なし'
    draw=f'{m["cases"]}シナリオから{m["draw"]}つ' if m['draw'] else ''
    facts=[('問題数',f'{m["items"]}問',draw or scored),('時間',f'{m["minutes"]}分',''),('合格点',f'{m["pass"]}','100〜1000点'),('受験料',f'${m["fee"]}','米ドル'),('版',f'<span data-version>v{m["version"]}</span>',when(m)+'から'),('このサイト',f'{bank(c)}問',f'{len(m["sets"])}回分' if len(m['sets'])>1 else ('全シナリオ' if m['draw'] else '1回分'))]
    dl=''.join(f'<div><dt>{a}</dt><dd>{b}'+(f'<small>{s}</small>' if s else '')+'</dd></div>' for a,b,s in facts)
    li=''.join(f'<li><span>{e(d["name_ja"])}<small lang="en">{e(d["name_en"])}</small></span><b>{d["weight"]}%</b><i style="--w:{d["weight"]}" aria-hidden="true"></i></li>' for d in m['domains'])
    note=''
    if m['draw']:
        note=f'<p class="note">{scored}。'+('<span data-guide-note>リンク先のガイドはv1.1です。問題数・時間・合格点・分野の比重はv1.2と同じです。</span>' if m['version']=='1.2' and '1794946250' in m['guideUrl'] else '')+'</p>'
    return f'''<article class="exam" id="{c}" data-exam="{c}">
<div><h3><b>{e(m["code"])}</b><span lang="en">{e(m["name"])}</span></h3>
<p class="exam__who">{WHO[c][1]}</p><p class="exam__point">{WHO[c][2]}</p>
<p class="progress" hidden></p>
<div class="exam__act"><a class="btn btn--main" href="/claude-cert/{c}/">{e(m["code"])}の問題を解く</a><span class="exam__links"><a href="{e(m["guideUrl"])}" target="_blank" rel="noopener noreferrer" data-guide>公式ガイド（英語PDF）↗</a><a href="{e(m["certUrl"])}" target="_blank" rel="noopener noreferrer">公式の認定ページ ↗</a></span></div>{note}</div>
<div><dl class="facts">{dl}</dl><ul class="doms" aria-label="{e(m["code"])}の分野と比重">{li}</ul></div>
</article>'''

def heat():
    top=max(sum(domains(c)[d]['weight'] for d in ds) for _,t in TOPICS for c,ds in t.items())
    totals=dict.fromkeys(CODES,0);used={c:[] for c in CODES};rows='';maps=''
    for name,t in TOPICS:
        cells='';dd=''
        for c in CODES:
            ds=[domains(c)[d] for d in t.get(c,[])];code=META[c]['code']
            if not ds:cells+=f'<td class="none" data-d="{code} × {name}：この区分に当たる独立した分野はありません。"><span aria-label="なし">—</span></td>';continue
            v=sum(d['weight'] for d in ds);totals[c]+=v;used[c]+=[d['id'] for d in ds];bg,fg=shade(v,top)
            names=' ＋ '.join(f'{d["name_ja"]} {d["weight"]}%' for d in ds)
            cells+=f'<td style="--c:{bg};--t:{fg}" data-d="{e(code)} × {e(name)}：{v}%。公式の分野は {e(names)}">{v}</td>'
            dd+=f'<dd><b>{code}</b>'+' ／ '.join(f'{d["id"]} {e(d["name_ja"])} {d["weight"]}%' for d in ds)+'</dd>'
        rows+=f'<tr><th scope="row">{name}</th>{cells}</tr>'
        maps+=f'<div><dt>{name}</dt>{dd}</div>'
    for c in CODES:
        assert totals[c]==100 and sorted(used[c])==sorted(domains(c)),(c,totals[c],used[c])
    head=''.join('<th scope="col"><a href="#%s"><span>%s</span><span>%s</span></a></th>'%(c,*[p if i==0 else '-'+p for i,p in enumerate(META[c]['code'].split('-'))]) for c in CODES)
    foot=''.join(f'<td>{totals[c]}</td>' for c in CODES)
    return f'''<div class="heat"><div>
<table><caption>数字は、その話題に当たる公式分野の比重の合計（%）。濃いほど比重が大きい。</caption>
<colgroup><col><col span="5"></colgroup><thead><tr><th scope="col"><span class="sr">話題</span></th>{head}</tr></thead>
<tbody>{rows}</tbody><tfoot><tr><th scope="row">合計</th>{foot}</tr></tfoot></table>
<div class="scale" style="--ramp:{','.join(f'rgb{c} {t:.0%}' for t,c in RAMP)}" aria-hidden="true">0%<i></i>{top}%</div>
<p class="heat__detail" id="heatDetail">マスに触れると、当たる公式の分野名が出ます。</p>
</div><div><h3>図から読めること</h3><ul class="reads">
<li>「評価・監視・デバッグ」はCCDV-Pが34%で最も大きく、CCDV-Fの10%から大きく増えます。</li>
<li>CCAR-Fはエージェント設計が27%。Claude Codeとプロンプト設計も各20%です。</li>
<li>CCAO-Fは出力の評価が20%で最大。エージェント設計やClaude Codeの分野はありません。</li>
<li>関係者との合意を独立した分野にしているのはCCAR-Pだけです。</li></ul>
<p class="note" style="margin-top:16px">話題の区分はこのサイトによる分類です。1つの公式分野を、最も近い区分に丸ごと入れています。「—」は独立した分野がないという意味で、その話題が出ないとは限りません。</p></div></div>
<details class="fold"><summary>対応表：公式のどの分野をどこに入れたか</summary><dl class="maplist">{maps}</dl></details>'''

def hub():
    total=sum(bank(c) for c in CODES)
    refs=[('https://www.pearsonvue.com/us/en/anthropic.html','Pearson VUE：Anthropicの試験','申し込み、試験会場とオンライン受験、再受験のきまり'),
          ('https://platform.claude.com/docs','Claude Platform Docs','API、ツール利用、プロンプト設計。開発者・設計者の試験向け'),
          ('https://code.claude.com/docs','Claude Code Docs','設定、skills、hooks、CI連携、Agent SDK'),
          ('https://modelcontextprotocol.io','Model Context Protocol','MCPの仕様と、server・clientの作り方'),
          ('https://support.claude.com','Claude Help Center','Projects、connectorなどアプリの機能。CCAO-F向け'),
          ('https://www.anthropic.com/legal/aup','Anthropic Usage Policy','利用ポリシー。安全・ガバナンスの分野の土台')]
    links=''.join(f'<li><a href="{u}" target="_blank" rel="noopener noreferrer">{t} ↗<small>{d}</small></a></li>' for u,t,d in refs)
    steps=[('公式ガイドで範囲を確かめる','受ける試験のガイドを開き、分野と比重、公式の例題に目を通します。比重の大きい分野から始めると、点に結びつきやすくなります。'),
           ('練習モードで1問ずつ解く','答えるとすぐ解説が出ます。正解したときも「ほかの選択肢」まで読み、どんな条件なら別の答えになるかをつかみます。'),
           ('間違えた問題だけ解き直す','「問題一覧」で不正解に絞り、「得点ポイント」にある決め手の語を問題文から探します。あいまいな点は公式ドキュメントで確かめます。'),
           ('模試モードで時間を計る','本番と同じ問題数と時間で、最後に一括で採点します。安定して80%以上が、このサイトでの目安です。'),
           ('分野別の成績で弱点に戻る','80%に届かない分野には「復習」と出ます。その分野の公式資料を読み、もう一度解きます。')]
    ol=''.join(f'<li><h3>{a}</h3><p>{b}</p></li>' for a,b in steps)
    body=f'''<main id="main" tabindex="-1">
<section class="hero"><div class="wrap">
<div class="hero__text"><h1>Claude認定試験の対策を、<em>本番と同じ形式</em>で。</h1>
<p>5つの認定試験それぞれに、公式ガイドの範囲と比重に合わせた日本語の練習問題を用意しました。すべての選択肢に「なぜ違うか」「どんな条件なら正しいか」の解説がつきます。無料、登録不要です。</p>
<p class="hero__limit">非公式のサイトです。実際の試験問題は含みません。Claude以外の試験は<a href="/cert/">認定試験 対策室</a>にあります。</p></div>
<div class="map"><div class="map__head"><h2>どの試験を受けますか</h2><p class="note">前提条件のある試験はありません。Professionalから受けることもできます。</p></div>
{track("Associate","仕事でClaudeを使う人",["ccao-f"])}{track("Developer","Claudeで作る人",["ccdv-f","ccdv-p"])}{track("Architect","全体を設計する人",["ccar-f","ccar-p"])}</div>
</div></section>
<section class="sec wrap" id="exams"><h2>5つの試験の特徴</h2>
<p class="sec__lede">対象者と数値は各試験の公式ガイドによります（{CHECKED}に確認）。公式ガイドは英語です。</p>
{"".join(exam(c) for c in CODES)}</section>
<section class="sec wrap" id="coverage"><h2>出題範囲の違い</h2>
<p class="sec__lede">分野の名前は試験ごとに違います。同じ10の話題に並べ直すと、どこに重みがあるかを比べられます。</p>
{heat()}</section>
<section class="sec wrap" id="study"><h2>学習の進め方</h2><ol class="steps">{ol}</ol></section>
<div class="wrap two"><section class="sec" id="official"><h2 class="sec__h">公式の資料</h2><ul class="links">{links}</ul></section>
<div><section class="sec" id="rules"><h2 class="sec__h">受験前に知っておくこと</h2><ul class="plain">
<li>受験できるのは、Claude Partner Networkに参加する組織の人です。申し込みはAnthropic Partner Academyから行います。</li>
<li>試験会場か、OnVUEによるオンライン監督つきで受けられます。</li>
<li>不合格のとき、次に受けられるのは1回目の後が14日、2回目の後が30日、3回目の後が90日たってから。同じ試験は12か月で4回までです。</li>
<li>予約の変更と取り消しは、試験会場なら48時間前、オンラインなら1時間前まで。</li></ul>
<p class="note" style="margin-top:14px">Pearson VUEの案内を{CHECKED}に確認。変わることがあるので、申し込み前に公式のページを見てください。</p></section>
<section class="sec" id="made"><h2 class="sec__h">問題の作り方と限界</h2><ul class="plain">
<li>公式ガイドの範囲・比重・公開例題の難しさに合わせて書き下ろしています。公式の例題や実際の試験問題は写していません。</li>
<li>問題と解説はAIで作り、別のAIが答えを見ずに解き直して確認しています。人の専門家の監修は受けていません。</li>
<li>換算スコアは練習用の目安です。公式の採点方法は公表されておらず、このサイトの点数は合格を保証しません。</li>
<li>解答の記録はお使いのブラウザの中だけに保存されます。別のブラウザへは、引き継ぎURLを作って移せます。</li></ul>
<p class="note" style="margin-top:14px">誤りを見つけたら<a href="/contact/">お問い合わせ</a>から知らせてください。</p><p style="margin-top:14px"><button type="button" class="btn" data-transfer hidden>記録の引き継ぎ</button></p></section></div></div>
</main>'''
    faq=[
        ('Claude認定試験にはどのような試験がありますか？','AssociateのCCAO-F、DeveloperのCCDV-F・CCDV-P、ArchitectのCCAR-F・CCAR-Pの5試験があります。前提条件はなく、Professionalから受験することもできます。'),
        ('Claude認定試験 対策室は無料で使えますか？',f'はい、全5試験・計{total:,}問の非公式練習問題と模試モード、全選択肢の解説を無料・登録不要で利用できます。問題と解説はAI作成・別AI点検で人の専門家の監修は受けておらず、解答履歴はお使いのブラウザ内のみに保存されます。'),
        ('受験対象と申し込み方法を教えてください。','Claude Partner Networkに参加する組織の人が受験対象で、Anthropic Partner Academyから申し込みます。試験会場またはOnVUEによるオンライン監督つきで受験できます。'),
        ('不合格だった場合の再受験ルールは？','1回目の不合格後は14日、2回目の後は30日、3回目の後は90日の待機期間があり、同じ試験は12か月で4回まで受験できます。'),
    ]
    return page('',f'{NAME}｜CCAO・CCDV・CCARの無料練習問題{total:,}問',f'Claude認定試験（CCAO-F・CCDV-F/P・CCAR-F/P）の非公式対策サイト。全5試験・計{total:,}問の日本語練習問題と120分模試、全選択肢の解説、出題範囲比較表を無料・登録不要で公開。',['site.css','hub.css'],body,['hub.js'],faq=faq,about=['Claude認定試験',*(META[c]['code'] for c in CODES)])

def practice(c):
    m=META[c];n=bank(c);code=e(m['code']);sets=len(m['sets'])
    scored=f'本番は{m["items"]}問のうち{m["scored"]}問だけが採点対象です。どれが採点外かは受験者には分かりません。' if m['scored'] else '本番で採点外の問題があるかどうかは、公式ガイドに書かれていません。'
    if m['draw']:
        total=m['cases']*m['perCase']
        lead=f'1回分は{m["cases"]}つのシナリオに{m["perCase"]}問ずつ、合計{total}問です。{sets}回分・{n}問あります。' if sets>1 else f'{m["cases"]}つのシナリオに{m["perCase"]}問ずつ、合計{n}問あります。'
        shape=lead+f'練習では全問を解けます。模試では本番と同じように{"選んだ回の" if sets>1 else ""}{m["draw"]}つを無作為に選び、{exam_items(c)}問・{m["minutes"]}分で解きます。'
    elif sets>1:shape=f'{sets}回分・{n}問あります。第1〜{sets-1}回を練習モードで解き、第{sets}回は模試モードで仕上げるのがおすすめです。'
    else:shape=f'本番と同じ{n}問が1回分です。まず練習モードで解いて間違いを見直し、日を空けて模試モードで解くのがおすすめです。'
    if not m['multi']:multi='すべて4択の単一選択です。'
    else:
        head=f'シナリオごとに「2つ選択」が{m["multi"]//m["cases"]}問' if m['draw'] else f'{"各回に" if sets>1 else ""}「2つ選択」が{m["multi"]}問'
        multi=head+'あります。本番でも選ぶ数は問題文に示されますが、複数選択の割合は公表されていません。'
    counts=f'{m["items"]}問・{m["minutes"]}分・{m["pass"]}点で合格（本番と同じ）'
    domain_lis=''.join(f'<li>{e(d["name_ja"])}（<span lang="en">{e(d["name_en"])}</span>）：{d["weight"]}%</li>' for d in m['domains'])
    other_links=' ／ '.join(f'<a href="/claude-cert/{oc}/">{e(META[oc]["code"])}（{bank(oc)}問）</a>' for oc in CODES if oc!=c)
    top_domains='・'.join(d['name_ja'] for d in sorted(m['domains'],key=lambda d:-d['weight'])[:2])
    facts=f'模試は{counts}。このページの問題は{n}問です。'
    details=f'''<details class="about"><summary>この問題集について・使い方</summary><ul>
<li>{shape}</li>
<li>公式ガイドv{e(m["version"])}（{when(m)}から）の分野と比重に合わせています。<a href="{e(m["guideUrl"])}" target="_blank" rel="noopener noreferrer">公式ガイド（英語PDF）↗</a>　<a href="{e(m["certUrl"])}" target="_blank" rel="noopener noreferrer">公式の認定ページ ↗</a></li>
<li>{multi}</li>
<li>{scored}</li>
<li>模試で安定して80%以上が、この問題集での目安です。</li>
<li>記録はこのブラウザの中だけに保存されます。別のブラウザで続けるときは「引き継ぎ」でURLを作って開きます。</li>
<li>非公式の教材です。実際の試験問題ではありません。問題と解説はAIで作り、別のAIが解き直して確認しています。人の専門家の監修は受けていません。</li></ul></details>
<details class="about"><summary>{code}の出題分野と比重・他試験との比較</summary><ul>
{domain_lis}
<li>5試験の横断比較：<a href="/claude-cert/#coverage">出題範囲の違いを見る</a>　他試験：{other_links}</li></ul></details>'''
    body=practice_body(c,m,facts,details,score_label='換算スコアの目安（100〜1000）',score_note=f'換算スコア（100＋900×正答率）は練習用の参考値で、公式の採点式ではありません。{scored}',
                       prep=f'<a class="btn btn--main" href="{e(m["guideUrl"])}" target="_blank" rel="noopener noreferrer">公式ガイド（英語PDF）↗</a><a class="btn" href="/claude-cert/#{c}">{code}の特徴を見る</a>')
    faq=[
        (f'{m["code"]}の練習問題は何問ありますか？試験形式は？',f'{sets}回分・計{n}問あります。本番と同じ{m["items"]}問・{m["minutes"]}分・合格ライン{m["pass"]}点（100〜1000点）の模試モードと、1問ずつ全選択肢の解説を読める練習モードを無料・登録不要で使えます。'),
        (f'{m["code"]}の問題は公式の試験問題ですか？',f'いいえ、NAOJUN STUDIOSによる非公式の対策教材です。Anthropic・Pearson VUEとは関係なく、実際の試験問題ではありません。公式ガイドv{m["version"]}の分野と比重に合わせてAIで作成し別のAIで点検していますが、人の専門家の監修は受けておらず合格を保証しません。'),
    ]
    return page(c,f'{m["code"]} 練習問題{n}問と模試（無料・非公式）｜{NAME}',f'{m["name"]}（{m["code"]} v{m["version"]}）の非公式・日本語練習問題{n}問（{sets}回分）。{top_domains}などの出題範囲に対応。全選択肢の解説と{m["minutes"]}分の模試モードつき、無料・登録不要。',['site.css','practice.css'],body,['practice.js'],c,faq=faq,about=[m['code'],m['name'],*(d['name_ja'] for d in m['domains'])])

def practice_body(c,m,facts,details,score_label,score_note,prep,attrs=''):
    code=e(m['code'])
    return f'''<main id="main" class="wrap" tabindex="-1" data-code="{c}"{attrs}>
<div class="top"><h1>{code} 練習問題<small lang="en">{e(m["name"])}</small></h1>
<p class="top__facts">{facts}</p>
{details}</div>
<div class="sets hidden" id="setTabs" role="group" aria-label="回の切り替え"></div>
<div class="tools hidden" id="tools"><div class="seg" role="group" aria-label="モード"><button type="button" class="tb" id="btnModePractice" aria-pressed="true">練習</button><button type="button" class="tb" id="btnModeExam" aria-pressed="false">模試（{m["minutes"]}分）</button></div>
<button type="button" class="tb" id="btnReview">問題一覧</button><button type="button" class="tb" id="btnResults">成績</button><button type="button" class="tb" id="btnReset">リセット</button><button type="button" class="tb" data-transfer hidden>引き継ぎ</button><span id="timerPill" class="timer" role="timer" aria-label="残り時間"></span></div>
<p id="loadMsg" role="status">問題を読み込んでいます。</p>
<noscript><p class="empty">問題の表示にはJavaScriptを有効にしてください。</p></noscript>
<section class="empty hidden" id="preparing"><h2>{code}の問題は準備中です</h2><p>公開までは、公式ガイドの出題範囲と例題から始めてください。</p>
<p>{prep}</p></section>
<div class="work hidden" id="workspaceView">
<aside class="case" id="caseBox" aria-label="設定文"><button type="button" class="case__bar" id="btnTogglePremise" aria-expanded="false" aria-controls="premiseBody"><span id="caseBadge"></span><span id="premiseToggleLabel"></span></button>
<h2 id="caseTitle"></h2><div class="case__body" id="premiseBody"><p id="caseRole"></p><ul id="caseContextList"></ul><div class="pills" id="caseQPills"></div>
<div class="stats"><div>解答済<b id="statAnswered"></b></div><div>ブックマーク<b id="statFlagged">0</b></div><div>正答率<b id="statAcc">—</b></div></div></div></aside>
<section id="questionCard" aria-label="問題"><div class="trail hidden" id="trailBar"><b id="trailLabel"></b><button type="button" class="tb" id="btnTrailEnd">通常の順番に戻る</button></div><div class="qhead"><p class="tags"><b id="qNumTag"></b><span id="qDomainTag"></span><br><span id="qSkillTag" lang="en"></span></p><button type="button" class="tb" id="btnFlag" aria-pressed="false">☆ ブックマーク</button></div>
<div class="q" id="qText"></div><p class="need hidden" id="needTip"></p><div class="opts" id="optionsContainer"></div>
<div class="exp hidden" id="explanationBox" aria-live="polite"></div>
<p class="note hint">キーボード：A〜E（または1〜5）で解答、←・→で移動、Fでブックマーク。右の「×」で選択肢を消去できます。</p>
<div class="qnav"><button type="button" class="btn" id="btnPrev">← 前へ</button><button type="button" class="btn" id="btnNext">次へ →</button><button type="button" class="btn btn--main go hidden" id="btnCommit">解答を確定</button><button type="button" class="btn btn--main go hidden" id="btnExplain">解説へ ↓</button><button type="button" class="btn btn--main go hidden" id="btnSubmitExam">提出して採点</button></div></section></div>
<section class="panel hidden" id="reviewView"><h2>問題一覧</h2><div class="bar"><select class="sel" id="reviewDomainFilter" aria-label="分野で絞り込む"></select><select class="sel" id="reviewStatusFilter" aria-label="状態で絞り込む"><option value="ALL">すべて表示</option><option value="FLAGGED">ブックマークのみ</option><option value="UNANSWERED">未解答のみ</option><option value="WRONG">不正解のみ（採点済）</option></select></div>
<p class="note" id="reviewCountLabel" role="status"></p><div class="palette" id="fullPalette"></div><p class="note">緑：正解　赤と×：不正解　青枠：選択済　★：ブックマーク</p>
<div class="bar"><button type="button" class="btn" id="btnBackFromReview">問題に戻る</button></div></section>
<section class="panel hidden" id="resultsView"><h2 id="resultsTitle">成績</h2>
<div class="score"><span class="note">{score_label}</span><strong id="scaledScoreVal">—</strong><div class="gauge" aria-hidden="true"><i id="gaugeFill"></i><span id="gaugeLine"></span><small id="gaugeLabel"></small></div><p id="rawScoreVal"></p><p id="passBadge"></p><p class="note" id="drawnCases"></p></div>
<div id="domainBreakdown"></div>
<div class="bar"><button type="button" class="btn btn--main" id="btnReviewWrong">不正解の問題を見直す</button><button type="button" class="btn" id="btnShareResult">結果をコピーして共有</button><button type="button" class="btn" id="btnRetake">模試をやり直す</button><button type="button" class="btn" id="btnBackFromResults">問題に戻る</button></div>
<p class="note">{score_note}</p></section>
</main>
<dialog class="dlg" id="modal" aria-labelledby="modalTitle"><h2 id="modalTitle"></h2><p id="modalMsg"></p><div class="bar"><button type="button" class="btn btn--main" id="modalOk">OK</button><button type="button" class="btn" id="modalCancel">キャンセル</button></div></dialog>'''

def redirect():
    to='/claude-cert/ccao-f/'
    return f'''<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>CCAO-F 練習問題は移動しました｜{NAME}</title>
<meta name="naojun-discovery" content="manual">
<link rel="canonical" href="https://naojun.jp{to}">
<meta http-equiv="refresh" content="0; url={to}">
</head>
<body>
<main><h1>CCAO-F 練習問題は移動しました</h1><p><a href="{to}">新しいページを開く</a>（学習の記録はそのまま使えます）</p></main>
</body>
</html>
'''

def main():
    out={SITE/'index.html':hub(),ROOT/'ccao-f/index.html':redirect(),**{SITE/c/'index.html':practice(c) for c in CODES}}
    for path,text in out.items():
        path.parent.mkdir(parents=True,exist_ok=True);path.write_text(text,encoding='utf-8',newline='\n')
        print(path.relative_to(ROOT))

if __name__=='__main__':main()
