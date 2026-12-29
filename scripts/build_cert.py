"""認定試験 対策室のHTMLをまとめて作る。/cert/（全体の入口）、/cert/<code>/、/claude-cert/ 以下。

使い方: python scripts/build_cert.py  続けて python scripts/build_discovery.py
試験を足すときは cert/data/<code>/meta.json と set1.json〜 を置くだけで、このfileは直さない。
問題data の差し替えだけなら実行は不要（問数や回数が変わるときは実行する）。手順は docs/CERT-GUIDE.md。
"""
import hashlib
import json
from pathlib import Path

import build_claude_cert as cc
from build_claude_cert import e

ROOT=Path(__file__).resolve().parents[1]
SITE=ROOT/'cert'
URL='https://naojun.jp/cert/'
NAME=cc.PORTAL
EXAMS=cc.OTHER
CAMPAIGN='cert-share-202612'

def bank(m):return sum(d['count'] for d in m['domains'])*len(m['sets'])
def when(m):y,mo,d=m['effective'].split('-');return f'{y}年{int(mo)}月{int(d)}日'
# 合格点を公表しない提供元は meta.pass を null にし、このサイトの目安の正答率を meta.target に置く
def mock_line(m):return f'{m["pass"]}点で合格' if m.get('pass') else f'正答率{m["target"]}%が目安'
def checked(m):y,mo,d=m['checked'].split('-');return f'{y}年{int(mo)}月{int(d)}日'
def out_link(url,text,extra=''):return f'<a href="{e(url)}" target="_blank" rel="noopener noreferrer"{extra}>{text} ↗</a>'

def trademarks():
    ms='「Microsoft」「Azure」はMicrosoftグループ各社の商標、' if any(m['vendor']=='microsoft' for m in EXAMS.values()) else ''
    gg='「Google」「Google Cloud」「Gemini」はGoogle LLCの商標、' if any(m['vendor']=='google' for m in EXAMS.values()) else ''
    return f'{ms}{gg}「Claude」はAnthropicの商標です。その他の社名・製品名・試験名も各社の商標です。'

def owners():return sorted({m['vendorName'].split()[0] for m in EXAMS.values()})

def site(nav):
    return {
     'name':NAME,'url':URL,'home':'/cert/','og_alt':f'{NAME}。非公式の練習問題と解説','og':URL+'assets/og.png',
     'nav':nav,
     'note':f'<b>{NAME}</b><p>NAOJUN STUDIOSが作る、非公式の学習サイトです。{"・".join(owners())}・Anthropic・Pearson VUEとは関係ありません。{trademarks()}</p>',
     'menu':[('/cert/','すべての試験'),('/claude-cert/','Claude認定試験'),('/cert/#study','学習の進め方'),('/cert/#made','問題の作り方')],
     'crumbs':[('ホーム','https://naojun.jp/'),('作品','https://naojun.jp/works/'),(NAME,URL)],
    }

def nav_for(vendor):
    return [('all','/cert/','すべて')]+[(c,f'/cert/{c}/',m['code']) for c,m in EXAMS.items() if m['vendor']==vendor]

def practice(c):
    m=EXAMS[c];n=bank(m);code=e(m['code']);sets=len(m['sets']);floor=m.get('floor',100);p=m['page']
    passing=m.get('pass')
    mock=f'{m["items"]}問・{m["minutes"]}分・{mock_line(m)}'
    facts=f'模試は{mock}'+('（目安）' if passing else '')+f'。このページの問題は{n}問です。'
    total=sum(d['count'] for d in m['domains'])
    lines=[f'{sets}回分・{n}問あります。第1〜{sets-1}回を練習モードで解き、第{sets}回は模試モードで仕上げるのがおすすめです。' if sets>1 else f'{n}問が1回分です。',
           *p['about'],
           f'「2つ選択」が{"各回に" if sets>1 else ""}{m["multi"]}問あります。' if m['multi'] else 'すべて4択の単一選択です。',
           '解説の下に、根拠にした公式ドキュメント（英語）へのリンクがあります。',
           *(['模試で安定して80%以上が、この問題集での目安です。'] if passing else []),
           '記録はこのブラウザの中だけに保存されます。別のブラウザで続けるときは「引き継ぎ」でURLを作って開きます。',
           '非公式の教材です。実際の試験問題ではありません。問題と解説はAIで作り、別のAIが解き直して確認しています。人の専門家の監修は受けていません。']
    items=''.join(f'<li>{e(x)}</li>' for x in lines)
    groups=''.join(f'<li>{e(g["name"])}（<span lang="en">{e(g["name_en"])}</span>）：{e(g["weight"])}<br>'+'、'.join(f'{e(d["name_ja"])} {d["count"]}問' for d in m['domains'] if d['id'] in g['ids'])+'</li>' for g in m['groups'])
    details=(f'<details class="about"><summary>この問題集について・使い方</summary><ul>{items}\n'
             f'<li>{out_link(m["guideUrl"],"公式の学習ガイド（英語）")}　{out_link(m["certUrl"],"公式の試験ページ")}</li></ul></details>\n'
             f'<details class="about"><summary>{code}の出題分野と配点・各回の問数（全{total}問）</summary><ul>{groups}</ul></details>')
    score=f'換算スコアの目安（{floor}〜1000）' if passing else '正答率'
    note='換算スコア（1000×正答率）は練習用の参考値です。本番の点数は正答率そのままではありません。' if floor==0 else f'換算スコア（{floor}＋{1000-floor}×正答率）は練習用の参考値で、公式の採点式ではありません。'
    if not passing:note=f'本番は合否だけが通知され、合格点は公表されていません。正答率{m["target"]}%は、このサイトで決めた目安です。'
    attrs=f' data-share-url="{URL}{c}/" data-share-name="{e(NAME)}" data-campaign="{CAMPAIGN}"'
    body=cc.practice_body(c,m,facts,details,score,note,prep=out_link(m['guideUrl'],'公式の学習ガイド',' class="btn btn--main"'),attrs=attrs)
    # A fully published set bank can be temporarily unreachable. A 404 on that
    # page is not proof of an unreleased exam. Preserve the shared placeholder
    # for genuinely not-yet-published banks and every Claude page.
    if all((SITE/'data'/c/f'set{n}.json').is_file() for n in m['sets']):
        before=f'<h2>{code}の問題は準備中です</h2><p>公開までは、公式ガイドの出題範囲と例題から始めてください。</p>'
        after='<h2>問題を読み込めませんでした。</h2><p>再読み込みするか、公式ガイドで出題範囲をご確認ください。</p>'
        assert body.count(before)==1
        body=body.replace(before,after,1)

    faq=[(f'{m["code"]}の練習問題は何問ありますか？',f'{sets}回分・計{n}問あります。{mock}を目安にした模試モードと、1問ずつ全選択肢の解説を読める練習モードを無料・登録不要で使えます。'),
         (f'{m["code"]}の問題は公式の試験問題ですか？',f'いいえ、NAOJUN STUDIOSによる非公式の対策教材です。{m["vendorName"]}とは関係なく、実際の試験問題ではありません。公開されている出題範囲に合わせてAIで作成し別のAIで点検していますが、人の専門家の監修は受けておらず合格を保証しません。')]
    return cc.page(c,f'{m["code"]} 練習問題{n}問と模試（無料・非公式）｜{NAME}',
                   f'{m["name"]}（{m["code"]}）の非公式・日本語練習問題{n}問（{sets}回分）。全選択肢の解説と{m["minutes"]}分の模試モードつき、無料・登録不要。',
                   ['site.css','practice.css'],body,['practice.js'],c,faq=faq,about=[m['code'],m['name']],site=site(nav_for(m['vendor'])))

def card(c,m,href,base,facts,doms,who,point,links):
    dl=''.join(f'<div><dt>{a}</dt><dd>{b}'+(f'<small>{s}</small>' if s else '')+'</dd></div>' for a,b,s in facts)
    return f'''<article class="exam" id="{c}" data-exam="{c}" data-base="{base}">
<div><h3><b>{e(m["code"])}</b><span lang="en">{e(m["name"])}</span></h3>
<p class="exam__who">{e(who)}</p><p class="exam__point">{e(point)}</p>
<p class="progress" hidden></p>
<div class="exam__act"><a class="btn btn--main" href="{href}">{e(m["code"])}の問題を解く</a><span class="exam__links">{links}</span></div></div>
<div><dl class="facts">{dl}</dl><ul class="doms" aria-label="{e(m["code"])}の分野">{doms}</ul></div>
</article>'''

def own_card(c,m):
    n=bank(m);floor=m.get('floor',100)
    passing=('合格点',str(m['pass']),f'{max(floor,1)}〜1000点') if m.get('pass') else ('合格点','非公表','合否のみ通知')
    version=('範囲の版',f'{m["effective"][:4]}年{int(m["effective"][5:7])}月',when(m)+'から') if m.get('effective') else ('範囲の版','版の表示なし',checked(m)+'に確認')
    facts=[('時間',f'{m["minutes"]}分',''),passing,('水準',e(m.get('levelName') or m['level']),''),
           version,('このサイト',f'{n}問',f'{len(m["sets"])}回分'),('日本語受験','対応','')]
    # 公式の配点は大分類の範囲だけなので、棒は描かない
    doms=''
    for g in m['groups']:
        doms+=f'<li class="doms--wide"><span>{e(g["name"])}<small lang="en">{e(g["name_en"])}</small></span><b>{e(g["weight"])}</b></li>'
    links=out_link(m['guideUrl'],'学習ガイド（英語）',' data-guide')+out_link(m['certUrl'],'公式の試験ページ')
    return card(c,m,f'/cert/{c}/','data/',facts,doms,m['page']['who'],m['page']['point'],links)

def claude_card():
    total=sum(cc.bank(c) for c in cc.CODES)
    li=''.join(f'<li><a href="/claude-cert/{c}/"><b>{e(cc.META[c]["code"])}</b><span>{e(cc.WHO[c][0])}</span><small>練習問題 {cc.bank(c)}問</small></a></li>' for c in cc.CODES)
    return (f'<ul class="picks">{li}</ul>'
            f'<p class="vendor__more"><a class="btn" href="/claude-cert/">5つの試験の比較と学習の進め方（全{total:,}問）</a></p>')

def study_resume():
    # Derive the read-only index from the same metadata as the existing practice
    # engine. This is a conditional landing panel; no questions/answers in its data.
    exams=[]
    for c,m,base in [(c,m,'cert') for c,m in EXAMS.items()]+[(c,cc.META[c],'claude-cert') for c in cc.CODES]:
        total=sum(d['count'] for d in m['domains'])
        draw=m['draw'] if m['mode']=='scenario-draw' else 0
        sizes={}
        for n in m['sets']:
            source=ROOT/base/'data'/c/f'set{n}.json'
            if not source.is_file():
                sizes[n]=None  # still preparing: do not invent a resume destination
                continue
            questions=json.loads(source.read_text(encoding='utf-8'))['questions']
            # Publish only structural sizes already present in the bank, never
            # the questions/answers themselves. Missing/unfamiliar structures
            # are not counted by the landing. The practice pages remain intact.
            valid=len(questions)==total and all(q['id']==i and len(q['options']) in (4,5) for i,q in enumerate(questions,1))
            if draw:
                valid=valid and total==m['cases']*m['perCase'] and all(q['case']==1+(i-1)//m['perCase'] for i,q in enumerate(questions,1))
            sizes[n]=''.join(str(len(q['options'])) for q in questions) if valid else None
        exams.append({'code':c,'label':m['code'],'href':f'/{base}/{c}/','sets':m['sets'],
                      'practiceTotal':total,'examTotal':draw*m['perCase'] if draw else total,
                      'cases':m['cases'],'draw':draw,'seconds':m['minutes']*60,'optionSizes':sizes})
    config=e(json.dumps(exams,ensure_ascii=False,separators=(',',':')))
    return f'''<section id="study-resume" class="study-resume" aria-labelledby="study-resume-title" data-exams="{config}" hidden>
<div class="study-resume__head"><div class="study-resume__heading"><h2 id="study-resume-title">このブラウザの学習の続き</h2><a href="#cert-provider-map">試験一覧へ ↓</a></div><p class="note">保存された記録から再開できます。選択のある問題数で、正答数ではありません。記録はこのブラウザ内だけに保存されます。</p></div>
<ul class="study-resume__list" hidden></ul><p id="study-resume-status" class="note study-resume__status" role="status" hidden></p>
</section>'''

def resume_assets(page):
    # Independent physical filenames: older HTML and shared practice assets
    # are unchanged and cannot depend on the new landing markup.
    def version(name):return hashlib.sha256((SITE/'assets'/name).read_bytes()).hexdigest()[:8]
    css='study-resume-v1.css';js='study-resume-v1.js'
    extra=f'<link rel="stylesheet" href="/cert/assets/{css}?v={version(css)}">\n<script src="/cert/assets/{js}?v={version(js)}" defer></script>\n'
    return page.replace('</head>',extra+'</head>',1)

def portal():
    claude=sum(cc.bank(c) for c in cc.CODES)
    total=claude+sum(bank(m) for m in EXAMS.values())
    count=len(cc.CODES)+len(EXAMS)
    vendors={}
    for c,m in EXAMS.items():vendors.setdefault((m['vendor'],m['vendorName']),[]).append((c,m))
    jump=[]
    sections=''
    for (vid,vname),items in sorted(vendors.items()):
        jump.append((vid,vname,len(items),sum(bank(m) for _,m in items)))
        rules=''.join(f'<li>{e(x)}</li>' for _,m in items for x in m['page']['rules'])
        refs=''.join(f'<li>{out_link(u,e(t)+f"<small>{e(d)}</small>")}</li>' for _,m in items for u,t,d in m['page']['links'])
        sections+=(f'<section class="sec wrap" id="{vid}"><h2>{e(vname)}の認定試験</h2>\n'
                   f'<p class="sec__lede">数値と範囲は公式ページによります（{checked(items[0][1])}に確認）。変わることがあるので、申し込み前に公式で確かめてください。</p>\n'
                   +''.join(own_card(c,m) for c,m in items)
                   +f'\n<details class="fold"><summary>受験の決まりと公式の資料</summary><ul class="plain">{rules}</ul><ul class="links">{refs}</ul></details></section>\n')
    jump.append(('claude','Claude（Anthropic）',len(cc.CODES),claude))
    sections+=('<section class="sec wrap" id="claude"><h2>Claude（Anthropic）の認定試験</h2>\n'
               '<p class="sec__lede">Claude Partner Networkに参加する組織の人向けの5試験です。</p>\n'+claude_card()+'</section>\n')
    nodes=''.join(f'<a class="node" href="#{i}"><span class="mark" aria-hidden="true">{e(n[0])}</span><span><b>{e(n)}</b><span>{k}試験</span><span class="node__state">練習問題 {q:,}問</span></span></a>' for i,n,k,q in jump)
    steps=[('公式の出題範囲を確かめる','受ける試験の学習ガイドを開き、分野と配点に目を通します。配点の大きい分野から始めると、点に結びつきやすくなります。'),
           ('練習モードで1問ずつ解く','答えるとすぐ解説が出ます。正解したときも「ほかの選択肢」まで読み、どんな条件なら別の答えになるかをつかみます。'),
           ('間違えた問題だけ解き直す','「問題一覧」で不正解に絞り、「得点ポイント」にある決め手の語を問題文から探します。あいまいな点は公式ドキュメントで確かめます。'),
           ('模試モードで時間を計る','本番の時間に合わせて解き、最後に一括で採点します。安定して80%以上が、このサイトでの目安です。')]
    ol=''.join(f'<li><h3>{a}</h3><p>{b}</p></li>' for a,b in steps)
    body=f'''<main id="main" tabindex="-1">
<section class="hero"><div class="wrap">
<div class="hero__text"><h1>認定試験の対策を、<em>解いて確かめる</em>。</h1>
<p>AIの認定試験の、日本語の練習問題サイトです。いま{count}試験・{total:,}問。公開されている出題範囲に合わせて作り、すべての選択肢に解説がつきます。無料、登録不要です。試験は順次増やします。</p>
<p class="hero__limit">非公式のサイトです。実際の試験問題は含みません。</p></div>
{study_resume()}
<div class="map" id="cert-provider-map"><div class="map__head"><h2>どの試験を受けますか</h2><p class="note">提供元を選んでください。</p></div>
<div class="map__nodes">{nodes}</div></div>
</div></section>
{sections}<section class="sec wrap" id="study"><h2>学習の進め方</h2><ol class="steps">{ol}</ol></section>
<section class="sec wrap" id="made"><h2 class="sec__h">問題の作り方と限界</h2><ul class="plain">
<li>公開されている出題範囲に合わせて書き下ろしています。公式の例題や実際の試験問題、他社の問題集は写していません。</li>
<li>問題と解説はAIで作り、別のAIが答えを見ずに解き直して確認しています。人の専門家の監修は受けていません。</li>
<li>換算スコアは練習用の目安です。このサイトの点数は合格を保証しません。</li>
<li>解答の記録はお使いのブラウザの中だけに保存されます。別のブラウザへは、引き継ぎURLを作って移せます。</li></ul>
<p class="note" style="margin-top:14px">誤りを見つけたら<a href="/contact/">お問い合わせ</a>から知らせてください。</p><p style="margin-top:14px"><button type="button" class="btn" data-transfer hidden>記録の引き継ぎ</button></p></section>
</main>'''
    names='・'.join([m['code'] for m in EXAMS.values()]+['Claude認定試験'])
    faq=[('どの認定試験に対応していますか？',f'{"、".join(m["code"]+"（"+m["name"]+"）" for m in EXAMS.values())}と、Claude認定試験の5試験です。非公式の練習問題を計{total:,}問公開しています。'),
         ('無料で使えますか？','はい、無料・登録不要です。解答の履歴はお使いのブラウザ内のみに保存されます。'),
         ('公式の問題ですか？','いいえ。NAOJUN STUDIOSによる非公式の教材で、実際の試験問題は含みません。問題と解説はAI作成・別AI点検で、人の専門家の監修は受けていません。')]
    return resume_assets(cc.page('',f'{NAME}｜{names}の無料練習問題{total:,}問',
                   f'{names}の非公式対策サイト。計{total:,}問の日本語練習問題と模試、全選択肢の解説を無料・登録不要で公開。',
                   ['site.css','hub.css'],body,[],faq=faq,about=['認定試験',*(m['code'] for m in EXAMS.values()),'Claude認定試験'],
                   site=site([('all','/cert/','すべて'),*[(c,f'/cert/{c}/',m['code']) for c,m in EXAMS.items()],('claude','/claude-cert/','Claude')])))

def main():
    cc.main()
    out={SITE/'index.html':portal(),**{SITE/c/'index.html':practice(c) for c in EXAMS}}
    for path,text in out.items():
        path.parent.mkdir(parents=True,exist_ok=True);path.write_text(text,encoding='utf-8',newline='\n')
        print(path.relative_to(ROOT))

if __name__=='__main__':main()
