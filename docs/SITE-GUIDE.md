# NAOJUN STUDIOS サイト設計・ページ作成規約

Version 3.0 / 2026-12-25。見た目と構成の正は [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md)、実装上の正は `assets/css/ns.css`・`assets/css/site.css`・`_partials/`・`scripts/sync_studio.py`・`content/*.json`。通常更新は影響箇所を確認して早く公開し、利用状況から改善する。

## 1. 名称と語り口

正式なマスターブランド名は **NAOJUN STUDIOS**。ロゴ、title、OGP、構造化データ、copyright をこの表記に統一する。
`naojun.jp` は正規ドメインとして維持する。`NaoJun Investment Observatory` `NaoJun Stay Atlas` は作品固有名として維持する。

- タグラインは「日々に、小さな発明を。」。
- 公式サイトの語り口で「何が、誰に、どう使えるか」を短く書く。作り手の人数・続柄を前面に出す表現（「ふたり」「夫婦」「小さなスタジオ」等）は使わない。
- 会社を思わせる語（株式会社、会社）、架空の利用者数・受賞歴・経歴を書かない。
- 日本語が主言語。英語は作品固有名だけにする。
- AIは制作手段。記事の調査・編集者表示は残し、読者への価値より内部技術を前に出さない。

## 2. 構成

- 共通ヘッダー：作品 / レポート / スタジオについて / お問い合わせ / ストア。項目を増やさない。
- ホーム表紙の下の「一押し」は1件だけ。`content/site.json` の `pickup_id` で作品を指定する（空なら出ない）。
- Claude認定試験の対策は独立したデザインの別サイトとして扱い、本体からは「一押し」と台帳で案内する。
- 棚は固定の5つ：ゲーム（game）/ アプリ（companion）/ ツール（tool）/ レポート（research）/ 映像（film）。
- ホーム、`/works/`、`/reports/`、各シリーズ一覧、フッターは台帳と feed から生成する。直接HTMLを書き足さない。
- 既存URLは移動しない。

## 3. 追加の手順

### 作品を1件足す
1. 公開ページを作る（`works/_templates/project-template.html` を使う）。
2. `content/works.json` に1件足す：`id`（小文字英数字とハイフン）、`title`、`summary`、`href`、`category`、`status`、`featured`。
   実画面があれば `specimen`（`src`・`width`・`height`・`alt`、任意で `focus`）。本物の画面だけを使う。横1400px以上を推奨。
3. `python scripts/sync_studio.py` → `python scripts/build_discovery.py` を実行し、生成物を同じPRに含める。

棚の先頭の大きな1件は、`specimen` を持つ `featured: true` の作品から自動で選ぶ。ホームは1棚の行数を制限し、超えた分は「すべて見る」に回る。

### 環境音の公開映像を1件足す
`film` の「環境音・作業用BGM」は、既存の正規紹介ページ `/works/ambient-sounds/` に集約する。公開を実測できたNAOJUN STUDIOS公式YouTube動画だけを `content/works.json` の同作品の `ambient_videos` に追記する。各動画は実測した `youtube_id`・`visibility: public`・`published_at`（実公開時刻、時差を含む）・`duration_seconds`・`visual_format`・`title`・`summary`・`uses`・公式サムネイル `specimen`（ローカル保存・実寸・alt）を記録する。先頭の動画の `specimen` が作品棚にも使われるよう、作品の `specimen` と揃える。
`python scripts/build_ambient_films.py` → `python scripts/sync_studio.py` → `python scripts/build_discovery.py` を順に実行。リンク先で再生する（埋め込み・自動再生なし）。公開予約・限定公開・未確認動画は掲載しない。公式SNSの初回紹介は同じ正規URLを使い、既存配信上限・重複除外を守る。

### 記事を出す
分野別の `PUBLISHER.md` に従う。テンプレートのプレースホルダーを埋め、`feed.json` を更新してから、上の2つのスクリプトを実行する。
一覧・最新号・バックナンバー・目次は自動生成。生成された部分は直接編集しない。

### 独立したアプリ画面
`DESIGN-SYSTEM.md` §11 に従う。共通ヘッダー・フッターは `<!-- studio:header:start -->` / `<!-- studio:footer:start -->` のマーカーで囲んで置くと、同期の対象になる。

## 4. 公開前の確認

```
python scripts/test_studio_contract.py
python scripts/sync_studio.py --check
python scripts/design-integrity.py
python scripts/build_discovery.py --check
```
共通の見た目を変えたら `VERSION`（sync_studio.py）を上げる。画面の確認は `scripts/design-smoke.cjs`（要 Playwright）。390px → 1440px の順に見る。
文言・記事・リンクだけの通常更新は、関連する短い確認と差分確認でよい。一時的な失敗は再試行し、認証・権限・承認の拒否は迂回しない。

## 5. リンク・SNS・運用

新規・重要な公開の広報計画、理由付きskip、実Pages/LIVE後の検索通知・許可済み告知、受領と7/28日効果測定は [PROMOTION-RUNBOOK.md](PROMOTION-RUNBOOK.md) を正本とする。技術修正・訂正・休刊・私的対象は宣伝のために増やさない。

- 公式YouTubeとストアのURLの正は `content/site.json`。Organization の `sameAs` は YouTube、Bluesky、STORES のみ。
- 新しいタブで開くリンクは、その旨を支援技術に伝え `rel="noopener noreferrer"` を付ける。
- 中学受験・投資の一覧は静的HTMLに記事リンクを持たせる（JavaScriptだけに依存しない）。
- 管理・集客の入口は Jun Operations Portal に統合する。内部ポータルや私的データのURLを公開サイトに置かない。
- 公式SNSの扱いは `SOCIAL-VOICE.md` に従う。宣伝コメント、DM、自動フォロー、大量定型返信はしない。
