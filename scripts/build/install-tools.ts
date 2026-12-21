import { standaloneTool, tools, widgetCompiler } from '../lib/standalone-tools.ts';

if (process.argv.includes('--toolchain-path')) {
  console.log(await widgetCompiler());
} else if (process.argv.includes('--devkit-path')) {
  console.log(await standaloneTool('tiktools-plugin', true));
} else {
  for (const name of tools) console.log(await standaloneTool(name, true));
}
