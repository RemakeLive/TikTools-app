---
title: "小组件 SDK、网关与叠加层边界"
docId: "developer.overlays"
translationKey: "developer.overlays"
locale: "zh"
audience: "developer"
featureStatus: "experimental"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "31a30d62964b12e545c79730c87f9732056c404e1f6fc971874ddebc3086f526"
translationRevision: "e94a2b2a6c3d06b2c5ac83f7507ca361556ab2c680645fdf0d84c22f0b40ca16"
order: 170
---

# 小组件 SDK、网关与叠加层边界 {#widget-sdk-gateway-and-overlay-boundaries}

## 目标与前置条件 {#goal-and-prerequisites}

构建在本地预览和 OBS 输出之间共享渲染的小组件。使用已安装的 Vue 工具链，并理解[事件](events.md)。本地预览不需要网关或账户凭据。实时小组件输出需要单独安装 event-gateway 插件及其限定于小组件的凭据。

## 添加模板 {#add-a-template}

桌面应用不附带 Event Gateway 和 OBS 浏览器资源。仍可在本地预览。

在编辑器中保存 Vue 模板并复制 OBS 地址。浏览器按 ID 加载文档。要修改行为，请在插件仓库中编辑 `src/widgets/runtime/behavior/factory.ts` 和示例，然后在该仓库中执行以下命令。

[RemakeLive/plugins-example-tiktools](https://github.com/RemakeLive/plugins-example-tiktools)

```sh
bun install --frozen-lockfile
bun run widgets
bun run test
```

## 网关协议 {#gateway-protocol}

`src/widgets/shared/gateway-client.ts` 负责身份验证、订阅、心跳、重连和缺口报告。小组件消费规范领域封装，不直接连接 TikTok。小组件端点为 `/ws/widgets`，不同于完整外部网关客户端接口。通过共享解析器解析封装，并保留凭据边界，不要经主 WebView 传递完整网关令牌。

## 预期结果与状态 {#expected-result-and-status}

内置本地预览和小组件 SDK 已实现。Cloud 叠加层编辑和 `cloud-overlay` 源码已存在，但真实 OBS 验证、图像/实时来源覆盖及包应用仍有限制。叠加层更改是尚未合并的后续工作。即使已有排行榜小组件代码，排名与竞赛在常规应用导航中仍隐藏。

## 恢复方法 {#recovery}

本地预览空白时，先检查控制器生命周期、schema 默认值及舞台尺寸，再考虑放宽来源策略。实时输出问题需检查网关健康、小组件凭据及明确缺口。无界面 Chromium 测试不能证明 OBS 浏览器源已通过验收。[小组件 SDK](https://github.com/RemakeLive/plugins-example-tiktools/tree/main/src/widgets)及共享协议测试是当前实现参考。

## 运行细节 {#operational-details}

安装 Rust 和 Chromium 后，在插件仓库中运行真实网关测试。请另行在 OBS 中用直播事件验证地址。

```sh
bun x --no-install playwright test --config src/widgets/playwright.gateway.config.ts
```
