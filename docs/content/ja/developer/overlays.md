---
title: "Widget SDK・ゲートウェイ・オーバーレイの境界"
docId: "developer.overlays"
translationKey: "developer.overlays"
locale: "ja"
audience: "developer"
featureStatus: "experimental"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "fa82dddfdf0458ccac736b8de9844b0046df7260e0cb75a0bad04aa48cfba3ca"
translationRevision: "33baf468d052cbabd0bb161b42be50ba536b9f0dcce8220465e95f7a1f01ebc8"
order: 170
---

# Widget SDK・ゲートウェイ・オーバーレイの境界 {#widget-sdk-gateway-and-overlay-boundaries}

## 目的と前提条件 {#goal-and-prerequisites}

デスクトップアプリにはエディターとプレビューが内蔵されていません。次の手順に進む前に、インストール済みのプラグインとアプリが両方の機能に対応しているか確認します。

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

配信前に、保存したドキュメントの URL と既存のブラウザーソースを OBS で確認します。

## 問題が起きたとき {#recovery}

ローカルプレビューが空ならオリジン方針を弱める前に、コントローラーの寿命、スキーマ既定値、ステージサイズを確認します。ライブ出力はゲートウェイの健全性、ウィジェット認証情報、明示的欠落を調べます。ヘッドレス Chromium の成功は OBS ブラウザーソースの受け入れを証明しません。[Widget SDK](https://github.com/RemakeLive/plugins-example-tiktools/tree/main/src/widgets) と共有プロトコルテストが現行の根拠です。

## 運用の詳細 {#operational-details}

Rust と Chromium をインストールし、プラグインリポジトリで実際のゲートウェイをテストします。OBS でもライブイベントを使って URL を確認してください。

```sh
bun x --no-install playwright test --config src/widgets/playwright.gateway.config.ts
```
