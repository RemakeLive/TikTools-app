---
title: "OBS 用のオーバーレイを準備する"
docId: "user.overlays.index"
translationKey: "user.overlays.index"
locale: "ja"
audience: "user"
featureStatus: "available"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "805fcbfb99a92e7e6cc1b8224350d9a7e452d134046802c1551aafd5461e7afd"
translationRevision: "04bca25239ff34a088eb8d6724e5c49a09d4f559b94f3016fb36090e8b770307"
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

デスクトップアプリにはエディターとプレビューが内蔵されていません。公開デモには含まれません。

## 問題が起きたとき {#recovery}

ページが表示されない場合は **プラグイン** でバージョンと有効化状態を確認し、既存の OBS URL は保持してください。

## 運用の詳細 {#operational-details}

ドキュメントのリンクは `/widgets/cloud-overlay/#doc=<id>` 形式です。古いリンクには認証情報が含まれる場合があるため公開しないでください。
