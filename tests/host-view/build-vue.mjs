import { execFileSync } from 'node:child_process';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [tool, output, worker] = process.argv.slice(2);
if (!tool || !output) throw new Error('Pass the verified TikTools plugin compiler and a scratch directory.');
const dir = fileURLToPath(new URL('.', import.meta.url));
const src = join(dir, 'vue');
const out = resolve(output);
const stage = join(out, 'stage');
await mkdir(stage, { recursive: true });
await cp(src, stage, { recursive: true });
execFileSync(tool, ['dev', 'compile-artifacts', src, '--staged', stage], { stdio: 'inherit' });
const compiled = join(stage, '.devcache/sfc/ui/src/Panel.vue');
const panel = await readFile(compiled + '.js', 'utf8');
await writeFile(join(out, 'panel.mjs'), panel.replaceAll('../../../vue.js', './vue.js'));
await cp(join(dir, 'vue-guest.mjs'), join(out, 'vue-guest.mjs'));
await cp(join(dir, '../../crates/tiktools-core/vendor/vue.esm-browser.prod.js'), join(out, 'vue.js'));
await cp(compiled + '.css', join(out, 'style.css'));
execFileSync(process.execPath, ['build', join(out, 'vue-guest.mjs'), '--format=iife', '--minify',
  '--target=browser', '--outfile=' + join(out, 'bundle.js')], { stdio: 'inherit' });
const bundle = await readFile(join(out, 'bundle.js'), 'utf8');
const script = '(() => {\n' + bundle + '\nreturn globalThis.__tiktoolsCreatePanel();\n})()';
await writeFile(join(out, 'script.js'), script);
if (worker) {
  // The checked-in trusted fixture is evaluated once at build time to emit
  // the initial HTML. The browser test reads the resulting assets, not SFC source.
  const lines = execFileSync(worker, [], {
    input: JSON.stringify({ type: 'init', version: 1, source: script }) + '\n',
    encoding: 'utf8', timeout: 5000,
  }).trim().split('\n').map(line => JSON.parse(line));
  if (lines[1]?.type !== 'view' || typeof lines[1].value?.html !== 'string') {
    throw new Error('The Vue build did not produce initial HTML');
  }
  await writeFile(join(out, 'index.html'), lines[1].value.html);
}
