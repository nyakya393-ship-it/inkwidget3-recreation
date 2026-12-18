# イカウィジェット3再現アプリ

Splatoon 3のプレイヤー情報・バトル・サーモンラン・分析を確認するPWAです。

## 現在の状態
これはアプリ本体の初期実装です。Nintendo Account認証・外部API連携・実データ取得は未実装です。画面の空状態は実データがないことを示し、架空の戦績は表示しません。

## 技術
HTML / CSS / JavaScript Modules / IndexedDB / Service Worker / GitHub Pages

## ローカル確認
ES ModulesとService Workerを使用するため、ローカルHTTPサーバーで開いてください。file URLでの直接起動は対象外です。

## GitHub Pages
Repository Settings → Pages → Deploy from a branch → main / root を選択します。

## セキュリティと費用
Nintendoパスワード・秘密鍵・トークンを公開リポジトリへ保存しないでください。認証連携は外部送信内容の説明と明示的同意、利用許可、無料枠の検証が完了するまで無効です。有料サービスや自動課金は導入しません。ゲームデータはIndexedDBに保存します。

## 未実装
実データ取得、Nintendo認証、詳細画面、履歴フィルターの実処理、統計グラフ、ZIPバックアップ・復元、アカウント分離の完成実装は今後の作業です。
