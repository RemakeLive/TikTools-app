import { defineTour } from '../model/define-tour.ts';
import { guideAction, guideScope } from '../model/guide-vocabulary.ts';

export default defineTour({
  id: 'changes',
  version: 2,
  route: '/automations?view=variables',
  scope: guideScope.automations,
  task: 'changes.reviewed',
  tags: ['variables'],
  icon: 'git-merge',
  shape: 'custom',
  layout: [
    { id: 'library', target: 'automation-library', policy: 'cancel', prepareActions: [guideAction.automation.selectVariables], version: 2 },
    { id: 'review', target: 'changes', policy: 'cancel', prepareActions: [guideAction.automation.selectVariables], version: 2 },
    { id: 'profiles', target: 'automation-profiles', policy: 'skip' },
  ],
  steps: {
    library: {
      es: ['Conserva tu borrador', 'Guarda o copia tus cambios pendientes antes de revisar otro elemento.'],
      en: ['Keep your draft', 'Save or copy pending edits before reviewing another record.'],
      pt: ['Guarde o rascunho', 'Salve ou copie suas alterações antes de revisar outro registro.'],
      fr: ['Garder le brouillon', 'Enregistrez ou copiez vos modifications avant de consulter un autre élément.'],
      ja: ['下書きを保護', '別の項目を確認する前に編集中の内容を保存するかコピーします。'],
      zh: ['保留草稿', '查看其他记录前先保存或复制改动。'],
    },
    review: {
      es: ['Revisa los cambios', 'Compara las versiones en tu equipo. Durante la revisión, los valores se quedan aquí.'],
      en: ['Review changes', 'Compare revisions locally. This review keeps variable values on your device.'],
      pt: ['Revise as alterações', 'Compare as versões no dispositivo. Os valores ficam nele durante a revisão.'],
      fr: ['Examiner les changements', 'Comparez les versions sur votre appareil. Les valeurs y restent pendant l’examen.'],
      ja: ['変更を確認', '端末上で版を比較します。確認中に変数の値が送信されることはありません。'],
      zh: ['检查更改', '在本地对比版本。检查期间变量值仅保留在本机。'],
    },
    profiles: {
      es: ['Verifica lo pendiente', 'Si falta la confirmación, revisa el registro original antes de volver a intentarlo.'],
      en: ['Check pending changes', 'If confirmation is missing, check the original record before trying again.'],
      pt: ['Confira as pendências', 'Se faltar a confirmação, consulte o registro original antes de tentar de novo.'],
      fr: ['Vérifier le résultat', 'Sans confirmation, consultez le journal d’origine avant tout nouvel essai.'],
      ja: ['未確定の変更を確認', '結果が不明な場合は、再試行前に元の操作記録を確認します。'],
      zh: ['核实待定改动', '若未收到确认，请先核对原始操作记录再决定是否重试。'],
    },
  },
  card: {
      es: ['Cambios de biblioteca', 'Revisa los cambios y conflictos pendientes antes de aplicarlos.'],
      en: ['Library changes', 'Review pending changes and conflicts before applying them.'],
      pt: ['Alterações da biblioteca', 'Revise as alterações e conflitos pendentes antes de aplicá-los.'],
      fr: ['Modifications de la bibliothèque', 'Examinez les modifications et conflits en attente avant de les appliquer.'],
      ja: ['ライブラリの変更', '適用する前に保留中の変更と競合を確認します。'],
      zh: ['库更改', '应用前审查待处理的更改和冲突。'],
    },
});
