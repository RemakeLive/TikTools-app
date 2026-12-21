---
title: "OBS 用のオーバーレイを準備する"
docId: "user.overlays.index"
translationKey: "user.overlays.index"
locale: "ja"
audience: "user"
featureStatus: "available"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "8d5a73f7a56225de3e5f7716c696cefdef8eceaeecc99cb71f2d43d601850ad2"
translationRevision: "2faf4c8bd076076c6644b48413d5b62551e8cf084674da0433a494f12ba4c054"
order: 10
---

# OBS 用のオーバーレイを準備する {#prepare-overlays-for-obs}

## 目的と前提条件 {#goal-and-prerequisites}

OBS 用の **Overlays**（`tiktools.event-gateway`）は **プラグイン** から確認できます。インストールは任意です。スキップしてもアプリは変更されません。

## 設計とプレビュー {#design-and-preview}

デスクトップアプリで **ゲートウェイ → ウィジェット** を開きます。内蔵エディターでは、Event Gateway がなくてもスクリプトを含まないテンプレートをローカルでプレビューできます。スクリプトを含むプレビューと OBS へのライブ出力にはプラグインの起動が必要です。

## クラウドにバックアップ {#use-the-cloud-library}

アカウントで利用できる場合は、デスクトップのエディターからクラウドにバックアップします。バックアップを確認するまで元のドキュメントを保持してください。

## 期待される結果と提供状況 {#expected-result-and-status}

デスクトップアプリでは引き続きエディターを利用できます。公開デモには含まれません。

## 問題が起きたとき {#recovery}

ライブ出力が表示されない場合は、**ゲートウェイ → 連携** で Event Gateway が起動していることを確認します。既存の OBS URL は保持してください。

## 運用の詳細 {#operational-details}

ドキュメントのリンクは `/widgets/cloud-overlay/#doc=<id>` 形式です。古いリンクには認証情報が含まれる場合があるため公開しないでください。
