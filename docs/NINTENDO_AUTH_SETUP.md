# Nintendo Account 認証の初期設定

このブランチでは、Nintendo Account の PKCE ログイン開始、認証後URLの貼り付け、Nintendo公式APIでのセッショントークン交換、D1への暗号化保存までを実装しています。Coral / SplatNet 3 のデータ取得はまだ含みません。

## 1. D1マイグレーション

Cloudflare Dashboard の D1 から `inkwidget3-auth` を開き、Console で `migrations/0002_auth_sessions.sql` のSQLを実行してください。

Wranglerを利用する場合:

```sh
npx wrangler d1 migrations apply inkwidget3-auth --remote
```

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

## 3. 認証フロー

1. アプリの設定からNintendo連携を開き、送信先・保存情報・リスクを確認して同意します。
2. Nintendo公式ログインを開き、Nintendoの「Linking an External Account」画面で「Select this person」のリンク先をコピーします。nxapiの方式では `npf...://auth#state=...&session_token_code=...` のように、認証パラメーターがURLの `#`（フラグメント）に入ります。
3. アプリへURLを貼り付けます。
4. 送信内容を確認する追加ダイアログで続行すると、一時コードがNintendo公式セッション交換APIへ送信されます。
5. 受け取ったセッショントークンはAES-GCMで暗号化され、D1へ保存されます。

Nintendoパスワードと認証後URLは保存しません。セッショントークンはWorkerのSecretを鍵として暗号化し、ブラウザーへ返しません。

## 現在の未実装範囲

- Nintendo Account セッションからのCoral認証
- imink f-generation（この実装では第三者サービスへトークンを送信しません）
- SplatNet 3 のプロフィール、バトル、サーモンランデータ取得
- アカウント単位の複数ユーザー管理とトークン更新

本番のNintendoログインを試す前に、D1マイグレーションとWorker Secretの設定が必要です。このブランチは自動デプロイしません。
