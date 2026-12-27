// Explicit manual test for a trusted local LIVE provider. Never run against public channels in CI.
import { randomInt, randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const [directory, target, extra] = process.argv.slice(2);
if (!directory || !target || extra || (target.startsWith('-') && target !== '--random-public')) {
  throw Error('Usage: bun run e2e:guest <trusted-provider-directory> <channel|--random-public>');
}

const cli = process.env.TT_BIN ? resolve(process.env.TT_BIN) : resolve(import.meta.dir, '../../target/debug',
  process.platform === 'win32' ? 'tiktools.exe' : 'tiktools');
const home = await mkdtemp(join(tmpdir(), 'tiktools-guest-'));
// Keep only OS/runtime settings. Never inherit another host's registry, plugins, databases or session.
const env: Record<string, string> = {
  TIKTOOLS_HOME: home,
  TIKTOOLS_IPC_NAME: 'tt-' + randomUUID(),
  TIKTOOLS_BUILTIN_PLUGINS_DIR: join(home, 'builtin'),
  TIKTOOLS_DEV_PLUGINS_DIR: join(home, 'development'),
  TIKTOOLS_BUNDLED_PROVIDERS_DIR: join(home, 'bundled'),
};
for (const [name, value] of Object.entries(process.env)) {
  if (value && /^(path|systemroot|windir|comspec|pathext|lang|lc_all|ssl_cert_file|ssl_cert_dir)$/i.test(name)) {
    env[name] = value;
  }
}
for (const key of ['HOME', 'USERPROFILE', 'LOCALAPPDATA', 'APPDATA', 'TMPDIR', 'TMP', 'TEMP']) {
  env[key] = home;
}
const startupMs = 45_000;
const chatMs = 30_000;
const pollMs = 500;
const stream = 'guest-probe';

interface FeedEntry {
  event: {
    platform: string;
    kind: string;
    sourceType: string;
    isHistory: boolean;
    correlationId: string;
    roomId: string;
    msgId?: string | null;
  };
}

async function call(operation: string, ...args: string[]) {
  const child = Bun.spawn([cli, '--json', ...args], {
    cwd: home, env, stdout: 'pipe', stderr: 'ignore', timeout: startupMs,
  });
  const output = await new Response(child.stdout).text();
  if (await child.exited !== 0) throw Error(operation + ' failed');
  // Do not put guest data, raw responses or channel names in process logs.
  try {
    return JSON.parse(output);
  } catch {
    throw Error(operation + ' returned invalid JSON');
  }
}

async function run() {
  const { id, manifest } = await call('Link', '--standalone', 'provider', 'link', resolve(directory));
  if (!manifest.authentication.includes('guest') || !manifest.capabilities.includes('live.chat')) {
    throw Error('Expected a guest chat provider');
  }
  const host = Bun.spawn([cli, 'host', '--ipc'], { cwd: home, env, stdout: 'ignore', stderr: 'ignore' });
  try {
    const deadline = performance.now() + startupMs;
    while (true) {
      if (host.exitCode !== null || performance.now() >= deadline) throw Error('Host unavailable');
      if (await call('Startup', 'system', 'info').then(() => true, () => false)) break;
      await Bun.sleep(pollMs);
    }
    const rules = await call('Rules', 'automation', 'list');
    if (rules.events?.length !== 0 || rules.actions?.length !== 0) throw Error('Expected an empty automation profile');
    let channel = target;
    if (channel === '--random-public') {
      const { rooms } = await call('Discovery', 'provider', 'channels', id);
      if (!Array.isArray(rooms) || !rooms.length) throw Error('No public channels available');
      channel = rooms[randomInt(rooms.length)].uniqueId;
      console.log('Public rooms:', rooms.length);
    }
    if (!channel || typeof channel !== 'string' || channel.startsWith('-')) throw Error('Invalid channel');
    const start = performance.now();
    await call('Connect', 'provider', 'connect', id, stream, channel);
    try {
      const platform = 'provider:' + id;
      const until = performance.now() + chatMs;
      let observed = false;
      while (performance.now() < until) {
        // Read the context before the next snapshot so a newer chat arriving
        // between calls cannot make us compare two different latest entries.
        const context = observed && await call('Context', 'automation', 'context', '--event-type', 'live.chat');
        const { events, gap } = await call('Feed', 'api', 'call', 'ui.feed.backfill', '{"version":1,"after":0}');
        if (gap) throw Error('Feed reported a gap');
        const chats: FeedEntry[] = events.filter(({ event }: FeedEntry) =>
          event.platform === platform && event.kind === 'chat' && event.isHistory === false);
        const current = context?.event;
        if (current?.id && chats.some(({ event }) => event.correlationId === current.id
          && event.sourceType === 'live.chat' && event.roomId === current.creator?.roomId
          && event.msgId === current.sourceEventId)) {
          const sessions = await call('Sessions', 'provider', 'sessions');
          const session = sessions[0];
          if (sessions.length !== 1 || session?.platform !== platform || session.stream !== stream
            || !session.channel?.roomId || session.channel.roomId !== current.creator?.roomId
            || !session.connectionId || session.connectionId !== current.connectionId
            || !session.sessionId || session.sessionId !== current.sessionId
            || current.type !== 'live.chat' || current.platform !== platform) {
            throw Error('Chat does not match the active guest session');
          }
          console.log('Live chat entries:', chats.length, 'Matched live.chat with session and feed');
          console.log('Time to observation (ms):', Math.round(performance.now() - start));
          return;
        }
        observed ||= chats.length > 0;
        await Bun.sleep(pollMs);
      }
      if (observed) throw Error('No matching automation context for the live feed');
      throw Error('No guest chat observed within the test window');
    } finally {
      const closing = performance.now();
      await call('Disconnect', 'provider', 'disconnect', id, stream);
      const closeDeadline = closing + 10_000;
      while (true) {
        const sessions = await call('Sessions', 'provider', 'sessions');
        if (!Array.isArray(sessions)) throw Error('Unexpected provider session list');
        if (!sessions.length) break;
        if (performance.now() >= closeDeadline) throw Error('Provider still active');
        await Bun.sleep(pollMs);
      }
      console.log('No active sessions. Disconnect (ms):', Math.round(performance.now() - closing));
    }
  } finally {
    host.kill();
    const watchdog = setTimeout(() => host.kill('SIGKILL'), 5_000);
    try {
      await host.exited;
    } finally {
      clearTimeout(watchdog);
    }
  }
}

try {
  await run();
} finally {
  await rm(home, { recursive: true, force: true });
}
