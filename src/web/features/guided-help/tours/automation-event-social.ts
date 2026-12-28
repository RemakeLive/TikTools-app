import { automationGuideCopy, defineTour } from '../model/define-tour.ts';
import { guideScope } from '../model/guide-vocabulary.ts';

export default defineTour({
  id: 'automationEventSocial',
  version: 1,
  route: '/automations',
  scope: guideScope.automations,
  tags: ['events'],
  icon: 'heart',
  shape: 'event',
  steps: {
    eventsTab: {
      es: ['Elige una interacción', 'Prueba un agradecimiento por me gusta, seguidores o compartidos.'],
      en: ['Choose an interaction', 'Try a thank-you for likes, follows or shares.'],
      pt: ['Escolha a interação', 'Teste um agradecimento por curtidas, seguidores ou compartilhamentos.'],
      fr: ['Choisir une interaction', 'Essayez un remerciement pour les mentions J’aime, abonnements ou partages.'],
      ja: ['反応を選択', 'いいね、フォロー、シェアへのお礼を例にします。'],
      zh: ['选择互动', '以观众点赞、关注或分享时致谢为例。'],
    },
    events: {
      es: ['Revisa las acciones', 'Editar una acción afecta a todos los eventos que la usan.'],
      en: ['Check shared actions', 'An edit affects every event using that action.'],
      pt: ['Revise as ações', 'Editar uma ação afeta todos os eventos que a usam.'],
      fr: ['Vérifier les actions', 'Une modification touche tous les événements qui utilisent cette action.'],
      ja: ['共有アクションを確認', '変更はこのアクションを使う全イベントに反映されます。'],
      zh: ['检查共享操作', '修改会影响使用此操作的所有事件。'],
    },
    newRecord: automationGuideCopy.newEvent,
    linkedActions: automationGuideCopy.linkedActions,
    trigger: {
      es: ['Elige live.like', 'Comprueba la cantidad en cada lote de me gusta.'],
      en: ['Choose live.like', 'Check the count in each batch of likes.'],
      pt: ['Escolha live.like', 'Confira a quantidade em cada lote de curtidas.'],
      fr: ['Choisir live.like', 'Vérifiez le nombre de mentions J’aime dans chaque lot.'],
      ja: ['live.like を選択', 'まとめて届くいいねの件数を確認します。'],
      zh: ['选择 live.like', '核对每个事件中一次收到的点赞数量。'],
    },
    conditions: {
      es: ['Define el mínimo', 'Exige un mínimo por lote y una espera entre efectos.'],
      en: ['Set a minimum', 'Require a minimum per batch and set a cooldown between effects.'],
      pt: ['Defina o mínimo', 'Exija um mínimo por lote e um intervalo entre efeitos.'],
      fr: ['Fixer un minimum', 'Exigez un minimum par lot et un délai entre effets.'],
      ja: ['下限を設定', '1回の最低件数とエフェクトの間隔を指定します。'],
      zh: ['设置下限', '设置每批最低数量和效果冷却时间。'],
    },
  },
  card: {
      es: ['Eventos sociales', 'Follows, likes y shares con umbrales para alto volumen.'],
      en: ['Social events', 'Follows, likes and shares with high-volume thresholds.'],
      pt: ['Eventos sociais', 'Follows, likes e shares com limiares de alto volume.'],
      fr: ['Événements sociaux', 'Follows, likes et partages avec seuils de volume.'],
      ja: ['ソーシャルイベント', 'フォロー・いいね・シェアと高ボリュームのしきい値。'],
      zh: ['社交事件', '关注、点赞、分享及高频率阈值。'],
    },
});
