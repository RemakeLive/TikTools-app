/**
 * Ranking and competition RPCs are answered by a small in-page store layered
 * over the shared fake host, so create → list → detail round-trips for real.
 */
export const RANKINGS_HOST = `(() => {
  const base = window.ipc.postMessage;
  const store = { rankings: [], competitions: [], calls: [] };
  window.__RANKINGS_E2E__ = store;
  const metrics = [['tiktok.like', 'like.count'], ['tiktok.gift', 'gift.diamonds'], ['competition.vote', 'event.count']]
    .map(([source, metric]) => ({ source, metric, description: metric, unit: 'x' }));
  const snapshot = (id) => ({ rankingId: id, schemaVersion: 1, creatorId: 'creator', roomId: 'room', revision: 1, integrityStatus: 'unknown', paused: false,
    entries: [{ key: '1', label: 'Ana', rank: 1, score: 30 }], totalScore: 30, totalParticipants: 1, instanceId: '0123456789abcdef0123456789abcdef' });
  const handlers = {
    // Seeds are read lazily: a test may register them after this script.
    'rankings.list': () => ({ rankings: [...(window.__RANKINGS_SEED__ || []), ...store.rankings] }),
    'rankings.metrics': () => ({ metrics }),
    'rankings.create': (params) => {
      store.rankings.push(params);
      return { ok: true };
    },
    'rankings.snapshot': (params) => snapshot(params.id),
    'competitions.list': () => ({ competitions: store.competitions }),
    'competitions.create': (params) => {
      store.competitions.push(params);
      return { ok: true };
    },
    'competitions.state': () => ({ lifecycle: 'draft', generation: 0, deadlineMs: null, remainingMs: null }),
    'competitions.results': () => ({ results: [] }),
    'automation.list': () => ({ actions: [] }),
  };
  window.ipc.postMessage = (raw) => {
    const message = JSON.parse(raw);
    const handler = message && message.jsonrpc === '2.0' && handlers[message.method];
    if (!handler) return base(raw);
    store.calls.push({ method: message.method, params: message.params || {} });
    const response = JSON.stringify({
      type: 'rpc-response',
      response: { jsonrpc: '2.0', id: message.id, result: handler(message.params || {}) },
    });
    queueMicrotask(() => window.__webview_on_message__(response));
  };
})();`;
