import { expect, test } from 'bun:test';
import { createMarkdownRenderer } from '@remakelive/vizepress';
import { docLocales } from '../locales.ts';
import { renderCliDomainFragment, renderCliReference, type CliHelp } from './cli-reference.ts';
import { contentRoot } from './content.ts';

test('CLI tables display literal rollback alternatives in every locale', async () => {
  const help: CliHelp = await Bun.file(new URL('../contracts/cli-help.json', import.meta.url)).json();
  const md = await createMarkdownRenderer(contentRoot);
  for (const locale of docLocales) {
    for (const table of [renderCliReference(help, locale), renderCliDomainFragment(help, 'provider', locale)]) {
      const html = md.render(table);
      for (const verb of ['install', 'update']) {
        expect(html).toContain(`tiktools provider ${verb} &lt;directory&gt; &lt;key-id&gt; [--first-rollback &lt;sha256|none&gt;]</code>`);
      }
    }
  }
}, 30_000);
