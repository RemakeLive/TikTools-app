import { connectOverlayPlayer } from './api/overlay-player.ts';
import { overlayRelayOrigin } from './origins.ts';

const params = new URLSearchParams(location.search);
const token = params.get('token') ?? '';
const relay = params.get('relay') ?? '';

function render(text: string): void {
  document.body.replaceChildren();
  const node = document.createElement('div');
  node.className = 'overlay-alert';
  node.setAttribute('role', 'status');
  node.dataset.overlayAlert = 'true';
  node.textContent = text;
  document.body.append(node);
}

async function boot(): Promise<void> {
  document.body.replaceChildren();
  if (!token || !relay) return;
  let origin: string;
  try {
    origin = overlayRelayOrigin(relay);
  } catch {
    return;
  }
  const handle = await connectOverlayPlayer(token, origin, (alert) => {
    if (alert.type === 'stop') {
      document.body.replaceChildren();
      return;
    }
    if (alert.type === 'ready') return;
    render(alert.text || 'Test alert');
  });
  if (!handle) document.body.replaceChildren();
  window.addEventListener('pagehide', () => handle?.close());
}

void boot();
