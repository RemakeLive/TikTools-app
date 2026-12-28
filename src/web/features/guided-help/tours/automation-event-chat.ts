import { automationGuideCopy, defineTour } from '../model/define-tour.ts';
import { guideScope } from '../model/guide-vocabulary.ts';

export default defineTour({
  id: 'automationEventChat',
  version: 1,
  route: '/automations',
  scope: guideScope.automations,
  tags: ['events'],
  icon: 'chat',
  shape: 'event',
  steps: {
    eventsTab: {
      es: ['Elige un comando', 'Usa !dice como comando de chat.'],
      en: ['Choose a command', 'Try !dice as a chat command.'],
      pt: ['Escolha um comando', 'Use !dice como comando de chat.'],
      fr: ['Choisir une commande', 'Essayez !dice dans le chat.'],
      ja: ['コマンドを選択', 'チャットコマンドに !dice を使います。'],
      zh: ['选择指令', '用聊天指令 !dice 作为触发示例。'],
    },
    events: {
      es: ['Busca una regla de chat', 'Localiza el disparador de comentarios y revisa las acciones vinculadas.'],
      en: ['Find a chat rule', 'Look for a comment trigger and check its linked actions.'],
      pt: ['Busque a regra de chat', 'Ache o gatilho de comentário e confira as ações vinculadas.'],
      fr: ['Repérer la règle', 'Cherchez un déclencheur de commentaire et vérifiez les actions liées.'],
      ja: ['チャットルールを探す', 'コメントのトリガーと関連アクションを確認します。'],
      zh: ['查找聊天规则', '找到以评论为触发器的规则，检查关联操作。'],
    },
    newRecord: automationGuideCopy.newEvent,
    linkedActions: automationGuideCopy.linkedActions,
    trigger: {
      es: ['Elige el disparador', 'Usa live.chat para texto o live.emote_chat para emoticonos de TikTok.'],
      en: ['Choose the trigger', 'Use live.chat for text or live.emote_chat for TikTok emotes.'],
      pt: ['Escolha o gatilho', 'Use live.chat para texto ou live.emote_chat para emotes do TikTok.'],
      fr: ['Choisir le déclencheur', 'Utilisez live.chat pour le texte ou live.emote_chat pour les émoticônes TikTok.'],
      ja: ['トリガーを選択', 'テキストは live.chat、TikTok のエモートは live.emote_chat を選びます。'],
      zh: ['选择触发器', '文字使用 live.chat，TikTok 表情使用 live.emote_chat。'],
    },
    conditions: {
      es: ['Filtra por !dice', 'Exige que el mensaje sea igual a !dice. Restringe los comandos sensibles por rol.'],
      en: ['Match !dice', 'Require an exact match for !dice. Restrict sensitive commands by role.'],
      pt: ['Filtre por !dice', 'Exija que a mensagem seja igual a !dice. Restrinja comandos sensíveis por função.'],
      fr: ['Filtrer sur !dice', 'Exigez une égalité avec !dice. Limitez les commandes sensibles selon le rôle.'],
      ja: ['!dice を絞り込む', '!dice と完全一致させます。重要な操作は役割で制限してください。'],
      zh: ['匹配 !dice', '要求消息完全等于 !dice。敏感指令请限制使用角色。'],
    },
  },
  card: {
      es: ['Eventos de chat y comandos', 'Mensajes, emotes y comandos con prefijo como disparadores.'],
      en: ['Chat events and commands', 'Messages, emotes and prefixed commands as triggers.'],
      pt: ['Eventos de chat e comandos', 'Mensagens, emotes e comandos com prefixo como gatilhos.'],
      fr: ['Événements de chat et commandes', 'Messages, emotes et commandes préfixées comme déclencheurs.'],
      ja: ['チャットイベントとコマンド', 'メッセージ、エモート、プレフィックスコマンドをトリガーに。'],
      zh: ['聊天事件和命令', '消息、表情和前缀命令作为触发器。'],
    },
});
