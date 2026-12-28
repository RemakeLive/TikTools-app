import { automationSelector, defineTour } from '../model/define-tour.ts';
import { guideAction, guideScope } from '../model/guide-vocabulary.ts';

export default defineTour({
  id: 'automationCooldowns',
  version: 1,
  route: '/automations',
  scope: guideScope.automations,
  tags: ['events'],
  icon: 'clock',
  shape: 'custom',
  layout: [
    { id: 'eventsTab', target: 'automation-tab-events', policy: 'cancel', prepareActions: [guideAction.automation.selectEvents], prepare: [automationSelector.editorClose] },
    { id: 'verify', target: 'automation-runs', policy: 'skip', prepare: [automationSelector.editorClose], prepareActions: [guideAction.automation.selectEvents], version: 2 },
    { id: 'scope', target: 'event-editor-cooldown', policy: 'skip', prepareActions: [guideAction.automation.openEvent], prepare: [automationSelector.editorClose, automationSelector.tabEvents, automationSelector.firstEventRow] },
    { id: 'runMode', target: 'event-editor-run', policy: 'skip', prepareActions: [guideAction.automation.openEvent], prepare: [automationSelector.editorClose, automationSelector.tabEvents, automationSelector.firstEventRow] },
  ],
  steps: {
    eventsTab: {
      es: ['Limita repeticiones', 'Busca una regla que se ejecute demasiado a menudo.'],
      en: ['Limit repeats', 'Pick a rule that triggers too often.'],
      pt: ['Limite repetições', 'Escolha uma regra disparada com muita frequência.'],
      fr: ['Limiter les répétitions', 'Repérez une règle qui se déclenche trop souvent.'],
      ja: ['繰り返しを制限', '実行回数が多すぎるルールを探します。'],
      zh: ['限制重复', '从事件列表中选择触发过于频繁的规则。'],
    },
    scope: {
      es: ['Elige quién espera', 'Prueba 30 segundos por espectador. La espera global afecta a todos.'],
      en: ['Choose who waits', 'Try 30 seconds per viewer. A global cooldown applies to everyone.'],
      pt: ['Escolha quem espera', 'Teste 30 segundos por espectador. O intervalo global vale para todos.'],
      fr: ['Choisir la portée', 'Essayez 30 secondes par spectateur. Le délai global s’applique à tous.'],
      ja: ['範囲を選択', '視聴者ごとに30秒を試します。全体では全員に適用されます。'],
      zh: ['选择范围', '试试每人冷却 30 秒。全局冷却适用于所有人。'],
    },
    runMode: {
      es: ['Elige cómo ejecutar', 'Ejecuta todas las acciones en orden o elige una al azar.'],
      en: ['Choose a run mode', 'Run every linked action in order or pick one at random.'],
      pt: ['Escolha o modo', 'Execute todas as ações na ordem ou sorteie uma.'],
      fr: ['Choisir le mode', 'Exécutez toutes les actions dans l’ordre ou tirez-en une au hasard.'],
      ja: ['実行方法を選択', '順番にすべて実行するか、ランダムに1つ実行します。'],
      zh: ['选择执行模式', '依次执行所有操作或随机执行一个。'],
    },
    verify: {
      es: ['Comprueba la espera', 'Compara el tiempo entre ejecuciones del mismo espectador con la espera configurada.'],
      en: ['Check timing', 'Compare run times for the same viewer against the cooldown.'],
      pt: ['Confira o intervalo', 'Compare o tempo entre execuções do mesmo espectador com o intervalo definido.'],
      fr: ['Vérifier le délai', 'Comparez le temps entre deux exécutions du même spectateur au délai choisi.'],
      ja: ['実行間隔を確認', '同じ視聴者の実行間隔を設定した待機時間と比べます。'],
      zh: ['检查执行间隔', '比较同一观众两次触发的时间间隔与设定的冷却时间。'],
    },
  },
  card: {
      es: ['Espera y ejecución', 'Controla la frecuencia y el orden de las acciones.'],
      en: ['Cooldowns and run modes', 'Control how often actions run and in what order.'],
      pt: ['Intervalos e execução', 'Ajuste a frequência e a ordem das ações.'],
      fr: ['Délai et exécution', 'Réglez la fréquence et l’ordre des actions.'],
      ja: ['待機時間と実行方法', 'アクションの頻度と順序を設定します。'],
      zh: ['冷却与执行模式', '控制操作的频率和顺序。'],
    },
});
