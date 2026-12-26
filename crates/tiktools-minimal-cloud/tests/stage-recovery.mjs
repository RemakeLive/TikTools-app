// Disposable acceptance test. Supply the three built CLI paths shown in README.md.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';

const args = process.argv.slice(2);
assert.equal(args.length, 3, 'Supply minimal-cloud, minimal-cloud-cli, and Stage Engine cli.js');
const [serverBin, clientBin, stageCli] = args.map(path => resolve(path));
const publisher = fileURLToPath(new URL('../examples/publish-stage-overlay.mjs', import.meta.url));

function run(binary, args, input, expected = 0) {
  const result = spawnSync(binary, args, { input, encoding: 'utf8', timeout: 40_000 });
  if (result.error) throw result.error;
  assert.equal(result.status, expected, result.stderr);
  return result.stdout.trim();
}

const recordId = 'recovery-fixture';
const localId = 'Existing_Overlay';
const initialText = 'Original <em>caption</em>';
const patchedText = 'Changed caption';
const profile = await mkdtemp(join(tmpdir(), 'cloud-overlay-'));
const store = join(profile, 'store');
const published = join(profile, 'published');
const output = join(published, localId + '.html');
const path = '/' + localId + '.html';
let cloud;
let http;
let browser;

try {
  await mkdir(published);
  const config = run(serverBin, ['config', 'local']);
  run(serverBin, ['init', store, 'local'], config);
  cloud = spawn(serverBin, ['serve', store], { stdio: ['pipe', 'pipe', 'inherit'] });
  cloud.stdin.end(config);
  const lines = createInterface({ input: cloud.stdout });
  const [address] = await Promise.race([
    once(lines, 'line'),
    once(lines, 'close').then(() => { throw new Error('The Cloud server exited before it bound to loopback'); }),
  ]);
  assert.match(address, /^127\.0\.0\.1:\d+$/);
  const backend = { mode: 'local', origin: 'http://' + address };

  function cli(operation, expected = 0) {
    const response = run(clientBin, [], JSON.stringify({ backend, operation }), expected);
    return response ? JSON.parse(response) : null;
  }

  function publish(record, expected = 0) {
    return run(process.execPath, [publisher, stageCli, published, recordId, localId], JSON.stringify(record), expected);
  }

  http = createServer(async (request, reply) => {
    try {
      if (request.url !== path) throw new Error('Wrong fixture URL');
      const html = await readFile(output);
      reply.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' }).end(html);
    } catch {
      reply.writeHead(404).end('Published overlay missing');
    }
  }).listen(0, '127.0.0.1');
  await once(http, 'listening');
  const url = 'http://127.0.0.1:' + http.address().port + path;

  const doc = {
    schema: 'overlay/v1', local_id: localId,
    stage: {
      version: 1, width: 960, height: 540,
      scenes: [{ id: 'opening', layers: [{ id: 'title', component: 'headline', text: initialText }] }],
    },
  };
  const get = { op: 'get', id: recordId };
  const original = cli({ op: 'put', id: recordId, write: { expected_revision: 0, document: doc } });
  publish(cli(get));
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_BIN });
  const page = await browser.newPage();
  const rendered = page.frameLocator('iframe').getByRole('heading');
  const check = async text => {
    await expect(rendered).toHaveText(text);
    await expect(page).toHaveURL(url);
  };
  await page.goto(url);
  await check(initialText);

  const envelope = cli({ op: 'export' });
  assert.equal(envelope.schema, 'backup/v2');
  assert.deepEqual(envelope.snapshot.records, [original]);
  const checkpointPath = join(profile, 'checkpoint.json');
  await writeFile(checkpointPath, JSON.stringify(envelope), { flag: 'wx', mode: 0o600 });
  assert.equal((await stat(checkpointPath)).mode & 0o777, 0o600);

  doc.stage.scenes[0].layers[0].text = patchedText;
  const changed = cli({ op: 'put', id: recordId, write: { expected_revision: original.revision, document: doc } });
  publish(changed);
  const invalid = structuredClone(changed);
  invalid.document.stage.scenes[0].layers[0].asset_sha256 = 'a'.repeat(64);
  publish(invalid, 1);
  await page.reload();
  await check(patchedText);
  await rm(output);
  assert.equal((await page.reload()).status(), 404);
  await expect(page.getByText('Published overlay missing')).toBeVisible();

  const backup = JSON.parse(await readFile(checkpointPath, 'utf8'));
  const restore = {
    op: 'restore', id: recordId,
    restore: { backup, source_revision: original.revision, expected_revision: changed.revision },
  };
  cli({ ...restore, confirm: false }, 2);
  assert.deepEqual(cli(get), changed);
  const restored = cli({ ...restore, confirm: true });
  assert.deepEqual(restored, { ...original, revision: changed.revision + 1 });
  assert.deepEqual(cli(get), restored);
  publish(cli(get));
  await page.reload();
  await check(initialText);
  console.log('Cloud checkpoint restored nonempty Stage Engine output at the same browser URL and native ID');
} finally {
  await browser?.close();
  http?.close();
  if (cloud && cloud.exitCode === null) {
    const closed = once(cloud, 'exit');
    cloud.kill();
    await closed;
  }
  await rm(profile, { recursive: true, force: true });
}
