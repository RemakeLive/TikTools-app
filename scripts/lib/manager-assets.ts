import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';

const fixtureFiles = {
  'index.html': 'text/html; charset=utf-8',
  'manager.js': 'text/javascript; charset=utf-8',
  'manager.css': 'text/css; charset=utf-8',
};

const fixturePolicy = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";

export function managerLoopbackOrigin(): string | undefined {
  const raw = process.env.TIKTOOLS_MANAGER_LOOPBACK_PORT;
  if (raw === undefined) return undefined;
  const port = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error('TIKTOOLS_MANAGER_LOOPBACK_PORT must be a valid loopback port.');
  }
  return `http://127.0.0.1:${port}`;
}

/** The real package preview and the boundary fixture are both local development entry points. */
export function managerAssets(repository: string, packageForDesktop = false): Plugin {
  let fixture = false;
  const root = resolve(repository, 'tests/fixtures/manager-frame');
  const distribution = resolve(repository, 'node_modules/@remakelive/manager/dist');
  return {
    name: 'tiktools-manager-assets',
    generateBundle() {
      if (!packageForDesktop) return;
      const assets = readdirSync(resolve(distribution, 'assets'), { withFileTypes: true });
      const names = ['index.html', ...assets.map(asset => {
        if (!asset.isFile() || !/^[A-Za-z0-9_-]+\.(?:js|css)$/.test(asset.name)) {
          throw new Error(`Unexpected Manager package asset: ${asset.name}`);
        }
        return `assets/${asset.name}`;
      })];
      for (const name of names) {
        this.emitFile({ type: 'asset', fileName: `manager/${name}`, source: readFileSync(resolve(distribution, name)) });
      }
    },
    config(_config, env) {
      fixture = env.command === 'serve' && env.mode === 'manager-test';
      const origin = env.command === 'serve' ? managerLoopbackOrigin() : undefined;
      const source = fixture ? 'manager/index.html' : origin ? `${origin}/index.html` : '';
      return { define: {
        'import.meta.env.VITE_TIKTOOLS_MANAGER_FRAME': JSON.stringify(source),
        'import.meta.env.VITE_TIKTOOLS_MANAGER_NATIVE': JSON.stringify(packageForDesktop && env.command === 'build' ? '1' : ''),
      } };
    },
    configureServer(server) {
      if (!fixture) return;
      const base = server.config.base;
      server.middlewares.use((request, response, next) => {
        const path = request.url?.split('?')[0];
        const file = Object.entries(fixtureFiles).find(([name]) => path === `${base}manager/${name}`);
        if (!file) { next(); return; }
        const [name, mime] = file;
        response.setHeader('Content-Type', mime);
        response.setHeader('Content-Security-Policy', fixturePolicy);
        response.end(readFileSync(resolve(root, name)));
      });
    },
  };
}
