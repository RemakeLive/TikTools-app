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
      es: ['Guarda los valores', 'Guarda para aplicar los cambios o descártalos para conservar los valores anteriores.'],
      en: ['Save the rates', 'Save to apply your changes or discard to keep the old rates.'],
      pt: ['Salve os valores', 'Salve para aplicar as alterações ou descarte para manter os valores anteriores.'],
      fr: ['Enregistrer le barème', 'Enregistrez les modifications ou annulez pour garder le barème actuel.'],
      ja: ['配点を保存', '保存すると変更を適用し、破棄すると元の値に戻ります。'],
      zh: ['保存分值', '保存以应用改动，或放弃以保留原值。'],
    },
    values: {
      es: ['Asigna los puntos', 'Activa una fuente y define cuántos puntos da cada interacción.'],
      en: ['Set a rate', 'Enable a source and set the points it earns per interaction.'],
      pt: ['Defina os pontos', 'Ative uma fonte e escolha os pontos por interação.'],
      fr: ['Fixer le barème', 'Activez une source puis fixez les points par interaction.'],
      ja: ['得点を設定', '対象を有効にし、1回あたりの得点を設定します。'],
      zh: ['设置分值', '启用积分来源，并设定每次互动的得分。'],
    },
    rules: {
      es: ['Revisa las reglas', 'Comprueba los valores antes de conectar. Algunos se bloquean durante el directo.'],
      en: ['Review earning rules', 'Review rates before connecting. Some settings lock during a LIVE.'],
      pt: ['Confira as regras', 'Revise os valores antes de conectar. Alguns ficam bloqueados na live.'],
      fr: ['Vérifier les règles', 'Vérifiez les valeurs avant la connexion. Certaines sont verrouillées en direct.'],
      ja: ['ルールを確認', '配信中は一部の設定がロックされるため接続前に確認します。'],
      zh: ['检查规则', '连接前核对分值。直播期间部分设置会锁定。'],
    },
    leaderboard: {
      es: ['Comprueba un saldo', 'Busca al espectador y ordena por puntos. Actualizar conserva los saldos.'],
      en: ['Inspect committed points', 'Find a viewer and sort by points. Refreshing preserves balances.'],
      pt: ['Confira o saldo', 'Busque o espectador e ordene por pontos. Atualizar mantém os saldos.'],
      fr: ['Vérifier le score', 'Cherchez un spectateur et triez par points. Actualiser préserve les soldes.'],
      ja: ['得点を確認', '視聴者を検索し、得点順に並べ替えます。更新しても得点は保たれます。'],
      zh: ['核对得分', '搜索观众并按积分排序。刷新会保留积分。'],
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
