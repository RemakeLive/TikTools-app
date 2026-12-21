import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { APP_RECIPE_MODULES } from '../../../scripts/lib/utility-css-bundles.ts';
import { supportedLocales } from '../../../src/web/shared/i18n/supported-locales.ts';

const root = resolve(import.meta.dir, '../../..');
const ui = 'node_modules/@remakelive/ui';
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');
// Preserve descendant combinators and whitespace inside strings.
const css = (path: string) => read(path).replace(/\/\*[\s\S]*?\*\//g, '').trim().replaceAll('\r\n', '\n');

function host(name: string) {
  const matches = APP_RECIPE_MODULES.filter(path => basename(path) === name || basename(path) === 'Base' + name);
  if (matches.length !== 1 || !matches[0]) throw new Error(`Expected one registered recipe for ${name}: ${matches.join(', ')}`);
  return css(matches[0]);
}

describe('Remake UI compatibility with the WindRust host', () => {
  test('dark, light, touch and reduced motion tokens are scoped to the app root', () => {
    const tokens = css(`${ui}/packages/tokens/tokens.css`);
    expect(tokens).toContain('.rm-theme');
    expect(css('src/web/app/styles/tokens.css')).toBe(tokens.replaceAll('.rm-theme', ':root'));
  });

  for (const [group, count] of [['primitives', 18], ['advanced', 47]] as const) {
    const imports = [...css(`${ui}/src/${group}.css`).matchAll(/@import ['"]\.\/(.+?\.css)['"];/g)];
    test(`${group} recipe manifest covers the reviewed controls`, () => expect(imports).toHaveLength(count));
    for (const [, file] of imports) {
      if (!file) throw new Error('Missing Remake UI recipe path');
      test(file, () => {
        const name = file === 'advanced/icon.css' ? 'BaseIcon.css' : basename(file);
        expect(host(name)).toBe(css(`${ui}/src/${file}`));
      });
    }
  }

  for (const file of ['json-editor.css', 'charts/charts.css', 'primitives/avatar.css']) {
    test(file, () => {
      expect(host(basename(file))).toBe(css(`${ui}/src/${file}`));
      expect(host(basename(file))).toMatch(/\S/);
    });
  }

  const bundle = css(`${ui}/src/recipes.css`) + '\n' + css(`${ui}/src/fields.css`);
  for (const name of ['Button', 'Alert', 'Checkbox', 'ComboBox', 'EmptyState', 'Radio', 'Slider', 'Switch', 'TextArea', 'TextField']) {
    test(name, () => {
      let recipe = host(`Base${name}.css`);
      // TikTools uses its accent foreground and shares the popup surface across
      // controls. Keep the dropdown stacking rule in the component itself.
      if (name === 'Button') recipe = recipe.replace('background: var(--color-danger);\n  color: var(--color-text-on-accent);',
        'background: var(--color-danger);\n  color: var(--color-text-on-danger, #fff);');
      if (name === 'ComboBox') {
        const surface = host('popup.css').replace('.popup-list {', '').trimEnd();
        recipe = recipe.replace('max-height: 320px;\n}', 'max-height: 320px;' + surface);
      }
      expect(bundle).toContain(recipe);
    });
  }
});

describe('Remake UI inspector translations', () => {
  const dir = `${ui}/packages/devtools`;
  const keys = new Set<string>();
  for (const file of new Bun.Glob('**/*.vue').scanSync({ cwd: resolve(root, dir) })) {
    for (const [, key] of read(`${dir}/${file}`).matchAll(/designDevtools\.(\w+)['"]/g)) {
      if (key) keys.add(key);
    }
  }

  for (const locale of supportedLocales) {
    test(`provides inspector labels in ${locale} without falling back to English`, async () => {
      const { default: messages } = await import(`../../../src/web/shared/i18n/locales/design-devtools.${locale}.ts`);
      expect(keys.has('inspector')).toBe(true);
      for (const key of keys) expect(messages[key], key).toMatch(/\S/);
    });
  }
});

function checkTranslations(source: object, messages: object, prefix = '') {
  for (const [key, english] of Object.entries(source)) {
    const path = prefix + key;
    const value: unknown = Reflect.get(messages, key);
    if (typeof english === 'string') {
      if (typeof value !== 'string' || !value.trim()) throw new Error(`Missing label for ${path}`);
      const placeholders = (label: string) => label.match(/\{\w+\}/g)?.sort() ?? [];
      expect(placeholders(value), path).toEqual(placeholders(english));
    } else {
      if (!value || typeof value !== 'object') throw new Error(`Missing message group for ${path}`);
      checkTranslations(english, value, path + '.');
    }
  }
}

describe('Remake UI component translations', () => {
  for (const locale of supportedLocales) {
    test(`provides every component label and placeholder in ${locale}`, async () => {
      const { englishMessages } = await import('@remakelive/ui/advanced');
      const { default: messages } = await import(`../../../src/web/shared/i18n/locales/${locale}.ts`);
      checkTranslations(englishMessages, messages);
    });
  }
});
