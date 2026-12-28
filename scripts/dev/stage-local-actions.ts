import { randomBytes } from 'node:crypto';
import { fromAction, pluginId, type AlertSettings } from '@tiktools/stage-alerts';
import { isPlainRecord } from '@/shared/api/control-wire.ts';
import { captionProject } from '@/web-app/stage-target.ts';

const maxClients = 16;
const recentLimit = 512;

// Plugin events are already resolved by the guest. Keep the host's owner stamp
// and target checks separate from the overlay SDK's raw LIVE event projection.
export function actionGateway(origin: string, settings: AlertSettings) {
  const clients = new Set<ReadableStreamDefaultController<Uint8Array>>();
  const seen = new Set<string>();
  const encoder = new TextEncoder();
  function subscribe(headers: Headers) {
    if (clients.size >= maxClients) return new Response(null, { status: 503 });
    headers.set('Content-Type', 'application/x-ndjson');
    let client: ReadableStreamDefaultController<Uint8Array>;
    return new Response(new ReadableStream<Uint8Array>({
      start(controller) {
        client = controller;
        clients.add(controller);
        controller.enqueue(encoder.encode('\n'));
      },
      cancel() { clients.delete(client); },
    }, { highWaterMark: 8 }), { headers });
  }
  function publish(frame: unknown) {
    if (!isPlainRecord(frame) || frame.topic !== 'plugin.event' || !isPlainRecord(frame.data)
      || frame.data.pluginId !== pluginId || frame.data.eventType !== 'overlay.alert') return;
    const alert = fromAction(settings, frame.data.event);
    if (!alert || !alert.eventId.trim() || alert.text.includes('\0') || seen.has(alert.eventId)
      || (captionProject.test(settings.document) && alert.kind === 'winner')) return;
    seen.add(alert.eventId);
    const first = seen.values().next().value;
    if (seen.size > recentLimit && first !== undefined) seen.delete(first);
    const { kind, text, durationMs, document, eventId } = alert;
    const line = encoder.encode(JSON.stringify({ kind, text, durationMs, document, eventId }) + '\n');
    for (const client of clients) {
      if (client.desiredSize && client.desiredSize > 0) client.enqueue(line);
      else {
        clients.delete(client);
        client.error(Error('Slow Stage player'));
      }
    }
  }
  function close() {
    for (const client of clients) client.close();
    clients.clear();
    seen.clear();
  }
  return { url: origin + '/#key=' + randomBytes(32).toString('hex'), publish, subscribe, close };
}
