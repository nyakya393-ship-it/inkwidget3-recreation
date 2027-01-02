# Nintendo Account 認証の初期設定

このブランチでは、Nintendo AccountのPKCEログイン、Coral認証、SplatNet 3のWebサービス認証、Bullet Token取得、プロフィール・バトル・サーモンラン履歴の同期を実装しています。

## 1. D1マイグレーション

Cloudflare Dashboard の D1 から `inkwidget3-auth` を開き、Consoleで `migrations/0002_auth_sessions.sql` から `0004_splatnet_auth.sql` までを番号順にすべて実行してください。既に適用済みのマイグレーションは再実行しないでください。

Wranglerを利用する場合（`wrangler.jsonc` の migrations_dir 設定を確認してから実行）:

```sh
npx wrangler d1 migrations apply inkwidget3-auth --remote
```

このリポジトリの `migrations` フォルダーには `0002`〜`0004` が含まれます。`0001` は既存の初期スキーマを前提とします。

## 2. 暗号化キーの登録

32バイトのランダムキーをBase64で生成し、WorkerのSecretとして登録します。

PowerShell:

```powershell
[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
```

Cloudflare Dashboard の Worker `inkwidget3-recreation` → Settings → Variables and Secrets で、次のSecretを追加します。

- Name: `AUTH_ENCRYPTION_KEY`
- Value: 上で生成したBase64文字列

この値はGitHub、`wrangler.jsonc`、アプリ画面へ絶対に記載しないでください。紛失するとD1に保存した認証トークンを復号できません。キーを変更すると既存セッションは利用できなくなります。

## 3. nxapi-znca-api のクライアント登録

nxapi-znca-apiの公開APIを利用するには、[nxapi-authのOAuthクライアント登録](https://nxapi-auth.fancy.org.uk/oauth/clients)が必要です。**Public Client**を登録します。

### nxapi-authの画面で入力するもの

- Client type: Public Client
- Client information: アプリ名・説明・連絡先など、画面に表示される必須項目を入力
- Client Secret / 共有シークレット: 使用しません
- Scope: **登録画面では設定しません。Scope欄を探す必要はありません。**

### Scopeはどこで設定する？

Scopeはクライアント登録画面ではなく、Workerがnxapi-authのトークン発行APIへリクエストするときに指定します。公式のnxapi-znca-api認証ドキュメントでは、トークンリクエストの `scope` に `ca:gf ca:er ca:dr` を送る例が示されています。現在の `src/znca.js` には `API_SCOPE="ca:gf ca:er ca:dr"` が定義され、トークン発行リクエストへ自動的に送信する実装になっています。

Cloudflare Worker `inkwidget3-recreation` の Variables and Secrets には次を設定します。

- `NXAPI_AUTH_CLIENT_ID`: 登録したPublic ClientのClient IDを通常の環境変数として登録します。
- `NXAPI_AUTH_CLIENT_SECRET`: 不要です。作成・登録しないでください。

`ca:gf` は f-generation、`ca:er` は encrypt-request、`ca:dr` は decrypt-response の利用権限です。この3つはすべてのクライアントが要求できます。`ca:da` は今回不要です。

API認証トークンと更新トークンは短期のWorkerメモリ内だけで扱い、D1やブラウザーには保存しません。ユーザーごとに別のAPI認証トークンを使います。

## 4. Coral用D1マイグレーション

`migrations/0003_coral_auth.sql` を `inkwidget3-auth` のD1 Consoleで実行してください。

## 5. SplatNet 3用D1マイグレーション

`migrations/0004_splatnet_auth.sql` を適用してください。これによりSplatNet 3のBullet Tokenを期限付きで暗号化保存します。

## 6. 認証フロー

1. アプリの設定からNintendo連携を開き、送信先・保存情報・リスクを確認して同意します。
2. Nintendo公式ログインを開き、Nintendoの「Linking an External Account」画面で「Select this person」のリンク先をコピーします。nxapiの方式では `npf...://auth#state=...&session_token_code=...` のように、認証パラメーターがURLの `#`（フラグメント）に入ります。
3. アプリへURLを貼り付けます。
4. 送信内容を確認する追加ダイアログで続行すると、一時コードがNintendo公式セッション交換APIへ送信されます。
5. 受け取ったセッショントークンはAES-GCMで暗号化され、D1へ保存されます。
6. アプリ内でCoral認証を開始すると、Nintendo公式APIから `id_token` を取得し、nxapi-znca-apiへ送信してCoralのログイン要求を処理します。
7. CoralのアクセストークンもAES-GCMで暗号化してD1へ保存します。
8. SplatNet 3認証ではCoralトークンを使ってWebサービス用トークンを取得し、NintendoのSplatNet 3からBullet Tokenを取得します。Bullet Tokenは期限付きで暗号化してD1へ保存します。ゲームデータ本体は取得時にCloudflare Workerを経由しますが、Workerには保存せず、端末内へ保存します。

Nintendoパスワードと認証後URLは保存しません。セッショントークンはWorkerのSecretを鍵として暗号化し、ブラウザーへ返しません。

## 現在の実装状況（2026-12-23）

- Nintendo AccountのPKCE認証、Coral認証、SplatNet 3用トークン取得を実装。
- Coralトークンの期限切れ時は、保存済みNintendoセッショントークンから再取得する。
- SplatNet 3のWebサービス用トークンとBullet TokenはWorkerのメモリ内で有効期限まで再利用する。nxapi-authのOAuthトークンも公式仕様に従いメモリ内だけで扱う。
- Bullet TokenはAES-GCMで暗号化してD1へ保存する。Webサービス用トークンとnxapi-authトークンはD1へ保存しない。
- バトル・サーモンランは一覧と詳細を分割して取得し、詳細は最大10件ずつ処理する。端末側は履歴IDで統合し、取得済みデータを残す。
- フレンドデータの取得は未実装（現在は空配列）。複数Nintendoユーザー管理も未実装。

Cloudflare Workerのメモリは再起動・スケール時に失われるため、トークンキャッシュが失われた場合は、次のユーザー操作による同期時に再取得する。Nintendo実アカウントを使った認証・同期は、別途明示的なテスト同意を得てから行う。

## ゲームデータ同期

SplatNet 3のセッションCookieは保存しません。Bullet Tokenのみを期限付きで暗号化保存します。プレイヤー名とアイコンはCoral認証時に取得し、端末内だけに保存します。

認証済みの場合、アプリ起動時と更新ボタンから `/api/auth/sync` を呼び出します。WorkerはSplatNet 3 GraphQLからプロフィールの基礎情報、最新バトル履歴、サーモンラン履歴と各履歴詳細を取得し、ゲームデータ本体はD1へ保存せずレスポンスで端末へ返します。端末側はIndexedDBへ保存します。各履歴の詳細取得に失敗した場合は取得できた一覧情報を残し、次回同期で再取得します。

現時点では各履歴の最新40件を取得します。

本番のNintendoログインを試す前に、D1マイグレーションとWorker Secretの設定が必要です。このブランチは自動デプロイしません。
