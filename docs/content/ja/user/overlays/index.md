---
title: "OBS 用のオーバーレイを準備する"
docId: "user.overlays.index"
translationKey: "user.overlays.index"
locale: "ja"
audience: "user"
featureStatus: "available"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "fdd3923e34f52e6d28e2f6e7e868aae4c83092841735dd38a43a6a6daef4d64e"
translationRevision: "beb5e413618d463498a7235b5fc8adb1b6686e1970f44e283801a6860c03952a"
order: 10
---

# OBS 用のオーバーレイを準備する {#prepare-overlays-for-obs}

## 目的と前提条件 {#goal-and-prerequisites}

OBS 用の **Overlays**（`tiktools.event-gateway`）は **プラグイン** から確認できます。インストールは任意です。スキップしてもアプリは変更されません。

## 設計とプレビュー {#design-and-preview}

インストールしたプラグインがエディターを提供する場合は、ドキュメントを選んで変更を保存し、OBS でブラウザーソースをテストします。

## クラウドにバックアップ {#use-the-cloud-library}

更新時にはドキュメントとバックアップを保持します。元のファイルを変更する前に、プラグインが復元に対応していることを確認してください。

## 期待される結果と提供状況 {#expected-result-and-status}

専用ページはプラグインが提供します。公開デモにエディターは含まれません。

## 問題が起きたとき {#recovery}

ページが表示されない場合は **プラグイン** でバージョンと有効化状態を確認し、既存の OBS URL は保持してください。

## 運用の詳細 {#operational-details}

ドキュメントのリンクは `/widgets/cloud-overlay/#doc=<id>` 形式です。古いリンクには認証情報が含まれる場合があるため公開しないでください。
