import { preview } from 'vite';
import { outDir } from './build.ts';
import { siteConfig } from '../../scripts/lib/site-config.ts';
const server = await preview({ configFile: false, base: siteConfig().base, appType: 'mpa', build: { outDir } });
server.printUrls();
