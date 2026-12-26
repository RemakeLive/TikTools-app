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
assert.ok(args.length >= 3 && args.length <= 5, 'Supply the three CLI paths and optionally the plugins checkout and widget kind');
const [serverBin, clientBin, stageCli, plugins] = args.slice(0, 4).map(path => resolve(path));
const kind = args[4] ?? 'reveal';
assert.ok(['ranking', 'reveal'].includes(kind), 'Widget kind must be ranking or reveal');
const publisher = fileURLToPath(new URL(plugins
  ? '../examples/publish-widget-overlay.mjs'
  : '../examples/publish-stage-overlay.mjs', import.meta.url));

function run(binary, args, input, expected = 0) {
  const result = spawnSync(binary, args, { input, encoding: 'utf8', timeout: 40_000 });
  if (result.error) throw result.error;
  assert.equal(result.status, expected, result.stderr);
  return result.stdout.trim();
}

const recordId = 'recovery-fixture';
let localId = 'Existing_Overlay';
const initialText = 'Original <em>caption</em>';
const patchedText = 'Changed caption';
const profile = await mkdtemp(join(tmpdir(), 'cloud-overlay-'));
const store = join(profile, 'store');
const published = join(profile, 'published');
const output = join(published, localId + '.html');
const path = '/' + localId + '.html';
const rankingId = 'fixture-ranking';
const competitionId = 'fixture-competition';
let cloud;
let http;
let widgets;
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
    if (plugins) return run('bun', [publisher, plugins, profile, recordId, localId, '--confirm'], JSON.stringify(record), expected);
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
  const port = http.address().port;
  let url = 'http://127.0.0.1:' + port + path;
  if (plugins) {
    const closed = once(http, 'close');
    http.close();
    await closed;
    http = undefined;
    await mkdir(join(profile, 'documents'));
    const revisions = join(plugins, 'scripts/widget-revisions.ts');
    const subject = kind === 'reveal' ? [rankingId, competitionId] : [rankingId];
    url = run('bun', [revisions, profile, 'setup', String(port), kind, ...subject, '--confirm']);
    localId = new URLSearchParams(new URL(url).hash.slice(1)).get('doc');
    assert.ok(localId);
    widgets = spawn('bun', [join(plugins, 'scripts/serve-widgets.ts'), '--owner-dir', profile, '--port', String(port)],
      { stdio: ['ignore', 'pipe', 'inherit'] });
    const startup = createInterface({ input: widgets.stdout });
    await Promise.race([
      once(startup, 'line'),
      once(startup, 'close').then(() => { throw new Error('Widget server exited before serving the owner directory'); }),
    ]);
  }

  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_BIN });
  const page = await browser.newPage();
  const item = kind === 'reveal' ? page.locator('.overlay-winner') : page.getByRole('listitem');
  function resultLabel(label) {
    return kind === 'reveal' ? label : label + ' · 1';
  }
  async function snapshot(matches, label) {
    const detail = kind === 'reveal' ? {
      topic: 'competition.result', data: { result: {
        schemaVersion: 1, competitionId: matches ? competitionId : 'other-competition', rankingId, generation: 1,
        selection: { mode: 'highest_score', winner: label, eligible: [{ key: label, weight: 1 }] },
      } },
    } : {
      topic: 'ranking.updated', data: { snapshot: {
        schemaVersion: 1, rankingId: matches ? rankingId : 'other-ranking', creatorId: 'fixture-creator',
        roomId: 'fixture-room', revision: 1, totalScore: 1, totalParticipants: 1, paused: false,
        integrityStatus: 'unknown', entries: [{ key: 'fixture', rank: 1, score: 1, label }],
      } },
    };
    await page.evaluate(detail => window.dispatchEvent(new CustomEvent('tiktools:overlay', { detail })), detail);
  }

  if (plugins) {
    await page.goto(url);
    await expect(page.locator('.widget-host')).toHaveAttribute('data-widget-doc', localId);
    await snapshot(true, 'Original result');
    await expect(item).toHaveText(kind === 'ranking' ? '1. Original result · 1' : 'Original result');
    run('bun', [join(plugins, 'scripts/widget-revisions.ts'), profile, 'backup', localId]);
  }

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
  const rendered = plugins
    ? page.locator('.cloud-headline-widget').getByRole('heading')
    : page.frameLocator('iframe').getByRole('heading');
  const check = async text => {
    await expect(rendered).toHaveText(text);
    await expect(page).toHaveURL(url);
  };
  await page.goto(plugins ? 'about:blank' : url);
  if (plugins) await page.goto(url);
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
  if (plugins) {
    const documents = join(profile, 'documents');
    const manifest = JSON.parse(await readFile(join(documents, localId + '.json'), 'utf8'));
    await rm(join(documents, manifest.css));
    await page.reload();
    await expect(page.getByRole('alert')).toContainText('Widget stylesheet unavailable');
  } else {
    await rm(output);
    assert.equal((await page.reload()).status(), 404);
    await expect(page.getByText('Published overlay missing')).toBeVisible();
  }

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
  if (plugins) {
    await snapshot(false, 'Wrong result');
    await expect(item).toHaveCount(0);
    await snapshot(true, 'Restored result');
    await expect(item).toHaveText(resultLabel('Restored result'));
  }
  console.log('Cloud checkpoint restored nonempty ' + (plugins ? 'legacy ' + kind + ' widget' : 'Stage Engine')
    + ' output at the same browser URL and native ID');
} finally {
  await browser?.close();
  http?.close();
  for (const child of [widgets, cloud]) {
    if (child && child.exitCode === null && child.signalCode === null) {
      const closed = once(child, 'exit');
      child.kill();
      await closed;
    }
  }
  await rm(profile, { recursive: true, force: true });
}
