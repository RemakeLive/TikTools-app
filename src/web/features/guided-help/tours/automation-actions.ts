import { automationGuideCopy, automationSelector, defineTour } from '../model/define-tour.ts';
import { guideAction, guideScope } from '../model/guide-vocabulary.ts';

export default defineTour({
  id: 'automationActions',
  version: 2,
  route: '/automations',
  scope: guideScope.automations,
  tags: ['actions'],
  icon: 'play',
  shape: 'custom',
  layout: [
    { id: 'actionsTab', target: 'automation-tab-actions', policy: 'cancel', prepare: [automationSelector.editorClose], prepareActions: [guideAction.automation.selectActions], version: 2 },
    { id: 'actions', target: 'automation-actions', policy: 'skip', prepare: [automationSelector.editorClose, automationSelector.tabActions], prepareActions: [guideAction.automation.selectActions], version: 2 },
    { id: 'templates', target: 'automation-templates', policy: 'skip', prepare: [automationSelector.editorClose], prepareActions: [guideAction.automation.selectActions], version: 2 },
    { id: 'newRecord', target: 'automation-new-record', policy: 'skip', prepareAlways: true, prepare: [automationSelector.editorClose, automationSelector.tabActions], prepareActions: [guideAction.automation.selectActions] },
    { id: 'editor', target: 'automation-editor', policy: 'skip', prepare: [automationSelector.firstActionRow], prepareActions: [guideAction.automation.openAction], version: 2 },
    { id: 'general', target: 'action-editor-general', policy: 'skip', prepare: [automationSelector.firstActionRow], prepareActions: [guideAction.automation.openAction] },
  ],
  steps: {
    actionsTab: {
      es: ['Abre Acciones', 'Busca un efecto para reutilizarlo en varios eventos.'],
      en: ['Open Actions', 'Find an effect you can reuse across events.'],
      pt: ['Abra Ações', 'Escolha um efeito para reutilizar em vários eventos.'],
      fr: ['Ouvrir Actions', 'Cherchez un effet à réutiliser dans plusieurs événements.'],
      ja: ['アクションを開く', '複数のイベントで使える効果を探します。'],
      zh: ['打开操作', '在操作列表中查找可供多个事件复用的效果。'],
    },
    actions: {
      es: ['Revisa el destino', 'Editar una acción afecta a todos sus eventos vinculados.'],
      en: ['Check the target', 'Editing an action updates every linked event.'],
      pt: ['Confira o destino', 'Editar a ação afeta todos os eventos vinculados.'],
      fr: ['Vérifier la cible', 'Modifier l’action affecte tous les événements liés.'],
      ja: ['対象を確認', '変更は関連するすべてのイベントに反映されます。'],
      zh: ['检查目标', '修改操作的目标会影响所有关联的事件。'],
    },
    newRecord: automationGuideCopy.newAction,
    general: automationGuideCopy.generalAction,
    editor: {
      es: ['Configura el efecto', 'Revisa el texto, sonido o puntos. La guía no ejecuta pruebas.'],
      en: ['Configure the effect', 'Check the text, sound or points. The guide never triggers a test.'],
      pt: ['Configure o efeito', 'Confira o texto, som ou pontos. O guia não executa testes.'],
      fr: ['Régler l’effet', 'Vérifiez le texte, le son ou les points. Le guide ne lance aucun test.'],
      ja: ['効果を設定', 'テキスト、音、ポイントを確認します。ガイドはテストを実行しません。'],
      zh: ['配置效果', '检查文本、声音或积分。指南不会触发测试。'],
    },
    templates: {
      es: ['Revisa la plantilla', 'Comprueba sus acciones antes de importar o activar nada.'],
      en: ['Preview a template', 'Review its actions before importing or enabling anything.'],
      pt: ['Confira o modelo', 'Revise as ações antes de importar ou ativar.'],
      fr: ['Examiner un modèle', 'Vérifiez ses actions avant l’importation ou l’activation.'],
      ja: ['テンプレートを確認', 'インポートや有効化の前にアクションを確認します。'],
      zh: ['预览模板', '导入或启用模板前，请核对其中的每个操作。'],
    },
  },
  card: {
      es: ['Automatizaciones: acciones', 'Efectos reutilizables, configuración del editor y plantillas.'],
      en: ['Automations: actions', 'Reusable effects, editor configuration and rule templates.'],
      pt: ['Automações: ações', 'Efeitos reutilizáveis, configuração do editor e modelos.'],
      fr: ['Automatisations : actions', 'Effets réutilisables, configuration de l\'éditeur et modèles.'],
      ja: ['オートメーション:アクション', '再利用可能な効果、エディター設定、ルールテンプレート。'],
      zh: ['自动化:操作', '可重用效果、编辑器配置和规则模板。'],
    },
});
