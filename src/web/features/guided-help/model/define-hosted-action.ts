import { defineHostedTour, type StepCopy } from './define-tour.ts';
import { guideAction, guideScope } from './guide-vocabulary.ts';

/** Each recipe opens the matching unsaved draft, even in a completely empty profile. */
export function defineHostedAction<const Id extends string>(input: {
  id: Id;
  typeId: string;
  icon: string;
  card: StepCopy;
  general: StepCopy;
  settings: StepCopy;
  verify: StepCopy;
}) {
  const prepareActions = ['automation.createActionType:' + input.typeId];
  return defineHostedTour({
    id: input.id,
    route: '/automations',
    scope: guideScope.automations,
    tags: ['actions'],
    icon: input.icon,
    shape: 'custom',
    requirements: { automationActionType: { typeId: input.typeId } },
    layout: [
      { id: 'new', target: 'automation-new-record', policy: 'cancel', prepareAlways: true, prepareActions: [guideAction.automation.selectActions] },
      { id: 'general', target: 'action-editor-general', policy: 'cancel', prepareAlways: true, prepareActions },
      { id: 'settings', target: 'action-editor-settings', policy: 'cancel', prepareAlways: true, prepareActions },
      { id: 'verify', target: 'action-editor-controls', policy: 'cancel', prepareAlways: true, prepareActions },
    ],
    steps: {
      new: {
        en: ['New action', 'Next opens a draft you can edit, test or discard.'],
        es: ['Nueva acción', 'Siguiente abre un borrador que puedes editar, probar o descartar.'],
        pt: ['Nova ação', 'Avançar abre um rascunho para editar, testar ou descartar.'],
        fr: ['Nouvelle action', 'Suivant ouvre un brouillon à modifier, tester ou supprimer.'],
        ja: ['新規アクション', '「次へ」で下書きを開きます。編集、テスト、破棄ができます。'],
        zh: ['新建操作', '下一步打开草稿，你可以编辑、测试或放弃。'],
      },
      general: input.general,
      settings: input.settings,
      verify: input.verify,
    },
    card: input.card,
  });
}
