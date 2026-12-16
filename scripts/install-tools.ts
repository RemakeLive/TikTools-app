import { standaloneTool, tools } from './lib/standalone-tools.ts';

for (const name of tools) console.log(await standaloneTool(name, true));
