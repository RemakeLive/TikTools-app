---
title: "Widget SDK・ゲートウェイ・オーバーレイの境界"
docId: "developer.overlays"
translationKey: "developer.overlays"
locale: "ja"
audience: "developer"
featureStatus: "experimental"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "71da816a2370841a1f1ea2c96cfed7c96a55f1a7eeba1d9d3e613425853789af"
translationRevision: "48d4ca9730e032214bab605b869f45f7b818c22db3c86fc2a94300dd97317202"
order: 170
---

# Widget SDK・ゲートウェイ・オーバーレイの境界 {#widget-sdk-gateway-and-overlay-boundaries}

## 目的と前提条件 {#goal-and-prerequisites}

ローカルプレビューと OBS 出力で描画を共有するウィジェットを作ります。

## テンプレートを追加する {#add-a-template}

アプリには Event Gateway と OBS ブラウザー用のファイルは含まれません。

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

エディター、プレビュー、ブラウザーソースはインストールしたプラグインが提供します。更新前に各対応バージョンで既存のドキュメント URL と従来のソースを検証してください。

## 問題が起きたとき {#recovery}

ローカルプレビューが空ならオリジン方針を弱める前に、コントローラーの寿命、スキーマ既定値、ステージサイズを確認します。ライブ出力はゲートウェイの健全性、ウィジェット認証情報、明示的欠落を調べます。ヘッドレス Chromium の成功は OBS ブラウザーソースの受け入れを証明しません。[Widget SDK](https://github.com/RemakeLive/plugins-example-tiktools/tree/main/src/widgets) と共有プロトコルテストが現行の根拠です。

## 運用の詳細 {#operational-details}

Rust と Chromium をインストールし、プラグインリポジトリで実際のゲートウェイをテストします。OBS でもライブイベントを使って URL を確認してください。

```sh
bun x --no-install playwright test --config src/widgets/playwright.gateway.config.ts
```
