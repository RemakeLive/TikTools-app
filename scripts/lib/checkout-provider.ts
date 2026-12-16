// Shared by Bun and Termux Node. Keep the checkout independent of Bun APIs.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

export function checkoutProvider(root: string, destination: string): void {
  const wrapper = join(root, 'providers/tiktok/Cargo.toml');
  const metadata: { packages: Array<{ dependencies: Array<{ name: string; source: string | null }> }> } = JSON.parse(
    execFileSync('cargo', ['metadata', '--format-version', '1', '--locked', '--no-deps', '--manifest-path', wrapper], { encoding: 'utf8' }),
  );
  const pin = metadata.packages[0]?.dependencies.find(dep => dep.name === 'tiktools-tiktok')?.source;
  const url = 'https://github.com/RemakeLive/tiktools-provider-tiktok';
  const prefix = `git+${url}?rev=`;
  const rev = pin?.startsWith(prefix) ? pin.slice(prefix.length) : '';
  if (!/^[a-f0-9]{40}$/.test(rev)) throw new Error('expected a pinned TikTok provider commit');

  // Keep the app's LF checkout for byte-for-byte fixture parity on Windows.
  for (const args of [
    ['init', '-q'],
    ['fetch', '--depth=1', url, rev],
    ['-c', 'core.autocrlf=false', 'checkout', '-q', '--detach', rev],
  ]) {
    execFileSync('git', args, { cwd: destination, stdio: ['ignore', 'ignore', 'inherit'] });
  }
}
