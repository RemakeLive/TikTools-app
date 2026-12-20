import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('all CI consumers invalidate browser assets when the pinned SDK changes', (t) => {
  const ci = readFileSync('.github/workflows/ci.yml', 'utf8');
  const job = name => ci.split(`\n  ${name}:\n`)[1]?.split(/\n  [\w-]+:\n/u)[0] ?? '';
  assert.ok(job('frontend-checks').includes('uses: ./.github/actions/web-assets'));
  for (const lane of ['rust-lint', 'rust', 'rust-variants']) {
    assert.ok(job(lane).includes('uses: ./.github/actions/rust-forge-ci'), lane);
  }
  const rust = readFileSync('.github/actions/rust-forge-ci/action.yml', 'utf8');
  assert.ok(rust.includes('uses: ./.github/actions/web-assets'));
  const action = readFileSync('.github/actions/web-assets/action.yml', 'utf8');
  const inputs = action.match(/key: dist-web-.*hashFiles\(([^)]+)\)/)?.[1];
  assert.ok(inputs);
  const patterns = Array.from(inputs.matchAll(/'([^']+)'/g), match => match[1]);
  const root = mkdtempSync(join(tmpdir(), 'web-assets-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const sdk = join(root, 'vendor', 'tiktools-plugin-sdk');
  mkdirSync(sdk, { recursive: true });
  const inputsUnderTest = [join(root, 'bun.lock'), join(sdk, 'tiktools-plugin-ui-test.tgz')];
  for (const file of inputsUnderTest) writeFileSync(file, 'original');
  const fingerprint = () => {
    const hash = createHash('sha256');
    for (const path of globSync(patterns, { cwd: root, withFileTypes: true })) {
      if (path.isFile()) hash.update(readFileSync(join(path.parentPath, path.name)));
    }
    return hash.digest('hex');
  };
  const initial = fingerprint();
  for (const file of inputsUnderTest) {
    writeFileSync(file, 'changed');
    assert.notEqual(fingerprint(), initial, file);
    writeFileSync(file, 'original');
    assert.equal(fingerprint(), initial, file);
  }
});
