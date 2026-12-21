---
title: "Use o TikTools"
docId: "user.overview"
translationKey: "user.overview"
locale: "pt"
audience: "user"
featureStatus: "available"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "f9f2e26bf973a8700a9e0bbc2218d32ea5b256504f9a1d4281c21b117b8f5630"
translationRevision: "6968abe9de7c707e02cfa64a2a14f233b8ab2fe5f6a9b0f29a837e5eb2c8c4e0"
order: 0
---

# Use o TikTools {#use-tiktools}

O TikTools conecta um desktop Windows ou Linux a uma LIVE do TikTok, exibe seus eventos, mantém pontos dos espectadores e executa regras no seu computador. A interface de desktop e o host opcional sem interface gráfica compartilham o mesmo núcleo Rust. Uma conta do Cloud é independente da conexão com o TikTok.

## Escolha sua primeira tarefa {#choose-your-first-task}

1. Confira os [requisitos](requirements.md) e [instale um binário publicado](installation.md). Você não precisa de Rust, Cargo ou Bun para usar a versão de desktop.
2. [Conecte-se a uma LIVE](first-live.md), começando sem cookie do TikTok quando a sala permitir acesso de visitante.
3. Use **Live feed** para inspecionar eventos. **Points** mantém os totais dos espectadores; **Analytics** mostra estatísticas. **Automations** conecta acionadores a ações configuradas.
4. Instale integrações opcionais em **Plugins**. Os pacotes de plugins externos são distribuídos separadamente do aplicativo.
5. Para usar o OBS, confira **Overlays** (`tiktools.event-gateway`) em **Plugins**. A instalação é opcional. Pular a recomendação não altera o aplicativo.

## Recursos disponíveis e experimentais {#available-and-experimental-features}

A navegação principal expõe Live feed, Points, Analytics, Connections, Automations, Plugins e Settings. Rankings e competições têm um mecanismo nativo e uma rota direta, mas sua página de gerenciamento ainda está oculta na navegação normal. Não presuma que todo protótipo descrito em um documento de projeto antigo seja um recurso lançado.

Alterações de plugins do Cloud e Variables revisadas usam controles explícitos por seção. Automations atualmente compara com uma cópia de referência local; esse botão não publica perfis no Cloud. Os transportes de colaboração e alguns encaminhamentos para instaladores continuam experimentais. Um controle desativado normalmente indica uma capacidade ausente no host ou um pré-requisito não atendido.

## Quando algo falha {#when-something-fails}

Abra **Diagnostics**, guarde a origem do erro e o identificador da solicitação e registre a versão instalada do aplicativo. Evite incluir cookies, tokens de convite ou valores de variáveis privadas. Comece pelas instruções de recuperação de cada guia e depois consulte os guias de suporte. A demonstração interativa usa dados fictícios e não pode determinar se sua conta do TikTok, o OBS ou a rede funcionam.

Para desenvolver o código-fonte, use a [documentação de desenvolvimento](../developer/index.md) separada.
