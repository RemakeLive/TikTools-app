import { defineTour } from '../model/define-tour.ts';
import { guideScope } from '../model/guide-vocabulary.ts';

export default defineTour({
  id: 'points',
  version: 2,
  route: '/points',
  scope: guideScope.points,
  task: 'points.reviewed',
  tags: ['points'],
  icon: 'coins',
  shape: 'custom',
  layout: [
    { id: 'rules', target: 'points-rules', policy: 'cancel' },
    { id: 'values', target: 'points-rule-values', policy: 'skip', version: 2 },
    { id: 'save', target: 'points-rule-actions', policy: 'skip', version: 2 },
    { id: 'leaderboard', target: 'points-leaderboard', policy: 'cancel' },
  ],
  steps: {
    save: {
      es: ["Guarda tu configuración", "Guarda los cambios o descártalos para recuperar los valores actuales. El botón se activa cuando hay cambios y la edición está permitida."],
      en: ["Save your configuration", "Save your changes or discard them to restore the current values. The button enables when there are changes and editing is allowed."],
      pt: ["Salve sua configuração", "Salve as alterações ou descarte-as para restaurar os valores atuais. O botão fica disponível quando há alterações e a edição é permitida."],
      fr: ["Enregistrer la configuration", "Enregistrez vos modifications ou annulez-les pour retrouver les valeurs actuelles. Le bouton est actif lorsque des modifications sont présentes et autorisées."],
      ja: ["設定を保存", "変更を保存するか、破棄して現在の値に戻します。変更があり、編集できる場合にボタンが有効になります。"],
      zh: ["保存配置", "保存修改或丢弃修改以还原当前值。有修改且允许编辑时，保存按钮才会启用。"],
    },
    values: {
      es: ["Configura las interacciones", "Activa cada fuente y define los puntos que concede. Las fuentes desactivadas no conceden puntos."],
      en: ["Configure interactions", "Enable each earning source and set its points rate. Disabled sources grant no points."],
      pt: ["Configure as interações", "Ative cada fonte e defina sua taxa de pontos. Fontes desativadas não concedem pontos."],
      fr: ["Configurer les interactions", "Activez chaque source et définissez son taux de points. Les sources désactivées ne rapportent aucun point."],
      ja: ["インタラクションを設定", "各獲得元を有効にしてポイントの付与率を設定します。無効な獲得元はポイントを付与しません。"],
      zh: ["配置互动", "启用各积分来源并设定积分比率。停用来源不会发放积分。"],
    },
    rules: {
      es: ['Revisa reglas de puntos', 'Inspecciona los valores antes de modificarlos. Algunos controles se bloquean durante una sesión LIVE conectada u ocupada.'],
      en: ['Review earning rules', 'Inspect the configured values before changing them. Some controls are locked during a connected or busy LIVE session.'],
      pt: ['Revise as regras de pontos', 'Confira os valores antes de alterá-los. Alguns controles ficam bloqueados durante uma LIVE conectada ou ocupada.'],
      fr: ['Examiner les règles de points', 'Vérifiez les valeurs avant modification. Certains contrôles sont verrouillés pendant une session LIVE connectée ou occupée.'],
      ja: ['獲得ルールを確認', '変更する前に、設定値を確認してください。LIVEに接続中、または処理中は、一部の操作がロックされます。'],
      zh: ['审查积分获取规则', '更改前请检查已配置的值。直播会话已连接或繁忙时，部分控件会锁定。'],
    },
    leaderboard: {
      es: ['Inspecciona puntos confirmados', 'Busca u ordena espectadores. Actualizar la vista no ajusta ni reinicia puntos, tampoco repite eventos LIVE.'],
      en: ['Inspect committed points', 'Search or sort viewers. A display refresh is not a points adjustment, reset or replay of LIVE events.'],
      pt: ['Confira pontos confirmados', 'Pesquise ou ordene espectadores. Atualizar a exibição não ajusta nem redefine pontos e não repete eventos LIVE.'],
      fr: ['Examiner les points confirmés', 'Recherchez ou triez les spectateurs. Actualiser l’affichage ne modifie pas les points et ne rejoue aucun événement LIVE.'],
      ja: ['確定済みポイントを確認', '視聴者を検索・並べ替えできます。表示を更新しても、ポイントの調整やリセット、LIVEイベントの再実行は行いません。'],
      zh: ['检查已提交的积分', '搜索或排序观众。刷新显示不会调整或重置积分，也不会重放直播事件。'],
    },
  },
  card: {
      es: ['Puntos', 'Revisa las reglas de puntos y la clasificación confirmada.'],
      en: ['Points', 'Review earning rules and the confirmed leaderboard.'],
      pt: ['Pontos', 'Revise as regras de pontos e a classificação confirmada.'],
      fr: ['Points', 'Examinez les règles de points et le classement confirmé.'],
      ja: ['ポイント', '獲得ルールと確定したランキングを確認します。'],
      zh: ['积分', '审查积分规则和已确认的排行榜。'],
    },
});
