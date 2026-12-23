// Staged Windows desktop smoke. The runner instruments only a temporary copy
// of index.html. The executable, production bundles and CSP stay unchanged.
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { createHash, randomUUID } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const deadline = 90_000;
const home = await mkdtemp(join(tmpdir(), 'tiktools-controls-'));
const stage = join(home, 'TikTools');
const web = join(stage, 'web');
const executable = join(stage, 'tiktools-desktop.exe');
const nonce = randomUUID();

// Runs inside the packaged application's own document.
async function probe(report) {
  async function waitFor(label, test) {
    const until = performance.now() + 15000;
    do {
      const found = test();
      if (found) return found;
      await new Promise(resolve => requestAnimationFrame(resolve));
    } while (performance.now() < until);
    throw Error(label);
  }
  const text = (selector, name) => [...document.querySelectorAll(selector)]
    .find(node => node.textContent.replace(/\s+/g, ' ').replace(/\s*\*$/, '').trim() === name);
  const label = name => text('.ranking-form label', name);
  const focus = name => waitFor('focus-' + name, () => label(name)?.control === document.activeElement);
  const signal = step => fetch(report + encodeURIComponent(step), { mode: 'no-cors', method: 'POST' });
  try {
    await waitFor('shell', () => document.querySelector('.app-layout'));
    location.hash = '#/rankings';
    (await waitFor('new-ranking', () => text('button', 'New ranking'))).click();
    (await waitFor('ranking-label', () => label('Ranking ID'))).click();
    await focus('Ranking ID');
    await signal('creator');
    await focus('Creator ID');
    const advanced = text('.ranking-form button', 'Advanced options');
    advanced.focus();
    if (advanced.getAttribute('aria-expanded') !== 'true') advanced.click();
    await waitFor('open', () => advanced.getAttribute('aria-expanded') === 'true');
    await signal('collapse');
    await waitFor('closed', () => advanced.getAttribute('aria-expanded') === 'false');
    await signal('expand');
    await waitFor('expanded', () => advanced.getAttribute('aria-expanded') === 'true');
    await signal('top');
    await focus('Top entries');
    label('Creator ID').click();
    await focus('Creator ID');
    label('Top entries').click();
    await focus('Top entries');
    await signal('pass-' + navigator.userAgent.match(/Edg\/[\d.]+/)?.[0]);
  } catch (error) {
    await signal('failed-' + error.message.slice(0, 100));
  }
}

function sendKey(pid, key) {
  // Only fixed keystrokes from the test sequence go to the isolated desktop.
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', [
    '$app = New-Object -ComObject WScript.Shell',
    'if (-not $app.AppActivate(' + pid + ')) { throw "Desktop activation failed" }',
    '$app.SendKeys("{' + key + '}")',
  ].join('; ')], { windowsHide: true, timeout: 10000 });
}

const server = createServer();
let child;
try {
  await mkdir(stage);
  await cp('dist/web', web, { recursive: true });
  await cp(process.argv[2], executable);
  const digest = createHash('sha256').update(await readFile(executable)).digest('hex');
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const report = 'http://127.0.0.1:' + server.address().port + '/' + nonce + '/';
  const index = join(web, 'index.html');
  const html = await readFile(index, 'utf8');
  await writeFile(join(web, 'probe.js'), '(' + probe.toString() + ')(' + JSON.stringify(report) + ');');
  await writeFile(index, html.replace('</body>', '<script src="./probe.js" defer></script></body>'));
  const steps = [['creator', 'TAB'], ['collapse', 'ENTER'], ['expand', 'ENTER'], ['top', 'TAB']];
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('No WebView2 response at ' + steps[0]?.[0])), deadline);
    server.on('request', (request, response) => {
      const prefix = '/' + nonce + '/';
      if (request.method !== 'POST' || !request.url.startsWith(prefix)
          || request.headers.origin !== 'http://tiktools.app') {
        response.writeHead(403).end();
        return;
      }
      try {
        const step = decodeURIComponent(request.url.slice(prefix.length));
        console.log('WebView2', step);
        if (steps.length && step === steps[0][0]) {
          sendKey(child.pid, steps.shift()[1]);
        } else if (!steps.length && step.startsWith('pass-')) {
          clearTimeout(timer);
          console.log('PASS packaged Rankings labels, keyboard and disclosure', process.env.GITHUB_SHA, digest);
          resolve();
        } else {
          reject(Error('Unexpected WebView2 step ' + step));
        }
      } catch (error) {
        reject(error);
      } finally {
        response.writeHead(204).end();
      }
    });
    child = spawn(executable, [], { cwd: stage, stdio: 'inherit', env: {
      ...process.env, TIKTOOLS_HOME: join(home, 'data'), TIKTOOLS_CLOUD_ORIGIN: '',
      WEBVIEW2_USER_DATA_FOLDER: join(home, 'webview'),
    } });
    child.on('error', reject);
    child.on('exit', code => {
      clearTimeout(timer);
      reject(Error('Desktop exited with ' + code));
    });
  });
} finally {
  server.close();
  if (child?.pid && child.exitCode === null && !child.signalCode) {
    const exited = once(child, 'exit');
    child.kill();
    await exited;
  }
  await rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
