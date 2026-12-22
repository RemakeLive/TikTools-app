import { expect, test } from 'bun:test';
import { copyFileSync, mkdtempSync, mkdirSync, appendFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const workflow = Bun.YAML.parse(readFileSync('.github/workflows/control-api-release.yml', 'utf8'));
const publisher = workflow.jobs.publish;
const step = (name) => publisher.steps.find((entry) => entry.name === name).run;

function shell(block, cwd = process.cwd(), env = {}) {
  return Bun.spawnSync(['bash', '-euo', 'pipefail', '-c', block], {
    cwd, env: { ...process.env, ...env, LC_ALL: 'C' }, stderr: 'pipe', stdout: 'pipe',
  });
}

test('schema release requires a version tag and its publisher only accepts the default branch', () => {
  const validate = step('Validate application tag');
  expect(shell(validate, process.cwd(), { APP_TAG: 'v4.7.0-rc.1' }).exitCode).toBe(0);
  expect(shell(validate, process.cwd(), { APP_TAG: 'remake' }).exitCode).not.toBe(0);
  expect(publisher.if).toContain("github.ref == format('refs/heads/{0}', github.event.repository.default_branch)");
});

test.each(['contracts', 'docs/contracts'])('schema staging accepts %s and rejects a modified schema', (layout) => {
  const directory = mkdtempSync(join(tmpdir(), 'tiktools-schema-release-'));
  try {
    const contracts = join(directory, layout);
    mkdirSync(contracts, { recursive: true });
    for (const name of ['control-api.json', 'provenance.json']) {
      copyFileSync(join('contracts', name), join(contracts, name));
    }
    expect(publisher.steps.find((entry) => entry.uses?.startsWith('actions/checkout')).with['sparse-checkout'].split(/\s+/u)).toContain(layout);
    const stage = step('Verify and stage the tagged schema snapshot');
    expect(shell(stage, directory).exitCode).toBe(0);
    const staged = join(directory, 'release-assets');
    expect(shell('sha256sum --check SHA256SUMS.txt', staged).exitCode).toBe(0);
    rmSync(staged, { recursive: true });
    appendFileSync(join(contracts, 'control-api.json'), ' ');
    const tampered = shell(stage, directory);
    expect(tampered.exitCode).not.toBe(0);
    expect(tampered.stderr.toString()).toContain('computed checksum did NOT match');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('an existing draft stops publication before a release command is issued', () => {
  const gh = `gh() {
    if [[ $1 != api ]]; then return 42; fi
    printf '%s\\n' 'https://example.invalid/existing-draft'
  }`;
  const publish = step('Publish verified GitHub release');
  const result = shell(`${gh}\n${publish}`, process.cwd(), { APP_TAG: 'v4.7.0', GITHUB_REPOSITORY: 'fixture/app' });
  expect(result.exitCode).toBe(1);
  expect(result.stderr.toString()).toContain('refusing to overwrite it');
  expect(result.stderr.toString()).toContain('https://example.invalid/existing-draft');
});

test('a complete legacy snapshot cannot replace a partial canonical snapshot', () => {
  const directory = mkdtempSync(join(tmpdir(), 'tiktools-schema-release-'));
  try {
    mkdirSync(join(directory, 'contracts'), { recursive: true });
    mkdirSync(join(directory, 'docs/contracts'), { recursive: true });
    for (const name of ['control-api.json', 'provenance.json']) {
      copyFileSync(join('contracts', name), join(directory, 'docs/contracts', name));
    }
    copyFileSync(join('contracts', 'control-api.json'), join(directory, 'contracts/control-api.json'));
    const stage = step('Verify and stage the tagged schema snapshot');
    expect(shell(stage, directory).exitCode).not.toBe(0);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
