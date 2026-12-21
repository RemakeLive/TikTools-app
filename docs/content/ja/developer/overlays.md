---
title: "Widget SDK・ゲートウェイ・オーバーレイの境界"
docId: "developer.overlays"
translationKey: "developer.overlays"
locale: "ja"
audience: "developer"
featureStatus: "experimental"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "31a30d62964b12e545c79730c87f9732056c404e1f6fc971874ddebc3086f526"
translationRevision: "12e4cc084cd67f39ed3d0f4657082542c9e16372acd1dc7d655c1618bde8140b"
order: 170
---

# Widget SDK・ゲートウェイ・オーバーレイの境界 {#widget-sdk-gateway-and-overlay-boundaries}

## 目的と前提条件 {#goal-and-prerequisites}

ローカルプレビューと OBS 出力で描画を共有するウィジェットを作ります。インストール済み Vue ツールチェーンを使い、[イベント](events.md) を理解します。ローカルプレビューはゲートウェイやアカウント認証情報が不要です。ライブ出力には別途インストールする event-gateway プラグインと、ウィジェット範囲の認証情報が必要です。

## テンプレートを追加する {#add-a-template}

アプリには Event Gateway と OBS ブラウザー用のファイルは含まれません。ローカルプレビューは利用できます。

エディターで Vue テンプレートを保存し、OBS 用 URL をコピーします。ブラウザーは ID で文書を読み込みます。動作の変更にはプラグインリポジトリの `src/widgets/runtime/behavior/factory.ts` とサンプルを編集し、そこで次のコマンドを実行します。

[RemakeLive/plugins-example-tiktools](https://github.com/RemakeLive/plugins-example-tiktools)

```sh
bun install --frozen-lockfile
bun run widgets
bun run test
```

## ゲートウェイのプロトコル {#gateway-protocol}

`src/widgets/shared/gateway-client.ts` が認証、購読、ハートビート、再接続、欠落報告を担当します。ウィジェットは TikTok に直接接続せず、正規のドメイン包みを受け取ります。エンドポイントは `/ws/widgets` で、完全な外部ゲートウェイクライアント API とは異なります。共有パーサーを使い、完全なゲートウェイトークンをメイン WebView に渡さず認証境界を守ります。

## 期待される結果と提供状況 {#expected-result-and-status}

組み込みローカルプレビューと SDK は実装済みです。Cloud オーバーレイ編集と `cloud-overlay` のソースはありますが、実際の OBS 検証、画像・ライブソースの対応範囲、パッケージ適用には制限があります。オーバーレイの変更は未マージの別作業です。ランキングウィジェットがあってもランキングとコンテストは通常のナビゲーションから隠されています。

## 問題が起きたとき {#recovery}

ローカルプレビューが空ならオリジン方針を弱める前に、コントローラーの寿命、スキーマ既定値、ステージサイズを確認します。ライブ出力はゲートウェイの健全性、ウィジェット認証情報、明示的欠落を調べます。ヘッドレス Chromium の成功は OBS ブラウザーソースの受け入れを証明しません。[Widget SDK](https://github.com/RemakeLive/plugins-example-tiktools/tree/main/src/widgets) と共有プロトコルテストが現行の根拠です。

## 運用の詳細 {#operational-details}

Rust と Chromium をインストールし、プラグインリポジトリで実際のゲートウェイをテストします。OBS でもライブイベントを使って URL を確認してください。

```sh
bun x --no-install playwright test --config src/widgets/playwright.gateway.config.ts
```
