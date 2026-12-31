# AGY から X（@naojun_security）へ投稿する手順

AGY は fork `ffz2bpjyj4/website` のブランチ `agy/x-post` に `content/x-agy-post.json` を置くだけです。
上流の `X AGY Queue Publisher` が定期的に読み、検査して投稿します。上流への PR・push・鍵は不要です。

```json
{
  "schemaVersion": 1,
  "id": "agy_20261227_stay",
  "createdAt": "2026-12-27T09:00:00+09:00",
  "expiresAt": "2026-12-29T09:00:00+09:00",
  "url": "https://naojun.jp/stay/",
  "text": "本文だけを書く。URLは自動で末尾に付きます。"
}
```

## ルール（外れると投稿されません）
- 項目は上の6つだけ。`id` は `agy_` + 小文字英数字・`_`・`-`（毎回新しい値）
- `expiresAt` は `createdAt` から7日以内
- `url` は `https://naojun.jp/…/`（末尾 `/`、クエリなし、公開済みのページ）
- `text` に `@` `#` `$記号+英字`、URLやドメインらしき文字列（`Node.js` のような表記も不可）を入れない
- URL込みで X の加重280以内（日本語は1文字=2、URL=23）
- 1日（JST）1件。同じページは1回だけ

## 結果の確認
`https://raw.githubusercontent.com/studio-naojun/website/main/content/x-agy-state.json`
の `published`（投稿済み）と `rejected`（理由つき）を読む。実行は JST 7〜22時台で、GitHub の都合で数時間遅れることがあります。
同じ内容で待ち続ける場合は、`id` と内容を変えずに置いたままにする。

## 止め方
`content/x-agy-config.json` の `enabled` を `false` にするか、Actions でこの workflow を無効にする。

## 投稿失敗時の監視（既存Dot巡回）
- GitHub Actions の既存 `X AGY Queue Publisher` が publish-one 実行から `x-agy-receipt-<run_id>-<run_attempt>`（14日保存）を返す。本文・URL・秘密・生の例外は含まない。
- Dotの既存巡回は上流 main の自然 schedule、完了した実run、実 publish step または enabled 時の queue-fetch step の failure、同run/attempt の receipt を照合する。明示した X API 4xx 拒否（429を除く）は投稿失敗。`publisher-error` は投稿処理の失敗であり、外部に投稿済みか否かは断定しない。`queue-fetch-error` は明示的なキュー取得処理の失敗（X送信前）であり、投稿拒否とは区別する。再送しない。
- `no-post`、`disabled`、`daily-limit`、`rate-limited`、`target-not-live`、入力拒否、既投稿、`uncertain`・`blocked-uncertain` は投稿失敗通知にしない。受領欠落や結論不一致・別workflow・手動実行は未確認とし、失敗にすり替えない。
- 通知は run ID と拒否の対象ID・HTTP分類（同一エピソード）で重複防止。一般の実行エラー通知は既存監視で同一エピソードを抑止し、後続の新しい実受領で回復判定。既存のGitHub stateを正とし、手動再実行・再投稿・認証変更は禁止。
- 停止フラグや投稿権限、cron、送信先は変更しない。Dotへの導入はJunの承認を得て既存巡回に加える。別の定期タスクは作らない。
