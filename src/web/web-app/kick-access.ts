import { ref, watch, type Ref } from 'vue';
import { authorizeKick, kickChannel } from './api/kick.ts';
import { WebBackendError, type WebBackendClient } from './api/backend-client.ts';
import type { LivePlatform } from './api/discovery.ts';
import type { WebAppCopy } from './copy.ts';

export function useKickAccess(client: WebBackendClient, platform: Ref<LivePlatform>, handle: Ref<string>,
  status: Ref<string>, copy: Ref<WebAppCopy>, connect: () => Promise<void>) {
  const channel = ref('');
  const pending = ref(false);
  let current: AbortController | undefined;

  function cancel() {
    current?.abort();
    current = undefined;
    pending.value = false;
  }

  async function change(action: 'inspect' | 'grant' | 'revoke') {
    cancel();
    const request = new AbortController();
    current = request;
    pending.value = action !== 'inspect';
    try {
      let slug: string | null = null;
      if (action === 'grant') slug = await authorizeKick(client, request.signal);
      else if (action === 'revoke') await client.kickAuthorization('DELETE', request.signal);
      else slug = kickChannel(await client.kickAuthorization('GET', request.signal));
      if (current !== request) return;
      channel.value = slug ?? '';
      if (action === 'inspect') return;
      handle.value = channel.value;
      status.value = '';
    } catch (error) {
      if (current !== request) return;
      if (error instanceof WebBackendError && error.status === 503) status.value = copy.value.kickUnavailable;
      else if (error instanceof WebBackendError && error.status === 429) status.value = copy.value.tooMany;
      else if (action !== 'inspect') status.value = copy.value.kickFailed;
      return;
    } finally {
      if (current === request) {
        current = undefined;
        pending.value = false;
      }
    }
    if (action === 'grant') await connect();
  }

  watch(platform, value => {
    cancel();
    channel.value = '';
    handle.value = '';
    status.value = '';
    if (value === 'kick') void change('inspect');
  }, { flush: 'sync' });

  return { channel, pending, change, cancel };
}
