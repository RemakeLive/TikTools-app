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
    en: ['Score gifts and messages', 'Set your rates, verify a gift streak and check which scores reset on disconnect.'],
    es: ['Puntuar regalos y mensajes', 'Ajusta los valores, verifica una racha de regalos y comprueba qué se reinicia al desconectar.'],
    pt: ['Pontuar presentes e mensagens', 'Ajuste os valores, confira uma sequência de presentes e veja o que é zerado ao desconectar.'],
    fr: ['Attribuer des points', 'Réglez les valeurs, vérifiez une série de cadeaux et découvrez ce qui est remis à zéro à la déconnexion.'],
    ja: ['ギフトやメッセージに配点', '獲得ポイントを設定して連続ギフトの集計を確かめ、切断時にリセットされる項目を確認します。'],
    zh: ['为礼物和消息计分', '设置积分值，核对连续送礼的积分，并了解断开连接后会重置哪些分数。'],
  },
  steps: {
    session: {
      en: ['Plan a scoring round', 'Rates save to your account automatically. New rates affect future events only. Disconnecting ends the round and clears the leaderboard.'],
      es: ['Prepara una ronda', 'Los valores se guardan en tu cuenta automáticamente y solo afectan a eventos nuevos. Al desconectar, termina la ronda y se vacía la clasificación.'],
      pt: ['Prepare uma rodada', 'Os valores são salvos na conta automaticamente e só afetam novos eventos. Desconectar encerra a rodada e limpa a classificação.'],
      fr: ['Préparez une manche', 'Les valeurs sont enregistrées automatiquement dans votre compte pour les prochains événements. La déconnexion termine la manche et efface le classement.'],
      ja: ['集計の範囲を確認', '配点はアカウントに自動保存され、変更後のイベントに適用されます。切断すると今回のランキングが消去されます。'],
      zh: ['了解本轮计分范围', '积分值会自动保存到账号，只影响之后发生的事件。断开连接即结束本轮并清空排行榜。'],
    },
    rates: {
      en: ['Try 10 points per gift', 'At 10 per gift, a completed streak of three adds 30 points regardless of coin value. Set likes to zero to exclude them from base scoring.'],
      es: ['Prueba con 10 puntos por regalo', 'Con 10 por regalo, una racha de tres suma 30 puntos al terminar, sea cual sea su valor en monedas. Pon los me gusta a cero para excluirlos del cálculo base.'],
      pt: ['Experimente 10 pontos por presente', 'Com 10 por presente, uma sequência de três soma 30 pontos ao terminar, independentemente das moedas. Zere as curtidas para excluí-las da pontuação básica.'],
      fr: ['Essayez 10 points par cadeau', 'À 10 points par cadeau, une série de trois rapporte 30 points à la fin, quelle que soit sa valeur en pièces. Mettez les mentions J’aime à zéro pour les exclure du calcul de base.'],
      ja: ['ギフトごとに10点を設定', 'ギフトが3個連続すると、コイン価格に関係なく終了時に30点加算されます。いいねを基本点に含めない場合は0にします。'],
      zh: ['尝试每份礼物计 10 分', '连续送出三份礼物，结束时加 30 分，与金币价值无关。把点赞分值设为 0 即可从基础计分中排除。'],
    },
    check: {
      en: ['Check the next event', 'Search for a viewer and compare their score before and after a gift. Extra points can come from Automations. Clear the search to see everyone again.'],
      es: ['Verifica el próximo evento', 'Busca a un espectador y compara su puntuación antes y después de un regalo. Las automatizaciones pueden sumar puntos extra. Borra la búsqueda para ver a todos.'],
      pt: ['Confira o próximo evento', 'Busque um espectador e compare a pontuação antes e depois de um presente. As automações podem somar pontos extras. Limpe a busca para ver todos.'],
      fr: ['Vérifiez le prochain événement', 'Cherchez un spectateur et comparez ses points avant et après un cadeau. Les automatisations peuvent ajouter des bonus. Effacez la recherche pour revoir tout le monde.'],
      ja: ['次のイベントで検証', '視聴者を検索し、ギフトの前後で得点を比べます。自動化でボーナスが加算される場合もあります。検索を消すと全員が表示されます。'],
      zh: ['核对下一个事件', '搜索一位观众，对比送礼前后的得分。自动化可能会额外加分。清空搜索即可重新查看所有人。'],
    },
  },
});
