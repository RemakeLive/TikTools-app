import { access, cp, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { allocateFreePort } from '../lib/dev-launch.ts';
import { compilePluginArtifacts } from '../lib/devkit.ts';
import { resolvePluginsRepository } from '../lib/external-plugins.ts';

// Materialize the host's virtual resources for the external Vue plugin.
// Preserve the external checkout and remove the entire fixture after Playwright exits.
const root = resolve(import.meta.dir, '../..');
const catalog = await resolvePluginsRepository(root);
if (!catalog) throw new Error('Set TIKTOOLS_PLUGINS_REPO to the examples checkout');
const source = join(catalog, 'plugins', 'sonicboom');
const fixture = await mkdtemp(join(tmpdir(), 'tiktools-frame-'));
try {
  const staged = join(fixture, 'plugins', 'sonicboom');
  const dist = join(staged, 'ui', 'dist');
  const resources = join(dist, '__tiktools');
  const vendor = join(root, 'crates', 'tiktools-core', 'vendor');
  await mkdir(staged, { recursive: true });
  for (const file of ['plugin.json', 'recipes.css', 'ui']) {
    await cp(join(source, file), join(staged, file), { recursive: true });
  }
  await compilePluginArtifacts(root, source, staged);
  await cp(join(source, 'ui'), dist, { recursive: true });
  await cp(join(staged, '.devcache'), resources, { recursive: true });
  await cp(join(vendor, 'plugin-ui'), join(resources, 'plugin-ui'), { recursive: true });
  await cp(join(vendor, 'vue.esm-browser.prod.js'), join(resources, 'vue.js'));
  await access(join(dist, 'index.html'));
  await access(join(resources, 'sfc/ui/src/App.vue.js'));
  const proc = Bun.spawn([process.execPath, 'x', '--no-install', 'playwright', 'test', '--config', 'playwright.catalog.config.ts'], {
    cwd: root,
    env: {
      ...process.env,
      TIKTOOLS_STAGED_UI: dist,
      TIKTOOLS_WEB_PORT: String(await allocateFreePort()),
      TIKTOOLS_E2E_BUILT_APP: '0',
      TIKTOOLS_E2E_OWN_SERVER: '1',
    },
    stdout: 'inherit',
    stderr: 'inherit',
  });
  process.exitCode = await proc.exited;
} finally {
  await rm(fixture, { recursive: true, force: true });
}
