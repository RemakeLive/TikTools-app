import { registerRelayFields } from './relay-fields.ts';
import type { App } from 'vue';
import { syncLocaleWithHostKey } from '@/shared/i18n/locale-store.ts';
import { ControlCallError, createControlClient, type ControlClient } from '@/shared/api/control-client.ts';
import { configureAppStorage, memoryStorage } from '@/shared/lib/app-storage.ts';
import type { HostedAutomation } from './hosted-automation.ts';

const hosts = new WeakMap<ControlClient, { current?: HostedAutomation; notify(topic: string, data: unknown): void }>();

export function hostedControl(client: ControlClient) {
  const host = hosts.get(client);
  if (!host) throw new Error('Hosted control transport missing.');
  return host;
}

/** Only the account adapter handles these requests. Never fall back to ambient window.ipc. */
export function createHostedClient() {
  const storage = { local: memoryStorage(), session: memoryStorage() };
  configureAppStorage(kind => storage[kind]);
  let receive: ((message: string) => void) | undefined;
  const host: ReturnType<typeof hostedControl> = {
    notify(topic, data) { receive?.(JSON.stringify({ method: 'event', params: { topic, data } })); },
  };
  const client = createControlClient({
    transport: {
      attach(handler) { receive = handler; },
      detach() { receive = undefined; host.current?.close(); host.current = undefined; },
      send(raw) {
        const session = host.current;
        if (!session) throw new Error('Sign in to use the web workspace.');
        const { id, method, params, meta } = JSON.parse(raw);
        function reply(value: object) {
          const response = session === host.current ? { id, ...value } : { id, error: { code: 'cancelled', message: 'Session closed.' } };
          receive?.(JSON.stringify({ type: 'rpc-response', response }));
        }
        void session.request(method, params, meta).then(reply, failure => {
          const error = failure instanceof ControlCallError ? failure : new ControlCallError('unavailable', 'Cloud request failed.');
          reply({ error: { code: error.code, message: error.message, data: error.data } });
        });
      },
    },
  });
  hosts.set(client, host);
  client.attach();
  return client;
}

export function configureHostedWorkspace(app: App) {
  app.onUnmount(registerRelayFields());
  app.provide(syncLocaleWithHostKey, false);
}
