import { renderToString } from 'vue/server-renderer';
import { blockApp, type Block } from './blocks.ts';
export function render(block: Block, path: string, locale: string, index: number) {
  return renderToString(blockApp(block, path, locale, index));
}
