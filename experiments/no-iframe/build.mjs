import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('.', import.meta.url));
const require = createRequire(import.meta.url);
const { parse, compileScript } = require('vue/compiler-sfc');
const filename = 'SoundPanel.vue';
const { descriptor, errors } = parse(await readFile(join(src, filename), 'utf8'), { filename });
if (errors.length) throw new Error(errors.join('\n'));
const { content } = compileScript(descriptor, { id: 'sound-panel', inlineTemplate: true });
const out = process.argv[2];
if (!out) throw new Error('Usage: node build.mjs <output directory>');
await mkdir(out, { recursive: true });
for (const file of ['guest.mjs', 'host.mjs', 'index.html', 'server.mjs']) await cp(join(src, file), join(out, file));
await cp(require.resolve('vue/dist/vue.runtime.esm-browser.prod.js'), join(out, 'vue.mjs'));
await writeFile(join(out, 'panel.mjs'), content.replaceAll(/(['"])vue\1/g, "'./vue.mjs'"));
