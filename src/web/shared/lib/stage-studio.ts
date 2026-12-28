import type { StageDocument } from '@remakelive/stage-engine';

interface StudioInput {
  locale: string;
  document?: StageDocument;
  example?: string;
  selection?: { scene?: string; layer?: string | null };
}

// The editor has an opaque origin. Transfer a private port to this exact
// window once per mount. Credentials and transport handles stay in the host.
export function attachStudio(target: Window, input: StudioInput, receive: (event: MessageEvent) => void) {
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = receive;
  target.postMessage({
    type: 'stage:project:v1', document: input.document, example: input.example,
    locale: input.locale, selection: input.selection,
  }, '*', [port2]);
  return port1;
}
