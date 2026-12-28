/**
 * Tour modules: one file per tour colocating metadata, layout and copy for
 * every locale. `defineTour` validates the shape at type level; the loader in
 * tours/index.ts assembles the same registry/catalog structures the
 * coordinator, catalog dialog and tests already consume.
 */
import { guideTargetSelector } from './guide-dom.ts';
import { guideAction } from './guide-vocabulary.ts';
import { guideTargetMetadata, type GuideLayoutZone } from './guide-targets.ts';
import type { TourAvailability, TourDefinition, TourRequirements, TourStepDefinition } from './types.ts';
import { automationActionExampleGuideAction } from './tour-requirements.ts';

/** Driver.js chrome copy per locale, recovered from the pre-module catalogs. */
export const controlCopy = {
  es: {
    next: 'Siguiente', previous: 'Anterior', done: 'Terminar guía', close: 'Cerrar guía', progress: '{{current}} de {{total}}',
    moved: 'Cambiamos a: {{section}}', back: 'Volvemos a: {{section}}', skipped: 'Omitimos {{count}} paso(s) que no aplican a tu configuración.',
    zones: { toolbar: 'Barra de herramientas', tabs: 'Pestañas', list: 'Lista', editor: 'Editor', preview: 'Vista previa', detail: 'Panel de detalle', footer: 'Pie de página' },
  },
  en: {
    next: 'Next', previous: 'Previous', done: 'Finish guide', close: 'Close guide', progress: '{{current}} of {{total}}',
    moved: 'Now in: {{section}}', back: 'Back to: {{section}}', skipped: 'Skipped {{count}} step(s) that do not apply to your setup.',
    zones: { toolbar: 'Toolbar', tabs: 'Tabs', list: 'List', editor: 'Editor', preview: 'Preview', detail: 'Detail panel', footer: 'Footer' },
  },
  pt: {
    next: 'Próximo', previous: 'Anterior', done: 'Concluir guia', close: 'Fechar guia', progress: '{{current}} de {{total}}',
    moved: 'Agora em: {{section}}', back: 'Voltamos a: {{section}}', skipped: 'Ignoramos {{count}} passo(s) que não se aplicam à sua configuração.',
    zones: { toolbar: 'Barra de ferramentas', tabs: 'Abas', list: 'Lista', editor: 'Editor', preview: 'Pré-visualização', detail: 'Painel de detalhes', footer: 'Rodapé' },
  },
  fr: {
    next: 'Suivant', previous: 'Précédent', done: 'Terminer le guide', close: 'Fermer le guide', progress: '{{current}} sur {{total}}',
    moved: 'Maintenant dans : {{section}}', back: 'Retour à : {{section}}', skipped: '{{count}} étape(s) ignorée(s) : elles ne concernent pas votre configuration.',
    zones: { toolbar: 'Barre d’outils', tabs: 'Onglets', list: 'Liste', editor: 'Éditeur', preview: 'Aperçu', detail: 'Panneau de détails', footer: 'Pied de page' },
  },
  ja: {
    next: '次へ', previous: '前へ', done: 'ガイドを完了', close: 'ガイドを閉じる', progress: '{{total}}件中{{current}}件目',
    moved: '次の場所に移動しました: {{section}}', back: '前の場所に戻りました: {{section}}', skipped: '設定に当てはまらない{{count}}件のステップを省略しました。',
    zones: { toolbar: 'ツールバー', tabs: 'タブ', list: '一覧', editor: 'エディター', preview: 'プレビュー', detail: '詳細パネル', footer: 'フッター' },
  },
  zh: {
    next: '下一步', previous: '上一步', done: '完成指南', close: '关闭指南', progress: '第 {{current}} 步，共 {{total}} 步',
    moved: '现在位于：{{section}}', back: '返回到：{{section}}', skipped: '已跳过 {{count}} 个不适用于你当前设置的步骤。',
    zones: { toolbar: '工具栏', tabs: '标签页', list: '列表', editor: '编辑器', preview: '预览', detail: '详情面板', footer: '页脚' },
  },
} as const;

// Catalog order, not supportedLocales order: built catalog key order follows it.
export const tourLocales = ['es', 'en', 'pt', 'fr', 'ja', 'zh'] as const;
export type TourCopyLocale = (typeof tourLocales)[number];

/** [title, description] per locale. Tuples keep six-locale copy compact. */
export type StepCopy = Readonly<Record<TourCopyLocale, readonly [string, string]>>;

/** Automation-editor selectors shared by the tour layouts and their tests. */
export const automationSelector = {
  editorClose: guideTargetSelector('automation-editor-close'),
  tabEvents: guideTargetSelector('automation-tab-events'),
  tabActions: guideTargetSelector('automation-tab-actions'),
  firstEventRow: `${guideTargetSelector('automation-events')} tbody tr`,
  firstActionRow: `${guideTargetSelector('automation-actions')} tbody tr`,
} as const;

/** Shared teaching copy for controls reused across automation tours. */
export const automationGuideCopy = {
  newEvent: {
    es: ['Crea una regla nueva', 'Pulsa Nuevo evento para abrir un borrador desactivado. Dale un nombre, elige el disparador y añade las acciones antes de guardar.'],
    en: ['Create a new rule', 'Choose New event to open a disabled draft. Name it, choose the trigger and add the actions before saving.'],
    pt: ['Crie uma nova regra', 'Escolha Novo evento para abrir um rascunho desativado. Dê um nome, escolha o gatilho e adicione as ações antes de salvar.'],
    fr: ['Créez une règle', 'Choisissez Nouvel événement pour ouvrir un brouillon désactivé. Nommez-le, choisissez le déclencheur et ajoutez les actions avant de l’enregistrer.'],
    ja: ['新しいルールを作成', '新規イベントを選ぶと無効状態の下書きが開きます。名前、トリガー、アクションを指定してから保存します。'],
    zh: ['创建新规则', '选择新建事件会打开一个停用的草稿。保存前先命名、选择触发器并添加操作。'],
  },
  linkedActions: {
    es: ['Vincula las acciones', 'Usa las casillas para elegir acciones reutilizables y arrastra los tiradores para definir su orden. Si eliges varias, puedes activar la selección aleatoria.'],
    en: ['Link the actions', 'Use the checkboxes to choose reusable actions and drag their handles to set the order. With multiple actions, you can enable random selection.'],
    pt: ['Vincule as ações', 'Use as caixas de seleção para escolher ações reutilizáveis e arraste as alças para ordenar. Com várias ações, você pode ativar a seleção aleatória.'],
    fr: ['Associez les actions', 'Choisissez les actions réutilisables avec les cases, puis faites glisser les poignées pour les ordonner. Avec plusieurs actions, vous pouvez activer la sélection aléatoire.'],
    ja: ['アクションを関連付ける', 'チェックボックスで再利用するアクションを選び、ハンドルをドラッグして順序を設定します。複数ある場合、ランダム選択も有効にできます。'],
    zh: ['关联所需操作', '使用复选框选择可复用操作，拖动手柄调整顺序。选中多个操作时，还可以启用随机选择。'],
  },
  newAction: {
    es: ['Crea una acción reutilizable', 'Pulsa Nueva acción para elegir el tipo en el catálogo. Completa sus ajustes y guárdala antes de vincularla desde un evento.'],
    en: ['Create a reusable action', 'Choose New action to pick the type from the catalog. Complete its settings and save it before linking it from an event.'],
    pt: ['Crie uma ação reutilizável', 'Escolha Nova ação para selecionar o tipo no catálogo. Preencha os ajustes e salve antes de vinculá-la a um evento.'],
    fr: ['Créez une action réutilisable', 'Choisissez Nouvelle action pour sélectionner le type dans le catalogue. Renseignez la configuration et enregistrez avant de l’associer à un événement.'],
    ja: ['再利用可能なアクションを作成', '新規アクションからカタログの種類を選びます。設定を入力して保存し、イベントから関連付けます。'],
    zh: ['创建可复用操作', '选择新建操作，从目录选择类型。完成设置并保存后，再将操作关联到事件。'],
  },
  generalAction: {
    es: ['Identifica la acción', 'Pon un nombre reconocible. Comprueba el tipo y el estado antes de guardar; los eventos que usan esta acción comparten su configuración.'],
    en: ['Identify the action', 'Give it a recognizable name. Check its type and status before saving; events using this action share its configuration.'],
    pt: ['Identifique a ação', 'Dê um nome reconhecível. Verifique o tipo e o estado antes de salvar; os eventos que usam a ação compartilham sua configuração.'],
    fr: ['Identifiez l’action', 'Donnez-lui un nom reconnaissable. Vérifiez son type et son état avant d’enregistrer ; les événements qui l’utilisent partagent sa configuration.'],
    ja: ['アクションを識別', '分かりやすい名前を付け、保存前に種類と状態を確認します。このアクションを使うイベントは設定を共有します。'],
    zh: ['标识操作', '使用容易辨认的名称。保存前检查类型和状态，使用该操作的事件共享其配置。'],
  },
} as const satisfies Record<string, StepCopy>;

interface LayoutStep {
  id: string;
  target: string;
  policy: 'skip' | 'cancel';
  prepare?: readonly string[];
  prepareActions?: readonly string[];
  prepareAlways?: boolean;
  demo?: false;
  capabilities?: readonly string[];
  version?: number;
}

/** The shared skeleton for trigger-focused automation tours. */
function eventShape(extra: readonly string[] = []): readonly LayoutStep[] {
  const { editorClose, tabEvents, firstEventRow } = automationSelector;
  const selectEventIds = [guideAction.automation.selectEvents];
  const openEventIds = [guideAction.automation.openEvent];
  const openEventPrepare = [editorClose, tabEvents, firstEventRow];
  const steps: LayoutStep[] = [
    { id: 'eventsTab', target: 'automation-tab-events', policy: 'cancel', prepare: [editorClose], prepareActions: selectEventIds },
    { id: 'events', target: 'automation-events', policy: 'skip', prepare: [editorClose, tabEvents], prepareActions: selectEventIds },
    { id: 'newRecord', target: 'automation-new-record', policy: 'skip', prepare: [editorClose, tabEvents], prepareActions: selectEventIds, prepareAlways: true },
    { id: 'trigger', target: 'event-editor-trigger', policy: 'skip', prepare: openEventPrepare, prepareActions: openEventIds },
    { id: 'conditions', target: 'event-editor-conditions', policy: 'skip', prepare: openEventPrepare, prepareActions: openEventIds },
  ];
  steps.push({ id: 'linkedActions', target: 'event-editor-run', policy: 'skip', prepare: openEventPrepare, prepareActions: openEventIds });
  if (extra.includes('cooldown')) steps.push({ id: 'cooldown', target: 'event-editor-cooldown', policy: 'skip', prepare: openEventPrepare, prepareActions: openEventIds });
  return steps;
}

/** The shared skeleton for effect-focused automation tours. */
function actionShape(requirements?: TourRequirements): readonly LayoutStep[] {
  const { editorClose, tabActions, firstActionRow } = automationSelector;
  const example = requirements?.automationActionExample;
  const type = requirements?.automationActionType;
  // Edit/example tours open an existing compatible record. Type-owned builtin
  // tours may open an unsaved draft of the exact declared type; draft creation
  // is still user-visible and never submitted by the guide.
  const openAction = example ? automationActionExampleGuideAction(example)
    : type?.typeId ? `automation.openOrCreateActionType:${type.typeId}`
    : type?.tag ? `automation.openActionTag:${type.tag}`
    : guideAction.automation.openAction;
  const specialized = !!(example || type);
  // A specialized tour must never select whichever first action happens to
  // exist. Only the generic actions overview keeps the first-row DOM fallback.
  const openFallback = specialized ? [editorClose, tabActions] : [editorClose, tabActions, firstActionRow];
  const editorPolicy = specialized ? 'cancel' as const : 'skip' as const;
  const selectActionIds = [guideAction.automation.selectActions];
  const openActionIds = [openAction];
  return [
    { id: 'actionsTab', target: 'automation-tab-actions', policy: 'cancel', prepare: [editorClose], prepareActions: selectActionIds },
    { id: 'actions', target: 'automation-actions', policy: 'skip', prepare: [editorClose, tabActions], prepareActions: selectActionIds },
    { id: 'newRecord', target: 'automation-new-record', policy: 'skip', prepare: [editorClose, tabActions], prepareActions: selectActionIds, prepareAlways: true },
    { id: 'general', target: 'action-editor-general', policy: editorPolicy, prepare: openFallback, prepareActions: openActionIds, prepareAlways: specialized },
    { id: 'settings', target: 'action-editor-settings', policy: editorPolicy, prepare: openFallback, prepareActions: openActionIds, prepareAlways: specialized, version: 2 },
    { id: 'permissions', target: 'action-editor-permissions', policy: editorPolicy, prepare: openFallback, prepareActions: openActionIds, prepareAlways: specialized, version: 2 },
  ];
}

export interface TourModule {
  id: string;
  version: number;
  route: string;
  scope: string;
  task?: string;
  tags: readonly string[];
  icon: string;
  /** 'event'/'action' expand to shared skeletons; 'custom' uses `layout` verbatim. */
  shape: 'event' | 'action' | 'custom';
  /** Public tours appear in the catalog; internal tours stay registered for future/direct use only. */
  lifecycle?: 'public' | 'internal';
  /** False when the signed-out demo cannot honestly represent the required account/workspace state. */
  demo?: boolean;
  /** Only guides that match this workspace's controls can be offered on the web. */
  hosted?: 'only' | 'shared';
  availability?: TourAvailability;
  requirements?: TourRequirements;
  /** Extra steps for the event shape (today only 'cooldown'). */
  extras?: readonly string[];
  layout?: readonly LayoutStep[];
  /** Step copy keyed by step id; must cover every layout step after expansion. */
  steps: Readonly<Record<string, StepCopy>>;
  card: StepCopy;
}

export function defineTour<const T extends TourModule>(module: T): T {
  return module;
}

/** Hosted guides never touch the fictional demo or the native account catalog. */
export function defineHostedTour<const T extends Omit<TourModule, 'version' | 'hosted' | 'demo' | 'availability'>>(
  module: T,
) {
  return defineTour({ ...module, version: 1, hosted: 'only', demo: false, availability: { account: 'signed-in' } } as const);
}

/** Expand a module into its effective layout. */
export function tourLayout(module: TourModule): readonly LayoutStep[] {
  if (module.shape === 'event') return eventShape(module.extras);
  if (module.shape === 'action') return actionShape(module.requirements);
  return module.layout ?? [];
}

/** Build the registry entry for a module. */
export function registryEntry(module: TourModule): TourDefinition {
  const steps: TourStepDefinition[] = tourLayout(module).map((step) => ({
    id: step.id,
    version: step.version ?? 1,
    target: step.target,
    titleKey: `${module.id}.${step.id}.title`,
    descriptionKey: `${module.id}.${step.id}.description`,
    requiredCapabilities: step.capabilities ?? [],
    missingTargetPolicy: step.policy,
    ...(step.prepare ? { prepareClick: step.prepare } : {}),
    ...(step.demo === false ? { demo: false as const } : {}),
    ...(step.prepareAlways ? { prepareAlways: true } : {}),
    ...(step.prepareActions ? { prepareActions: step.prepareActions } : {}),
    ...(() => {
      const placement = guideTargetMetadata(step.target);
      return {
        ...(placement.side ? { popoverSide: placement.side } : {}),
        ...(placement.align ? { popoverAlign: placement.align } : {}),
      };
    })(),
  }));
  return {
    id: module.id as TourDefinition['id'],
    version: module.version,
    route: module.route,
    scope: module.scope,
    ...(module.lifecycle ? { lifecycle: module.lifecycle } : {}),
    ...(module.availability ? { availability: module.availability } : {}),
    ...(module.requirements ? { requirements: module.requirements } : {}),
    ...(module.task ? { task: module.task } : {}),
    steps,
  } as TourDefinition;
}

type CatalogStepText = { title: string; description: string };
/** Driver.js chrome copy shape, shared by every locale catalog. */
export type ControlText = {
  next: string; previous: string; done: string; close: string; progress: string;
  /** Section-change notices: `{{section}}` is the zone name; `{{count}}` is how many steps were skipped. */
  moved: string; back: string; skipped: string;
  zones: Readonly<Record<GuideLayoutZone, string>>;
};

/** Catalog shape derived from the literal tour modules: per-module step sections, card copy and chrome. */
export type MergedCatalogFor<Modules extends readonly TourModule[]> = {
  [M in Modules[number] as M['id']]: { [S in keyof M['steps']]: CatalogStepText };
} & {
  card: { [M in Modules[number] as M['id']]: CatalogStepText };
  controls: ControlText;
};

/** Build the per-locale catalog section for a set of modules. */
export function mergeCatalog<Modules extends readonly TourModule[]>(
  modules: Modules,
  locale: TourCopyLocale,
): MergedCatalogFor<Modules> {
  const out: Record<string, Record<string, CatalogStepText>> = {};
  const card: Record<string, CatalogStepText> = {};
  for (const module of modules) {
    const section: Record<string, CatalogStepText> = {};
    for (const layoutStep of tourLayout(module)) {
      const copy = module.steps[layoutStep.id];
      if (!copy) throw new Error(`tour ${module.id}: missing copy for step ${layoutStep.id}`);
      const text = copy[locale];
      if (!text) throw new Error(`tour ${module.id}/${layoutStep.id}: missing ${locale} copy`);
      section[layoutStep.id] = { title: text[0], description: text[1] };
    }
    out[module.id] = section;
    const cardText = module.card[locale];
    if (!cardText) throw new Error(`tour ${module.id}: missing ${locale} card copy`);
    card[module.id] = { title: cardText[0], description: cardText[1] };
  }
  return Object.assign(out, { card, controls: controlCopy[locale] }) as MergedCatalogFor<Modules>;
}
