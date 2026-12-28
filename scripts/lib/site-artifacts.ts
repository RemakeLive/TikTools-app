import { API } from 'typescript/async';
import * as ts from 'typescript/ast';
import { parse } from 'vue/compiler-sfc';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { demoLimits, demoParam, FLAG_ON, frameMessageType, frameOnlyParams } from '../../src/web/demo/contract.ts';
import { connectionCases } from '../../src/web/demo/frame-messages.ts';
import { DEFAULT_DEMO_LOCALE, demoRoutes, embeddedPanels, scenarios } from '../../src/web/demo/scenarios.ts';
import { showcaseSteps } from '../../src/web/demo/showcase/script.ts';
import { frameTestId } from '../../src/web/demo/test-ids.ts';
import { demoTourScenarios, demoTutorialIds } from '../../src/web/demo/tours.ts';
import { tourCatalogs, tourRegistry } from '../../src/web/features/guided-help/model/registry.ts';
import { tourModules } from '../../src/web/features/guided-help/tours/index.ts';
import { tourCategory } from '../../src/web/features/guided-help/model/tutorial-taxonomy.ts';
import { tutorialScene } from '../../src/web/features/guided-help/model/tutorial-scene.ts';
import { supportedLocales } from '../../src/web/shared/i18n/supported-locales.ts';
import enMessages from '../../src/web/shared/i18n/locales/en.ts';
import esMessages from '../../src/web/shared/i18n/locales/es.ts';
import ptMessages from '../../src/web/shared/i18n/locales/pt.ts';
import frMessages from '../../src/web/shared/i18n/locales/fr.ts';
import zhMessages from '../../src/web/shared/i18n/locales/zh.ts';
import jaMessages from '../../src/web/shared/i18n/locales/ja.ts';
import hostEs from '../../src/web/shared/i18n/host-messages/es.ts';
import hostPt from '../../src/web/shared/i18n/host-messages/pt.ts';
import hostFr from '../../src/web/shared/i18n/host-messages/fr.ts';
import hostJa from '../../src/web/shared/i18n/host-messages/ja.ts';
import hostZh from '../../src/web/shared/i18n/host-messages/zh.ts';

/** Component families documented by the site. Moved from docs/scripts when the docs left this repo. */
export const componentFamilies = {
  buttons: { en: 'Buttons and actions', es: 'Botones y acciones', components: ['button/BaseButton', 'button/BaseIconButton'], enPurpose: 'Expose an action with a clear accessible name. Use primary for the current task and danger for a reviewed destructive operation.', esPurpose: 'Expón una acción con nombre accesible claro. Usa primary para la tarea actual y danger para una operación destructiva revisada.' },
  menus: { en: 'Menus', es: 'Menús', components: ['menu/BaseMenu', 'menu/BaseMenuBar', 'menu/BaseContextMenu'], enPurpose: 'Group secondary commands in an anchored menu. Keep the trigger available and restore focus after closing.', esPurpose: 'Agrupa comandos secundarios en un menú anclado. Mantén disponible el disparador y restaura el foco al cerrar.' },
  fields: { en: 'TextField and SpinBox', es: 'TextField y SpinBox', components: ['text-field/BaseTextField', 'spin-box/BaseSpinBox', 'text-area/BaseTextArea', 'slider/BaseSlider', 'radio/BaseRadio', 'tags-input/BaseTagsInput', 'date-field/BaseDateField', 'color-field/BaseColorField', 'file-upload/BaseFileUpload'], enPurpose: 'Edit text and bounded numeric values. Put validation in the owning feature and connect labels and error descriptions.', esPurpose: 'Edita texto y valores numéricos acotados. Valida en la funcionalidad responsable y asocia etiquetas y descripciones de error.' },
  selects: { en: 'ComboBox and SearchSelect', es: 'ComboBox y SearchSelect', components: ['combo-box/BaseComboBox', 'search-select/BaseSearchSelect'], enPurpose: 'Choose a stable value from labelled options. SearchSelect searches labels and values; an unknown selected value is displayed as-is.', esPurpose: 'Elige un valor estable entre opciones etiquetadas. SearchSelect busca etiquetas y valores; un valor seleccionado desconocido se muestra tal cual.' },
  switches: { en: 'Switches', es: 'Interruptores', components: ['switch/BaseSwitch'], enPurpose: 'Change a boolean setting with an accessible switch. Separate draft changes from persistence and report save errors nearby.', esPurpose: 'Cambia una preferencia booleana mediante un interruptor accesible. Separa el borrador de su persistencia y muestra los fallos al guardar.' },
  forms: { en: 'Forms', es: 'Formularios', components: ['form/BaseFormRow', 'form/BaseFormGrid', 'schema-form/BaseSchemaForm', 'settings-row/SettingsRow'], enPurpose: 'Associate labels, hints and errors with their actual control. Form rows support both automatic association and explicit scoped attributes.', esPurpose: 'Asocia etiquetas, ayudas y errores al control real. Las filas admiten asociación automática y atributos explícitos del slot.' },
  tabs: { en: 'Tabs and toolbars', es: 'Pestañas y barras', components: ['tabs/BaseTabs', 'toolbar/BaseToolbar'], enPurpose: 'Switch between related views without losing drafts. Give tab groups accessible labels and keep toolbar commands keyboard reachable.', esPurpose: 'Cambia entre vistas relacionadas sin perder borradores. Etiqueta los grupos de pestañas y conserva acceso por teclado a sus comandos.' },
  collections: { en: 'Lists and tables', es: 'Listas y tablas', components: ['list/BaseList', 'table/BaseTable'], enPurpose: 'Select stable keys and activate records with keyboard or pointer. Sorting changes the model; the owner supplies ordered rows.', esPurpose: 'Selecciona claves estables y activa registros con teclado o puntero. Ordenar cambia el modelo; el responsable entrega las filas ordenadas.' },
  filters: { en: 'Filters and selection', es: 'Filtros y selección', components: ['collection-toolbar/CollectionToolbar', 'checkbox/BaseCheckbox'], enPurpose: 'Combine search, filters, counts and actions in a wrapping collection toolbar. Filtering belongs to the collection owner.', esPurpose: 'Combina búsqueda, filtros, conteos y acciones en una barra adaptable. El filtrado pertenece al responsable de la colección.' },
  feedback: { en: 'Alerts, empty states and status', es: 'Alertas, vacíos y estados', components: ['alert/BaseAlert', 'empty-state/BaseEmptyState', 'status/BaseStatus', 'notification/BaseNotification'], enPurpose: 'Show failures and progress in the surface where work happens. Provide a recovery action; never present a failed fetch as an empty success.', esPurpose: 'Muestra fallos y progreso en la superficie de trabajo. Ofrece recuperación y evita presentar una consulta fallida como un vacío exitoso.' },
  panels: { en: 'Panels and dialogs', es: 'Paneles y diálogos', components: ['panel/BasePanel', 'dialog/BaseDialog'], enPurpose: 'Use a panel for related content and a dialog for an explicit task. Dialogs own focus containment and native Escape behavior.', esPurpose: 'Usa un panel para contenido relacionado y un diálogo para una tarea explícita. Dialogs contienen el foco y manejan Escape nativamente.' },
  floating: { en: 'FloatingPanel', es: 'FloatingPanel', components: ['floating-panel/BaseFloatingPanel'], enPurpose: 'Keep diagnostics available while the workspace changes. Moving, minimizing and restoring the panel must work with keyboard and pointer.', esPurpose: 'Mantén diagnósticos disponibles al cambiar de vista. Mover, minimizar y restaurar el panel debe funcionar con teclado y puntero.' },
  layouts: { en: 'Splitter and MasterDetail', es: 'Splitter y MasterDetail', components: ['splitter/BaseSplitter', 'layout/MasterDetailLayout', 'editor/EditorWorkspace'], enPurpose: 'Keep a collection and its detail mounted while resizing. Narrow layouts use explicit back navigation and restore focus to the originating item.', esPurpose: 'Mantén montadas colección y detalle al redimensionar. En pantallas estrechas usa navegación de retorno y restaura el foco al elemento de origen.' },
  json: { en: 'JSON view and diff', es: 'Vista y diff JSON', components: ['json/BaseJsonView', 'json/BaseJsonDiff'], enPurpose: 'Inspect bounded JSON as code or a tree and compare changes. Values are escaped; large documents are truncated with a visible notice.', esPurpose: 'Inspecciona JSON acotado como código o árbol y compara cambios. Los valores se escapan y los documentos grandes se truncan con aviso visible.' },
  'import-review': { en: 'Import and review', es: 'Importación y revisión', components: ['import-dialog/BaseImportDialog'], enPurpose: 'Read a bounded file or pasted document, stage parsed records and ask for explicit import. The shell never executes imported content.', esPurpose: 'Lee un archivo o texto acotado, prepara registros y solicita importación explícita. La estructura no ejecuta el contenido importado.' },
  'cloud-patterns': { en: 'Cloud review patterns', es: 'Patrones de revisión Cloud', components: ['json/BaseJsonDiff', '@features/sync-changes/ui/SyncPanel'], enPurpose: 'Review local and remote values before an explicit operation. Real Cloud adapters own account context, revision checks and stale-reply rejection.', esPurpose: 'Revisa valores locales y remotos antes de una operación explícita. Los adaptadores reales controlan cuenta, revisión y rechazo de respuestas obsoletas.' },
} as const;

export interface ComponentApi {
  path: string;
  props: string[][];
  events: string[][];
  models: string[][];
  slots: string[];
}

/** Parse one SFC's public API (props/events/models/slots) — the logic the docs generator used in-repo. */
export async function parseComponentApi(root: string, name: string): Promise<ComponentApi> {
  const path = name.startsWith('@') ? `src/web/${name.slice(1)}.vue` : `src/web/shared/ui/${name}.vue`;
  const source = await readFile(resolve(root, path), 'utf8');
  const { descriptor } = parse(source);
  const scriptText = descriptor.scriptSetup?.content ?? descriptor.script?.content ?? '';
  await using compiler = new API();
  const parsed = await compiler.createSourceFile(path + '.ts', scriptText);
  const script = parsed.sourceFile;
  const props: string[][] = [];
  const events: string[][] = [];
  const models: string[][] = [];
  const defaults = new Map<string, string>();
  function visit(node: ts.Node): void {
    if (ts.isCallExpression(node)) {
      const macro = node.expression.getText(script);
      if (macro === 'withDefaults' && node.arguments[1] && ts.isObjectLiteralExpression(node.arguments[1])) {
        for (const item of node.arguments[1].properties) {
          if (ts.isPropertyAssignment(item)) defaults.set(item.name.getText(script), item.initializer.getText(script));
        }
      }
      if (macro === 'defineProps' || macro === 'defineEmits') {
        const type = node.typeArguments?.[0];
        if (type && ts.isTypeLiteralNode(type)) {
          const entries = macro === 'defineProps' ? props : events;
          for (const member of type.members) {
            if (!ts.isPropertySignatureDeclaration(member)) continue;
            entries.push([
              member.name.getText(script),
              member.type?.getText(script) ?? 'unknown',
              member.postfixToken?.kind === ts.SyntaxKind.QuestionToken ? 'optional' : 'required',
            ]);
          }
        }
      }
      if (macro === 'defineModel') {
        models.push([
          node.arguments[0] && ts.isStringLiteral(node.arguments[0]) ? node.arguments[0].text : 'modelValue',
          node.typeArguments?.[0]?.getText(script) ?? 'unknown',
          node.arguments.at(-1)?.getText(script) ?? '',
        ]);
      }
    }
    node.forEachChild(visit);
  }
  visit(script);
  for (const prop of props) {
    prop.push(defaults.get(prop[0]!) ?? (prop[2] === 'required' ? '—' : prop[1] === 'boolean' ? 'false' : 'undefined'));
  }
  const slots = [...new Set([...(descriptor.template?.content ?? '').matchAll(/<slot\b([^>]*)/g)].map((match) => {
    const attributes = match[1]!;
    const name = /\bname="([^"]+)"/.exec(attributes)?.[1] ?? (/\b:name=/.test(attributes) ? 'dynamic' : 'default');
    const bindings = [...attributes.matchAll(/(?:v-bind:|:)([\w-]+)="([^"]*)"/g)]
      .filter((binding) => binding[1] !== 'name')
      .map((binding) => `${binding[1]}: ${binding[2]}`);
    return bindings.length ? `${name} { ${bindings.join(', ')} }` : name;
  }))];
  return { path, props, events, models, slots };
}

/**
 * The versioned data contract consumed by the remakelive-studio-site repo.
 * Everything the docs theme/checks need from the app source, as data:
 * demo routes and scenarios, tour catalog, showcase script and the
 * public API of every documented component family.
 */
export async function buildSiteApi(root: string) {
  const catalogs = { en: enMessages, es: esMessages, pt: ptMessages, fr: frMessages, zh: zhMessages, ja: jaMessages };
  const scenes = Object.fromEntries(supportedLocales.map(locale => {
    function translate(key: string) {
      let current: unknown = catalogs[locale];
      for (const part of key.split('.')) {
        current = current && typeof current === 'object' ? Reflect.get(current, part) : undefined;
      }
      if (typeof current !== 'string' || !current.trim()) throw new Error(`Missing guide label ${locale}.${key}`);
      return current;
    }
    return [locale, Object.fromEntries(Object.entries(tourRegistry).map(([id, entry]) => [
      id, Object.fromEntries(entry.steps.map(step => {
        const rows = tutorialScene(id, step, locale, translate);
        if (rows.filter(row => row.active).length !== 1) throw new Error(`Missing guide example ${id}.${step.id}`);
        return [step.id, rows];
      })),
    ]))];
  }));
  const families: Record<string, unknown> = {};
  for (const [family, definition] of Object.entries(componentFamilies)) {
    const components: ComponentApi[] = [];
    for (const name of definition.components) components.push(await parseComponentApi(root, name));
    families[family] = {
      en: definition.en,
      es: definition.es,
      enPurpose: definition.enPurpose,
      esPurpose: definition.esPurpose,
      components,
    };
  }
  return {
    version: 1,
    generatedFrom: 'remakelive-studio',
    demo: {
      routes: [...demoRoutes],
      scenarios: Object.fromEntries(Object.entries(scenarios).map(([id, scenario]) => [id, { route: scenario.route }])),
      embeddedPanels: { ...embeddedPanels },
      locales: [...supportedLocales],
      defaultLocale: DEFAULT_DEMO_LOCALE,
      params: { ...demoParam },
      flagOn: FLAG_ON,
      frameOnlyParams: [...frameOnlyParams],
      limits: { ...demoLimits },
      messageTypes: { ...frameMessageType },
      connectionCases: [...connectionCases],
      frameTestIds: { ...frameTestId },
    },
    tours: {
      scenarios: { ...demoTourScenarios },
      tutorialIds: [...demoTutorialIds],
      routes: Object.fromEntries(demoTutorialIds.map((id) => [id, tourRegistry[id].route])),
      modules: tourModules.map((module) => ({
        id: module.id,
        scope: module.scope,
        category: tourCategory(module),
        ...('hosted' in module ? { hosted: module.hosted } : {}),
        ...('lifecycle' in module && module.lifecycle ? { lifecycle: module.lifecycle } : {}),
        ...('demo' in module && module.demo === false ? { demo: false } : {}),
      })),
      registry: Object.fromEntries(Object.entries(tourRegistry).map(([id, entry]) => [id, {
        route: entry.route,
        steps: entry.steps.map((step) => ({
          id: step.id,
          target: step.target,
          requiredCapabilities: [...step.requiredCapabilities],
          ...('demo' in step && step.demo === false ? { demo: false } : {}),
        })),
      }])),
      catalogs: tourCatalogs,
      scenes,
    },
    messages: {
      catalogs,
      host: { es: hostEs, pt: hostPt, fr: hostFr, ja: hostJa, zh: hostZh },
    },
    showcaseSteps: showcaseSteps.map((step) => ({ ...step, ops: step.ops.map((op) => ({ ...op })) })),
    components: { families },
  };
}

export type SiteApi = Awaited<ReturnType<typeof buildSiteApi>>;
