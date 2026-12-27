import { createCompiler } from '@remakelive/stage-engine/compiler';
import { createPlayer, type StagePlayer } from '@remakelive/stage-engine/player';

// Reuse the compiler, but never a previous script context. The player has its own
// opaque origin and network-denying CSP. It never receives the host port.
let compiler: ReturnType<typeof createCompiler> | undefined;
let player: StagePlayer | undefined;
window.addEventListener('pagehide', () => player?.dispose());

async function render(port: MessagePort, scene: unknown) {
  try {
    player?.dispose();
    player = undefined;
    compiler ??= createCompiler();
    const bundle = await (await compiler).compile(scene);
    // Subscribe before mounting so a script error cannot acknowledge a preview.
    const first = bundle.document.scenes[0];
    if (!first) throw new Error('Missing scene');
    first.start = { signal: first.id };
    player = await createPlayer(document.body, bundle);
    const off = player.on('state', state => {
      if (!state.active.length) return;
      off();
      port.postMessage({ ok: true });
    });
    player.on('error', failure => {
      off();
      port.postMessage({ error: String(failure.message).slice(0, 400) });
    });
    player.signal(first.id);
  } catch (error) {
    port.postMessage({ error: String(error).slice(0, 400) });
  }
}
function receive(event: MessageEvent) {
  const port = event.ports[0];
  if (window.origin !== 'null' || event.source !== parent || !port) return;
  if (event.data?.type === 'stage:once') void render(port, event.data.scene);
  else if (event.data?.type === 'stage:output') {
    listen(port);
    compiler ??= createCompiler();
    const preparing = compiler;
    void preparing.catch(error => {
      if (compiler === preparing) compiler = undefined;
      console.warn('Stage compiler preparation failed', error);
    });
  }
}
window.addEventListener('message', receive);

// One player protocol for the in-page projection and local browser sources.
function listen(channel: MessagePort | BroadcastChannel) {
  let revision = 0;
  let version: number | undefined;
  let sequence: string[] = [];
  let ready = Promise.resolve();
  channel.onmessage = ({ data }) => {
    if (data?.type === 'project' || data?.type === 'stop') {
      // A new browser source asks the host for a snapshot on the shared
      // channel. Existing sources must keep playing that same revision.
      if (data.type === 'project' && typeof data.version === 'number') {
        if (data.version === version) return;
        version = data.version;
      }
      const mine = ++revision;
      player?.dispose();
      player = undefined;
      if (data.type === 'stop') { channel.close(); return; }
      ready = ready.then(async () => {
        if (mine !== revision) return;
        compiler ??= createCompiler();
        const bundle = await (await compiler).compile(data.document);
        if (mine !== revision) return;
        sequence = bundle.document.sequence?.scenes ?? [];
        const next = await createPlayer(document.body, bundle);
        if (mine === revision) player = next;
        else next.dispose();
      }).catch(error => {
        if (mine === revision) version = undefined;
        console.warn('Stage output failed', error);
      });
    } else {
      const mine = revision;
      void ready.then(() => {
        if (mine !== revision || !player) return;
        if (data?.type === 'signal') player.signal(data.name, data.data);
        if (data?.type === 'preview') {
          if (sequence.includes(data.scene)) player.goTo(data.scene);
          else player.show(data.scene, data.data);
        }
      });
    }
  };
  window.addEventListener('pagehide', () => {
    revision++;
    channel.close();
  });
}

// Standalone output URLs are ephemeral. Neither source nor data enters the URL.
if (window === parent && /^#stage-[0-9a-f-]{36}$/.test(location.hash)) {
  const channel = new BroadcastChannel(location.hash.slice(1));
  listen(channel);
  channel.postMessage('ready');
}
