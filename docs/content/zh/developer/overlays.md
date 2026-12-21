---
title: "小组件 SDK、网关与叠加层边界"
docId: "developer.overlays"
translationKey: "developer.overlays"
locale: "zh"
audience: "developer"
featureStatus: "experimental"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "fa82dddfdf0458ccac736b8de9844b0046df7260e0cb75a0bad04aa48cfba3ca"
translationRevision: "c512f5ba8e99c543a2c73d193de61771344c289baf334cfe5b979d92f8be9fa6"
order: 170
---

# 小组件 SDK、网关与叠加层边界 {#widget-sdk-gateway-and-overlay-boundaries}

## 目标与前置条件 {#goal-and-prerequisites}

桌面应用没有内置编辑器或预览功能。继续操作前，请确认所安装的插件和应用均支持这两项功能。

## 添加模板 {#add-a-template}

桌面应用不附带 Event Gateway 和 OBS 浏览器资源。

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

直播前，请在 OBS 中测试已保存文档的网址和现有浏览器源。

## 恢复方法 {#recovery}

本地预览空白时，先检查控制器生命周期、schema 默认值及舞台尺寸，再考虑放宽来源策略。实时输出问题需检查网关健康、小组件凭据及明确缺口。无界面 Chromium 测试不能证明 OBS 浏览器源已通过验收。[小组件 SDK](https://github.com/RemakeLive/plugins-example-tiktools/tree/main/src/widgets)及共享协议测试是当前实现参考。

## 运行细节 {#operational-details}

安装 Rust 和 Chromium 后，在插件仓库中运行真实网关测试。请另行在 OBS 中用直播事件验证地址。

```sh
bun x --no-install playwright test --config src/widgets/playwright.gateway.config.ts
```
