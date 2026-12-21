---
title: "SDK de widgets, gateway e limites de overlays"
docId: "developer.overlays"
translationKey: "developer.overlays"
locale: "pt"
audience: "developer"
featureStatus: "experimental"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "31a30d62964b12e545c79730c87f9732056c404e1f6fc971874ddebc3086f526"
translationRevision: "c98cbfaf842a290d54c0afc0318f244c44b6d0b032f963f6332561a88b709e76"
order: 170
---

# SDK de widgets, gateway e limites de overlays {#widget-sdk-gateway-and-overlay-boundaries}

## Objetivo e pré-requisitos {#goal-and-prerequisites}

Crie um widget que compartilhe renderização entre prévia local e saída do OBS. Use as ferramentas Vue instaladas e entenda os [eventos](events.md). A prévia local não precisa de gateway nem credencial de conta. A saída ao vivo de widgets exige o plugin event-gateway instalado separadamente e sua credencial com escopo de widget.

## Adicione um modelo {#add-a-template}

O aplicativo é distribuído sem o Event Gateway e sem os recursos de navegador do OBS. A prévia local continua disponível.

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

Prévias locais integradas e o SDK de widgets estão implementados. Edição de overlays do Cloud e código de `cloud-overlay` existem, mas validação real no OBS, cobertura de imagens/fontes ao vivo e aplicação de pacotes mantêm limites. Changes de Overlays é uma continuação ainda não mesclada. Rankings permanece oculto na navegação normal do aplicativo mesmo com código de widget de ranking existente.

## Recuperação {#recovery}

Para uma prévia local em branco, inspecione tempo de vida do controlador, padrões do esquema e dimensionamento do palco antes de enfraquecer a política de origem. Para saída ao vivo, inspecione integridade do gateway, credencial do widget e lacunas explícitas. Um teste Chromium sem interface gráfica não comprova aceitação da fonte de navegador do OBS. O [SDK de widgets](https://github.com/RemakeLive/plugins-example-tiktools/tree/main/src/widgets) e os testes de protocolo compartilhado são as referências atuais da implementação.

## Detalhes de operação {#operational-details}

Execute o teste do gateway real no repositório de plugins com Rust e Chromium instalados. Verifique a URL no OBS com eventos ao vivo separadamente.

```sh
bun x --no-install playwright test --config src/widgets/playwright.gateway.config.ts
```
