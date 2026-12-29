# Admission Planner — 日程・手続き（新版）

従来版の学校検索とは独立した静的ブラウザツール。アカウント・外部API・サーバーへの入力転送は不要です。選択した試験、年度、模試・偏差値帯、志望順、手入力項目・明示した出願状況はこのブラウザの localStorage に保存し、リセット操作で削除できます。匿名ページ計測もこのページでは行いません。公式出典リンクは読者が明示的に開くものです。旧保存キーから現行の専用キーに初回移行し、旧HTMLのキャッシュからの操作が新版の追加校を削除しないよう保存を隔離します。新版の明示的リセットでは現行と旧2世代のキーを削除します。

## 日程データ

- 現行 `catalog-growth.json` は確認日 2026-12-29 の2027年度97校・363選択肢（方式別を含む）。既存38校123選択肢の事実は全件保持し、追加59校240選択肢を学校別公式要項と自治体公表資料で確認しました。自治体公表のみの学校は学校の最新募集要項未照合。日付・明示された枠だけ掲載し、その他はいったん未確認で残します。自治体一覧の願書締切は東京都では原則郵送のため、WEB/納付時刻を推定しません。枠未確認の日程は両方の候補に表示しますが、午前/午後確認済み件数とは分け、同日の他校と同時に選べません。日程・募集対象・方式・手続条件を学校公式資料で再確認してください。
- 4都県の私立外部募集校（東京180、神奈川56、埼玉32、千葉26の参考分母294。県ごとの中学・中等教育学校の範囲・内部募集・募集停止の違いと公表後の改定あり。国公立別）の校数のカバー率と、学校別一次資料の確認校・暫定校・枠・3種類の具体時刻の収録件数を独立して表示します。学校数や3時刻の収録数は全方式・全手続確認の意味ではありません。特別入試、帰国生、条件付き方式、対象期間外、募集停止等の未収録や別学校の可能性があります。
- 2028年度は2027年度の推測値を一切生成しません。未収録年度・学校・方式は利用者の手入力で明示区別します。学校の最新案内を必ず優先します。
- 日付は ISO YYYY-MM-DD または YYYY-MM-DDTHH:mm（JST）、時刻/額不明は null。主要未確認件数は期限日・必須金額・試験/発表/来校必要時刻・会場を数え、日付のみ公式確認済みの一般期限は時刻未確認と区別表示します。0件は全項目確定を意味しません。公式の目安は `approximate`、分納・延納・書類・特別資格は `condition`、本当に任意の支出等は `optional`、指定集合は `appointment`。資料に別途条件がある場合は `notes`、`requirements`、追加参照。試験終時刻は科目終了で、退出時刻や移動可否の確定ではないことを表示。
- 学校の公式募集要項・修正告知・手続資料の当年の事実（数値、日程、条件）を照合。PDF原文/画像を同梱せず、前年参考額を新年度確定額に置き換えない。条件付き延納は申請・前納等期限を別イベントにする。共通支出や同時出願の割引を重複集計しない。特定方式の対象・会場・日付が確認できなければ未知または対象外。
- `difficulty` は空。学校別偏差値一覧、合格率の推定、他塾からの換算は配布しない。利用しうるのは同じ提供元・年度・回で公開許諾が確認された範囲のみ。公開JS内のデータは秘匿情報ではないため、生の第三者データ・非公開契約データを埋め込まない。利用条件を満たさない場合は日程・期限の助言のみ。
- 毎年公表・修正された公式日程を確認して日程データを更新する場合は、学校・回・年度・出典・確認日ごとに照合し、更新日の以前/以後で不明範囲が変わることを明示します。

### 2027年度前回の収録範囲（38校版・比較用）

| 日程 | 旧午前/午後 | 現午前/午後 |
|---|---:|---:|
| 2/1 | 13/4 | 26/14 |
| 2/2 | 6/2 | 17/12 |
| 2/3 | 5/1 | 9/7 |
| 2/4 | 7/0 | 12/1 |
| 2/5 | 3/0 | 4/1 |

1月は17→20選択肢。2/2午前は17選択肢・16校。追加は洗足学園、吉祥女子、大妻、恵泉、山脇、淑徳与野、広尾学園、東京都市大学等々力、明治大学付属明治、桜蔭、女子学院、桐朋、東邦大学付属東邦、神奈川大学附属、芝浦工業大学附属、目黒日本大学、日本大学豊山女子。各レコードに学校公式URLと参照節を保持。自治体の総数とこの収録数は異なる母集団・方式であり、全試験情報を提供しているとは扱いません。日程追加は原典更新時に照合し、旧IDは使い回さないこと。


### 継続収録の管理（97校版）

1. 次の公式母集団から未収録校を選ぶ：[東京都](https://www.metro.tokyo.lg.jp/ja/information/press/2026/10/2026100712)、[神奈川県](https://www.pref.kanagawa.jp/docs/v3e/prs/r3416067.html)、[埼玉県](https://www.pref.saitama.lg.jp/a0204/nyuusiyoukou.html)、[千葉県](https://www.pref.chiba.lg.jp/gakuji/press/2026/r9boshuuyoukou.html)。学校別の最新公式要項と訂正を最優先。OCRや外部索引の名前は検索手掛かりに限り、実際の一次資料で年度・学校名・募集区分・日付・明示AM/PMを照合してから収録。原表・PDF画像・第三者塾データ・著作物の転載なし。公表資料の確認日とURLは各校・各回に記録し、自治体のみの出典は `source.level: prefecture`、学校一次は `school`（既存出典は従来通り学校一次）。
2. 次回の担当者は各校の未収録・部分収録・最新資料確認待ちを区別する。運用上の調査候補・原資料・SHA、検証済みJSONは非公開作業資料として保管する。学校名・宛先・受付日時等の個別事実のみを `reviewed` 追加レコード（`[{school:{...},rounds:[...]}]`）に整形。旧データを削除したりIDを使い回したりしない。`scripts/admission_catalog/extend_catalog.py BASE REVIEWED OUT` は新規校・回を重複検査し、対象年・期間・HTTPS出典・自治体部分の時刻/金額推測なしを検証する。既存校の詳細追補は同じ回IDに対する独立review付き限定変更として扱う。未確認はnullで、存在しないとみなさない。
3. 旧版の全物理asset・保存キーを維持。追加後の版は新app/catalog物理URL、旧保存を初回copyし新規IDを古いキャッシュによる削除から守る。新規利用者の明示resetのみ全世代を削除できる。出典精度/枠未確認を候補・選択・日別・出典欄・印刷に表示する。自治体の未照合時刻で具体的な同日移動可否や支払実行を保証しない。
4. 独立担当の一次資料照合と、回帰・ブラウザ・印刷・旧保存・アクセシビリティ検収を通してから公開する。リリース前後の校数/方式別枠/出典/未確認の実数を記録。次バッチも現行データと公的母集団で重複を排除し、判明校から段階追加する。


## 2月の試験選択とチャートの開始日

- 2/1〜2/5は日別に午前1回・午後1回を選びます。試験時刻の実重複、午前と午後の時刻順不整合、同時帯、両枠（午後面接含む）や時間帯未確認との併用は選択できません。科目終了だけでは退出時刻・移動時間を保証できないため、午前午後の組合せ候補は未確認点と名目時差を表示します。1月の前受けの選択UI・1日2回までの上限は従来通りですが、確実な重複・同時の集合や終了境界は拒否します。時刻不足の場合は可否未確認として扱います。
- 旧保存内容に重複があっても全試験・志望順・出願状況を復元し、自動削除はしません。選択画面で重複理由と削除操作を示し、解消してから順位・計画に進みます。2028年等の手入力でも午前・午後・終日・時間帯未確認を区別します。
- 週/日/時間目盛りの既定は選択年度の2/1です。1月以前の準備・前受けに戻るボタンと日付移動があり、明示した表示開始日/目盛り/時間別日数をブラウザ内に保持します。2/1以降にイベントがない場合も2/1の空の目盛りを表示します。

## 時間別の判断チャートと印刷

- 目盛りを「時間別」にすると、選択した1〜3日をJSTの24時間・1時間目盛り（位置は分精度）で表示。発表と次順位校の出願締切を比較し、併願先の既存チャート行へ1件の判断をまとめます。先に出願が必要な場合も入力エラーではなく戦略上の注意です。上下位それぞれの締切、発表、出願状況、先払い検定料、返金確認を明記します。同じ学校の後回・さらに下位校の締切も対象校単位でまとめます。出願済みは利用者の明示入力のみ。締切までの時間差は実際の手続完了・交通時間の保証ではありません。120分以内は準備確認の便宜的目安。日付のみ・予定/頃は正確な点にしません。
- 中央大学附属2027年第2回は公式要項にある2つの受付期間（1/10 0時〜1/24 14時、1/25 0時〜2/3 14時）を時間チャートに分離。元カタログの集約日程は維持し、空白を受付可能と表示しません。
- 「チャートのみ印刷・PDF」は現在の週/日/時間表示を選び、時間別は現在の表示期間の日ごと、週/日は現在の開始日から最終予定日までを適切な日付範囲・行数で分割してA4横ページを作成します。凡例、必要な出典、時刻未確認を含めます。チャート専用版の表紙には入力した模試名・偏差値帯は含めません。従来の「印刷・PDF保存」は1月以前の準備を含む全期間の週チャートと全体版で、印刷終了時は元の表示に戻ります。公開済みの旧HTMLがキャッシュにある場合も使えるように、初版・時間別版の旧物理資産を旧バイトのまま維持し、新HTMLは新しい物理URLを使います。出願操作・家庭情報の外部送信は行いません。

## 実装・検証

`planner-growth.mjs` は純粋な計画、日程、順位、2月の日・時間帯ごとの選択制限、条件付き手続の比較、手入力の検証・保存復元。代替回はまず比較表示し、本人の明示選択でのみ更新。`app-growth.mjs` は DOM とローカル保存。`hourly-view-ampm.mjs` は時間・専用印刷の表示、`planner.css`、`planner-hourly.css`、`planner-ampm.css` は共通 NAOJUN Studios tokens と専用ガントを使用。PDF はブラウザの印刷ダイアログから A4 横で保存可能。データの追加・削除を行う外部サービスはありません。

```
node --test tests/admission-planner-v2.test.mjs tests/admission-planner-hourly.test.mjs tests/admission-planner-ampm.test.mjs tests/admission-planner-coverage.test.mjs tests/admission-planner-growth.test.mjs
PLAYWRIGHT_MODULE=/path/to/playwright PLANNER_CHROMIUM=/path/to/chrome PLANNER_EVIDENCE=/path/to/output node tests/admission-planner-coverage-browser.mjs
PLAYWRIGHT_MODULE=/path/to/playwright PLANNER_CHROMIUM=/path/to/chrome PLANNER_EVIDENCE=/path/to/output node tests/admission-planner-ampm-browser.mjs
PLAYWRIGHT_MODULE=/path/to/playwright PLANNER_CHROMIUM=/path/to/chrome PLANNER_EVIDENCE=/path/to/output node tests/admission-planner-hourly-browser.mjs
PLAYWRIGHT_MODULE=/path/to/playwright PLANNER_CHROMIUM=/path/to/chrome PLANNER_EVIDENCE=/path/to/output node tests/admission-planner-v2-browser.mjs
PLAYWRIGHT_MODULE=/path/to/playwright PLANNER_WEBKIT=1 PLANNER_EVIDENCE=/path/to/output node tests/admission-planner-v2-browser.mjs
python scripts/sync_studio.py --check
python scripts/build_discovery.py --check
python scripts/test_studio_contract.py
python scripts/design-integrity.py
```
Browser tests start a local ephemeral server, prevent external requests, use synthetic plan selections and no real family data. 2028 manual entries are test fixtures only. For new content, inspect issue corrections and official source, compare existing and intended data, check both browsers, actual print PDF. Follow site promotion runbook; the release itself never sends user selections, and public searches or media actions are not performed by this tool.
