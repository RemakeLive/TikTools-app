// Shared by Bun and Termux Node. Keep the checkout independent of Bun APIs.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

export function checkoutProvider(root: string, destination: string): void {
  checkoutPinned(join(root, 'providers/tiktok/Cargo.toml'), destination, 'tiktools-tiktok', 'tiktools-provider-tiktok');
}

export function checkoutPluginRuntime(root: string, destination: string): void {
  checkoutPinned(join(root, 'Cargo.toml'), destination, 'tiktools-plugin-loader', 'tiktools-plugin-runtime');
}

export function checkoutToolchain(root: string, destination: string): void {
  checkoutPinned(join(root, 'Cargo.toml'), destination, 'tiktools-toolchain-contract', 'tiktools-toolchain');
}

function checkoutPinned(wrapper: string, destination: string, name: string, repo: string): void {
  const metadata: { packages: Array<{ dependencies: Array<{ name: string; source: string | null }> }> } = JSON.parse(
    execFileSync('cargo', ['metadata', '--format-version', '1', '--locked', '--no-deps', '--manifest-path', wrapper], { encoding: 'utf8' }),
  );
  const pin = metadata.packages.flatMap(pkg => pkg.dependencies).find(dep => dep.name === name)?.source;
  const url = `https://github.com/RemakeLive/${repo}`;
  const prefix = `git+${url}?rev=`;
  const rev = pin?.startsWith(prefix) ? pin.slice(prefix.length) : '';
  if (!/^[a-f0-9]{40}$/.test(rev)) throw new Error(`expected a pinned ${repo} commit`);

  // Keep the app's LF checkout for byte-for-byte fixture parity on Windows.
  for (const args of [
    ['init', '-q'],
    ['fetch', '--depth=1', url, rev],
    ['-c', 'core.autocrlf=false', 'checkout', '-q', '--detach', rev],
  ]) {
    execFileSync('git', args, { cwd: destination, stdio: ['ignore', 'ignore', 'inherit'] });
  }
}
