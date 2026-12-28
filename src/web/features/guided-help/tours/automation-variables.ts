import { automationSelector, defineTour } from '../model/define-tour.ts';
import { guideAction, guideScope } from '../model/guide-vocabulary.ts';

export default defineTour({
  id: 'automationVariables',
  version: 2,
  route: '/automations?view=variables',
  scope: guideScope.automations,
  tags: ['variables'],
  icon: 'hash',
  shape: 'custom',
  layout: [
    { id: 'variablesTab', target: 'automation-tab-variables', policy: 'cancel', prepareActions: [guideAction.automation.selectVariables] },
    { id: 'values', target: 'automation-variables', policy: 'skip', prepareActions: [guideAction.automation.selectVariables], prepare: [automationSelector.editorClose, '[data-guide="automation-tab-variables"]'], version: 2 },
    { id: 'review', target: 'changes', policy: 'skip', prepareActions: [guideAction.automation.selectVariables], version: 2 },
  ],
  steps: {
    variablesTab: {
      es: ['Abre Variables', 'Busca un valor que compartan varias reglas.'],
      en: ['Open Variables', 'Find a value shared by several rules.'],
      pt: ['Abra Variáveis', 'Busque um valor usado por várias regras.'],
      fr: ['Ouvrir Variables', 'Repérez une valeur partagée par plusieurs règles.'],
      ja: ['変数を開く', '複数のルールが使う値を探します。'],
      zh: ['打开变量', '在变量列表中查找多条规则共享的值。'],
    },
    values: {
      es: ['Revisa los valores', 'Los cambios afectan a todas las reglas vinculadas. Los secretos quedan ocultos.'],
      en: ['Review shared values', 'Edits affect every linked rule. Secret values stay hidden.'],
      pt: ['Revise os valores', 'Alterações afetam todas as regras vinculadas. Segredos ficam ocultos.'],
      fr: ['Vérifier les valeurs', 'Les changements touchent toutes les règles liées. Les secrets restent masqués.'],
      ja: ['共有値を確認', '変更はすべての関連ルールに反映されます。秘密の値は表示されません。'],
      zh: ['查看共享值', '修改影响所有关联规则。机密值保持隐藏。'],
    },
    review: {
      es: ['Compara versiones', 'En Cambios, compara los valores locales y de la nube antes de sincronizar.'],
      en: ['Compare versions', 'In Changes, compare local and cloud values before syncing.'],
      pt: ['Compare as versões', 'Em Alterações, compare valores locais e da nuvem antes de sincronizar.'],
      fr: ['Comparer les versions', 'Dans Modifications, comparez les valeurs locales et en ligne avant de synchroniser.'],
      ja: ['バージョンを比較', '同期の前に変更画面でローカルとクラウドの値を比較します。'],
      zh: ['对比版本', '同步前，在更改中比较本地和云端值。'],
    },
  },
  card: {
      es: ['Automatizaciones: variables', 'Valores compartidos, secretos de solo escritura y revisión local/Cloud.'],
      en: ['Automations: variables', 'Shared values, write-only secrets and local versus Cloud review.'],
      pt: ['Automações: variáveis', 'Valores compartilhados, segredos somente de escrita e revisão local/Cloud.'],
      fr: ['Automatisations : variables', 'Valeurs partagées, secrets en écriture seule et révision local/Cloud.'],
      ja: ['オートメーション:変数', '共有値、書き込み専用シークレット、ローカルとCloudのレビュー。'],
      zh: ['自动化:变量', '共享值、只写机密和本地与 Cloud 审查。'],
    },
});
