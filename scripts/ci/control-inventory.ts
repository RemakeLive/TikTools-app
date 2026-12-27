/** Count template sites, not runtime instances or every component in a wrapper chain. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const web = resolve(import.meta.dir, '../../src/web');
const controls = new Set([
  'BaseButton', 'BaseBackButton', 'BaseIconButton', 'BaseSwitch', 'BaseCheckbox', 'BaseRadio',
  'BaseMenu', 'BaseMenuBar', 'BaseContextMenu', 'BaseTabs', 'BaseSegmented', 'BaseStatusAction',
  'BaseComboBox', 'BaseSearchSelect', 'BaseCompactSelect', 'BaseIconSelect', 'BaseSpinBox',
  'BaseTextField', 'BasePasswordField', 'BaseFileUpload', 'BaseJsonEditor', 'BaseDateText',
  'BaseDisclosure', 'BaseSchemaForm', 'BaseTable', 'BaseList',
  'AdaptiveDataTable', 'CatalogRow', 'DataFilterBar', 'DateRangePresets', 'EditorActions',
  'EntityList', 'ConditionBuilder', 'SchemaRenderer', 'SchemaSettingsEditor', 'TutorialCard',
  'TutorialSteps', 'WorkspaceNavigation', 'ChangeReview', 'ProfileHeader', 'EventCard',
]);

const exceptions = new Map([
  ['features/cloud-account/ui/CloudBackupSection.vue#input:1', 'Resettable native file selection'],
  ['features/manage-rule-profiles/ui/ProfileToolbar.vue#button:1', 'Composite popover focus anchor'],
  ['shared/diagnostics/DiagnosticsLog.vue#textarea:1', 'Selectable diagnostic text'],
  ['features/app-updater/ui/AppUpdater.vue#a:1', 'External update link'],
  ['web-app/WebApp.vue#a:1', 'Link from the real web app to the fictional demo'],
  ['web-app/DesktopDownloadLink.vue#a:1', 'External download for desktop access before sign-in and locked native plugins'],
  ['widgets/plugin-remote-details/ui/RemotePluginDetails.vue#a:1', 'External plugin homepage'],
  ['widgets/plugin-remote-details/ui/RemotePluginDetails.vue#a:2', 'External plugin repository'],
  // The development-only integrated fixture intentionally exercises native DOM controls.
  ['widgets/plugin-page/ui/local-lab/IntegratedWebApiLab.vue#input:1', 'Development-only native text input fixture'],
  ['widgets/plugin-page/ui/local-lab/IntegratedWebApiLab.vue#input:2', 'Development-only native range input fixture'],
  ['widgets/plugin-page/ui/local-lab/IntegratedWebApiLab.vue#button:1', 'Development-only native form submission fixture'],
  ['widgets/plugin-page/ui/local-lab/IntegratedWebApiLab.vue#button:2', 'Development-only native browser API trigger fixture'],
]);

export function controlInventory() {
  const adapters = new Set<string>();
  const sites: { key: string; kind: 'shared' | 'exception' | 'unreviewed'; reason: string }[] = [];
  const files = Array.from(new Bun.Glob('**/*.vue').scanSync({ cwd: web })).map(file => file.replaceAll('\\', '/')).sort();
  for (const file of files) {
    if (!file.startsWith('shared/ui/')) continue;
    if (readFileSync(resolve(web, file), 'utf8').includes("from '@remakelive/ui")) {
      adapters.add(file.split('/').pop()?.replace(/\.vue$/, '') ?? '');
    }
  }
  for (const file of files) {
    if (/^(demo|shared\/ui|pages\/ui-kit)\//.test(file)) continue;
    const source = readFileSync(resolve(web, file), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
    const imports = new Set<string>();
    for (const [, names] of source.matchAll(/import\s*\{([^{}]+)\}\s*from '@remakelive\/ui(?:\/advanced)?'/g)) {
      for (const name of names?.split(',') ?? []) imports.add(name.trim().split(/\s+as\s+/).at(-1) ?? '');
    }
    const counts = new Map<string, number>();
    for (const [, tag] of source.matchAll(/<([A-Za-z][\w-]*)(?=[\s/>])/g)) {
      if (!tag || (!controls.has(tag) && !/^(button|input|textarea|select|a)$/.test(tag))) continue;
      const occurrence = (counts.get(tag) ?? 0) + 1;
      counts.set(tag, occurrence);
      const key = file + '#' + tag + ':' + occurrence;
      const reason = exceptions.get(key);
      // Count a domain wrapper at its implementation, not again at each call.
      if (controls.has(tag) && !tag.startsWith('Base') && !imports.has(tag)) continue;
      const shared = tag.startsWith('Base') ? adapters.has(tag) : imports.has(tag);
      sites.push({ key, kind: reason ? 'exception' : shared ? 'shared' : 'unreviewed', reason: reason ?? '' });
    }
  }
  return sites;
}

if (import.meta.main) {
  const sites = controlInventory();
  const shared = sites.filter(site => site.kind === 'shared').length;
  const eligible = sites.filter(site => site.kind !== 'exception').length;
  console.log(JSON.stringify({ shared, eligible, exceptions: sites.length - eligible, sites }, null, 2));
}
