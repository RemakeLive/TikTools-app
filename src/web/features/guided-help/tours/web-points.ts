import { defineHostedTour } from '../model/define-tour.ts';

export default defineHostedTour({
  id: 'webPoints',
  route: '/points',
  scope: 'points',
  tags: ['points'],
  icon: 'coins',
  shape: 'custom',
  layout: [
    { id: 'session', target: 'points-rules', policy: 'cancel' },
    { id: 'rates', target: 'points-rule-values', policy: 'cancel' },
    { id: 'check', target: 'points-leaderboard', policy: 'cancel' },
  ],
  card: {
    en: ['Score gifts and chat', 'Check the points for three gifts in a row.'],
    es: ['Puntuar regalos y chat', 'Comprueba el saldo tras una racha de tres regalos.'],
    pt: ['Pontuar presentes e chat', 'Confira os pontos de três presentes seguidos.'],
    fr: ['Compter les points', 'Vérifiez le score pour trois cadeaux de suite.'],
    ja: ['ギフトとチャットを採点', 'ギフト3連続の得点を確認します。'],
    zh: ['设置礼物和聊天分值', '查看连送三份礼物的得分。'],
  },
  steps: {
    session: {
      en: ['Set the rates', 'Rates save automatically and apply to new events. Disconnecting clears scores.'],
      es: ['Ajusta los valores', 'Se guardan solos para los próximos eventos. Al desconectar se vacía la clasificación.'],
      pt: ['Ajuste os valores', 'Eles são salvos automaticamente para os próximos eventos. Desconectar limpa o ranking.'],
      fr: ['Régler les valeurs', 'L’enregistrement est automatique pour les prochains événements. La déconnexion efface les scores.'],
      ja: ['配点を設定', '自動保存され、新しいイベントから反映されます。切断すると得点が消えます。'],
      zh: ['设置分值', '自动保存并用于新事件。断开连接将清空得分。'],
    },
    rates: {
      en: ['Set 10 per gift', 'Enter 10 for gifts. A streak of three earns 30 when it ends.'],
      es: ['Asigna 10 por regalo', 'Escribe 10 en Regalos. Una racha de tres suma 30 al terminar.'],
      pt: ['Dê 10 por presente', 'Digite 10 em Presentes. Uma sequência de três soma 30 ao terminar.'],
      fr: ['Donner 10 par cadeau', 'Saisissez 10 dans Cadeaux. Une série de trois rapporte 30 à la fin.'],
      ja: ['ギフト1個に10点', 'ギフトに10を入力。3連続なら終了時に30点が加算されます。'],
      zh: ['每份礼物 10 分', '礼物分值填 10。连送三份结束时计 30 分。'],
    },
    check: {
      en: ['Compare scores', 'Find a viewer before and after a gift. Automations can add bonuses.'],
      es: ['Comprueba el saldo', 'Busca al espectador antes y después del regalo. Las reglas pueden sumar puntos extra.'],
      pt: ['Confira o saldo', 'Busque o espectador antes e depois do presente. Regras podem somar bônus.'],
      fr: ['Vérifier le score', 'Comparez le score avant et après le cadeau. Les règles peuvent ajouter un bonus.'],
      ja: ['得点を比較', 'ギフトの前後で視聴者の得点を確認します。ルールによる加点も含みます。'],
      zh: ['核对得分', '对比观众送礼前后的积分。自动化规则可能另加奖励。'],
    },
  },
});
