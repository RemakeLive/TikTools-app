import { automationSelector, defineTour } from '../model/define-tour.ts';
import { guideAction, guideScope } from '../model/guide-vocabulary.ts';

export default defineTour({
  id: 'automationTemplates',
  version: 1,
  route: '/automations',
  scope: guideScope.automations,
  tags: ['events', 'actions'],
  icon: 'copy',
  shape: 'custom',
  layout: [
    { id: 'gallery', target: 'automation-templates', policy: 'cancel', prepare: [automationSelector.editorClose], prepareActions: [guideAction.automation.selectEvents], version: 2 },
    { id: 'events', target: 'automation-events', policy: 'skip', prepareActions: [guideAction.automation.selectEvents], prepare: [automationSelector.editorClose, automationSelector.tabEvents] },
    { id: 'review', target: 'event-editor-trigger', policy: 'skip', prepareActions: [guideAction.automation.openEvent], prepare: [automationSelector.editorClose, automationSelector.tabEvents, automationSelector.firstEventRow] },
  ],
  steps: {
    gallery: {
      es: ['Explora plantillas', 'Previsualiza una regla de regalos, webhooks o puntos del chat.'],
      en: ['Browse templates', 'Preview a rule for gifts, webhooks or chat points.'],
      pt: ['Explore modelos', 'Veja uma regra de presentes, webhooks ou pontos do chat.'],
      fr: ['Parcourir les modèles', 'Affichez un exemple pour les cadeaux, webhooks ou points du chat.'],
      ja: ['テンプレートを探す', 'ギフト、Webhook、チャット得点のルールを確認します。'],
      zh: ['浏览模板', '预览礼物、Webhook 或聊天积分规则。'],
    },
    events: {
      es: ['Revisa la importación', 'Los eventos y acciones importados empiezan desactivados.'],
      en: ['Review the import', 'Imported events and actions start disabled.'],
      pt: ['Revise a importação', 'Eventos e ações importados começam desativados.'],
      fr: ['Vérifier l’import', 'Les événements et actions importés sont désactivés par défaut.'],
      ja: ['読み込みを確認', '読み込んだイベントとアクションは最初は無効です。'],
      zh: ['检查导入', '从模板导入的事件和操作默认处于停用状态。'],
    },
    review: {
      es: ['Revisa antes de activar', 'Comprueba el disparador, los filtros y las acciones vinculadas.'],
      en: ['Check before enabling', 'Review the trigger, filters and linked actions.'],
      pt: ['Revise antes de ativar', 'Confira o gatilho, os filtros e as ações vinculadas.'],
      fr: ['Vérifier avant activation', 'Contrôlez le déclencheur, les filtres et les actions liées.'],
      ja: ['有効化の前に確認', 'トリガー、条件、関連アクションを確認します。'],
      zh: ['启用前检查', '核对触发器、筛选条件和关联操作。'],
    },
  },
  card: {
      es: ['Plantillas de reglas', 'Configuraciones listas para revisar, importar y ajustar.'],
      en: ['Rule templates', 'Configurations ready to review, import and adjust.'],
      pt: ['Modelos de regras', 'Configurações prontas para revisar, importar e ajustar.'],
      fr: ['Modèles de règles', 'Configurations prêtes à réviser, importer et ajuster.'],
      ja: ['ルールテンプレート', '確認・インポート・調整できる構成。'],
      zh: ['规则模板', '可检查、导入和调整的配置。'],
    },
});
