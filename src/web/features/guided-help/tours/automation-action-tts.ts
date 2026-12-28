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
      es: ['Busca una acción de voz', 'Elige una acción de lectura en voz alta ya guardada.'],
      en: ['Find a voice action', 'Start with a saved text-to-speech action.'],
      pt: ['Busque a ação de voz', 'Escolha uma ação de leitura em voz alta já salva.'],
      fr: ['Trouver une action vocale', 'Partez d’une action de synthèse vocale déjà enregistrée.'],
      ja: ['読み上げを探す', '保存済みの読み上げアクションを選びます。'],
      zh: ['查找语音操作', '从现有操作中选择已保存的语音朗读操作。'],
    },
    actions: {
      es: ['Revisa los eventos', 'La voz cambia en todos los eventos que usan esta acción.'],
      en: ['Check linked events', 'A voice change affects all events using this action.'],
      pt: ['Confira os eventos', 'A voz muda em todos os eventos que usam esta ação.'],
      fr: ['Vérifier les événements', 'La voix change pour tous les événements liés à cette action.'],
      ja: ['関連イベントを確認', '声の変更はこのアクションを使う全イベントに反映されます。'],
      zh: ['核对关联事件', '更换语音会影响使用此操作的所有事件。'],
    },
    newRecord: automationGuideCopy.newAction,
    general: automationGuideCopy.generalAction,
    settings: {
      es: ['Elige la voz', 'Escribe un saludo breve y elige una voz del plugin.'],
      en: ['Choose a voice', 'Enter a short greeting and pick a voice offered by the plugin.'],
      pt: ['Escolha a voz', 'Escreva uma saudação curta e escolha uma voz do plugin.'],
      fr: ['Choisir une voix', 'Saisissez un mot d’accueil et choisissez une voix du plugin.'],
      ja: ['声を選択', '短い挨拶を入力し、プラグインの声を選びます。'],
      zh: ['选择语音', '输入简短的问候语并选择插件提供的语音。'],
    },
    permissions: {
      es: ['Revisa los permisos', 'Comprueba a qué puede acceder el motor de voz antes de activarlo.'],
      en: ['Review permissions', 'Check what the speech engine can access before enabling it.'],
      pt: ['Confira as permissões', 'Veja a que o motor de voz tem acesso antes de ativá-lo.'],
      fr: ['Vérifier les autorisations', 'Vérifiez les accès du moteur vocal avant de l’activer.'],
      ja: ['権限を確認', '有効化前に読み上げエンジンのアクセス権を確認します。'],
      zh: ['检查权限', '启用语音朗读前，核对语音引擎的访问权限。'],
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
