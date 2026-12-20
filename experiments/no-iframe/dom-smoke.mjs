import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { setTimeout as sleep } from 'node:timers/promises';

const url = process.argv[2];
if (!url) throw new Error('Pass the preview URL.');
const window = new Window({ url });
globalThis.document = window.document;
document.body.innerHTML = '<main id="plugin"></main><p id="status" role="status"></p>';
const realFetch = globalThis.fetch;
globalThis.fetch = (path, options) => realFetch(new URL(path, url), {
  ...options, headers: { ...options.headers, origin: url },
});
async function until(predicate) {
  for (let i = 0; i < 100; i++) {
    if (predicate()) return;
    await sleep(20);
  }
  throw new Error('Preview did not settle: ' + document.querySelector('#status').textContent);
}
try {
  await import('./host.mjs');
  await until(() => document.querySelector('output')?.textContent === '50%');
  const volume = document.querySelector('#volume');
  volume.focus();
  volume.value = '44';
  volume.dispatchEvent(new window.Event('input', { bubbles: true }));
  await until(() => document.querySelector('output').textContent === '44%');
  assert.equal(document.activeElement, volume);
  assert.equal(document.querySelector('#volume'), volume);
  const [sound, presets] = document.querySelectorAll('nav button');
  presets.click();
  await until(() => presets.getAttribute('aria-pressed') === 'true');
  assert.equal(volume.parentElement.hidden, true);
  sound.click();
  await until(() => sound.getAttribute('aria-pressed') === 'true');
  assert.equal(volume.parentElement.hidden, false);
  assert.equal(volume.value, '44');
  assert.equal(document.querySelector('iframe'), null);
  console.log('PASS: simulated DOM, stable slider and focus, tab state, no iframe');
} finally {
  globalThis.fetch = realFetch;
  await window.happyDOM.close();
}
