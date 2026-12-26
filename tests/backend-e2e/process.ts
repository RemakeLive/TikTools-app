import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { repositoryPath } from '../shared/repository-path.ts';

export const manager = repositoryPath('node_modules/@remakelive/manager/server/serve.ts');
const startupDeadline = 10_000;
const shutdownDeadline = 3_000;

async function stop(child: ChildProcess) {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child, 'exit');
  const timer = setTimeout(() => child.kill('SIGKILL'), shutdownDeadline);
  try {
    child.kill();
    await exited;
  } finally {
    clearTimeout(timer);
  }
}

/** Child endpoints are ephemeral. Keep configuration out of argv and Playwright reports. */
export class Services {
  private children: ChildProcess[] = [];

  async start(command: string, args: string[], config?: object) {
    const child = spawn(command, args, { stdio: ['pipe', 'pipe', 'ignore'] });
    this.children.push(child);
    child.stdin.on('error', () => child.kill());
    const stdout = createInterface({ input: child.stdout });
    const timer = setTimeout(() => child.kill('SIGKILL'), startupDeadline);
    try {
      const ready = Promise.race([
        once(stdout, 'line').then(([line]) => String(line)),
        once(child, 'exit').then(() => { throw Error('Local service exited before startup'); }),
      ]);
      child.stdin.end(config ? JSON.stringify(config) : undefined);
      const line = await ready;
      if (!/^(?:http:\/\/)?127\.0\.0\.1:[1-9]\d{0,4}$/.test(line)) throw Error('Invalid loopback address');
      return new URL(line.startsWith('http:') ? line : 'http://' + line).origin;
    } finally {
      clearTimeout(timer);
      stdout.close();
    }
  }

  async close() {
    await Promise.all(this.children.splice(0).reverse().map(stop));
  }
}
