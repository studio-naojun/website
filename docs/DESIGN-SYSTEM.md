# NAOJUN STUDIOS デザインシステム v1（2026-12）
実装は `/assets/css/ns.css`（共通）と `/assets/css/site.css`（ページ固有）。この文書に無い見た目は作らない。

## 1. コンセプト
- **一か所だけ曲がる線。** まっすぐな線が「日々」、ひとつの曲がりが「小さな発明」。ロゴ、ホームの表紙、棚の見出し、フッターがすべて同じ一本の線でできている。
- **曲がるのは線だけ。** 写真・ボタン・表・入力欄は角0、影なし、ぼかしなし。色は白・墨・常磐の緑ひとつ。だから線が目に残る。
- **主役は作品の実画面と日本語の文字。** 飾りの画像、英字の小見出し、通し番号は置かない。語り口は作り手の紹介ではなく「何が、誰に、どう使えるか」。

## 2. サイトマップと共通ナビ
| 階層 | ページ | 役割 |
|---|---|---|
| ホーム `/` | 表紙＋5つの棚 | 台帳とfeedから自動生成 |
| 作品 `/works/` | 全棚・全件（`#game #app #tool #report #film`） | 台帳そのもの |
| レポート `/reports/`（**新設**） | 全シリーズと最新号 | `/#journal` は残し、ホームのレポート棚に付ける |
| スタジオについて `/about/`・お問い合わせ `/contact/` | 方針・窓口 | — |
| 各作品・各シリーズ | 既存URLのまま。移動しない | パンくずで上の階層へ戻る |

ヘッダー（この順で固定。項目を増やさない）：`作品 / レポート / スタジオについて / お問い合わせ / ストア↗`。固定追従はしない。
フッターは4列：**作品**（ゲーム・アプリ・ツール・映像→`/works/#…`。0件の棚は出さない）／**レポート**（全シリーズ、5件目以降は「すべてのレポート」に集約）／**スタジオ**（スタジオについて・K.A.N.A.D.E.・お問い合わせ・プライバシー）／**公式**（ストア・YouTube・Bluesky・RSS）。

```html
<!-- ヘッダー。先頭タグは <header class="site-header"> のまま（sync・JS・テストが参照） -->
<header class="site-header"><div class="ns-wrap ns-header">
<a class="ns-logo" href="/" aria-label="NAOJUN STUDIOS ホーム"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M0 32H8A8 8 0 0 0 16 24V12A8 8 0 0 1 32 12V52A8 8 0 0 0 48 52V40A8 8 0 0 1 56 32H64"/></svg>NAOJUN STUDIOS</a>
<button class="menu-toggle ns-menu" type="button" aria-label="メニューを開く" aria-expanded="false" aria-controls="studio-nav">メニュー</button>
<nav class="ns-nav" id="studio-nav" aria-label="メインナビゲーション"><a href="/works/">作品</a><a href="/reports/">レポート</a><a href="/about/">スタジオについて</a><a href="/contact/">お問い合わせ</a><a href="{{STORE_URL}}" target="_blank" rel="noopener noreferrer">ストア<span aria-hidden="true">↗</span><span class="ns-sr">（新しいタブ）</span></a></nav>
</div></header>
<!-- フッター。.site-footer / .footer-links / .footer-inner は計測・テストが参照するので残す -->
<footer class="site-footer ns-footer"><div class="ns-line ns-line--studio" aria-hidden="true"><i></i></div><div class="ns-wrap">
<p class="ns-footer__tag">日々に、小さな発明を。</p>
<nav class="ns-footer__cols footer-links" aria-label="フッターナビゲーション"><div><p>作品</p><a href="/works/#game">ゲーム</a>…</div>…</nav>
<div class="ns-footer__end footer-inner"><span>© <span data-year>2026</span> NAOJUN STUDIOS</span><a href="#main">ページの先頭へ</a></div>
</div></footer>
```

## 3. 棚（5つで固定）
| 順 | 表示名・id | `category` | 棚の一文 | 入るもの |
|---|---|---|---|---|
| 1 | ゲーム `game` | game | ブラウザを開けば、すぐに遊べます。 | 遊ぶこと自体が目的 |
| 2 | アプリ `app` | companion | パソコンに入れて、長く使うソフトウェア。 | インストールするもの |
| 3 | ツール `tool` | tool | 調べる、比べる、まとめる。ブラウザで使える道具。 | 用事が済むもの（検索・学習・計画） |
| 4 | レポート `report` | research | 一次資料にあたり、根拠とともに記録する定期レポート。 | **シリーズ単位**。個々の記事は各 `feed.json` |
| 5 | 映像 `film` | film | 作品と制作の映像。 | 公開済みの個別映像 |

**追加の手順**：`content/works.json` に1件足して `sync_studio.py` → `build_discovery.py`。ホーム・作品・フッターのHTMLは手で触らない。並びは台帳の順（レポートだけは最新号の日付順、feedの無いものは後ろ）。迷ったら「主な目的」で1棚だけに入れる。
**先頭の大きな1件（リード）**：棚の中で `specimen`（実画面の画像）を持つ `featured:true` の最初の1件。無ければ `specimen` を持つ最初の1件。それも無ければリード無しで行だけ。`featured` は「候補」の意味で、最大1棚1件。

| 件数 | ホーム | `/works/` |
|---|---|---|
| 0件 | 棚ごと出さない（映像だけは§9の1行） | 棚も絞り込みも出さない |
| 1件 | 画像ありならリードのみ、なしなら1行 | 同左 |
| 3件 | リード＋2行（画像なしなら3行） | 同左 |
| 12件 | リード＋行4つまで＋「ツールをすべて見る（12件）」 | リード＋残り全行。省略しない |

**棚そのものの追加**：既存5棚に入らない公開物が3件そろった時だけ。最大7棚。線の図は「64×64、左中央(0,32)から入り右中央(64,32)へ抜ける一筆、線幅2、曲がりは図の中だけ」で描く。
**禁止**：作品ごとの専用ヒーロー・専用色・専用カード、台帳に無い作品をホームへ直書き、棚の外に置く「その他リンク」、画像の無い作品に作り物の画面。

## 4. 色（この13色だけ。色相は緑ひとつ、警告を除く）
| 変数 | 値 | 使う場所 |
|---|---|---|
| `--ns-paper` / `--ns-surface` | `#ffffff` / `#eef1ef` | 全ページの地／画像の台・注記・無効ボタン |
| `--ns-ink` / `--ns-ink-2` | `#101614` / `#56615d` | 本文／補足（白地6.4:1） |
| `--ns-rule` / `--ns-edge` | `#d5dcd8` / `#7d8a85` | 区切り1px／入力欄と枠ボタンの輪郭（3.6:1、文字不可） |
| `--ns-accent` / `--ns-accent-2` | `#006b4f` / `#004d39` | 線・リンク・主ボタン・現在地／そのhover |
| `--ns-deep` / `--ns-on-deep` / `--ns-on-deep-2` / `--ns-line-on-deep` | `#0a3329` / `#ffffff` / `#b7cbc3` / `#58d6a6` | フッターだけ：地／文字／補足／線 |
| `--ns-alert` | `#a8321f` | 入力エラーと重要な警告だけ |

分野（投資・受験・AI開発）を色で分けない。区別は名前と棚で行う。チャートは緑の濃淡＋墨＋灰で描き、系列は線種と直接ラベルでも区別する。

## 5. 文字
- 書体は `--ns-font` のみ（Hiragino Sans → Noto Sans → Yu Gothic）。太さは400と600の2種。等幅はコード片だけ。斜体は使わない。
- 390px／1440px：表紙44／94、h1 32／56、記事題26／40、h2 24／34、h3 18／21、リード文16／19、本文16（記事17）、小14、注13。13px未満は禁止。
- 見出しは `palt`、本文は詰めない。行間は表紙1.22、見出し1.4〜1.5、本文1.95。本文幅は最大680px。
- 見出しの改行は `text-wrap:balance` に任せる。手動の `<br>` は表紙のタグラインだけ。数字は `tabular-nums`、日付表記は `2026-12-21`。

## 6. 余白と格子
- 余白は 4・8・12・16・24・32・48・64・96・144 の10段。棚の間は96（960px以上は144）。棚の中は48以下にして、まとまりを余白の差で見せる。
- 最大幅1280、左右20／40／64（640px・960pxで切替）。960px以上は12列：リードは画像7列＋文5列、行は名前4＋説明6＋状態2。左右交互にしない。
- 左端は「線の曲がり・見出し・行」で必ずそろえる。中央揃えは使わない。

## 7. 部品（これ以外は作らない）
| 部品 | クラス | 用途 |
|---|---|---|
| 線 | `ns-line ns-line--game/app/tool/report/film/studio` | 棚とフッターの頭。1ページで同じ図は1回 |
| 表紙 | `ns-hero` | ホームだけ |
| ページの頭 | `ns-pagehead` `ns-crumbs` | ホーム以外の全ページ |
| 棚 | `ns-shelf` `ns-shelf__head` | 線＋見出し＋一文 |
| リード | `ns-lead` | 棚の先頭1件。画像は16:10で切り抜き、`--ns-focus` で位置調整 |
| 行 | `ns-row`（`--series`） | 作品・シリーズ・記事・バックナンバー全部 |
| ボタン・リンク | `ns-btn` `ns-btn--line` `ns-link` | 主ボタンは1画面に1つ。3段階で足りる |
| 絞り込み | `ns-filter` | `aria-pressed` の文字ボタン |
| 入力 | `ns-field` `ns-input` `ns-error` | フォーム |
| 本文・表・諸元・注記 | `ns-prose` `ns-scroll`+`ns-table` `ns-facts` `ns-note` | 記事と詳細 |
| 小窓 | `ns-dialog`（`<dialog>`） | 一覧から詳細を開く時 |
| 帰り道 | `ns-back` | 全画面のゲーム・アプリ |

```html
<section class="ns-shelf" id="game" aria-labelledby="shelf-game">
 <div class="ns-line ns-line--game" aria-hidden="true"><i></i></div>
 <div class="ns-wrap">
  <div class="ns-shelf__head"><h2 class="ns-h2" id="shelf-game">ゲーム</h2><p>ブラウザを開けば、すぐに遊べます。</p></div>
  <article class="ns-lead" data-work data-work-id="ametsuta" data-category="game">
   <figure class="ns-lead__media"><img src="…" width="640" height="1131" alt="…" loading="lazy" style="--ns-focus:50% 62%"></figure>
   <div class="ns-lead__body"><h3 class="ns-h2"><a class="ns-lead__title" href="/works/ametsuta/">アメツタ</a></h3><p>{summary}</p><p class="ns-meta">{status}</p></div>
  </article>
  <ul class="ns-rows">
   <li class="ns-row" data-work data-work-id="…" data-category="game"><h3 class="ns-row__name ns-h3"><a class="ns-row__link" href="…">{title}</a></h3><p class="ns-row__desc">{summary}</p><p class="ns-row__meta ns-meta">{status}</p></li>
   <!-- シリーズ：名前→シリーズ一覧、説明→最新号 -->
   <li class="ns-row ns-row--series"><h3 class="ns-row__name ns-h3"><a href="/admissions/">中学受験レポート</a></h3><div class="ns-row__desc"><a href="{最新号}">{最新号の題}</a></div><p class="ns-row__meta ns-meta"><time datetime="…">2026-12-21</time><br>週刊・特集</p></li>
  </ul><p class="ns-shelf__more"><a class="ns-link" href="/works/#game">ゲームをすべて見る（12件）</a></p>
 </div></section>
<!-- 帰り道 --><a class="ns-back" href="/works/#game"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="（ロゴと同じ）"/></svg>作品一覧へ</a>
```

## 8. 動き
- 自動で動くのはホームの線が一度だけ描かれる約1.4秒。繰り返さないので停止ボタンは不要。旧Canvasと `threads.js` は外す。
- 操作への反応は2つ：行の下線が左から緑になる、リード画像が2%だけ寄る。スクロール出現・視差・数字のカウントアップは禁止。
- `prefers-reduced-motion` では完成形を最初から表示（tokens.css対応済み）。

**追記（2026-12-26）ホーム画面アイコン**：緑（`--ns-accent`）の地に、ロゴの一本線を白で左右の端まで通す。文字は入れない。実体は `/apple-touch-icon.png`（180）と `/assets/icons/`（192・512）、設定は `/site.webmanifest`（`start_url` は書かない：追加したページがそのまま開く）。headのタグは `sync_studio.py` が入れる。

## 9. ホームの構成（上から。これで全部）
1. **表紙** `ns-hero`：h1「日々に、<br>小さな発明を。」→線（`<div class="ns-hero__line" aria-hidden="true"><svg viewBox="0 0 64 64"><path d="（ロゴの線を左右に延ばした一筆。実物は sync_studio.py の render_hero）"/></svg></div>`）→ `ns-hero__body`：`ns-lede`「NAOJUN STUDIOSは、ゲーム、アプリ、ツールの制作と、調査レポートの発行を行うクリエイティブスタジオです。」＋ `ns-actions`：主ボタン「作品を見る」、枠ボタン「{spotlight作品名}を遊ぶ」（game以外は「を見る」。`spotlight_id` から生成）。DOMは h1→線→body の順。画像は置かない。
2. **ゲーム**（リード：アメツタ） 3. **アプリ**（リード：Koechara。`specimen` に既存の `product-rc4-desktop.webp` を登録） 4. **ツール**（実画面が用意できるまで行だけ） 5. **レポート**（`id="journal"`、シリーズ行だけ、リード無し、末尾「レポート一覧へ」）
6. **映像**：台帳に0件の間は棚を作らず、`ns-wrap` 内の行1つ「映像｜作品の映像は公式YouTubeで公開しています。｜YouTubeチャンネルへ↗」。
7. フッター。スタジオ紹介の文章はホームに置かない（Aboutへ）。

**追記（2026-12-25）**：表紙の直下に「一押し」1件（`ns-pickup`、`site.json` の `pickup_id`）。緑の太い線、小見出し「一押し」、題、一文、枠ボタンだけ。画像や専用色は足さない。

## 10. 主なページの構成
- **作品 `/works/`**：①`ns-pagehead`＝h1「作品」＋一文「公開しているすべての作品とレポートです。」②`ns-filter`（すべて＋各棚。JS有効時のみ）と件数 ③棚5つ（全件）。絞り込みは棚ごと隠す。
- **レポート `/reports/`**：①h1「レポート」＋棚の一文 ②シリーズ行（全件） ③h2「新着」＝全feed横断の最新10件（`ns-row`：題／要約／日付・シリーズ名） ④`ns-note`＝編集方針とK.A.N.A.D.E.への案内。
- **シリーズ一覧 `/investment/` ほか**：①パンくず（ホーム／レポート）・h1は日本語名・一文・注意書き（`ns-meta`） ②最新号1件（h2サイズの題＋要約＋日付） ③関連ページ（指数の推移など）を `ns-row` で ④バックナンバー＝月ごとのh3＋`ns-row`、12件超でも全件静的HTML ⑤固有の機能（投資のシナリオ欄等はidを保持）。
- **記事**：①パンくず ②シリーズ名・種別・日付（`ns-meta`）→題（`ns-h1--long`）→要約→調査者・対象期間 ③960px以上は左3列に目次（追従）・右に本文680px、狭い画面は `details` の目次 ④本文 ⑤出典 ⑥前の号1件＋一覧へ。表紙絵・誌名の飾り・章の先出しは廃止。
- **作品詳細**：①パンくず・h1・用途の一文・状態・主ボタン ②実画面1枚（全幅、`--ns-surface` の台） ③できること（h2ごとに文、必要なら実画面） ④`ns-facts`＝動作環境・価格・データの扱い・提供状態 ⑤よくある質問 ⑥問い合わせ・同じ棚の他作品2行。動画や固有の世界観は②③の枠内で。
- **スタジオについて**：①h1「日々の用事と楽しみを、少しよくする。」＋「NAOJUN STUDIOSは、ゲーム、アプリ、ツール、調査レポートを企画・制作・公開しています。」 ②h2「つくり方」＝3項目（`ns-facts`）：役立つ＝日常で使う場面から考え、機能の多さより手の届きやすさを選ぶ／確かめる＝できること、動く環境、データの扱いを、使う前に分かるように書く／育てる＝公開後も使い心地を見直し、直し続ける ③h2「調査と編集」＝レポートはAIパートナーK.A.N.A.D.E.が調査・編集を担い、一次資料と推論を分けて記す（→`/kanade/`） ④`ns-facts`＝名称・サイト・公式アカウント・ストア・お問い合わせ。人数、続柄、経歴、所在地、設立年、会社を思わせる語は書かない。
- **お問い合わせ**：①h1・一文 ②`ns-note`＝送らないでほしい情報 ③フォーム（既存のname・id・送信先は不変、1列、最大680px） ④規約への案内。

## 11. サブアプリの約束（別の担当者が作るもの）
**必ず使う**：①共通ヘッダー・フッター（§2。同期されないページは `studio:header` / `studio:footer` のマーカーで囲んで貼り、syncの対象に加える） ②`ns.css` の色・書体・`ns-btn`・`ns-input`・`ns-dialog`・フォーカス表示 ③先頭のパンくずと末尾の「同じ棚へ戻る」 ④地は白、主色は緑ひとつ ⑤タイトルは「作品名 | NAOJUN STUDIOS」。
**自由にしてよい**：操作部の配置、情報の密度、表・地図・カレンダー・盤面などその道具だけの部品（名前は `アプリ名-` で始め、`--ns-` 変数で色を取る）、ゲームのプレイ画面の中と、製品の実画面の中。
**例外**：全画面のプレイ画面はヘッダー・フッターを省き、`ns-back` を1つ置く。CSPを使うページは `img-src data:` を許す（線の図に必要。許せない場合は `ns-line` を使わない）。
**確認**：390px→1440pxの順。横はみ出し無し、タップ44px以上、キーボードだけで完了、JS無しで内容と戻り道が読める。

## 12. しないこと
新しい色・グラデーション・影・角丸・すりガラス／絵文字や汎用アイコン／同じ形のカードの格子／英字の小見出しと通し番号（01/ 等）／飾りのグラフ／「ふたり」「夫婦」「小さなスタジオ」「Two minds」／利用者数・受賞・実績の創作／外部フォント・ライブラリ／ページ内 `<style>` で共通部品を上書き。
