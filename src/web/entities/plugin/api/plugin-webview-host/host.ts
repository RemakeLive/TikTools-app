/** Broker backend and the host side of one plugin webview frame. */

import { isPlainRecord } from '@/shared/api/control-wire.ts';
import type { ControlClient } from '@/shared/api/control-client.ts';
import type { JsonObject } from '@shared/json.ts';
import { optionContext } from '../../lib/plugin-options.ts';
import {
  BROKER_API_VERSION,
  BROKER_METHODS,
  isHostEventTopic,
  type BrokerBackend,
  type BrokerEvent,
  type BrokerMethod,
  type BrokerResponse,
  type MediaPickOptions,
} from './broker-contract.ts';
import {
  announceGuides,
  flushTourStart,
  registerLiveGuideHost,
  unregisterLiveGuideHost,
  withdrawLiveGuideHost,
  type PluginGuideAnnouncement,
} from './guide-announcements.ts';

export function controlBackend(
  pluginId: string,
  control: ControlClient,
  locale: () => string,
  theme: () => string,
): BrokerBackend {
  return {
    async getSettings(signal?: AbortSignal): Promise<Record<string, unknown>> {
      const result = await control.call<{ values?: Record<string, unknown> }>(
        'plugins.settings.get',
        { pluginId }, { signal },
      );
      return result.values ?? {};
    },
    async setSettings(values: Record<string, unknown>, signal?: AbortSignal): Promise<Record<string, unknown>> {
      const result = await control.call<{ values?: Record<string, unknown> }>(
        'plugins.settings.set',
        { pluginId, values }, { signal },
      );
      return result.values ?? {};
    },
    async executeAction(action: string, config: Record<string, unknown>, signal?: AbortSignal): Promise<unknown> {
      return control.call('plugins.action.execute', {
        actionType: action,
        config,
        live: true,
        pluginId,
      }, { signal });
    },
    async getOptions(
      source: string,
      refresh: boolean,
      context?: JsonObject,
      signal?: AbortSignal,
    ): Promise<{ options: unknown[]; selected: string | null }> {
      const params: Record<string, unknown> = { source, refresh, pluginId };
      const cleanContext = optionContext(context);
      if (cleanContext) params.context = cleanContext;
      const result = await control.call<{ options?: unknown[]; selected?: string | null }>(
        'plugins.options',
        params, { signal },
      );
      return {
        options: Array.isArray(result.options) ? result.options : [],
        selected: typeof result.selected === 'string' ? result.selected : null,
      };
    },
    async pickMedia(options: MediaPickOptions, signal?: AbortSignal): Promise<unknown> {
      return control.call('media.pick', { ...options }, { signal });
    },
    async getLocale(): Promise<string> {
      return locale();
    },
    async getTheme(): Promise<string> {
      return theme();
    },
  };
}

export interface PluginWebviewHostOptions {
  pluginId: string;
  backend: BrokerBackend;
  postToFrame: (envelope: BrokerResponse | BrokerEvent) => void;
  subscribeTopic?: (topic: string, listener: (data: unknown) => void) => () => void;
  /** Watches a host event topic (host.locale/host.theme). Must be provided
   * for host topics to emit; without it such subscriptions are accepted but
   * stay silent, matching hosts with a static locale/theme. */
  watchHost?: (topic: string, listener: (data: unknown) => void) => () => void;
  onError?: (message: string) => void;
  requestTimeoutMs?: number;
}

type BackendMethod = Exclude<BrokerMethod, 'events.unsubscribe' | 'guides.announce'>;

function isBrokerMethod(method: unknown): method is BrokerMethod {
  return typeof method === 'string' && BROKER_METHODS.includes(method);
}

interface PendingRequest {
  timer: ReturnType<typeof setTimeout> | null;
  expired: boolean;
  controller: AbortController;
}

const MAX_OUTSTANDING = 128;
const MAX_TOPICS = 32;
const MAX_EXTENSIONS = 32;
const MAX_GUIDE_STEPS = 32;
const REQUEST_TIMEOUT_MS = 30_000;
const MAX_ID_LENGTH = 128;
const MAX_TOPIC_LENGTH = 128;
const MAX_ACTION_LENGTH = 256;
const MAX_SOURCE_LENGTH = 512;
const HOST_TOUR_START_TOPIC = 'host.tour-start';

const developmentHosts = new Set<PluginWebviewHost>();
export function pluginHostDiagnostics() {
  let pending = 0, timers = 0, subscriptions = 0;
  for (const host of developmentHosts) {
    const snapshot = host.diagnostics(); pending += snapshot.pending; timers += snapshot.timers; subscriptions += snapshot.subscriptions;
  }
  return { hosts: developmentHosts.size, pending, timers, subscriptions };
}

export class PluginWebviewHost {
  private readonly options: PluginWebviewHostOptions;
  private readonly frameWindow: WindowProxy | null;
  private readonly topics = new Map<string, () => void>();
  private disposed = false;
  private readonly outstanding = new Set<PendingRequest>();

  diagnostics(): { pending: number; timers: number; subscriptions: number } {
    return { pending: this.outstanding.size, timers: [...this.outstanding].filter((entry) => entry.timer !== null).length, subscriptions: this.topics.size };
  }

  constructor(frameWindow: WindowProxy | null, options: PluginWebviewHostOptions) {
    this.frameWindow = frameWindow;
    this.options = options;
    if (import.meta.env?.DEV) developmentHosts.add(this);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    developmentHosts.delete(this);
    unregisterLiveGuideHost(this.options.pluginId, this);
    for (const unsubscribe of this.topics.values()) unsubscribe();
    this.topics.clear();
    for (const entry of this.outstanding) {
      if (entry.timer !== null) clearTimeout(entry.timer);
      entry.timer = null;
      entry.controller.abort();
    }
    this.outstanding.clear();
  }

  pushEvent(event: string, data: unknown): boolean {
    if (!this.topics.has(event)) return false;
    this.options.postToFrame({ apiVersion: BROKER_API_VERSION, event, data });
    return true;
  }

  async handleFrameMessage(data: unknown, source: MessageEventSource | null): Promise<void> {
    if (this.disposed) return;
    if (!this.frameWindow || source !== this.frameWindow) return;
    if (!isPlainRecord(data)) return;
    const envelope = data;
    if (envelope.apiVersion !== BROKER_API_VERSION) return;
    const id =
      typeof envelope.id === 'string' && envelope.id.length > 0 && envelope.id.length <= MAX_ID_LENGTH
        ? envelope.id
        : null;
    if (!id) return;
    const method = envelope.method;
    if (!isBrokerMethod(method)) {
      this.respond({ apiVersion: BROKER_API_VERSION, id, ok: false, error: `unknown broker method \`${String(method)}\`` });
      return;
    }
    const params = envelope.params;
    if (params !== undefined && !isPlainRecord(params)) {
      this.respond({ apiVersion: BROKER_API_VERSION, id, ok: false, error: 'broker params must be an object' });
      return;
    }
    const claimed = params?.pluginId;
    if (claimed !== undefined && claimed !== this.options.pluginId) {
      this.respond({
        apiVersion: BROKER_API_VERSION,
        id,
        ok: false,
        error: 'pluginId does not match the owning plugin',
      });
      return;
    }
    const validParams = params ?? {};
    const topics = validParams.topics;
    const tourReadiness = method === 'events.subscribe' && Array.isArray(topics)
      && topics.length === 1 && topics[0] === HOST_TOUR_START_TOPIC;
    // These bounded operations only update this frame's subscriptions or guide
    // catalog. The dedicated tour watch cannot reserve plugin event or RPC work.
    if (method === 'events.unsubscribe' || method === 'guides.announce' || tourReadiness) {
      try {
        if (method === 'guides.announce') {
          this.announceGuideCatalog(validParams);
        } else {
          const names = this.eventTopics(validParams);
          if (tourReadiness) this.ensureSubscriptionCapacity(names);
          this.applySubscription(names, tourReadiness);
        }
        this.respond({ apiVersion: BROKER_API_VERSION, id, ok: true, result: true });
      } catch (error) {
        this.respondError(id, error);
      }
      return;
    }
    if (this.outstanding.size >= MAX_OUTSTANDING) {
      this.respond({ apiVersion: BROKER_API_VERSION, id, ok: false, error: 'plugin broker admission full' });
      return;
    }
    const entry: PendingRequest = { timer: null, expired: false, controller: new AbortController() };
    this.outstanding.add(entry);
    entry.timer = setTimeout(() => {
      entry.timer = null;
      entry.expired = true;
      this.respond({ apiVersion: BROKER_API_VERSION, id, ok: false, error: 'plugin broker deadline exceeded; operation may still complete' });
      entry.controller.abort();
    }, this.options.requestTimeoutMs ?? REQUEST_TIMEOUT_MS);
    try {
      const result = await this.route(method, validParams, entry.controller.signal);
      if (this.disposed || entry.expired) return;
      if (result.effect === 'subscribed') {
        this.ensureSubscriptionCapacity(result.topics);
        this.applySubscription(result.topics, true);
      }
      this.respond({ apiVersion: BROKER_API_VERSION, id, ok: true, result: result.value });
    } catch (error) {
      if (this.disposed || entry.expired) return;
      this.respondError(id, error);
    } finally {
      if (entry.timer !== null) clearTimeout(entry.timer);
      this.outstanding.delete(entry);
    }
  }

  private respond(response: BrokerResponse): void {
    if (!this.disposed) this.options.postToFrame(response);
  }

  private respondError(id: string, error: unknown): void {
    const message = error instanceof Error ? error.message : String(error);
    this.options.onError?.(message);
    this.respond({ apiVersion: BROKER_API_VERSION, id, ok: false, error: message });
  }

  private eventTopics(params: Record<string, unknown>): string[] {
    const topics = params.topics;
    if (!Array.isArray(topics) || topics.length === 0 || topics.length > MAX_TOPICS) {
      throw new Error(`events subscription needs 1..=${MAX_TOPICS} topics`);
    }
    const names: string[] = [];
    for (const topic of topics) {
      if (typeof topic !== 'string' || topic.length === 0 || topic.length > MAX_TOPIC_LENGTH
        || (!topic.startsWith('plugin.') && !isHostEventTopic(topic))) {
        throw new Error('event topics are plugin.* names or host locale/theme topics');
      }
      names.push(topic);
    }
    return names;
  }

  private announceGuideCatalog(params: Record<string, unknown>): void {
    const guides = params.guides;
    if (!Array.isArray(guides) || guides.length > 16) {
      throw new Error('guides.announce needs an array of at most 16 guides');
    }
    const clean: PluginGuideAnnouncement[] = [];
    for (const entry of guides) {
      if (!isPlainRecord(entry)) {
        throw new Error('guides.announce entries need id/title/description');
      }
      const record = entry;
      if (
        typeof record.id !== 'string' || !/^[a-z0-9-]{1,64}$/.test(record.id)
        || typeof record.title !== 'string' || record.title.length === 0 || record.title.length > 120
        || typeof record.description !== 'string' || record.description.length > 400
      ) {
        throw new Error('guides.announce entries need id/title/description');
      }
      clean.push({
        id: record.id,
        title: record.title,
        description: record.description,
        steps: typeof record.steps === 'number' && record.steps > 0 ? Math.min(Math.floor(record.steps), MAX_GUIDE_STEPS) : 1,
      });
    }
    const pluginId = this.options.pluginId;
    if (clean.length === 0) {
      withdrawLiveGuideHost(pluginId, this);
      return;
    }
    registerLiveGuideHost(pluginId, this);
    announceGuides(pluginId, clean);
    flushTourStart(pluginId);
  }

  private ensureSubscriptionCapacity(topics: string[]): void {
    if (new Set([...this.topics.keys(), ...topics]).size > MAX_TOPICS) {
      throw new Error('plugin broker subscription capacity exhausted');
    }
  }

  private applySubscription(topics: string[], subscribe: boolean): void {
    for (const topic of topics) {
      if (subscribe) {
        if (this.topics.has(topic)) continue;
        const subscribeTopic = isHostEventTopic(topic) ? this.options.watchHost : this.options.subscribeTopic;
        this.topics.set(
          topic,
          subscribeTopic ? subscribeTopic(topic, (data) => this.pushEvent(topic, data)) : () => undefined,
        );
      } else {
        this.topics.get(topic)?.();
        this.topics.delete(topic);
      }
    }
  }

  private async route(
    method: BackendMethod,
    params: Record<string, unknown>,
    signal: AbortSignal,
  ): Promise<{ value: unknown; effect?: 'subscribed'; topics: string[] }> {
    const backend = this.options.backend;
    switch (method) {
      case 'settings.get':
        return { value: await backend.getSettings(signal), topics: [] };
      case 'settings.set': {
        const values = params.values;
        if (!isPlainRecord(values)) {
          throw new Error('settings.set needs a values object');
        }
        return { value: await backend.setSettings(values, signal), topics: [] };
      }
      case 'actions.execute': {
        const action = params.action;
        if (typeof action !== 'string' || action.length === 0 || action.length > MAX_ACTION_LENGTH) {
          throw new Error('actions.execute needs an action name');
        }
        const config = params.config;
        if (config !== undefined && !isPlainRecord(config)) {
          throw new Error('actions.execute needs a config object');
        }
        return {
          value: await backend.executeAction(action, config ?? {}, signal),
          topics: [],
        };
      }
      case 'options.get': {
        const source = params.source;
        if (typeof source !== 'string' || source.length === 0 || source.length > MAX_SOURCE_LENGTH) {
          throw new Error('options.get needs an option source');
        }
        let context: JsonObject | undefined;
        if (params.context !== undefined) {
          if (!isPlainRecord(params.context)) {
            throw new Error('options.get context must be an object');
          }
          context = optionContext(params.context) ?? {};
        }
        return {
          value: await backend.getOptions(source, params.refresh === true, context, signal),
          topics: [],
        };
      }
      case 'events.subscribe': {
        const topics = this.eventTopics(params);
        this.ensureSubscriptionCapacity(topics);
        return { value: true, effect: 'subscribed', topics };
      }
      case 'media.pick': {
        const options: MediaPickOptions = {};
        for (const key of ['mode', 'kind', 'title', 'initialDirectory'] as const) {
          const value = params[key];
          if (value !== undefined) {
            if (typeof value !== 'string') throw new Error(`media.pick ${key} must be a string`);
            options[key] = value;
          }
        }
        if (params.extensions !== undefined) {
          if (!Array.isArray(params.extensions) || params.extensions.length > MAX_EXTENSIONS) {
            throw new Error(`media.pick extensions must be an array of at most ${MAX_EXTENSIONS} entries`);
          }
          const extensions: string[] = [];
          for (const extension of params.extensions) {
            if (typeof extension !== 'string') throw new Error('media.pick extensions must be strings');
            extensions.push(extension);
          }
          options.extensions = extensions;
        }
        return { value: await backend.pickMedia(options, signal), topics: [] };
      }
      case 'host.locale':
        return { value: await backend.getLocale(), topics: [] };
      case 'host.theme':
        return { value: await backend.getTheme(), topics: [] };
    }
  }
}
