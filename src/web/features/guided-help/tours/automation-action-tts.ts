import { automationGuideCopy, defineTour } from '../model/define-tour.ts';
import { guideScope } from '../model/guide-vocabulary.ts';

export default defineTour({
  id: 'automationActionTts',
  version: 1,
  route: '/automations',
  scope: guideScope.automations,
  tags: ['actions'],
  icon: 'volume',
  shape: 'action',
  requirements: { automationActionExample: { tag: 'tts' } },
  steps: {
    actionsTab: {
      es: ['Acciones de voz (TTS)', 'Las acciones TTS leen texto en voz alta: mensajes de chat, agradecimientos o anuncios con la voz que elijas.'],
      en: ['Voice actions (TTS)', 'TTS actions read text aloud: chat messages, thank-yous or announcements in the voice you choose.'],
      pt: ['Ações de voz (TTS)', 'Ações TTS leem texto em voz alta: mensagens de chat, agradecimentos ou anúncios.'],
      fr: ['Actions vocales (TTS)', 'Les actions TTS lisent du texte à voix haute : messages, remerciements ou annonces.'],
      ja: ['音声アクション (TTS)', 'TTSアクションはテキストを読み上げます: チャット、お礼、アナウンスを選んだ声で。'],
      zh: ['语音操作 (TTS)', 'TTS 操作朗读文本: 聊天消息、感谢或公告。'],
    },
    actions: {
      es: ['Encuentra tus acciones TTS', 'Una misma voz puede servir a muchos eventos. Editarla cambia cómo suenan todos a la vez.'],
      en: ['Find your TTS actions', 'One voice can serve many events. Editing it changes how all of them sound at once.'],
      pt: ['Encontre suas ações TTS', 'Uma mesma voz pode servir a muitos eventos. Editá-la muda como todos soam ao mesmo tempo.'],
      fr: ['Trouvez vos actions TTS', 'Une même voix peut servir de nombreux événements. La modifier change tous leurs sons à la fois.'],
      ja: ['TTSアクションを確認', '1つの声を多くのイベントで共有できます。編集すると全イベントの音声が一度に変わります。'],
      zh: ['找到 TTS 操作', '一个语音可服务多个事件,编辑后所有事件的声音同时改变。'],
    },
    newRecord: automationGuideCopy.newAction,
    general: automationGuideCopy.generalAction,
    settings: {
      es: ['Configura voz y texto', 'Completa el texto y elige la voz disponible. Los demás ajustes dependen del plugin; usa las variables del editor para personalizar el mensaje.'],
      en: ['Configure voice and text', 'Enter the text and choose an available voice. Other settings depend on the plugin; use the editor variables to personalize the message.'],
      pt: ['Configure voz e texto', 'Preencha o texto e escolha uma voz disponível. Outros ajustes dependem do plugin; use as variáveis do editor para personalizar a mensagem.'],
      fr: ['Configurez voix et texte', 'Renseignez le texte et choisissez une voix disponible. Les autres réglages dépendent du plugin ; utilisez les variables de l’éditeur pour personnaliser le message.'],
      ja: ['声とテキストを設定', 'テキストを入力し、利用可能な音声を選びます。他の設定はプラグインによって異なります。エディターの変数でメッセージを調整できます。'],
      zh: ['配置声音和文本', '输入文本并选择可用语音。其他设置取决于插件；使用编辑器中的变量来个性化消息。'],
    },
    permissions: {
      es: ['Revisa los permisos', 'TTS usa el motor de voz del sistema o del plugin. Revisa aquí qué acceso necesita antes de confiar en ella.'],
      en: ['Review permissions', 'TTS uses the system or plugin speech engine. Review what access it needs here before relying on it.'],
      pt: ['Revise as permissões', 'TTS usa o motor de voz do sistema ou plugin. Revise aqui o acesso necessário.'],
      fr: ['Vérifiez les permissions', 'TTS utilise le moteur vocal du système ou du plugin. Vérifiez ici l’accès requis.'],
      ja: ['権限を確認', 'TTSはシステムまたはプラグインの音声エンジンを使います。必要なアクセスをここで確認してください。'],
      zh: ['检查权限', 'TTS 使用系统或插件语音引擎,在此确认所需访问权限。'],
    },
  },
  card: {
      es: ['Acciones de voz (TTS)', 'Lectura en voz alta de mensajes y anuncios.'],
      en: ['Voice actions (TTS)', 'Reading messages and announcements aloud.'],
      pt: ['Ações de voz (TTS)', 'Leitura em voz alta de mensagens e anúncios.'],
      fr: ['Actions vocales (TTS)', 'Lecture à voix haute de messages et annonces.'],
      ja: ['音声アクション (TTS)', 'メッセージとアナウンスの読み上げ。'],
      zh: ['语音操作 (TTS)', '朗读消息和公告。'],
    },
});
