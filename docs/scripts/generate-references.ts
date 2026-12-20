import { API } from 'typescript-vize/async';
import * as ts from 'typescript-vize/ast';
import { parse } from 'vue/compiler-sfc';
import { readFile, mkdir, writeFile, rename, rm } from 'node:fs/promises';
import { dirname, relative, resolve } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { walkFiles } from '../../scripts/lib/fs-artifacts.ts';
import { docLocales, docCopy } from '../locales.ts';
import { componentFamilies } from './component-families.ts';
import { renderControlReference, type ReferenceMethod } from './control-reference.ts';
import { renderCliDomainFragment, renderCliReference, type CliHelp } from './cli-reference.ts';
const root = resolve(import.meta.dirname, '../..');
const cell = (value: string) => '`' + value.replaceAll('|', '&#124;').replaceAll('\n', ' ').replaceAll('`', '') + '`';
const generatedDirectory = resolve(root, 'docs/.generated');

/** Render from committed contracts and component sources for both clean and existing checkouts. */
export async function generateReferences({
  check = false,
  outputDirectory = generatedDirectory,
}: { check?: boolean; outputDirectory?: string } = {}): Promise<void> {
  await using compiler = new API();
  const files = new Map<string, string>();
  const output = (path: string, value: string) => files.set(path, value);

  for (const [family, definition] of Object.entries(componentFamilies)) {
    const apis: Array<{ path: string; props: string[][]; events: string[][]; models: string[][]; slots: string[] }> = [];
    for (const name of definition.components) {
      const path = name.startsWith('@') ? `src/web/${name.slice(1)}.vue` : `src/web/shared/ui/${name}.vue`;
      const source = await readFile(resolve(root, path), 'utf8');
      const { descriptor } = parse(source);
      const scriptText = descriptor.scriptSetup?.content ?? descriptor.script?.content ?? '';
      await using parsed = await compiler.createSourceFile(path + '.ts', scriptText);
      const script = parsed.sourceFile;
      const props: string[][] = [], events: string[][] = [], models: string[][] = [];
      const defaults = new Map<string, string>();
      function visit(node: ts.Node): void {
        if (ts.isCallExpression(node)) {
          const macro = node.expression.getText(script);
          if (macro === 'withDefaults' && node.arguments[1] && ts.isObjectLiteralExpression(node.arguments[1])) for (const item of node.arguments[1].properties) if (ts.isPropertyAssignment(item)) defaults.set(item.name.getText(script), item.initializer.getText(script));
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
          if (macro === 'defineModel') models.push([node.arguments[0] && ts.isStringLiteral(node.arguments[0]) ? node.arguments[0].text : 'modelValue', node.typeArguments?.[0]?.getText(script) ?? 'unknown', node.arguments.at(-1)?.getText(script) ?? '']);
        }
        node.forEachChild(visit);
      }
      visit(script);
      for (const prop of props) prop.push(defaults.get(prop[0]!) ?? (prop[2] === 'required' ? '—' : prop[1] === 'boolean' ? 'false' : 'undefined'));
      const slots = [...new Set([...(descriptor.template?.content ?? '').matchAll(/<slot\b([^>]*)/g)].map((match) => {
        const attributes = match[1]!;
        const name = /\bname="([^"]+)"/.exec(attributes)?.[1] ?? (/\b:name=/.test(attributes) ? 'dynamic' : 'default');
        const bindings = [...attributes.matchAll(/(?:v-bind:|:)([\w-]+)="([^"]*)"/g)].filter((binding) => binding[1] !== 'name').map((binding) => `${binding[1]}: ${binding[2]}`);
        return bindings.length ? `${name} { ${bindings.join(', ')} }` : name;
      }))];
      apis.push({ path, props, events, models, slots });
    }
    for (const locale of docLocales) {
      const t = docCopy[locale].reference;
      let fragment = '';
      for (const api of apis) {
        fragment += `\n### ${api.path.split('/').at(-1)}\n\n[${t.source}](https://github.com/RemakeLive/TikTools-app/blob/remake/${api.path})\n\n`;
        fragment += `| ${t.property} | ${t.type} | ${t.presence} | ${t.default} |\n| --- | --- | --- | --- |\n`;
        fragment += api.props.length ? api.props.map((p) => `| ${cell(p[0]!)} | ${cell(p[1]!)} | ${p[2] === 'required' ? (t.required) : (t.optional)} | ${cell(p[3]!)} |`).join('\n') + '\n' : `| — | — | — | — |\n`;
        fragment += `\n${t.events}:\n\n`;
        fragment += api.events.length ? api.events.map((p) => `- ${cell(p[0]!)}: ${cell(p[1]!)}`).join('\n') + '\n' : (t.noEvents + '\n');
        fragment += `\n${t.models}:\n\n` + (api.models.length ? api.models.map((p) => `- ${cell(p[0]!)}: ${cell(p[1]!)}, ${cell(p[2]!)}`).join('\n') + '\n' : (t.noModels + '\n'));
        fragment += `\nSlots: ${api.slots.map(cell).join(', ') || '—'}.\n`;
      }
      output(`components/${family}.${locale}.md`, fragment);
    }
  }
  const schema = JSON.parse(await readFile(resolve(root, 'docs/contracts/control-api.json'), 'utf8')) as { methods: ReferenceMethod[] };
  for (const locale of docLocales) {
    output(`control-api.${locale}.md`, renderControlReference(schema.methods, locale));
  }
  const cliHelp = JSON.parse(await readFile(resolve(root, 'docs/contracts/cli-help.json'), 'utf8')) as CliHelp;
  for (const locale of docLocales) {
    output(`cli.${locale}.md`, renderCliReference(cliHelp, locale));
    for (const domain of cliHelp.commands) {
      output(`cli-domain-${domain.domain}.${locale}.md`, renderCliDomainFragment(cliHelp, domain.domain, locale));
    }
  }
  const eventSchema = JSON.parse(await readFile(resolve(root, 'src/automation/contracts/generated/automation-events.schema.json'), 'utf8'));
  output('schema-provenance.json', JSON.stringify({ controlMethods: schema.methods.length, controlSha256: createHash('sha256').update(await readFile(resolve(root, 'docs/contracts/control-api.json'))).digest('hex'), eventDefinitions: Object.keys(eventSchema.$defs).sort() }, null, 2) + '\n');

  // Finish rendering before changing the output directory. The individual
  // replacements are atomic so readers never observe a partially written file.
  for (const [path, value] of files) {
    const target = resolve(outputDirectory, path);
    const current = await readFile(target, 'utf8').catch(() => undefined);
    if (current === value) continue;
    if (check) throw new Error(`Stale generated reference: ${path}`);

    await mkdir(dirname(target), { recursive: true });
    const temporary = `${target}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporary, value);
      await rename(temporary, target);
    } finally {
      await rm(temporary, { force: true });
    }
  }

  // Removed component families or CLI domains cannot leave an obsolete
  // Markdown include behind. Temporary files belong to in-flight writers.
  for (const file of await walkFiles(outputDirectory)) {
    const path = relative(outputDirectory, file).replaceAll('\\', '/');
    if (files.has(path) || !file.endsWith('.md')) continue;
    if (check) throw new Error(`Obsolete generated reference: ${path}`);
    await rm(file, { force: true });
  }
  console.log(`Verified/generated ${Object.keys(componentFamilies).length} component families and ${schema.methods.length} RPC methods.`);
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== '--check') || args.length > 1) {
    throw new Error('usage: bun docs/scripts/generate-references.ts [--check]');
  }
  await generateReferences({ check: args.includes('--check') });
}
