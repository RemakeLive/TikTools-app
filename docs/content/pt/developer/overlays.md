---
title: "SDK de widgets, gateway e limites de overlays"
docId: "developer.overlays"
translationKey: "developer.overlays"
locale: "pt"
audience: "developer"
featureStatus: "experimental"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "6c02029c6073690754d3dda71575f72e0e7aae40c2a5269c605c824155c45411"
translationRevision: "0b1db989aebabc211377dc0d1abb89c4ee3edfe296c62408e1445441db8a9e7f"
order: 170
---

# SDK de widgets, gateway e limites de overlays {#widget-sdk-gateway-and-overlay-boundaries}

## Objetivo e pré-requisitos {#goal-and-prerequisites}

Crie um widget que compartilhe renderização entre prévia local e saída do OBS.

## Adicione um modelo {#add-a-template}

No aplicativo para computador, abra **Gateway → Widgets**. O editor integrado oferece prévia local de modelos sem scripts, mesmo sem o Event Gateway. Para visualizar modelos com scripts e transmitir ao vivo pelo OBS, inicie o plugin.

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
