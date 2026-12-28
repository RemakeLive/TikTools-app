// Shared by Bun and Termux Node. Keep the checkout independent of Bun APIs.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

export function checkoutProvider(root: string, destination: string, timeoutMs?: number): void {
  checkoutPinned(join(root, 'providers/tiktok/Cargo.toml'), destination, 'tiktools-tiktok', 'tiktools-provider-tiktok', timeoutMs);
}

export function checkoutPluginRuntime(root: string, destination: string): void {
  checkoutPinned(join(root, 'Cargo.toml'), destination, 'tiktools-plugin-loader', 'tiktools-plugin-runtime');
}

export function checkoutToolchain(root: string, destination: string): void {
  checkoutPinned(join(root, 'Cargo.toml'), destination, 'tiktools-toolchain-contract', 'tiktools-toolchain');
}

function checkoutPinned(wrapper: string, destination: string, name: string, repo: string, timeoutMs = 120_000): void {
  // Use one deadline across all steps. A test timer cannot interrupt execFileSync.
  // The timeout targets the direct Cargo/Git child, not any helpers it starts.
  const deadline = performance.now() + timeoutMs;
  function run(command: string, args: string[], cwd?: string): string {
    const timeout = Math.ceil(deadline - performance.now());
    const step = args[0] === '-c' ? args[2] : args[0];
    const message = `${repo}: ${command} ${step} timed out (checkout budget ${timeoutMs} ms)`;
    if (timeout <= 0) throw new Error(message);
    try {
      return execFileSync(command, args, {
        cwd, timeout, killSignal: 'SIGKILL', encoding: 'utf8',
        stdio: ['ignore', command === 'cargo' ? 'pipe' : 'ignore', 'inherit'],
      });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ETIMEDOUT') throw new Error(message, { cause: error });
      throw error;
    }
  }

  const metadata: { packages: Array<{ dependencies: Array<{ name: string; source: string | null }> }> } = JSON.parse(
    run('cargo', ['metadata', '--format-version', '1', '--locked', '--no-deps', '--manifest-path', wrapper]),
  );
  const pin = metadata.packages.flatMap(pkg => pkg.dependencies).find(dep => dep.name === name)?.source;
  // Pinned Cargo sources retain their original identity across the repository move.
  const legacy = 'https://github.com/RemakeLive/' + repo;
  const url = legacy.replace('/tiktools-', '/remakelive-studio-');
  const prefix = [url, legacy].map(source => 'git+' + source + '?rev=').find(value => pin?.startsWith(value));
  const rev = prefix && pin ? pin.slice(prefix.length) : '';
  if (!/^[a-f0-9]{40}$/.test(rev)) throw new Error(`expected a pinned ${repo} commit`);

  // Keep the app's LF checkout for byte-for-byte fixture parity on Windows.
  for (const args of [
    ['init', '-q'],
    ['fetch', '--depth=1', url, rev],
    ['-c', 'core.autocrlf=false', 'checkout', '-q', '--detach', rev],
  ]) {
    run('git', args, destination);
  }
}
