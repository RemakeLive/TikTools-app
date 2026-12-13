var __rewriteRelativeImportExtension = (this && this.__rewriteRelativeImportExtension) || function (path, preserveJsx) {
    if (typeof path === "string" && /^\.\.?\//.test(path)) {
        return path.replace(/\.(tsx)$|((?:\.d)?)((?:\.[^./]+?)?)\.([cm]?)ts$/i, function (m, tsx, d, ext, cm) {
            return tsx ? preserveJsx ? ".jsx" : ".js" : d && (!ext || !cm) ? m : (d + ext + "." + cm.toLowerCase() + "js");
        });
    }
    return path;
};
export { createElement } from "./jsx-runtime.js";
export const BROKER_API_VERSION = 1;
/** Host-emitted event topics: subscribe to be notified when the host
 * frontend locale or theme changes. The event data is the new value. */
export const HOST_LOCALE_TOPIC = 'host.locale';
export const HOST_THEME_TOPIC = 'host.theme';
/** Host-emitted topic carrying a tour id the host catalog asked the plugin
 * to run. Subscribe before announcing guides so no start is ever lost. */
export const HOST_TOUR_START_TOPIC = 'host.tour-start';
function nativeApi() {
    const candidate = window.tiktools;
    if (!candidate || typeof candidate !== 'object')
        return undefined;
    if (!candidate.settings ||
        !candidate.actions ||
        !candidate.options ||
        !candidate.events ||
        !candidate.host) {
        return undefined;
    }
    return candidate;
}
const PACKAGED_HOST_ORIGINS = new Set([
    'tiktools://app',
    'http://tiktools.app',
    'http://tiktools.localhost',
]);
const LOOPBACK_FRAME_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);
// The host tracks topics per iframe. A versioned slot is shared by the
// legacy standalone broker and the package module loaded in the same frame.
const FRAME_TOPICS = Symbol.for('tiktools.broker.frame-topics.v1');
const FRAME_TOPIC_REPLY_TIMEOUT_MS = 31_000;
// Give ordinary requests time to receive the host's 30s operation result.
// A guide update is local and noninteractive; a picker or action may take longer.
const FRAME_RPC_REPLY_TIMEOUT_MS = 31_000;
const FRAME_GUIDE_REPLY_TIMEOUT_MS = 5_000;
const FRAME_INTERACTIVE_REPLY_TIMEOUT_MS = 5 * 60_000;
// Keep cleanup retries finite; never spin on a busy or unreachable host.
const FRAME_TOPIC_RELEASE_RETRY_DELAYS_MS = [100, 200, 400, 800];
const FRAME_TOPIC_READY_RETRY_DELAYS_MS = [100, 250, 500, 1_000];
/** Internal interoperability slot shared by the package and hosted broker URLs. */
export const FRAME_GUIDE_PUBLISHER = Symbol.for('tiktools.broker.frame-guide-publisher.v1');
const GUIDE_ANNOUNCE_RETRY_DELAYS_MS = [100, 250, 500, 1_000];
const HOST_SNAPSHOT_RETRY_DELAYS_MS = [100, 250, 500, 1_000];
const BROKER_BUSY_ERROR = 'plugin broker admission full';
const instancePrefix = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
let requestSequence = 0;
function nextRequestId() {
    return `broker-${instancePrefix}-${++requestSequence}`;
}
const NATIVE_DEV_ORIGIN_RESOURCE = '__tiktools/native-dev-origin.js';
const PLUGIN_ID = /^[A-Za-z_][A-Za-z0-9._-]{0,127}$/;
const nativeDevOrigins = new WeakMap();
function parseUrl(value) {
    try {
        return new URL(value);
    }
    catch {
        return null;
    }
}
function loopbackOrigin(value) {
    if (typeof value !== 'string')
        return null;
    const parsed = parseUrl(value);
    if (!parsed || (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
        || !LOOPBACK_FRAME_HOSTS.has(parsed.hostname) || parsed.origin !== value)
        return null;
    return parsed.origin;
}
function isNativePluginDocument(url) {
    return !url.username && !url.password && ((url.protocol === 'tiktools-plugin:' && url.host === 'app')
        || url.origin === 'http://tiktools-plugin.app');
}
function nativeDevOriginUrl(frameUrl) {
    const owner = frameUrl.pathname.split('/')[1] ?? '';
    return PLUGIN_ID.test(owner) ? new URL(`/${owner}/${NATIVE_DEV_ORIGIN_RESOURCE}`, frameUrl).href : null;
}
function loadNativeDevOrigin(frame, url) {
    const existing = nativeDevOrigins.get(frame);
    if (existing?.url === url)
        return existing.origin;
    // Use the host-reserved resource even for SDKs bundled inside plugin assets.
    // No URL query, referrer or value supplied by the parent can choose the origin.
    const origin = import(__rewriteRelativeImportExtension(/* @vite-ignore */ url))
        .then((module) => loopbackOrigin(module.default), () => null);
    nativeDevOrigins.set(frame, { url, origin });
    return origin;
}
function deliverHostMessage(frame, event, deliver) {
    if (frame.parent === frame || event.source !== frame.parent)
        return;
    const frameUrl = parseUrl(frame.location?.href ?? '');
    if (!frameUrl)
        return;
    if (loopbackOrigin(frameUrl.origin)) {
        // Local-web serves both the shell and the opaque iframe from one listener.
        if (event.origin === frameUrl.origin)
            deliver(event.data);
        return;
    }
    if (!isNativePluginDocument(frameUrl))
        return;
    if (PACKAGED_HOST_ORIGINS.has(event.origin)) {
        deliver(event.data);
        return;
    }
    if (!loopbackOrigin(event.origin))
        return;
    const descriptor = nativeDevOriginUrl(frameUrl);
    if (!descriptor)
        return;
    void loadNativeDevOrigin(frame, descriptor).then((expected) => {
        const currentUrl = parseUrl(frame.location?.href ?? '');
        if (expected === event.origin && frame.parent !== frame && event.source === frame.parent
            && currentUrl && isNativePluginDocument(currentUrl) && nativeDevOriginUrl(currentUrl) === descriptor) {
            deliver(event.data);
        }
    });
}
/** Host topic acknowledgments must outlive any individual broker client. */
class FrameTopicRegistry {
    frame;
    topics = new Map();
    releases = new Set();
    waiting = new Set();
    replies = new Map();
    onMessage = (event) => {
        const data = event.data;
        if (!data || data.apiVersion !== BROKER_API_VERSION || typeof data.id !== 'string' || !this.replies.has(data.id))
            return;
        deliverHostMessage(this.frame, event, () => {
            const result = data.ok === true ? 'accepted' : data.error === BROKER_BUSY_ERROR ? 'busy' : 'rejected';
            this.replies.get(data.id)?.(result);
        });
    };
    constructor(frame) {
        this.frame = frame;
    }
    isReady(topic) {
        const state = this.topics.get(topic);
        return Boolean(state && state.subscribed && state.pending !== 'events.unsubscribe');
    }
    /** An explicit replacement catalog may ask a previously refused watch to retry. */
    requestReady(topic) {
        const state = this.topics.get(topic);
        if (!state || state.listeners === 0 || state.pending || state.readyTimer !== null || state.subscribed)
            return;
        state.readyRetries = 0;
        this.reconcile(topic, state);
    }
    acquire(topic, observer) {
        let state = this.topics.get(topic);
        if (!state) {
            state = {
                listeners: 0,
                subscribed: false,
                possiblySubscribed: false,
                pending: null,
                retryOnFailure: false,
                releaseRetries: 0,
                releaseTimer: null,
                readyRetries: 0,
                readyTimer: null,
                observers: new Set(),
            };
            this.topics.set(topic, state);
        }
        state.listeners += 1;
        if (observer)
            state.observers.add(observer);
        if (state.releaseTimer !== null) {
            clearTimeout(state.releaseTimer);
            state.releaseTimer = null;
        }
        state.releaseRetries = 0;
        this.trackRelease(state);
        if (state.pending === 'events.subscribe')
            state.retryOnFailure = true;
        const wasReady = this.isReady(topic);
        this.reconcile(topic, state);
        if (wasReady)
            observer?.ready();
        this.flushWaiting();
        return () => {
            state.listeners -= 1;
            this.trackRelease(state);
            if (observer)
                state.observers.delete(observer);
            const cancelReadiness = state.observers.size === 0 && state.readyTimer !== null;
            if (cancelReadiness) {
                if (state.readyTimer !== null)
                    clearTimeout(state.readyTimer);
                state.readyTimer = null;
                state.readyRetries = 0;
            }
            if (state.listeners === 0 || (cancelReadiness && state.retryOnFailure)) {
                this.reconcile(topic, state);
                this.flushWaiting();
            }
        };
    }
    trackRelease(state) {
        if (state.pending === 'events.unsubscribe' ||
            (state.pending === 'events.subscribe' && state.listeners === 0) ||
            state.releaseTimer !== null)
            this.releases.add(state);
        else
            this.releases.delete(state);
    }
    flushWaiting() {
        if (this.releases.size > 0)
            return;
        for (const topic of this.waiting) {
            const state = this.topics.get(topic);
            if (state)
                this.reconcile(topic, state);
            else
                this.waiting.delete(topic);
            if (this.releases.size > 0)
                return;
        }
    }
    reconcile(topic, state) {
        if (state.pending || state.releaseTimer !== null || state.readyTimer !== null)
            return;
        this.waiting.delete(topic);
        if (state.listeners > 0 && !state.subscribed) {
            // A released topic may still occupy a host slot until both replies
            // arrive. Only queue while there is a real release to wait for.
            if (this.releases.size > 0)
                this.waiting.add(topic);
            else
                this.send(topic, state, 'events.subscribe');
        }
        else if (state.listeners === 0) {
            if (state.subscribed || state.possiblySubscribed)
                this.send(topic, state, 'events.unsubscribe');
            else
                this.topics.delete(topic);
        }
    }
    retryRelease(topic, state) {
        const delay = FRAME_TOPIC_RELEASE_RETRY_DELAYS_MS[state.releaseRetries];
        if (delay === undefined)
            return;
        state.releaseRetries += 1;
        state.releaseTimer = setTimeout(() => {
            state.releaseTimer = null;
            this.trackRelease(state);
            this.reconcile(topic, state);
            this.flushWaiting();
        }, delay);
        this.trackRelease(state);
    }
    retryReady(topic, state) {
        const delay = FRAME_TOPIC_READY_RETRY_DELAYS_MS[state.readyRetries];
        if (delay === undefined || ![...state.observers].some((observer) => observer.shouldRetry?.()))
            return false;
        state.readyRetries += 1;
        state.readyTimer = setTimeout(() => {
            state.readyTimer = null;
            if ([...state.observers].some((observer) => observer.shouldRetry?.()))
                this.reconcile(topic, state);
            this.flushWaiting();
        }, delay);
        return true;
    }
    send(topic, state, method) {
        const id = nextRequestId();
        state.pending = method;
        this.trackRelease(state);
        state.retryOnFailure = false;
        const settle = (result) => {
            if (!this.replies.delete(id))
                return;
            clearTimeout(timer);
            if (this.replies.size === 0)
                this.frame.removeEventListener('message', this.onMessage);
            state.pending = null;
            this.trackRelease(state);
            const ok = result === 'accepted';
            if (method === 'events.subscribe') {
                state.subscribed = ok;
                // A missing acknowledgment is not evidence that the host rejected a
                // request. Keep track of possible ownership until it is released.
                if (ok || result === 'timeout')
                    state.possiblySubscribed = !ok;
                if (ok)
                    state.readyRetries = 0;
                if (ok || state.listeners === 0)
                    this.reconcile(topic, state);
                else if (result === 'busy' && this.retryReady(topic, state)) {
                    // Only a readiness-dependent owner gets bounded backoff. Do not
                    // issue another request until that timer, or an actual host reply.
                }
                else if (state.retryOnFailure)
                    this.reconcile(topic, state);
                else
                    for (const observer of [...state.observers])
                        observer.unavailable?.();
            }
            else if (ok) {
                state.subscribed = false;
                state.possiblySubscribed = false;
                state.releaseRetries = 0;
                this.reconcile(topic, state);
            }
            else if (result === 'timeout') {
                // The removal may have reached the host even without a reply. A
                // replacement must confirm the same topic again; this does not add a
                // distinct host topic if the previous lease is still installed.
                state.subscribed = false;
                state.possiblySubscribed = true;
                if (state.listeners > 0)
                    this.reconcile(topic, state);
                else
                    this.retryRelease(topic, state);
            }
            else if (state.listeners === 0) {
                // A failed removal is not evidence the host freed its slot.
                this.retryRelease(topic, state);
            }
            if (state.listeners > 0 && this.isReady(topic)) {
                for (const observer of [...state.observers])
                    observer.ready();
            }
            this.flushWaiting();
        };
        const timer = setTimeout(() => settle('timeout'), FRAME_TOPIC_REPLY_TIMEOUT_MS);
        if (this.replies.size === 0)
            this.frame.addEventListener('message', this.onMessage);
        this.replies.set(id, settle);
        try {
            const request = { apiVersion: BROKER_API_VERSION, id, method, params: { topics: [topic] } };
            this.frame.parent.postMessage(request, '*');
        }
        catch {
            settle('rejected');
        }
    }
}
function frameTopicRegistry(frame) {
    const owner = frame;
    return owner[FRAME_TOPICS] ??= new FrameTopicRegistry(frame);
}
export class PluginBroker {
    native;
    embedded;
    disposed = false;
    pendingGuides = null;
    guideAnnouncementInFlight = false;
    guideRetryTimer = null;
    guideRetries = 0;
    subscriptions = new Set();
    pending = new Map();
    listeners = new Map();
    onMessage = (event) => {
        deliverHostMessage(window, event, (data) => {
            if (!this.disposed)
                this.handleMessage(data);
        });
    };
    constructor() {
        this.native = nativeApi();
        this.embedded = window.parent !== window;
        if (this.transport() === 'iframe')
            window.addEventListener('message', this.onMessage);
    }
    dispose() {
        if (this.disposed)
            return;
        this.disposed = true;
        this.pendingGuides = null;
        this.resetGuideRetries();
        for (const cleanup of this.subscriptions) {
            try {
                cleanup();
            }
            catch {
                // A failing host cleanup must not prevent the remaining teardown.
            }
        }
        window.removeEventListener('message', this.onMessage);
        for (const entry of this.pending.values()) {
            clearTimeout(entry.timer);
            entry.reject(new Error('broker disposed'));
        }
        this.pending.clear();
        this.listeners.clear();
    }
    usesNativeTransport() {
        return this.native !== undefined;
    }
    transport() {
        if (this.native)
            return 'native';
        if (this.embedded)
            return 'iframe';
        return 'unavailable';
    }
    /** One catalog publisher per iframe, independent of individual clients. */
    [FRAME_GUIDE_PUBLISHER]() {
        if (this.transport() !== 'iframe' || this.disposed)
            return undefined;
        const frame = window;
        return frame[FRAME_GUIDE_PUBLISHER] ??= new PluginBroker();
    }
    /** @internal Remove just this client's registerPluginGuide handles on disposal. */
    trackGuideCleanup(cleanup) {
        if (this.disposed) {
            cleanup();
            return () => undefined;
        }
        this.subscriptions.add(cleanup);
        return () => { this.subscriptions.delete(cleanup); };
    }
    handleMessage(data) {
        if (!data || typeof data !== 'object' || Array.isArray(data))
            return;
        const envelope = data;
        if (envelope.apiVersion !== BROKER_API_VERSION)
            return;
        if (typeof envelope.event === 'string') {
            const watchers = this.listeners.get(envelope.event);
            if (watchers) {
                for (const listener of [...watchers])
                    listener(envelope.data);
            }
            return;
        }
        if (typeof envelope.id !== 'string')
            return;
        const entry = this.pending.get(envelope.id);
        if (!entry)
            return;
        this.pending.delete(envelope.id);
        clearTimeout(entry.timer);
        if (envelope.ok === true)
            entry.resolve(envelope.result);
        else
            entry.reject(new Error(typeof envelope.error === 'string' ? envelope.error : 'broker error'));
    }
    post(method, params) {
        if (this.disposed)
            return Promise.reject(new Error('broker disposed'));
        if (this.native)
            return this.callNative(method, params);
        if (!this.embedded) {
            return Promise.reject(new Error('native plugin broker is unavailable'));
        }
        const id = nextRequestId();
        const request = { apiVersion: BROKER_API_VERSION, id, method, params };
        return new Promise((resolve, reject) => {
            let wire;
            try {
                wire = JSON.parse(JSON.stringify(request));
            }
            catch {
                reject(new Error('broker request is not serializable'));
                return;
            }
            // Serializing caller values can invoke callbacks that retire the client.
            if (this.disposed) {
                reject(new Error('broker disposed'));
                return;
            }
            const timeout = method === 'guides.announce' ? FRAME_GUIDE_REPLY_TIMEOUT_MS
                : method === 'media.pick' || method === 'actions.execute' ? FRAME_INTERACTIVE_REPLY_TIMEOUT_MS
                    : FRAME_RPC_REPLY_TIMEOUT_MS;
            const timer = setTimeout(() => {
                if (this.pending.delete(id))
                    reject(new Error(`no iframe broker reply for ${method}`));
            }, timeout);
            this.pending.set(id, { resolve, reject, timer });
            try {
                window.parent.postMessage(wire, '*');
            }
            catch (error) {
                this.pending.delete(id);
                clearTimeout(timer);
                reject(error);
            }
        });
    }
    callNative(method, params) {
        const native = this.native;
        if (!native)
            return Promise.reject(new Error('no native broker'));
        switch (method) {
            case 'settings.get':
                return native.settings.get();
            case 'settings.set':
                return native.settings.set((params.values ?? {}));
            case 'actions.execute':
                return native.actions.execute(String(params.action ?? ''), (params.config ?? {}));
            case 'options.get':
                return native.options.get(String(params.source ?? ''), params.refresh === true, params.context);
            case 'host.locale':
                return native.host.locale();
            case 'host.theme':
                return native.host.theme();
            case 'media.pick': {
                if (!native.media || typeof native.media.pick !== 'function') {
                    return Promise.reject(new Error('native media picker is unavailable'));
                }
                return native.media.pick(params);
            }
            case 'events.subscribe':
            case 'events.unsubscribe':
                return Promise.reject(new Error(`${method} uses subscribe(), not post()`));
            case 'guides.announce':
                return Promise.reject(new Error('native guide catalog is unavailable'));
        }
    }
    async getSettings() {
        return (await this.post('settings.get', {}));
    }
    async setSettings(values) {
        return (await this.post('settings.set', { values }));
    }
    async executeAction(action, config) {
        return (await this.post('actions.execute', { action, config }));
    }
    async getOptions(source, refresh = false, context) {
        const result = (await this.post('options.get', { source, refresh, context }));
        if (result.error)
            throw new Error(result.error);
        return {
            options: Array.isArray(result.options) ? result.options : [],
            selected: typeof result.selected === 'string' ? result.selected : null,
        };
    }
    /// Opens the host-native media picker and resolves with the selection
    /// (`{ selection: MediaPickResult | null }` on the wire). Null means the
    /// user cancelled; desktop hosts without a picker reject with
    /// `capability_unavailable`. The dialog itself is the consent boundary:
    /// the plugin only ever receives the path the user explicitly chose.
    async pickMedia(options = {}) {
        const result = (await this.post('media.pick', { ...options }));
        if (result && typeof result === 'object' && 'selection' in result) {
            return result.selection ?? null;
        }
        return result ?? null;
    }
    async getLocale() {
        return String(await this.post('host.locale', {}));
    }
    async getTheme() {
        return String(await this.post('host.theme', {}));
    }
    /// Delivers the current locale unless a newer host change arrives first,
    /// then forwards changes until unsubscribe or disposal.
    watchLocale(listener) {
        return this.watchHostValue(HOST_LOCALE_TOPIC, () => this.getLocale(), listener);
    }
    /// Registers this plugin's interactive tours with the host, so they appear
    /// in the host tutorial catalog. Copy should be in the host's current
    /// locale; call again when the locale changes (watchLocale makes this
    /// easy). Fire-and-forget: failures mean an older host without the catalog
    /// integration, which is fine.
    announceGuides(guides) {
        if (this.disposed || this.transport() !== 'iframe')
            return;
        this.pendingGuides = guides.map((guide) => ({ ...guide }));
        this.resetGuideRetries();
        if (guides.length > 0 && this.listeners.get(HOST_TOUR_START_TOPIC)?.size) {
            frameTopicRegistry(window).requestReady(HOST_TOUR_START_TOPIC);
        }
        this.flushGuideAnnouncement();
    }
    resetGuideRetries() {
        if (this.guideRetryTimer !== null)
            clearTimeout(this.guideRetryTimer);
        this.guideRetryTimer = null;
        this.guideRetries = 0;
    }
    flushGuideAnnouncement = () => {
        const guides = this.pendingGuides;
        if (this.disposed || guides === null || this.guideAnnouncementInFlight || this.guideRetryTimer !== null)
            return;
        // A nonempty catalog is usable only once its tour listener is registered.
        // An empty catalog is a withdrawal and does not need a tour listener.
        if (guides.length > 0 && (!this.listeners.get(HOST_TOUR_START_TOPIC)?.size ||
            !frameTopicRegistry(window).isReady(HOST_TOUR_START_TOPIC)))
            return;
        this.guideAnnouncementInFlight = true;
        const finish = (retry) => {
            this.guideAnnouncementInFlight = false;
            if (this.disposed)
                return;
            if (this.pendingGuides === guides) {
                const delay = retry ? GUIDE_ANNOUNCE_RETRY_DELAYS_MS[this.guideRetries] : undefined;
                if (delay !== undefined) {
                    this.guideRetries += 1;
                    this.guideRetryTimer = setTimeout(() => {
                        this.guideRetryTimer = null;
                        this.flushGuideAnnouncement();
                    }, delay);
                    return;
                }
                this.pendingGuides = null;
            }
            this.flushGuideAnnouncement();
        };
        void this.post('guides.announce', { guides }).then(() => finish(false), (error) => finish(error instanceof Error && error.message === BROKER_BUSY_ERROR));
    };
    /// Subscribes to host tour-start requests. The listener receives the tour
    /// id to run; pair with announceGuides so the catalog can launch them.
    onTourStart(listener) {
        try {
            return this.subscribe(HOST_TOUR_START_TOPIC, (data) => {
                if (typeof data === 'string')
                    listener(data);
            });
        }
        catch {
            return () => undefined;
        }
    }
    /// Same contract as watchLocale for the host theme (`dark`/`light`).
    watchTheme(listener) {
        return this.watchHostValue(HOST_THEME_TOPIC, () => this.getTheme(), listener);
    }
    watchHostValue(topic, read, listener) {
        let active = true;
        let receivedChange = false;
        let snapshot = 0;
        let timer = null;
        const clearRetry = () => {
            if (timer !== null)
                clearTimeout(timer);
            timer = null;
        };
        const eligible = (generation) => active && !this.disposed && !receivedChange && snapshot === generation;
        const readSnapshot = () => {
            if (!active || this.disposed || receivedChange)
                return;
            clearRetry();
            const generation = ++snapshot;
            const attempt = (retry) => {
                if (!eligible(generation))
                    return;
                void read().then((value) => { if (eligible(generation))
                    listener(value); }, (error) => {
                    const delay = HOST_SNAPSHOT_RETRY_DELAYS_MS[retry];
                    if (!eligible(generation) || delay === undefined || this.transport() !== 'iframe'
                        || !(error instanceof Error) || error.message !== BROKER_BUSY_ERROR)
                        return;
                    timer = setTimeout(() => {
                        timer = null;
                        attempt(retry + 1);
                    }, delay);
                }).catch(() => undefined);
            };
            attempt(0);
        };
        const notify = (data) => {
            if (typeof data !== 'string')
                return;
            receivedChange = true;
            clearRetry();
            listener(data);
        };
        let unsubscribe = () => undefined;
        try {
            if (this.transport() === 'iframe') {
                unsubscribe = this.subscribeWithObserver(topic, notify, {
                    ready: readSnapshot,
                    unavailable: readSnapshot,
                    shouldRetry: () => active,
                });
            }
            else {
                unsubscribe = this.subscribe(topic, notify);
                readSnapshot();
            }
        }
        catch {
            // Older transports without host-event support still deliver a snapshot.
            readSnapshot();
        }
        const cleanup = () => {
            if (!active)
                return;
            active = false;
            this.subscriptions.delete(cleanup);
            clearRetry();
            unsubscribe();
        };
        if (this.disposed)
            cleanup();
        else
            this.subscriptions.add(cleanup);
        return cleanup;
    }
    subscribe(event, listener) {
        return this.subscribeWithObserver(event, listener, event === HOST_TOUR_START_TOPIC ? {
            ready: this.flushGuideAnnouncement,
            shouldRetry: () => Boolean(this.pendingGuides?.length),
        } : undefined);
    }
    subscribeWithObserver(event, listener, observer) {
        if (this.disposed || this.transport() === 'unavailable')
            return () => undefined;
        let active = true;
        const notify = (data) => {
            if (active)
                listener(data);
        };
        let unsubscribe;
        if (this.native) {
            unsubscribe = this.native.events.subscribe([event], (name, data) => {
                if (name === event)
                    notify(data);
            });
        }
        else {
            unsubscribe = this.subscribeFrame(event, notify, observer);
        }
        const cleanup = () => {
            if (!active)
                return;
            active = false;
            this.subscriptions.delete(cleanup);
            unsubscribe();
        };
        this.subscriptions.add(cleanup);
        // A synchronous host notification may have disposed this client.
        if (this.disposed)
            cleanup();
        return cleanup;
    }
    subscribeFrame(event, listener, observer) {
        let watchers = this.listeners.get(event);
        if (!watchers) {
            watchers = new Set();
            this.listeners.set(event, watchers);
        }
        watchers.add(listener);
        const release = frameTopicRegistry(window).acquire(event, observer);
        const frameWatchers = watchers;
        return () => {
            frameWatchers.delete(listener);
            if (frameWatchers.size === 0)
                this.listeners.delete(event);
            release();
        };
    }
}
export function createBrokerClient() {
    return new PluginBroker();
}
