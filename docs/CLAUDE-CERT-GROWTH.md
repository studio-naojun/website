# Claude認定試験 対策室 集客計画・計測・紹介文案（2026-12-26 更新）

- 対象URL: `https://naojun.jp/claude-cert/`（下位: `ccao-f`, `ccdv-f`, `ccdv-p`, `ccar-f`, `ccar-p`）
- 対象と問題数（全5試験×各5回・計 **1,850問**、PR #199・#200 反映済み）:
  - `CCAO-F`: 350問（5回） / `CCDV-F`: 350問（5回） / `CCDV-P`: 350問（5回） / `CCAR-F`: 450問（5回） / `CCAR-P`: 350問（5回）
  - 本番確認（2026-12-26 03:16 UTC）: `/`・`/works/`・`/claude-cert/`（1,850問）および全5試験URL（450問 / 350問）の HTTP 200・HTML応答を確認済み（ブラウザでの画面表示確認は未実施）。
- サイト全体目標: 日別PV（JST）の7日平均 100（2026-12-31まで / BN-HUB 043）
- 位置づけ: 無料・登録不要・日本語の**非公式**対策サイト（Anthropic・Pearson VUE とは無関係）。問題と解説はAI作成・別AI点検で、人の専門家の監修は未実施。合格保証・実際の試験問題の掲載は行わない。
- 承認ゲート: SNS投稿・広告出稿・検索エンジン登録申請・DNS変更・`main`への反映は、実行前にJunの承認（「はい」）を得る。

---

## 1. 現状計測（2026-12-26 12:03 JST 確認ベースライン）

> 数値はすべて NAOJUN STUDIOS ファーストパーティ計測（Jun Operations Portal `#analytics-naojun` の集計元）から読み取り。読めない項目は「不明」と明記する。ブラウザー推計は1日1回の匿名ビーコンであり、本人確認済みの実人数ではない。

### サイト全体トラフィック
| 指標 | 確認値 | 備考 |
|---|---|---|
| 直近7日PV（JST: 12/20〜12/26途中） | **53 PV**（日別平均 約7.6 PV） | 目標7日平均100 PVに対し大幅未達 |
| 日別内訳（JST / PV / ブラウザー推計） | 12/20: 6(3), 12/21: 3(2), 12/22: 1(1), 12/23: 5(2), 12/24: 4(2), 12/25: 24(6), 12/26途中: 10(7) | 12/25に上昇したが7日平均はまだ1桁 |
| 直近7日 流入元（JST） | Direct 23 / Internal 26 / Explicit External 4（計53） | 外部流入が4件と極小 |
| 直近30日 流入元（UTC） | DIRECT 55 / INTERNAL 38 / `www.bing.com` 23 / `search.yahoo.co.jp` 17 / `www.google.com` 4 / `chatgpt.com` 2 / `cr.m365copilotapp.svc.cloud.microsoft` 2 | 検索流入の大半はBing/Yahoo由来 |

### `/claude-cert/` 関連ページとUTM到達
| 対象 | 確認値 | 備考 |
|---|---|---|
| `/claude-cert/ccao-f/`（直近30日） | **3 PV**（28日 `daily_visit`: 2） | HUB-091計測導入直後のため蓄積期間が短い |
| `/claude-cert/`（直近30日） | **2 PV** | 同上 |
| `/claude-cert/{ccdv-f,ccdv-p,ccar-f,ccar-p}/`、旧 `/ccao-f/` | **不明**（上位15件圏外＝0〜1 PV以下） | 上位15件テーブル外のため個別値未取得 |
| `claude-cert` 系 UTM到達（7日/28日） | **0件**（未観測） | 既存共有ボタン `claude-cert-share-202612` の到達ゼロ |

### 検索エンジン登録状況（2026-12-26 確認）
| エンジン | 状態 | 確認根拠・未確認範囲 |
|---|---|---|
| Google | **未登録（0件確認）** | `site:naojun.jp/claude-cert/`, `site:naojun.jp/ccao-f/`, `"Claude認定試験 対策室"` すべて0件（同検索で `naojun.jp/{about,contact,works,privacy}/` はヒット確認）。Search Console のクロール詳細（検出済み未登録等）は未接続のため**不明** |
| Bing | **不明** | Bing Webmaster Tools 未確認（外部RSS照会では正確な `site:` 判定不可）。サイト全体では `www.bing.com` から30日で23件の流入あり |

---

## 2. 検索対策の監査結果と本ブランチでの実装

### 全6ページ＋旧 `/ccao-f/` の監査と改善内容（`main` `f63fbad` ベース）
| 項目 | `/claude-cert/` | 5試験ページ (`/claude-cert/{code}/`) | 旧 `/ccao-f/` | 対応内容 |
|---|---|---|---|---|
| `title` | `…無料練習問題1,850問` へ更新 | `{CODE} 練習問題{N}問と模試（無料・非公式）｜…` へ強化 | 移動案内タイトル | `scripts/build_claude_cert.py` で一括生成 |
| `description` | `1,850問・日本語・無料・登録不要` へ更新 | 英語試験名・版・非公式・日本語・{N}問（5回分）・上位2分野語・120分模試・無料・登録不要を明記 | なし（リダイレクト専用） | 同上 |
| `canonical` | 自己参照 OK | 自己参照 OK | `https://naojun.jp/claude-cert/ccao-f/` | 重複解消済み（GitHub Pages制約下で `meta refresh 0`＋`canonical` を維持） |
| OGP / Card | `og.png` (1200×630) + `summary_large_image` | 同左 | なし | OK（`og:title`/`og:description` も同時更新） |
| 構造化データ | `WebApplication`（`about`追加）+ `BreadcrumbList` + `FAQPage`（非公式・AI作成明記） | `WebApplication`（`about`追加）+ `BreadcrumbList` + 試験別 `FAQPage` を追加 | なし | 静的HTMLと一致する構造化データを全6ページへ展開 |
| 静的本文（JS未実行時） | 5試験・比較表・学習手順あり | **各試験の公式「出題分野と比重」全件と他試験リンク**を `<details class="about">` に静的出力 | 移動案内リンク | 問題データ（`claude-cert/data/`）には一切触れず `meta.json` から自動生成 |
| `sitemap.xml` | 掲載済み | 全5試験掲載済み | **除外済み** | OK（重複なし） |
| 内部リンク | `/`, `/works/`, `/tools/jan/*`, `/tools/3lines/*`（計4記事）, `/stay/guide/`, **`/ai-dev/`** | ハブ・上部ナビに加え、各試験ページ末尾から他4試験＋比較表へ相互リンク | **サイト内リンク0件** | `ai-dev/index.html` と `tools/3lines/` 3記事を追加 |

---

## 3. 紹介文の案（1,850問版・UTM付き・すべて未投稿）

> 運用方針（2026-12-26 Jun 決定）: 非公式・AI作成/別AI点検・人の専門家未監修である点はリンク先ページ（`/claude-cert/` および全5試験ページ）に明記済みのため、SNS の呼び込み文ではあえて前景化せず、Anthropic・Pearson VUE 公認／合格保証／実際の試験問題と誤認させる表現を避けて簡潔に伝える。UTM は `assets/js/main.js` の `/^[a-z0-9_-]+$/` 規約に適合。

### X 向け（2案・投稿先 `@naojun_security`）

#### X 案1：全5試験・1,850問の全体入口（Jun 確定文面）
- URL: `https://naojun.jp/claude-cert/?utm_source=x&utm_medium=organic_social&utm_campaign=claude_cert_x_overview_202612`
- 本文案:
```text
Claude認定試験5種（CCAO-F/CCDV-F・P/CCAR-F・P）の対策サイトを無料・登録不要で公開中。
各5回・計1,850問の日本語練習問題と120分模試、全選択肢解説、出題範囲比較表つき。
https://naojun.jp/claude-cert/?utm_source=x&utm_medium=organic_social&utm_campaign=claude_cert_x_overview_202612
```

#### X 案2：開発者・アーキテクト向け（Claude Code / MCP / 1,850問模試）
- URL: `https://naojun.jp/claude-cert/?utm_source=x&utm_medium=organic_social&utm_campaign=claude_cert_x_dev_202612`
- 本文案:
```text
CCDV-F/P（各350問）やCCAR-F（450問）・P（350問）で問われるエージェント設計・MCP・Claude Codeの比重を比較表で整理。
全5試験・計1,850問の模試と解説を無料・登録不要で利用できます。
https://naojun.jp/claude-cert/?utm_source=x&utm_medium=organic_social&utm_campaign=claude_cert_x_dev_202612
```

### Bluesky 向け（2案・投稿先 `@naojun.jp`）

#### Bluesky 案1：全5試験・1,850問と全選択肢解説の案内（別ブランチ `content/social.json` 反映済み）
- URL: `https://naojun.jp/claude-cert/?utm_source=bluesky&utm_medium=organic_social&utm_campaign=claude_cert_bsky_overview_202612`
- 本文案:
```text
Claude認定試験5種（CCAO-F/CCDV-F・P/CCAR-F・P）の対策サイトを無料・登録不要で公開中。
各5回・計1,850問の日本語練習問題と120分模試、全選択肢解説、出題範囲比較表つき。
https://naojun.jp/claude-cert/?utm_source=bluesky&utm_medium=organic_social&utm_campaign=claude_cert_bsky_overview_202612
```

#### Bluesky 案2：5試験の出題範囲比較から選ぶ切り口
- URL: `https://naojun.jp/claude-cert/?utm_source=bluesky&utm_medium=organic_social&utm_campaign=claude_cert_bsky_compare_202612`
- 本文案:
```text
Claude認定試験の5区分（Associate / Developer / Architect）は、評価・監視が厚いCCDV-Pや、エージェント設計とClaude Code比重が大きいCCAR-Fなど出題傾向が異なります。
10話題の比較表と計1,850問の日本語問題集を無料・登録不要で使えます。
https://naojun.jp/claude-cert/?utm_source=bluesky&utm_medium=organic_social&utm_campaign=claude_cert_bsky_compare_202612
```

### 技術ブログ向け（Zenn / Qiita 等・2案）

#### 技術ブログ 案1：5試験の出題範囲比較＋非公式1,850問問題集の活用ガイド
- 想定タイトル: `Claude認定試験5種（CCAO・CCDV・CCAR）の出題範囲を公式ガイドから比較したメモ（無料・非公式の日本語練習問題1,850問あり）`
- URL: `https://naojun.jp/claude-cert/?utm_source=techblog&utm_medium=referral&utm_campaign=claude_cert_blog_compare_202612`
- 構成骨子:
  1. Claude認定試験5種（CCAO-F / CCDV-F / CCDV-P / CCAR-F / CCAR-P）の対象者・問題数・時間・受験料（一次情報である公式ガイド・Pearson VUEリンクを明記）
  2. 10話題での比重比較から見える違い（CCAO-Fは出力評価20%、CCDV-Pは評価・監視・デバッグ34%、CCAR-Fはエージェント設計27%＋Claude Code 20%）
  3. 学習補助として公開した非公式・無料・登録不要の日本語練習問題サイト（各5回・計1,850問：CCAO-F 350 / CCDV-F 350 / CCDV-P 350 / CCAR-F 450 / CCAR-P 350）の紹介
  4. 注意事項（Anthropic・Pearson VUE とは無関係な非公式教材／実際の試験問題ではなく合格保証なし／問題はAI作成・別AI点検で人の専門家未監修／解答履歴はブラウザ内のみ保存）
- 導入文＋誘導文案:
```markdown
Claude認定試験は5つの試験区分に分かれており、公式ガイドは英語PDFで公開されています。どれから受けるか迷ったため、公式ガイドの分野と比重を横並びで整理し、あわせて日本語の非公式練習問題・模試サイト（全5試験・各5回、計1,850問）を無料・登録不要で公開しました。

- 非公式対策サイト（計1,850問・無料）: [Claude認定試験 対策室](https://naojun.jp/claude-cert/?utm_source=techblog&utm_medium=referral&utm_campaign=claude_cert_blog_compare_202612)

※Anthropic・Pearson VUE とは無関係の非公式教材です。実際の試験問題ではなく合格を保証するものでもありません。問題と解説はAIで作成し別のAIで点検しており、人の専門家の監修は受けていません。公式の受験要件や最新規定は必ず公式ガイド・Pearson VUEで確認してください。
```

#### 技術ブログ 案2：CCAR-F / CCDV-F 対策の進め方（公式ドキュメント＋非公式模試の往復手順）
- 想定タイトル: `CCAR-F / CCDV-F の受験準備メモ：公式ドキュメントの読み方と非公式日本語模試（各5回分）での弱点確認`
- URL: `https://naojun.jp/claude-cert/?utm_source=techblog&utm_medium=referral&utm_campaign=claude_cert_blog_study_202612`
- 構成骨子:
  1. 開発者・アーキテクト向け試験の前提（Claude Platform Docs / Claude Code Docs / MCP 仕様が一次教材）
  2. CCAR-F（6シナリオ中4シナリオ抽出・60問・120分／対策室450問・5回分）と CCDV-F（8分野・70問・120分／対策室350問・5回分）の形式差
  3. 公式ガイド→第1〜4回の練習モード（誤答選択肢の条件確認）→第5回の120分模試→分野別弱点復習の進め方（全5試験計1,850問の活用）
  4. 非公式教材の限界（AI作成・別AI点検、人の専門家未監修、実問題・合格保証なし、解答・得点はサーバー非送信）
- 導入文＋誘導文案:
```markdown
CCDV-F や CCAR-F の準備では、Claude Platform Docs・Claude Code Docs・MCP仕様など公式資料の読み込みが基本になります。理解の抜け漏れを日本語で確認する補助教材として、全5試験・各5回（計1,850問：CCDV-F 350問、CCAR-F 450問ほか）の非公式練習問題と120分模試モードを無料・登録不要で用意しました。

- 練習問題・模試（計1,850問・無料・登録不要）: [Claude認定試験 対策室](https://naojun.jp/claude-cert/?utm_source=techblog&utm_medium=referral&utm_campaign=claude_cert_blog_study_202612)

※Anthropic・Pearson VUE とは関係のない非公式サイトです。問題・解説はAI作成および別AIによる点検のみを行っており、人の専門家の監修は受けていません。実際の試験問題ではなく、換算スコアは練習用の目安であり合格を保証しません。解答内容や得点はブラウザ内のみに保存され、外部へ送信されません。
```

---

## 4. 効果測定（UTM別到達の確認と14日後・28日後比較）

### 計測経路の確認結果（コード確認済み）
- **対象ページの計測導入**: `/claude-cert/` と5試験ページすべてで `/assets/js/main.js?v=20261025a` を読み込み済み（HUB-091で反映済み）。
- **UTM別到達の取得可否**: **取得可能**。`assets/js/main.js` が `utm_source` / `utm_medium` / `utm_campaign` を読み取り、ファーストパーティ集計エンドポイント（`/e`）へ `action=landing` と `action=daily_visit` を送信する。
  - **必須条件**: 値はすべて `/^[a-z0-9_-]+$/`（小文字英数字・`_`・`-` のみ）、長さ上限は `utm_source` 32文字・`utm_medium` 32文字・`utm_campaign` 64文字。規約外は `'unknown'` に丸められる。
  - **プライバシー境界**: `main.js` が送信するのは `path`, `ref`, `action`, `landing`, `source`, `medium`, `campaign`, `destination` のみ。`claude-cert/assets/practice.js` の解答・得点は `localStorage` のみに保存され、共有ボタンURLにも得点は含めない（個人情報・回答内容・得点は一切送信しない）。
- **集計面の制約と対策**:
  - 集計APIの `/daily` は直近7日（JST）、`/funnel` は直近28日（UTC）のローリング集計であり、**14日固定窓**と **`path × utm_campaign` のクロス集計**は未実装。
  - 対策: (1) 上記のように `utm_campaign` を必ず `claude_cert_` プレフィックス付きの一意IDにして、サイト全体のキャンペーン集計から `/claude-cert/` 向け施策を分離判別する。(2) 公開/投稿日を Day 0 とし、**Day 0・Day 14・Day 28** に Jun Operations Portal（`#analytics-naojun`）で同項目を記録して比較する。

### 14日後・28日後 比較記録テンプレート
| 計測時点 | 対象日（目安） | サイト7日平均PV (JST) | `/claude-cert/` 系30日PV | `claude_cert_*` UTM到達 (`landing` / `daily_visit`) | Google検索登録数 (`site:naojun.jp/claude-cert/`) | Bing検索流入（サイト30日） |
|---|---|---:|---:|---:|---:|---:|
| Day 0（ベースライン） | 2026-12-26 | 7.6（途中） | `/ccao-f/` 3, `/` 2（他不明） | 0 / 0 | 0 | 23 |
| Day 14（施策開始+14日） | 2027-01-09 | 未計測 | 未計測 | 未計測 | 未計測 | 未計測 |
| Day 28（施策開始+28日） | 2027-01-23 | 未計測 | 未計測 | 未計測 | 未計測 | 未計測 |

---

## 5. 優先順位つき施策表

| 優先 | 施策 | 効果の見込み | 手間 | 確信度 | 状態 / 承認メモ |
|---|---|---|---|---|---|
| **P0** | **Google Search Console で `/claude-cert/` と5試験URLのインデックス登録を申請**（＋サイトマップ再送信） | 高（現在Google未登録0件→検索露出の前提条件） | 小（5〜10分） | 高 | **今回は見送り**（Jun指示によりSearch Console作業は対象外） |
| **P0** | **X・Bluesky の紹介文（1,850問・UTM付き）を承認後に公開**（案1→数日空けて案2、同文連投なし） | 中〜高（即時到達＋初期クロール促進・12/31目標への最短経路） | 小（10分） | 中〜高 | **投稿前確認待ち（未投稿）**：Bluesky は `content/social.json` 追加後に既存 `discovery-pulse.yml`（手動 `workflow_dispatch` あり）で配信可能。X は既存 Actions に `/claude-cert/` 手動投稿経路なし（`x_social_publish.mjs` 拡張または手動投稿が必要） |
| **P1** | **技術ブログ（Zenn / Qiita 等）へ比較記事・学習メモ記事を1〜2本公開**（1,850問・UTM付き） | 高（受験検討層の検索クエリ「Claude認定試験 対策 / CCAO-F / CCAR-F」でドメイン権威を借りて上位獲得・継続流入） | 中（1〜2時間/本） | 高 | **構成と導入案作成済み・Jun承認必須**（外部投稿） |
| **P1** | **各試験ページSEO強化（静的出題分野と比重・`title`/`description`・試験別`FAQPage`・相互リンク）＋内部リンク強化（`ai-dev/`, `tools/3lines/` 3記事）** | 中（個別試験・分野クエリでの検索適合度向上＋開発者読者の回遊経路強化） | 小（済） | 高 | **本ブランチで実装・検証済み**（`claude-cert/data/` 未変更・`main`反映はJun承認後） |
| **P2** | **Bing Webmaster Tools 確認と IndexNow 送信確認** | 低〜中（サイト30日流入でBing 23・Yahoo 17と実績大。`discovery-pulse.yml` 経由で `main` push時に自動通知されるが登録状態は未確認） | 小（10分） | 中 | **未確認・申請操作はJun承認後** |
| **P2** | **Day 0 / Day 14 / Day 28 のUTM効果測定レビューと次手判断** | 中（チャネル別効率の可視化・効果の出た媒体へ集中） | 小（15分/回） | 高 | **測定手順策定済み**（Day 0 記録完了） |
