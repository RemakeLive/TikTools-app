---
title: "SDK de widgets, gateway e limites de overlays"
docId: "developer.overlays"
translationKey: "developer.overlays"
locale: "pt"
audience: "developer"
featureStatus: "experimental"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "fa82dddfdf0458ccac736b8de9844b0046df7260e0cb75a0bad04aa48cfba3ca"
translationRevision: "f7077ef9d7666ba8d02b7b6bc677cf1c197d632b96b97ed9dc2ff3fef6efc549"
order: 170
---

# SDK de widgets, gateway e limites de overlays {#widget-sdk-gateway-and-overlay-boundaries}

## Objetivo e pré-requisitos {#goal-and-prerequisites}

O aplicativo para computador não inclui editor nem prévia. Antes de continuar, verifique se o plugin instalado e o aplicativo oferecem suporte às duas funções.

## Adicione um modelo {#add-a-template}

O aplicativo é distribuído sem o Event Gateway e sem os recursos de navegador do OBS.

Salve um modelo Vue e copie a URL do OBS. O navegador carrega o documento pelo ID. Para alterar um comportamento, edite `src/widgets/runtime/behavior/factory.ts` e seus exemplos no repositório de plugins. Execute estes comandos lá.

[RemakeLive/plugins-example-tiktools](https://github.com/RemakeLive/plugins-example-tiktools)

```sh
bun install --frozen-lockfile
bun run widgets
bun run test
```

## Protocolo do gateway {#gateway-protocol}

`src/widgets/shared/gateway-client.ts` é responsável por autenticação, assinaturas, heartbeat, reconexão e relato de lacunas. Widgets consomem envelopes canônicos de domínio, não o TikTok diretamente. O endpoint de widgets é `/ws/widgets`; ele difere da superfície completa de cliente externo do gateway. Analise envelopes pelo analisador compartilhado e preserve limites de credenciais em vez de passar um token completo do gateway pela WebView principal.

## Resultado esperado e status {#expected-result-and-status}

Antes de entrar ao vivo, teste no OBS a URL do documento salvo e as fontes de navegador existentes.

## Recuperação {#recovery}

Para uma prévia local em branco, inspecione tempo de vida do controlador, padrões do esquema e dimensionamento do palco antes de enfraquecer a política de origem. Para saída ao vivo, inspecione integridade do gateway, credencial do widget e lacunas explícitas. Um teste Chromium sem interface gráfica não comprova aceitação da fonte de navegador do OBS. O [SDK de widgets](https://github.com/RemakeLive/plugins-example-tiktools/tree/main/src/widgets) e os testes de protocolo compartilhado são as referências atuais da implementação.

## Detalhes de operação {#operational-details}

Execute o teste do gateway real no repositório de plugins com Rust e Chromium instalados. Verifique a URL no OBS com eventos ao vivo separadamente.

```sh
bun x --no-install playwright test --config src/widgets/playwright.gateway.config.ts
```
