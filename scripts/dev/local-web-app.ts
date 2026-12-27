import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { localFrame } from '../../tests/web-browser/live-frame.ts';
import setup from '../e2e/web-app-backend.ts';
import { startWebAppSite } from '../e2e/web-app-site.ts';
import { createProcessRunner } from '../lib/process-runner.ts';
import { siteConfig } from '../lib/site-config.ts';
import { localChannel, startLocalLive } from './local-live.ts';

const origin = 'http://127.0.0.1:4175';
const backend = 'http://127.0.0.1:4180';
const live = startLocalLive([origin], localChannel, localFrame);
const env: Record<string, string | undefined> = {
  ...process.env,
  VITE_TIKTOOLS_WEB_BACKEND: backend,
  VITE_TIKTOOLS_WEB_OVERLAY: backend,
  VITE_TIKTOOLS_WEB_LIVE: live.url.origin,
};
delete env.TIKTOOLS_DEMO_RELAY_ORIGIN;
const runner = createProcessRunner({ cwd: process.cwd(), env });
const stopped = Promise.withResolvers<void>();
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    runner.cancel(signal);
    stopped.resolve();
  });
}

const directory = await mkdtemp(join(tmpdir(), 'tiktools-local-web-'));
let close: Awaited<ReturnType<typeof setup>> | undefined;
let site: Awaited<ReturnType<typeof startWebAppSite>> | undefined;
try {
  for (const [folder, output] of [['demo', 'demo'], ['web-app', 'app']] as const) {
    await runner.run([process.execPath, 'x', '--no-install', 'vite', 'build',
      '--config', 'src/web/' + folder + '/vite.config.ts', '--outDir', join(directory, output)]);
  }
  close = await setup();
  site = await startWebAppSite(directory);
  const root = origin + siteConfig().base;
  console.log('Temporary TikTools web workspace', root + 'app/?locale=es');
  console.log('Demo', root + 'demo/?locale=es&scenario=connection');
  console.log('Synthetic channel ' + localChannel + ' only. See scripts/README.md for the test account. Ctrl+C to stop.');
  await stopped.promise;
} finally {
  await site?.stop(true);
  await live.stop(true);
  await close?.();
  await rm(directory, { recursive: true, force: true });
}
