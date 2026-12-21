import { $ } from 'bun';
import { cp, mkdir, rm, stat } from 'node:fs/promises';
import { resolvePluginsRepository } from './external-plugins.ts';
import { join } from 'node:path';

export const GATEWAY_WIDGET_KINDS = ['follow', 'gift', 'chat', 'share', 'subscribe', 'likes', 'ranking', 'cloud-overlay'] as const;
export type GatewayWidgetKind = (typeof GATEWAY_WIDGET_KINDS)[number];

/** Plugin id of the Event Gateway, which serves the TikTools OBS widgets. */
export const GATEWAY_PLUGIN_ID = 'tiktools.event-gateway';

/** Only explicit widget and gateway packaging commands require the external checkout. */
export async function stageGatewayWidgets(repositoryRoot: string, packageDirectory: string): Promise<string> {
  const plugins = await resolvePluginsRepository(repositoryRoot);
  if (!plugins || !(await isFile(join(plugins, 'scripts', 'build-widgets.ts')))) {
    throw new Error('Set TIKTOOLS_PLUGINS_REPO to an up-to-date plugins-example-tiktools checkout and run bun install there.');
  }
  // Only the explicit test build may request the synthetic event hook.
  const hook = packageDirectory === repositoryRoot ? process.env.VITE_TIKTOOLS_WIDGET_TEST_HOOK : undefined;
  await $`bun scripts/build-widgets.ts`.cwd(plugins).env({ ...process.env, VITE_TIKTOOLS_WIDGET_TEST_HOOK: hook ?? '0' });
  const source = join(plugins, 'dist', 'widgets');
  await assertWidgetBundle(source);
  const staged = join(packageDirectory, 'dist', 'widgets');
  await mkdir(staged, { recursive: true });
  // Replace only the generated chunks. Never clear sibling document stores.
  for (const kind of [...GATEWAY_WIDGET_KINDS, 'overlay']) {
    await rm(join(staged, kind, 'assets'), { recursive: true, force: true });
    await cp(join(source, kind), join(staged, kind), { recursive: true });
  }
  await assertWidgetBundle(staged);
  return staged;
}

/** Validate each entry and its local import map dependencies. */
export async function assertWidgetBundle(widgetsDir: string): Promise<void> {
  const missing: string[] = [];
  for (const kind of GATEWAY_WIDGET_KINDS) {
    for (const file of ['index.html', 'vue.js', 'animejs.js']) {
      if (!(await isFile(join(widgetsDir, kind, file)))) missing.push(`${kind}/${file}`);
    }
  }
  if (missing.length > 0) {
    throw new Error(
      `Event Gateway widget assets missing under ${widgetsDir}: ${missing.join(', ')}. ` +
        'Run `bun scripts/task.ts widgets` (plugin staging and packaging do this automatically).',
    );
  }
}

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}
