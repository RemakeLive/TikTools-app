export interface DemoTaskRunner {
  run(...args: string[]): Promise<void>;
  script(file: string, ...args: string[]): Promise<void>;
  tool(name: string, ...args: string[]): Promise<void>;
  bun: string;
}

/** Demo tasks only; documentation and site assembly live in RemakeLive/remakelive-studio-site. */
export async function runDemoTask(args: string[], runner: DemoTaskRunner): Promise<void> {
  const [action, ...extra] = args;
  if (extra.length) throw new Error(`demo ${action ?? ''} takes no extra arguments.`);
  if (action === 'dev') await runner.tool('vite', '--config', 'src/web/demo/vite.config.ts');
  else if (action === 'build') await runner.tool('vite', 'build', '--config', 'src/web/demo/vite.config.ts');
  else throw new Error('Expected demo dev|build.');
}

/** Real web app tasks; the fictional demo stays on `demo dev|build`. */
export async function runWebAppTask(args: string[], runner: DemoTaskRunner): Promise<void> {
  const [action, ...extra] = args;
  if (extra.length) throw new Error(`web-app ${action ?? ''} takes no extra arguments.`);
  if (action === 'dev') await runner.tool('vite', '--config', 'src/web/web-app/vite.config.ts');
  else if (action === 'build') await runner.tool('vite', 'build', '--config', 'src/web/web-app/vite.config.ts');
  else if (action === 'local') await runner.script('dev/local-web-app.ts');
  else throw new Error('Expected web-app dev|build|local.');
}
