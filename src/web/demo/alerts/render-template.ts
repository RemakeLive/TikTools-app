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
  if (window.origin !== 'null' || event.source !== parent || !port || event.data?.type !== 'stage:once') return;
  void render(port, event.data.scene);
}
window.addEventListener('message', receive);

// Standalone output URLs are ephemeral. The fragment identifies a same-origin
// browser channel. Neither the project source nor live data enters the URL.
if (window === parent && /^#stage-[0-9a-f-]{36}$/.test(location.hash)) {
  const channel = new BroadcastChannel(location.hash.slice(1));
  let revision = 0;
  let first = '';
  let ready = Promise.resolve();
  channel.onmessage = ({ data }) => {
    if (data?.type === 'project' || data?.type === 'stop') {
      const mine = ++revision;
      player?.dispose();
      player = undefined;
      if (data.type === 'stop') { channel.close(); return; }
      ready = ready.then(async () => {
        if (mine !== revision) return;
        compiler ??= createCompiler();
        const bundle = await (await compiler).compile(data.document);
        if (mine !== revision) return;
        first = bundle.document.scenes[0]?.id ?? '';
        const next = await createPlayer(document.body, bundle);
        if (mine === revision) player = next;
        else next.dispose();
      }).catch(error => console.warn('Stage output failed', error));
    } else {
      const mine = revision;
      void ready.then(() => {
        if (mine !== revision || !player) return;
        if (data?.type === 'signal') player.signal(data.name, data.data);
        if (data?.type === 'test') player.show(first);
      });
    }
  };
  window.addEventListener('pagehide', () => {
    revision++;
    channel.close();
  });
  channel.postMessage('ready');
}
