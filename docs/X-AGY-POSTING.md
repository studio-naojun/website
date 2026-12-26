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
