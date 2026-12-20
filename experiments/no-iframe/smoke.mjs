import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { join } from 'node:path';

const output = process.argv[2];
if (!output || !process.env.QJS) throw new Error('Set QJS and pass the built directory.');
const server = spawn(process.execPath, [join(output, 'server.mjs')], {
  env: { ...process.env, PORT: '0' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
const result = createInterface({ input: server.stdout });
try {
  const [line] = await once(result, 'line');
  const { url, guestPid } = JSON.parse(line);
  assert.ok(guestPid > 0 && guestPid !== process.pid && guestPid !== server.pid);
  const unauthorised = await fetch(url + '/event', {
    method: 'POST', headers: { origin: 'https://example.invalid', 'content-type': 'application/json' }, body: '{}',
  });
  assert.equal(unauthorised.status, 403);
  async function send(event) {
    const response = await fetch(url + '/event', {
      method: 'POST', headers: { origin: url, 'content-type': 'application/json' }, body: JSON.stringify(event),
    });
    assert.equal(response.status, 200);
    return response.json();
  }
  function find(node, predicate) {
    return predicate(node) ? node : node.children.map(child => find(child, predicate)).find(Boolean);
  }
  const label = (tree, text) => find(tree, node => node.tag === 'button' && node.text === text);
  const volume = (tree) => find(tree, node => node.tag === 'input');
  const shown = (tree) => volume(tree).attrs.value;
  const initial = await send({});
  assert.equal(shown(initial), 50);
  const input = await send({ id: volume(initial).id, event: 'input', value: 43 });
  assert.equal(shown(input), 43);
  assert.ok(find(input, node => node.tag === 'output' && node.text === '43%'));
  const presets = await send({ id: label(input, 'Presets').id, event: 'click' });
  assert.equal(label(presets, 'Presets').attrs['aria-pressed'], true);
  assert.equal(shown(presets), 43);
  const applied = await send({ id: label(presets, 'Apply 70% preset').id, event: 'click' });
  assert.equal(shown(applied), 70);
  assert.equal(label(applied, 'Sound').attrs['aria-pressed'], true);
  assert.ok(find(applied, node => node.tag === 'p' && node.text === 'Change count: 2'));
  assert.equal(volume(applied).id, volume(initial).id);
  console.log('PASS: real QuickJS process, Vue state and watcher, preset, stable identity, origin check');
} finally {
  result.close();
  server.kill();
}
