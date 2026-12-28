import { automationSelector, defineTour } from '../model/define-tour.ts';
import { guideAction, guideScope } from '../model/guide-vocabulary.ts';

export default defineTour({
  id: 'automationFilters',
  version: 1,
  route: '/automations',
  scope: guideScope.automations,
  tags: ['events'],
  icon: 'filter',
  shape: 'custom',
  layout: [
    { id: 'eventsTab', target: 'automation-tab-events', policy: 'cancel', prepareActions: [guideAction.automation.selectEvents], prepare: [automationSelector.editorClose] },
    { id: 'verify', target: 'automation-runs', policy: 'skip', prepare: [automationSelector.editorClose], prepareActions: [guideAction.automation.selectEvents], version: 2 },
    { id: 'operators', target: 'event-editor-conditions', policy: 'skip', prepareActions: [guideAction.automation.openEvent], prepare: [automationSelector.editorClose, automationSelector.tabEvents, automationSelector.firstEventRow] },
    { id: 'quantifiers', target: 'event-editor-conditions', version: 2, policy: 'skip', prepareActions: [guideAction.automation.openEvent], prepare: [automationSelector.editorClose, automationSelector.tabEvents, automationSelector.firstEventRow] },
  ],
  steps: {
    eventsTab: {
      es: ['Elige una regla', 'Busca un evento que deba responder solo a ciertos mensajes.'],
      en: ['Choose a rule', 'Find an event that should run only on specific messages.'],
      pt: ['Escolha uma regra', 'Procure um evento que deva reagir só a certas mensagens.'],
      fr: ['Choisir une règle', 'Repérez un événement réservé à certains messages.'],
      ja: ['ルールを選択', '特定のメッセージにだけ反応させるイベントを探します。'],
      zh: ['选择规则', '查找只应在收到特定聊天消息时触发的事件。'],
    },
    operators: {
      es: ['Elige la comparación', 'Igual exige el mensaje exacto. Contiene admite coincidencias parciales.'],
      en: ['Choose a comparison', 'Equals matches a whole message. Contains also matches part of it.'],
      pt: ['Escolha a comparação', 'Igual exige a mensagem exata. Contém aceita partes do texto.'],
      fr: ['Choisir la comparaison', 'Égal exige le message entier. Contient accepte un extrait.'],
      ja: ['比較方法を選択', '「等しい」は全文一致、「含む」は部分一致です。'],
      zh: ['选择比较方式', '“等于”要求整条消息一致，“包含”允许部分匹配。'],
    },
    quantifiers: {
      es: ['Combina condiciones', 'Añade otra condición. Con AND se exigen ambas. Con OR basta una.'],
      en: ['Combine conditions', 'Add a second condition. AND requires both. OR accepts either.'],
      pt: ['Combine condições', 'Adicione outra condição. AND exige as duas. OR aceita qualquer uma.'],
      fr: ['Combiner les conditions', 'Ajoutez une condition. AND exige les deux. OR accepte l’une ou l’autre.'],
      ja: ['条件を組み合わせる', '2つ目の条件を追加します。AND は両方、OR はどちらかで一致します。'],
      zh: ['组合条件', '添加第二个条件。AND 要求两个都满足，OR 满足任意一个即可。'],
    },
    verify: {
      es: ['Comprueba el filtro', 'Compara el mensaje de los datos del evento con tu filtro.'],
      en: ['Check the match', 'Compare the message in the event data with your filter.'],
      pt: ['Confira o filtro', 'Compare a mensagem nos dados do evento com seu filtro.'],
      fr: ['Vérifier le filtre', 'Comparez le message dans les données de l’événement avec votre filtre.'],
      ja: ['条件を確認', 'イベントデータのメッセージとフィルター条件を照合します。'],
      zh: ['核对筛选条件', '将事件数据中的消息与筛选条件进行比较。'],
    },
  },
  card: {
      es: ['Filtros y condiciones', 'Detecta una frase y combina dos condiciones.'],
      en: ['Filters and conditions', 'Match a phrase and combine two conditions.'],
      pt: ['Filtros e condições', 'Detecte uma frase e combine duas condições.'],
      fr: ['Filtres et conditions', 'Repérez une phrase et combinez deux conditions.'],
      ja: ['フィルターと条件', '語句を絞り込み、2つの条件を組み合わせます。'],
      zh: ['筛选和条件', '匹配短语并组合两个条件。'],
    },
});
