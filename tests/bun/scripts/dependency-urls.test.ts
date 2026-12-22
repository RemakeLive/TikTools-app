import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { auditRoot } from '../../../scripts/ci/audit-upstream-urls.ts';

test('resolved dependencies use canonical sources even when a patch names an old source', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'dependency-urls-'));
  try {
    execFileSync('git', ['init', '-q'], { cwd });
    const previous = 'https://github.com/nglmercer/example.git';
    const current = 'https://github.com/RemakeLive/example.git';
    writeFileSync(join(cwd, 'Cargo.toml'), '[patch."' + previous + '"]');
    writeFileSync(join(cwd, 'Cargo.lock'), 'source = "git+' + current + '"');
    expect(auditRoot(cwd).violations).toEqual([]);

    writeFileSync(join(cwd, 'Cargo.lock'), 'source = "git+' + previous + '"');
    writeFileSync(join(cwd, 'bun.lock'), previous.replace('nglmercer', 'memelser'));
    expect(auditRoot(cwd).violations.sort()).toEqual([
      'Cargo.lock:1: github.com/nglmercer/example.git',
      'bun.lock:1: github.com/memelser/example.git',
    ]);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
