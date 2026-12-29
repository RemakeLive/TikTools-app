import { isPlainRecord } from '@/shared/api/control-wire.ts';

// Keep the provider's script and frame policy out of the app, demo and overlay player.
interface Identity {
  initialize(config: {
    client_id: string;
    nonce: string;
    auto_select: false;
    callback(response: { credential: string }): void;
  }): void;
  renderButton(button: HTMLElement, options: {
    theme: string; shape: 'pill'; size: string; text: string; width: number; locale: string;
  }): void;
}

const renderGraceMs = 3000;

function hasButton(container: HTMLElement) {
  for (const node of container.querySelectorAll('button, [role="button"], iframe')) {
    const box = node.getBoundingClientRect();
    if (box.width && box.height && getComputedStyle(node).visibility === 'visible') return true;
  }
  return false;
}

function setup(event: MessageEvent<unknown>) {
  if (event.origin !== location.origin || event.source !== parent || !isPlainRecord(event.data)) return;
  const { type, clientId, nonce, locale, dark } = event.data;
  if (type !== 'studio:google-init' || typeof clientId !== 'string' || typeof locale !== 'string'
    || typeof nonce !== 'string' || !/^[0-9a-f]{64}$/.test(nonce)) return;
  window.removeEventListener('message', setup);

  try {
    const provider: Window & { google?: { accounts: { id: Identity } } } = window;
    const identity = provider.google?.accounts.id;
    const container = document.getElementById('button');
    if (!identity || !container) return failed();
    identity.initialize({
      client_id: clientId, nonce, auto_select: false,
      callback: ({ credential }) => parent.postMessage({ type: 'studio:google-id', credential }, location.origin),
    });
    let width = 0;
    const render = () => {
      const next = Math.min(400, innerWidth);
      if (!next || width === next) return;
      width = next;
      container.replaceChildren();
      identity.renderButton(container, {
        theme: dark === true ? 'filled_black' : 'outline', size: 'large', shape: 'pill', text: 'continue_with', width, locale,
      });
    };
    render();
    new ResizeObserver(render).observe(document.documentElement);
    // The SDK can return normally without adding a button. Allow asynchronous
    // rendering before replacing the empty frame with a manual retry.
    const ready = () => parent.postMessage({ type: 'studio:google-rendered' }, location.origin);
    if (hasButton(container)) return ready();
    const observer = new ResizeObserver(() => {
      if (!hasButton(container)) return;
      observer.disconnect();
      window.clearTimeout(timer);
      ready();
    });
    const timer = window.setTimeout(() => {
      observer.disconnect();
      if (hasButton(container)) ready();
      else failed();
    }, renderGraceMs);
    observer.observe(container);
  } catch {
    failed();
  }
}

function failed() {
  parent.postMessage({ type: 'studio:google-error' }, location.origin);
}

if (parent !== window) {
  const script = document.createElement('script');
  script.src = 'https://accounts.google.com/gsi/client';
  script.onerror = failed;
  script.onload = () => {
    window.addEventListener('message', setup);
    parent.postMessage({ type: 'studio:google-ready' }, location.origin);
  };
  document.head.append(script);
}
