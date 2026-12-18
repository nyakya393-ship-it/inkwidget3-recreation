# イカウィジェット3再現アプリ

Splatoon 3のプレイヤー情報・バトル・サーモンラン・分析画面を備えたPWAの試作です。

## 現在の実装状態
- プレイヤー／バトル／サーモンラン／分析の画面を実装しています。
- Nintendo連携前の画面確認用として、架空のサンプルデータを初回起動時に登録します。実際のプレイ記録ではありません。
- Nintendo Account認証、外部API連携、実データの自動取得は未実装です。
- 保存はIndexedDBを使用します。旧バージョンの `kv` 保存領域から新しい `records` 保存領域へ移行します。
- IndexedDBが利用できない場合はlocalStorage、さらに利用できない場合はメモリ上の一時表示へ切り替えます。一時表示のデータは再読み込みで消えます。

## 技術
HTML / CSS / JavaScript / IndexedDB / localStorage fallback / Service Worker / GitHub Pages

## ローカル確認
ES ModulesとService Workerを使用するため、ローカルHTTPサーバーで開いてください。file URLでの直接起動は対象外です。

## GitHub Pages
Repository Settings → Pages → Deploy from a branch → main / root を選択します。

## セキュリティと費用
Nintendoパスワード・秘密鍵・トークンを公開リポジトリへ保存しません。認証連携は外部送信内容の説明と明示的同意、利用許可、安全性の確認が完了するまで無効です。有料サービスや自動課金は導入しません。

## 未実装・開発中
Nintendo認証と実データ取得、アカウント別データ領域、すべての詳細項目、分析フィルター・グラフ、ZIPバックアップ、実機でのオフライン動作確認は未完成です。
