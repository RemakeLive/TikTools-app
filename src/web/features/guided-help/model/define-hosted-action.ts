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
        en: ['Find New action', 'Next opens an unsaved draft for this example. The guide leaves it open for you to edit, test or discard. Use New action to make another one.'],
        es: ['Localiza Nueva acción', 'Siguiente abre un borrador para este ejemplo. Al terminar podrás editarlo, probarlo o descartarlo. Usa Nueva acción para crear otro.'],
        pt: ['Localize Nova ação', 'Avançar abre um rascunho para este exemplo. No final, você pode editar, testar ou descartar. Use Nova ação para criar outro.'],
        fr: ['Repérez Nouvelle action', 'Suivant ouvre un brouillon pour cet exemple. À la fin, modifiez-le, testez-le ou supprimez-le. Utilisez Nouvelle action pour en créer un autre.'],
        ja: ['新規アクションの場所', '「次へ」でこの例の下書きを開きます。ガイドの後に編集、テスト、破棄できます。別の下書きは「新規アクション」で作成します。'],
        zh: ['找到新建操作', '下一步将打开本例的草稿。教程结束后，你可以编辑、测试或放弃草稿。使用“新建操作”可创建新的草稿。'],
      },
      general: input.general,
      settings: input.settings,
      verify: input.verify,
    },
    card: input.card,
  });
}
