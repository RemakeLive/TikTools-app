import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { frontendE2eOutput } from '../../scripts/lib/frontend-e2e-path.ts';

test.skip(process.env.TIKTOOLS_E2E_BUILT_APP !== '1', 'Checks the production app artifacts.');

test('omits inspector JavaScript and exclusive CSS from the packaged frontend', async () => {
  const assets = join(frontendE2eOutput, 'assets');
  const files = await readdir(assets);
  const scripts = files.filter(file => file.endsWith('.js'));
  const styles = files.filter(file => file.endsWith('.css'));
  expect(scripts.length).toBeGreaterThan(0);
  expect(styles.length).toBeGreaterThan(0);

  const js = (await Promise.all(scripts.map(file => readFile(join(assets, file), 'utf8')))).join('\n');
  const css = (await Promise.all(styles.map(file => readFile(join(assets, file), 'utf8')))).join('\n');
  expect(js).not.toContain('data-design-devtools');
  expect(css).not.toMatch(/z-index:\s*1001[01]\b/);
});
