import './controls.ts';
import 'highlight.js/styles/github.css';
import './frame.css';
import './theme/style.css';
import './theme/common.css';
import './theme/experience.css';
import './theme/landing.css';
import '@/app/styles/app.generated.css';
import { blockApp, type Block } from './blocks.ts';
const { blocks, path } = JSON.parse(document.querySelector('#page-data')!.textContent!) as {
  blocks: Block[];
  path: string;
};
blocks.forEach((block, i) => blockApp(block, path, document.documentElement.lang, i).mount('#block-' + i));
