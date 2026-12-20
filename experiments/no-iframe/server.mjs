import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';

const qjs = process.env.QJS;
if (!qjs) throw new Error('Set QJS to an absolute path to a native QuickJS executable.');
const guest = spawn(qjs, ['./guest.mjs'], {
  cwd: new URL('.', import.meta.url),
  stdio: ['pipe', 'pipe', 'inherit'],
  env: {},
});
const lines = createInterface({ input: guest.stdout })[Symbol.asyncIterator]();
const html = await readFile(new URL('./index.html', import.meta.url));
const host = await readFile(new URL('./host.mjs', import.meta.url));
let pending = Promise.resolve();
let guestFailed = false;
guest.on('error', () => { guestFailed = true; });
guest.stdin.on('error', () => { guestFailed = true; });
guest.on('exit', () => { guestFailed = true; });

const server = createServer(async (request, response) => {
  const origin = 'http://127.0.0.1:' + server.address().port;
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'");
  if (request.headers.host !== new URL(origin).host) { response.writeHead(403).end(); return; }
  if (request.method === 'GET' && request.url === '/') {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
  } else if (request.method === 'GET' && request.url === '/host.mjs') {
    response.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }).end(host);
  } else if (request.method === 'POST' && request.url === '/event') {
    if (request.headers.origin !== origin || request.headers['content-type'] !== 'application/json') {
      response.writeHead(403).end(); return;
    }
    let body = '';
    request.setEncoding('utf8');
    for await (const chunk of request) {
      body += chunk;
      if (body.length > 512) { response.writeHead(413).end(); return; }
    }
    let event;
    try { event = JSON.parse(body); } catch { response.writeHead(400).end(); return; }
    if (!event || typeof event !== 'object' || Array.isArray(event) ||
      (event.event !== undefined && (!Number.isSafeInteger(event.id) ||
       !['click', 'input'].includes(event.event) ||
       (event.event === 'input' && (!Number.isInteger(event.value) || event.value < 0 || event.value > 100))))) {
      response.writeHead(400).end(); return;
    }
    const job = pending.then(async () => {
      if (guestFailed) throw new Error('Guest unavailable');
      guest.stdin.write(JSON.stringify({ id: event.id, event: event.event, value: event.value }) + '\n');
      const { value, done } = await lines.next();
      if (done) throw new Error('Guest unavailable');
      return value;
    });
    pending = job.catch(() => {});
    try {
      const result = await job;
      response.writeHead(200, { 'Content-Type': 'application/json' }).end(result);
    } catch {
      if (!response.headersSent) response.writeHead(502);
      response.end();
    }
  } else response.writeHead(404).end();
});
server.listen(Number(process.env.PORT ?? 0), '127.0.0.1', () => {
  console.log(JSON.stringify({ url: 'http://127.0.0.1:' + server.address().port, guestPid: guest.pid }));
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {
  guest.kill();
  server.closeAllConnections();
  server.close();
});
