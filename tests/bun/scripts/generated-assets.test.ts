import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../..');
const generated = 'crates/tiktools-cli/src/web/generated';

function prepareFixture(cwd: string): void {
  for (const path of ['scripts', 'src/pairing', 'src/web/shared/i18n/supported-locales.ts', generated]) {
    cpSync(join(root, path), join(cwd, path), { recursive: true });
  }
  symlinkSync(join(root, 'node_modules'), join(cwd, 'node_modules'), 'junction');
}

test('pairing:check rejects stale source and extra chunks without rewriting the embedded page', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'pairing-check-'));
  try {
    prepareFixture(cwd);
    const check = () => spawnSync(process.execPath, ['scripts/task.ts', 'pairing:check'], { cwd, encoding: 'utf8' });
    const clean = check();
    expect(clean.status, clean.stderr).toBe(0);
    const chunk = join(cwd, generated, 'pair-extra.js');
    writeFileSync(chunk, 'export default 1;');
    const extra = check();
    expect(extra.status).toBe(1);
    expect(extra.stdout).toContain('pair-extra.js');
    rmSync(chunk);
    appendFileSync(join(cwd, 'src/pairing/pairing.html'), '<p>Changed source</p>');
    const stale = check();
    expect(stale.status).toBe(1);
    expect(stale.stdout).toContain('Changed source');
    expect(readFileSync(join(cwd, generated, 'pairing.html'), 'utf8')).not.toContain('Changed source');
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}, 30_000);

interface Job {
  needs?: string;
  steps: {
    name?: string;
    run?: string;
  }[];
}
type Workflow = { jobs: Record<string, Job> };
function workflow(name: string): Workflow {
  return Bun.YAML.parse(readFileSync(join(root, '.github/workflows', name + '.yml'), 'utf8')) as Workflow;
}

test('CI checks the embedded pairing page in frontend-checks', () => {
  expect(workflow('ci').jobs['frontend-checks']?.steps.some(step => step.run === 'bun scripts/task.ts pairing:check')).toBe(true);
});

test.skipIf(process.platform === 'win32')('both release gates propagate CSS check failure and allow pre-generator recovery', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'release-check-'));
  try {
    const gate = (name: string, source = 'a'.repeat(40)) => {
      const { version, build } = workflow(name).jobs;
      expect(build?.needs).toBe('version');
      const check = version?.steps.find(step => step.name === 'Verify generated frontend assets');
      if (!check?.run) throw new Error('Missing generated asset gate');
      return spawnSync('bash', ['-eo', 'pipefail', '-c', check.run], {
        cwd,
        encoding: 'utf8',
        env: { ...process.env, RELEASE_TAG: 'v4.7.0', RELEASE_SOURCE_SHA: source },
        timeout: 10_000,
      });
    };
    expect(gate('release-recover').status).toBe(0);
    prepareFixture(cwd);
    // Keep the test offline. Simulate a stale stylesheet only in check mode.
    writeFileSync(join(cwd, 'scripts/build/generate-utility-css.ts'),
      'if (process.argv.includes("--check")) throw new Error("CSS drift fixture");');
    // Even a legacy tag name must fail if it resolves to a different commit.
    for (const name of ['release', 'release-recover']) {
      const result = gate(name);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('CSS drift fixture');
    }
    const recovery = 'release-recover';
    const legacy = ['172f9ebcc8deb236acecf5ea4681eaf26f371ad3', 'a680327c8d1a86cae0568b58dad7fae82de3ffd9'];
    for (const sha of legacy) {
      const result = gate(recovery, sha);
      expect(result.status).toBe(0);
      expect(result.stdout).toContain('without verifying freshness');
    }
    appendFileSync(join(cwd, 'src/pairing/pairing.html'), '<p>Changed source</p>');
    for (const sha of legacy) expect(gate(recovery, sha).status).toBe(1);
    const rc = gate(recovery, '56cd5446f820fa105a315e306fd3525ee274514f');
    expect(rc.status).toBe(0);
    expect(rc.stdout).toContain('known stale pairing bundle');
    expect(rc.stdout).toContain('without verifying freshness');
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}, 30_000);
