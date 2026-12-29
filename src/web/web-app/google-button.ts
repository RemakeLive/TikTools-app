import { isPlainRecord } from '@/shared/api/control-wire.ts';

// Keep the provider's script and frame policy out of the app, demo and OBS player.
interface Identity {
  initialize(config: {
    client_id: string;
    nonce: string;
    auto_select: false;
    callback(response: { credential: string }): void;
  }): void;
  renderButton(button: HTMLElement, options: {
    theme: string; size: string; text: string; width: number; locale: string;
  }): void;
}

function setup(event: MessageEvent<unknown>) {
  if (event.origin !== location.origin || event.source !== parent || !isPlainRecord(event.data)) return;
  const { type, clientId, nonce, locale } = event.data;
  if (type !== 'studio:google-init' || typeof clientId !== 'string' || typeof locale !== 'string'
    || typeof nonce !== 'string' || !/^[0-9a-f]{64}$/.test(nonce)) return;
  window.removeEventListener('message', setup);

  const failed = () => parent.postMessage({ type: 'studio:google-error' }, location.origin);
  const script = document.createElement('script');
  script.src = 'https://accounts.google.com/gsi/client';
  script.onerror = failed;
  script.onload = () => {
    const provider: Window & { google?: { accounts: { id: Identity } } } = window;
    const identity = provider.google?.accounts.id;
    const container = document.getElementById('button');
    if (!identity || !container) return failed();
    identity.initialize({
      client_id: clientId, nonce, auto_select: false,
      callback: ({ credential }) => parent.postMessage({ type: 'studio:google-id', credential }, location.origin),
    });
    identity.renderButton(container, {
      theme: 'outline', size: 'large', text: 'continue_with', width: Math.min(400, innerWidth), locale,
    });
    parent.postMessage({ type: 'studio:google-rendered' }, location.origin);
  };
  document.head.append(script);
}

if (parent !== window) window.addEventListener('message', setup);
