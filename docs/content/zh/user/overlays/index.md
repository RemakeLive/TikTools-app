---
title: "为 OBS 准备叠加层"
docId: "user.overlays.index"
translationKey: "user.overlays.index"
locale: "zh"
audience: "user"
featureStatus: "available"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "8d5a73f7a56225de3e5f7716c696cefdef8eceaeecc99cb71f2d43d601850ad2"
translationRevision: "0cd23044fac6e25a45246b5f4713393ad136023247b45077d31330982ed9c9e0"
order: 10
---

# 为 OBS 准备叠加层 {#prepare-overlays-for-obs}

## 目标与前置条件 {#goal-and-prerequisites}

如需使用 OBS，请在**插件**中查看 **Overlays**（`tiktools.event-gateway`）。安装是可选的，跳过推荐不会更改应用。

## 设计与预览 {#design-and-preview}

在桌面应用中打开 **网关 → 组件**。即使未安装 Event Gateway，也可以在内置编辑器中本地预览不含脚本的模板。预览带脚本的模板或在 OBS 中实时显示内容时，需要运行该插件。

## 备份到云端 {#use-the-cloud-library}

如果账号支持，请在桌面编辑器中将文档备份到云端。请在确认备份前保留原文档。

## 预期结果与状态 {#expected-result-and-status}

桌面应用仍提供编辑器，公开演示不包含编辑器。

## 恢复方法 {#recovery}

如果没有实时输出，请在 **网关 → 集成** 中确认 Event Gateway 正在运行。请保留现有的 OBS 链接。

## 运行细节 {#operational-details}

文档链接使用 `/widgets/cloud-overlay/#doc=<id>`。旧链接可能含有凭据，请勿公开。
