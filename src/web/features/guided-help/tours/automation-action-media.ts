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
      es: ['Busca una acción de audio', 'Usa Reproducir sonido (audio.play) para un archivo local.'],
      en: ['Find a sound action', 'Choose Play a sound (audio.play) for a local file.'],
      pt: ['Busque uma ação de áudio', 'Use Reproduzir som (audio.play) para um arquivo local.'],
      fr: ['Trouver une action audio', 'Choisissez Lire un son (audio.play) pour un fichier local.'],
      ja: ['音声アクションを探す', 'ローカルファイルには音声再生（audio.play）を選びます。'],
      zh: ['查找声音操作', '为本地文件选择播放声音（audio.play）。'],
    },
    actions: {
      es: ['Revisa los eventos', 'Cambiar el sonido afecta a todos los eventos que usan esta acción.'],
      en: ['Check linked events', 'Changing the sound affects all events using this action.'],
      pt: ['Confira os eventos', 'Mudar o som afeta todos os eventos que usam esta ação.'],
      fr: ['Vérifier les événements', 'Changer le son affecte tous les événements liés à cette action.'],
      ja: ['関連イベントを確認', '音の変更はこのアクションを使う全イベントに反映されます。'],
      zh: ['核对关联事件', '更换声音会影响所有使用此操作的事件。'],
    },
    newRecord: automationGuideCopy.newAction,
    general: automationGuideCopy.generalAction,
    settings: {
      es: ['Prueba el volumen', 'Elige un archivo y pruébalo a volumen bajo antes de vincularlo.'],
      en: ['Test the volume', 'Choose a file and test it at low volume before linking it.'],
      pt: ['Teste o volume', 'Escolha um arquivo e teste em volume baixo antes de vinculá-lo.'],
      fr: ['Tester le volume', 'Choisissez un fichier et testez-le à faible volume avant de le lier.'],
      ja: ['音量をテスト', 'ファイルを選び、関連付ける前に小さい音量で試します。'],
      zh: ['测试音量', '选择文件，关联前先用低音量测试。'],
    },
    permissions: {
      es: ['Revisa los permisos', 'Comprueba el acceso a archivos. La guía no concede permisos.'],
      en: ['Check file access', 'Review file permissions here. The guide grants none.'],
      pt: ['Confira as permissões', 'Verifique o acesso a arquivos. O guia não concede permissões.'],
      fr: ['Vérifier les accès', 'Vérifiez l’accès aux fichiers. Le guide ne donne aucune autorisation.'],
      ja: ['ファイル権限を確認', 'ファイルへのアクセス権を確認します。ガイドは権限を付与しません。'],
      zh: ['检查文件权限', '核对文件访问权限。指南不会授予权限。'],
    },
  },
  card: {
      es: ['Acciones de sonido', 'Reproduce un archivo local cuando se cumpla una regla.'],
      en: ['Sound actions', 'Play a local file when an event matches.'],
      pt: ['Ações de som', 'Reproduza um arquivo local quando a regra corresponder.'],
      fr: ['Actions sonores', 'Lisez un fichier local quand la règle s’applique.'],
      ja: ['音声アクション', '条件が一致するとローカルファイルを再生します。'],
      zh: ['声音操作', '规则匹配时播放本地文件。'],
    },
});
