# NAOJUN STUDIOS 公開・広報の運用規約

Version 1.0 / 2026-12-28。サイトの広報・検索発見・効果測定に関する単一の正本。画面・URL・生成の正本は [SITE-GUIDE.md](SITE-GUIDE.md)、返信の方針は [SOCIAL-VOICE.md](SOCIAL-VOICE.md)、各連載の編集・公開・休刊の権限は各 `PUBLISHER.md` と private source の規約を維持する。

## 1. 公開だけで終わらせない（何を広報するか）

目的は公開件数や投稿数ではなく、読者が有用な作品・調査・学習情報を発見し、実際に使えること。アクセスが少ないから記事を量産するのではなく、対象読者・困りごと・検索語の仮説を決め、公開された事実と用途を確認する。新規・重要更新の PR では、公開前に **広報計画を1件**作る。実行しない場合も理由を記録する。修正・復旧を宣伝作業の承認待ちで止めない。

| `kind` | 例 | 方針 |
|---|---|---|
| `new` | 新作、初公開、通常連載の新号 | 検索発見・関連する内部導線・適切な媒体の候補を用意。実際の外部送信は既存承認の範囲のみ。 |
| `material` | 新機能、問題集追加、読者に明確な価値を生む記事改訂 | 既存正規URLを使い、価値ある変更だけ紹介候補にする。同じURLの既配信を再送しない。 |
| `correction` | 既公開記事の事実・リンク訂正 | 同じID/URL・初回公開記録を維持。重要な訂正なら変更URLの検索通知は可、外部告知は既定で行わない。別途必要な訂正通知は具体的な承認を得る。 |
| `minor` / `technical` | 誤字、配色、保守、障害復旧、テスト・規約変更のみ | 広報・検索通知を省く理由を明示。通常の品質検証は維持。 |
| `hiatus` / `private` | 休刊、未公開、個人用・認証必須 | 公開広報・検索通知・計測対象外。私的URLや内容を外部台帳に入れない。 |

`web_only: true` は既存連載・任意のサイト限定公開を表す。外部告知を除外して検索可能な公開ページだけ整える。非公開・休刊・訂正・サイト限定をSNSの自動候補に混ぜない。予定・未公開作品を見出しやOGP・外部投稿に先出ししない。YouTube映像は公開された固有IDだけを既存 `/works/ambient-sounds/` 等の正規紹介に追加、個別の薄い宣伝ページを量産しない。

## 2. 1リリース・1計画・1担当

- 調査・編集・開発担当：正規URL、誰に何が役立つか、タイトル/概要/静的本文/内部導線/OGP/実画面、権利・出典・注意事項を用意。広告のために事実、効果、利用者数、試験合格・医学的効果を作らない。
- リリース責任者（通常 Dot またはテーマの既存担当）：同一リリースIDで PR/CI/Pages/LIVE、広報の承認/公開先/具体文面/日時/追加費用上限0円・既存枠の実消費の区別、予約と実公開の受領、7/28日効果を結び付ける。確定ソースと候補の差分を照合。既存の一作業者・既存配信経路。新しい常駐・ジョブ・DB・有料広告を増やさない。
- 承認者 Jun：既存公開権限と既存媒体の運用承認を維持する。サイト公開の承認だけで新しい外部投稿、新規接続、OAuth権限拡張、API課金を許可したことにしない。通常連載の新号に対する既存Bluesky配信だけは現行 `Discovery Pulse` の許可済み政策を維持（同号の訂正・サイト限定・休刊を除く）。新しい媒体/キャンペーンは本文・対象アカウント・リンク・時刻・費用をまとめて一度確認する。変更して承認済み本文/対象/日時がずれた場合は再確認。投稿権限と送信権限を勝手に拡大しない。
- 既存BUNKER:Nの「サイト」/計測と該当HUB票が進捗・効果の正本。公開リポジトリには秘密、個人情報、非公開原稿、承認用の私的ID、未公開動画ID、認証URL、個別統計を書かない。plan/approval/receiptの実物は既存private source、承認済みのHUB記録、限定artifact等に保持し、公開PRには非機密の種別・正規公開対象・担当・検査結果または省略理由を短く記す。

### 公開前チェック（重要な更新）

- [ ] 実際の正本・変更内容と利用者の価値、対象読者/検索意図を確認した。`release_id` は同じ号/作品の更新に適切な安定IDを用い、連載初回は既存 feed/distribution ID と対応させる。
- [ ] 公開予定の正規URLは `https://naojun.jp/…/`、重複canonical・noindex対象・誤った公開/私的URLなし。既存 `build_discovery.py --check`、`sync_studio.py --check`、対象CIで、モバイル上の静的本文/内部リンク、タイトル、meta description、公開OGP（実際のカード画像）、sitemap/RSSを確認。実変更の `lastmod` のみ。広告目的の入口やダミーURLは作らない。
- [ ] `distribution-plan` を保存し、予定媒体/対象アカウント/文面/UTM/公開後の予約時刻/承認範囲、または理由付きskipを記録。適切な媒体がなければ無理に投稿しない。通常初回公開のサイト権限と配信の権限を分離する。
- [ ] 7/28日の測定対象・観測範囲・初回観測を決める。まだ読めない値は未取得、実測で0と判明したときだけ0。新規計測導入前の欠測と既存範囲を分ける。

### 機械可読テンプレート（オフライン検証）

[distribution-plan.template.json](promotion/distribution-plan.template.json) をコピーして **private** な作業記録に保存する。例の `template: true` / `example-plan-only` は実運用に使えない。実物の `template:false`、安定ID、`kind`/`topic`/`owner`/`audience`/`user_value`、公開正規URL、`web_only`/skip理由、`max_extra_cost_yen:0` を設定する。これは追加費用を承認しない上限であり、既存の契約・API利用が無料である証拠でも、実際の消費額でもない。契約上限、残枠、実消費または見積、確認時刻（未確認は明記）は別のprivate受領記録に保持する。`channels` は媒体、アカウント、format、実原稿、正規URL+UTM（`utm_source`, `utm_medium`, `utm_campaign` の小文字英数字・ハイフン・アンダースコアだけ、個人識別子なし）、予定JST、承認/配信受領、理由、状態。1リリース1媒体の計画を基本とする。複数の別媒体を使う場合は各媒体の文面を読者に合わせ、同一・薄い宣伝文面の大量展開をしない。

```sh
python docs/promotion/validate_plan.py --template docs/promotion/distribution-plan.template.json
python docs/promotion/validate_plan.py /path/to/private-distribution-plan.json
```

`VALID SHAPE ONLY` は項目・整合性の検査を通した意味だけ。承認を発行・検証したわけでも、外部公開・スケジュール・検索申請・ネットワーク送信を行ったわけでもない。日付・SHA/HTTP等は実物の証拠から埋め、**まだない値はnull**。検査に通すために過去時刻やテスト用受領を捏造しない。承認時は `approval.authority: jun`、private承認参照、実承認JST、`payload_sha256`（`validate_plan.py` の `payload_digest(plan,item)` 関数で入力から算出）を記録。既存新号のBluesky standingのみ `standing_series` と実policy参照が候補、`release_id` は実 `ai-dev-daily-YYYY-MM-DD` / `admissions-weekly-YYYY-MM-DD` / `investment-weekly-YYYY-MM-DD` / `investment-monthly-YYYY-MM`。正規feed ID・URL・最新承認は別途読み戻す。

`live` は未公開時null。公開後、実main SHA、同じPages head SHA・成功run ID、HTTP200/実canonical、期待/実公開ファイルSHA-256一致、確認JSTを記録。他の変更URLを通知する場合は `live.additional_targets` に各実URL・HTTP・期待/実SHA・確認時刻を加え、全対象を確認する。`discovery.indexnow_receipt` は送信を実施した場合だけHTTP200/202・対象URL・時刻を記録。`gsc.verdict` は `unknown`/`not_applicable`/`unrecognized`/`discovered_not_indexed`/`crawled_not_indexed`/`indexed`、具体値は確認時刻付き。Googleの個別申請は `google_request` に既存権限による本人承認・正規UI・対象URL・時刻を残す。`measurement.coverage` は `tracked`/`excluded`/`unknown`、基準観測JST・7日/28日の各値/観測時刻/未知理由（未測定値null）を記録。

## 3. 公開後にのみ、検索通知と配信の実行

1. 必須CIのexact PR head、mainへの反映、対象デプロイ（Pages）の成功SHAを確認。公開正規URLのHTTP200・実canonical・公開内容の期待バイトSHA（旧版が200でも不可）、公開画像、リンク先を照合。予約動画・旧版・404・未CI・未反映は `pending_live`。別ゲートを迂回しない。
2. 検索発見は既存 `scripts/build_discovery.py`、`scripts/notify_discovery.py` と `discovery-pulse.yml` を利用。意味のある追加・更新 URL のみ差分でIndexNowへ（実際に削除の承認がある場合のみ削除URLも別対応）。サイト全体の移転等を除き全URLの再送を標準にしない。RSS/WebSubは実フィード更新の場合のみ。既提出sitemapをGoogle Search Console/Bingで読み、サイト所有確認・読込・URL検査・クリックを区別。IndexNow HTTP200/202やsitemap受理、`site:`検索の0件はGoogleで登録された証拠ではない。
3. Googleの通常サイトには Indexing API を使わない（JobPosting/対象ライブイベント専用）。URL Inspection APIはGoogleの登録版を読むもので申請APIではない。Search Console の正規UIで少数の重要URLを1回申請し、所有権・権限・当日の枠内で記録。次の確認に回し同じ未確認URLを毎時申請しない。403/429/認証不明を迂回しない。Google/Bingの登録・順位・アクセスを保証しない。
4. 外部告知は対象媒体の承認、実LIVE、予約日時を確認してから。`planned`/`approved`/`pending_live`/`scheduled`/`published`/`failed`/`unknown`/`skipped` を区別。配信APIが予約受理しただけで「公開済み」としない。投稿した時だけ公開permalink/実時刻、予約なら予約ID/予定時刻/読み戻し、未確定なら理由を記録。`failed`/`unknown`（失われた応答を含む）は既存API/投稿履歴/queueを先に照合し、同じ効果を盲目的に再実行しない。新しい投稿に既存の正規URL/IDを再利用して再送しない。既存 `social_publish.py` のcanonical・stable TID・PDS record GET、X/Bufferの承認済み台帳・queue/Sent読み戻しが正本。UTM、日付表記、末尾slash、aliasで重複をすり抜けない。
5. `Discovery Pulse` は信頼済み同一repo・main、GitHub Pages Appの最新成功deployment、正規のdynamic Pages runとexact SHAを確認し、実GETのcanonical・期待バイトを照合してから送信する。文書/テスト/実行コードだけの変更に限り、直前deployの同一公開artifactの証拠を利用できる。未反映新号、旧版200、404、未知のdeployは `pending_live` とし、既存の自然枠で再確認する。Pulseは生成の `--check` のみでmainを自動更新しない。配信ソースは既存承認済み `content/social.json` または通常連載の初回公開feedだけ。訂正・休刊・サイト限定・非公開・同一ID/URLは新たな告知にしない。初回か訂正かは日付文字列の比較だけでなくGit first-parentで同じfeed IDの初導入と実記事・編集内容の変更を照合する。予約時刻変更は配信可否だけに反映し、同じID/URLのBluesky TIDは初導入時のanchorを保持（過去の予約anchorの正規recordも先に照合）。履歴不完全、同IDのURL差替え、原稿不一致は保留。実際の独立LIVE検収と自然配信受領なしに本番合格を主張しない。

### Discoveryの差分受領と復旧

- `scripts/release_gate.py` と `scripts/notify_discovery.py` は、最後に受領確認済みの正規ページ単位の内容SHAと最新main/成功deploy/実GETを比べ、途中のpushイベントが消えても未受領の差分を取りこぼさない。mtime、共通ヘッダー/フッター・「ほかの号」の生成導線・CSS・共通navigation/analytics JSだけの差、サイト限定AIしりとりは自動の検索通知対象外。ページ固有JS・設定、および現行各試験ページの個別問題データは実公開依存artifactとして差分と実GETを確認する。その他の間接データだけの重要更新では担当が正規ページの利用者価値/内容も更新し、事前の計画と対象URLを明示する（任意の全資産をページ差分として扱わない）。初回は実公開が確認された固定seedをbaselineと記録し、全既存URLを送信済みと偽らず、また全URLを再通知しない。更新された公開ページだけのIndexNow、実feed変更のWebSubは別々の受領。削除URLは以前の公開canonicalの実ソース・mainでの削除・成功deploy・実404/410を全て確認する。移転301やnoindex切替は自動で削除通知しない。
- 既存Pulseの `contents:write` 権限だけを使い、専用 `refs/heads/naojun-discovery-checkpoint` のJSON1ファイルに公開canonical・内容SHA/デプロイSHA・HTTP状態・時刻だけを保持する。main・Pagesや他の配信キューには書かない。秘密、承認ID、個別統計、非公開URL、外部応答の生データは記録しない。非force fast-forward CASで送信前claimと実受領を確定し、並行run・失われた受領を再送の根拠にしない。refが不在かつ公開内容がseedから変わっているときは失われた受領の可能性として保留し、勝手にreseedしない。
- IndexNow 200/202は受付であり検索登録ではない。429はRetry-Afterと既存枠で最低1時間待つ。403/422等の明示拒否や認証不明で別endpointへ自動で切り替えない（fallbackなし）。送信先は `INDEXNOW_ENDPOINT` の1か所：2027-01-02、`api.indexnow.org` が `UserForbiddedToAccessSite` で拒否したため、Junの承認で参加先の `https://yandex.com/indexnow` に変更した（[IndexNow FAQ](https://indexnow.org/faq) は参加先間の共有を記載。Bingでの受付・反映は未確認）。次の変更もJunの承認が要る。[IndexNow公式仕様](https://www.indexnow.org/documentation) の422はURL/host不一致とkey schemaの両方があり、403も応答だけでは個々の原因を断定できない。現行adapterは集約HTTP statusだけを受けるので、証拠のない4xx（429を除く）はchannel全体の拒否として停止。URLが特定された明示的な拒否と区別する（現行endpointではexact target証拠未取得、推測でscopeを狭めない）。別channel、無衝突の対象は既存権限内で継続。通信切断/5xx/受領保存失敗は `unknown/inflight`。同一URL・同じ内容signature、または同一feed SHAの自動再送は禁止。異なる意味内容・feed SHAは全体の拒否/429がない場合に限り、従来どおり新しいLIVE照合とCAS claimのうえ1回だけ送信可能（既存429 cooldown後の再試行は別）。昔の不明signatureが再出現しても再送しない。台帳schema 2はsignatureごとの全試行と既存schema 1受領/成功・baselineを保持。旧refの読取だけではmigrationを保存しない。自動の新cron、APIキー、DB、課金は追加しない。
- Receiptの `delivery_complete:false` は未達。新たな失敗、集約またはURL明示拒否、retry_once消費済み、checkpoint失敗は `attention_required:true`・非0。`held_previous` の通信不明/429は最初の既存試行時刻を基準に2時間以上（既存1時間枠2回相当）で非0。実証できた通常のdeploy待ち (`pending_live`) および次の bounded batch は、exact current mainと受領済みcheckpointを読み取って、未受領の正規ページ/実feedの「現signatureが連続して存在する最初の内容変更commit」をfirst-parent履歴で確認し、未達の最古時刻から2時間未満だけ通常待機として扱う。別ページ・共通ナビ・文書/コードだけの新しいcommitで未達の時刻を若返らせない。未受領対象が無いdeployだけの待機ではexact mainのcommit時刻を使う。履歴不足・履歴探索上限40/対象20・時刻不明または2時間以上は非0。以前のchannel/対象の拒否・不明保留はdeploy待ちでも読み取りで可視化する。未証明の待ち（認証・取得・不明な公開SHA/状態）、明示的な生成不一致も非0。新規送信無しでも保持中の集約拒否を非0で可視化し、原因が未判明ならHUBにその通り記載。通常Pages deploy中の短い待機を新規障害と捏造しない。

#### 個別の復旧（通常の配信とは別、Jun承認が必要）

既存の正規 `Discovery Pulse` の **workflow_dispatch** で、Jun本人のアカウントによる実際の個別承認・実対象とcheckpoint最新SHAを照合してから `discovery_recovery` を入力する。通常実行時は空欄。承認記録/秘密は公開workflow入力には置かず、private承認記録で確認する。入力欄には公開checkpoint SHA、channel (`indexnow`/`websub`)、正規対象URL（WebSubは `https://naojun.jp/feed.xml`）、HTTP送信時の意味内容signature（削除は `deleted`）、action (`release`/`retry_once`/`release_batch`/`retry_batch`) のみ。実値は直前に既存checkpointから読み、例示値で実行しない。次は**形式のみ**：

```json
{"action":"release","channel":"indexnow","url":"https://naojun.jp/","signature":"<exact 64hex>","checkpoint":"<exact 40hex>"}
```

- `release` が安全な既定：旧未確定/拒否signatureを `abandoned` として保持し永久に自動再送しない。実送信0、accepted偽造なし、他の保留・feed・SNSも発行しない。全channelの拒否が複数あれば1件ずつ実確認し、他の拒否は勝手に解除しない。拒否に対する一回のretryがtimeout/5xx/別の失敗でも元の集約拒否は継続し、そのsignatureの実成功受領か明示releaseだけで解除する。429のRetry-Afterはreleaseでも短縮しない。記録を消去・reset・reseedしない。
- `release_batch` / `retry_batch`（IndexNowのみ）は、指定した1件と同じ1回のPOSTで拒否された集約分だけをまとめて扱う（main/Pages SHA・HTTP statusが同じで受領時刻が5秒以内）。別のPOSTの拒否は解除しない。`release_batch` は実送信0で `abandoned`。`retry_batch` は現在の版だけを1回のPOSTで再送して各signatureの一回の再送枠を消費し、更新済みで置き換わった旧版は `abandoned` にする。拒否が続けば保留のまま。HTTP拒否応答は短いエラーコードだけを `provider_error` としてreceiptに残し、本文は残さない。checkpointと判定は変えない。
- `retry_once` は同一signatureを一度だけ再送する明示承認（releaseと別の選択）。追加実行前にprovider拒否の根拠とリスクを確認し、現行の送信先（`INDEXNOW_ENDPOINT`）・exact current main/Pages/公開hash・key公開実体・全体cooldownを再照合。未受領の同一signature以外は不可。CASで `retry_used` とinflightをPOST前に永続確定、所有権を再照合。CAS競合・応答喪失・前提変化なら再送0/または未確定のまま追加送信0。一回の許可を自然runやdispatchの再実行で復活させない（手動429も自動再試行0）。成功/失敗は実HTTPと別CAS受領に基づく。旧signatureのrelease後は同じsignatureへのretry不可。復旧dispatchで通常SNS・profile変更・他targetを実行しない。今回の復旧コードを公開する承認は、実際のrelease/retryを承認するものではない。
- Xの別ワークフロー/Buffer・note/Zenn・YouTube接続はこのPulseの実装対象外で変更しない。Xの承認済み単発投稿はNINA/担当者が実LIVE・同一canonical・期限・既存費用枠を照合する責務を維持し、追加の自動LIVEゲートが必要なら別途規約と承認範囲内で検証する。

## 4. 媒体別の扱い（費用を増やさない）

| 経路 | 使い方 |
|---|---|
| 公式サイト | 既存作品/レポート/学習案内から自然な静的内部リンク。作品棚・同シリーズページへ集約。自動再生、強制遷移、ダミー流入、検索語だけの薄いページは作らない。 |
| Bluesky `@naojun.jp` | 既存 `content/social.json` + feed と `discovery-pulse.yml`。1日最大3件/JST 7–23時/最短4時間、対象同一URLは再投稿しない。実URL・読者への価値・正規UTM/画像カードの見え方を確認。DM/返信で宣伝しない。 |
| X | `@naojun_security` はAI開発・認定、`@naojun_juken` は受験、`@naojun_markets` は投資。テーマ外に送らない（例外として、X定時投稿の works 枠で扱う無料ゲーム・無料ツール・公開映像の紹介は `@naojun_security` の候補に含め、公開・有効化は Jun の判断による）。現在は `x-social-nina.yml` + `content/x-social-approved.json` の承認済み単発経路または既存Bufferの本人承認済み予約。毎号の自動X投稿ではない。ブラウザの非公式スクリプト、同内容複数口座、トレンド便乗・有料APIの無断消費をしない。Buffer Free（最大3チャネル・各10予約）の既存接続を優先し、実費0円は既存Free接続と実際の利用条件を照合できた場合だけ記録する。有料X APIは既存の承認済み年額上限（private正本）の残枠・実消費と見積を区別してprivate受領記録に残す。残枠/費用不明なら利用を保留。新API認可・鍵・追加費用・上限増は別許可、実権限と残枠の確認後のみ。 |
| note `@naojunjp` | 自分の一次資料や実際に試した操作・学習方法・比較、読者が役立つ独自の記事1本。記事自体に価値を持たせ、関係する正規リンク1件。個人Freeは正規エディター/承認済み公開を使う。note pro契約・公式MCPは現在使わない。 |
| Zenn `@naojunjp` | 実際の技術・検証結果・環境・再現方法・限界が主。宣伝専用記事や未検証/機械的記事量産はしない。正規エディターと確認済み無料下書き。GitHub連携・権限追加は別承認。 |
| YouTube `@naojunjp` | 既存公開ID/サムネ・動画説明・正規紹介ページと、視聴者用途に沿う再生リスト/内部リンク候補を再利用。投稿/タイトル/説明/playlist等変更は個別承認と正式Studio権限。予約は公開と区別。AI合成申告・権利・初回URL・尺を維持。Shorts/Community追加は利用可能な公式機能・本人承認範囲のみ。再生時間/保存等の取得には実Analytics認可が必要。 |

## 5. 効果測定（BUNKER:Nの既存サイト欄）

Day0（公開前に存在する実観測、なければ未知）→ 7日・28日で同条件を比較。ここでの「PV」は表示回数、ブラウザ推計は実人数ではない。当日途中、測定開始前、新規計測範囲、内部テストは通常の流入増に混ぜない。検索：Google/Bingの表示・クリック・CTR・検索語/ページ・登録状態。サイト：PV、landing、UTM別流入、内部回遊・有用な操作。SNS/note/Zenn：公開permalink・表示/反応と実UTM流入を分離。YouTube：公開齢を揃えた視聴数・総再生時間・平均視聴時間・表示・CTR・視聴経路・いいね/再生リスト追加など。未認可/欠測はnull、0と解釈しない。効果の出た入口へ集中し、小標本でタイトル/サムネを頻繁にいじらない。広告や宣伝本数を成果指標にしない。

既存 `assets/js/main.js` の匿名計測、既存のBUNKER:Nサイト／`#analytics-naojun`・実HUB案件の測定を利用。個人の閲覧・回答・家庭情報は収集しない。AIしりとり等の無通信/プライバシー契約を変えない。測定ができない場合は理由と次の確認を記録するだけで、運用上の重大障害以外は既存の障害対応を永久ループさせない。

## 6. 参考にした公式規約と実装パターン（2026-12-28調査）

外部コードを導入したものではない。既存標準の判断根拠として参照し、採用するOSSの版/ライセンス/安全性は実装時に再照合する。

- [Changesets（MIT）](https://github.com/changesets/changesets/blob/main/docs/detailed-explanation.md)：PR時点のrelease intentと説明を機械可読に記録し、リリース不要の変更を区別する設計。
- [Lighthouse CI（Apache-2.0）](https://github.com/GoogleChrome/lighthouse-ci)：対象ページのローカル検証・assert・受領保存。現在は既存Discovery/Studio smokeを活用し、全ページ重い監査や追加SaaSを入れない。
- [GitHub Actions events](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)：trusted main のデプロイ成功と実配信を検証して後続処理を走らせる考え方。未信頼PRコードや単なるworkflow名/成功表示に書込権限を渡さない。
- [Google Sitemap](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)、[URL Inspection](https://developers.google.com/webmaster-tools/v1/urlInspection.index/inspect)、[再クロール申請](https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl)、[Indexing APIの対象制限](https://developers.google.com/search/apis/indexing-api/v3/using-api)、[IndexNow FAQ](https://www.indexnow.org/faq)。
- [AT Protocol実装（MIT/Apache-2.0）](https://github.com/bluesky-social/atproto)、[TID仕様](https://atproto.com/specs/tid)、[Bluesky Community Guidelines](https://bsky.social/about/support/community-guidelines)。
- [X Automation Rules](https://help.x.com/en/rules-and-policies/x-automation)、[Buffer Free](https://buffer.com/pricing)、[Buffer GraphQL予約例](https://developers.buffer.com/examples/create-scheduled-post.html)、[Buffer公式サンプル（MIT）](https://github.com/bufferapp/buffer-sample-apps)。参考経路であり、実API接続追加の許可ではない。
- [Zennガイドライン](https://zenn.dev/guideline)、[利用規約](https://zenn.dev/terms)、[zenn-editor（MIT）](https://github.com/zenn-dev/zenn-editor)、[Zenn GitHub連携](https://zenn.dev/zenn/articles/connect-to-github)、[note pro MCP公式](https://note.jp/n/n539d0c85619a)（pro契約者限定）。
- [YouTube検索の仕組み](https://support.google.com/youtube/answer/16090438)、[動画の表示・タイトル](https://support.google.com/youtube/answer/12340300)、[CTRの注意](https://support.google.com/youtube/answer/7628154)、[Analytics API](https://developers.google.com/youtube/analytics/reference/reports/query)。
