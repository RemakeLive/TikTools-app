import { automationGuideCopy, defineTour } from '../model/define-tour.ts';
import { guideScope } from '../model/guide-vocabulary.ts';

export default defineTour({
  id: 'automationActionMedia',
  version: 1,
  route: '/automations',
  scope: guideScope.automations,
  tags: ['actions'],
  icon: 'video',
  shape: 'action',
  requirements: { automationActionType: { typeId: 'audio.play' } },
  steps: {
    actionsTab: {
      es: ['Acciones de overlay y sonido', 'Esta guía utiliza Reproducir sonido (audio.play) para archivos locales. Los efectos visuales dependen de los plugins disponibles.'],
      en: ['Overlay and sound actions', 'This guide uses Play a sound (audio.play) for local files. Visual effects depend on the installed plugins.'],
      pt: ['Ações de overlay e som', 'Este guia usa Reproduzir som (audio.play) para arquivos locais. Os efeitos visuais dependem dos plugins instalados.'],
      fr: ['Actions overlay et son', 'Ce guide utilise Lire un son (audio.play) pour les fichiers locaux. Les effets visuels dépendent des plugins installés.'],
      ja: ['オーバーレイと音声アクション', 'このガイドではローカルファイルの再生に audio.play を使います。視覚効果は導入したプラグインによって異なります。'],
      zh: ['overlay 和声音操作', '本指南使用播放声音（audio.play）来播放本地文件。视觉效果取决于已安装的插件。'],
    },
    actions: {
      es: ['Encuentra tus acciones de media', 'Cada fila indica el tipo de efecto. Como se comparten entre eventos, un cambio aquí afecta a todo lo que las usa.'],
      en: ['Find your media actions', 'Each row shows the effect type. Because they are shared across events, one change here affects everything using them.'],
      pt: ['Encontre suas ações de mídia', 'Cada linha indica o tipo de efeito. Como são compartilhadas, uma mudança afeta tudo que as usa.'],
      fr: ['Trouvez vos actions média', 'Chaque ligne indique le type d’effet. Partagées entre événements, un changement ici affecte tout.'],
      ja: ['メディアアクションを確認', '各行はエフェクトの種類を示します。共有されるため、ここの変更は利用中の全イベントに影響します。'],
      zh: ['找到媒体操作', '每行显示效果类型。因被共享,此处的修改影响所有使用它们的事件。'],
    },
    newRecord: automationGuideCopy.newAction,
    general: automationGuideCopy.generalAction,
    settings: {
      es: ['Configura el efecto', 'Selecciona el archivo de audio local y ajusta el volumen. Usa el control de prueba antes de vincular la acción a un evento.'],
      en: ['Configure the effect', 'Choose a local audio file and set the volume. Use the test control before linking the action to an event.'],
      pt: ['Configure o efeito', 'Escolha um arquivo de áudio local e ajuste o volume. Use o teste antes de vincular a ação a um evento.'],
      fr: ['Configurez l’effet', 'Choisissez un fichier audio local et réglez le volume. Utilisez le test avant d’associer cette action à un événement.'],
      ja: ['エフェクトを設定', 'ローカル音声ファイルを選び、音量を調整します。イベントに関連付ける前にテストしてください。'],
      zh: ['配置效果', '选择本地音频文件并调整音量。在将操作关联到事件前，先使用测试控件。'],
    },
    permissions: {
      es: ['Revisa los permisos', 'Las acciones de media pueden necesitar acceso a archivos o al overlay. Los permisos se listan aquí y nunca se conceden desde la guía.'],
      en: ['Review permissions', 'Media actions may need file or overlay access. Permissions are listed here and are never granted from the guide.'],
      pt: ['Revise as permissões', 'Ações de mídia podem precisar de acesso a arquivos ou overlay. As permissões se listam aqui e nunca se concedem desde a guia.'],
      fr: ['Vérifiez les permissions', 'Les actions média peuvent exiger l’accès aux fichiers ou à l’overlay. Elles sont listées ici, jamais accordées par le guide.'],
      ja: ['権限を確認', 'メディアアクションはファイルやオーバーレイへのアクセスが必要な場合があります。ガイドから付与はされません。'],
      zh: ['检查权限', '媒体操作可能需要文件或 overlay 访问权限。权限在此列出,引导不会授予。'],
    },
  },
  card: {
      es: ['Acciones de overlay y sonido', 'Alertas visuales y efectos de audio reutilizables.'],
      en: ['Overlay and sound actions', 'Reusable visual alerts and audio effects.'],
      pt: ['Ações de overlay e som', 'Alertas visuais e efeitos de áudio reutilizáveis.'],
      fr: ['Actions overlay et son', 'Alertes visuelles et effets audio réutilisables.'],
      ja: ['オーバーレイと音声アクション', '再利用可能な視覚警告と音声エフェクト。'],
      zh: ['overlay 和声音操作', '可复用的视觉提醒和音效。'],
    },
});
