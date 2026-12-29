import { ref, watch, type Ref } from 'vue';
import { authorizeKick, kickChannel } from './api/kick.ts';
import { WebBackendError, type WebBackendClient } from './api/backend-client.ts';
import { validKickHandle, type LivePlatform } from './api/discovery.ts';
import type { AccountStorage } from './session-storage.ts';
import type { WebAppCopy } from './copy.ts';

export function useKickAccess(client: WebBackendClient, platform: Ref<LivePlatform>, handle: Ref<string>,
  status: Ref<string>, copy: Ref<WebAppCopy>, connect: () => Promise<void>, storage: AccountStorage) {
  const saved = 'studio-kick-channel';
  const resume = 'studio-kick-resume';
  const channel = ref('');
  const autoConnect = ref(false);
  let restoring = false;
  let edited = false;
  watch(handle, () => { edited = true; }, { flush: 'sync' });

  function remember(slug: string) {
    storage.setItem(saved, slug);
    if (autoConnect.value && slug === channel.value) storage.setItem(resume, slug);
    else pause();
  }

  function pause() {
    storage.removeItem(resume);
  }

  function forget() {
    autoConnect.value = false;
    storage.removeItem(saved);
    pause();
  }

  function restore() {
    if (!validKickHandle(storage.getItem(saved))) return;
    restoring = true;
    platform.value = 'kick';
    restoring = false;
  }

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
    const resumeChannel = restoring && storage.getItem(resume) === handle.value ? handle.value : null;
    if (restoring) pause();
    pending.value = action !== 'inspect';
    try {
      let slug: string | null = null;
      if (action === 'grant') slug = await authorizeKick(client, request.signal);
      else if (action === 'revoke') await client.kickAuthorization('DELETE', request.signal);
      else slug = kickChannel(await client.kickAuthorization('GET', request.signal));
      if (current !== request) return;
      channel.value = slug ?? '';
      if (action === 'inspect') {
        if (edited || !slug || (handle.value && handle.value !== slug)) return;
        handle.value = slug;
        if (slug !== resumeChannel) return;
        autoConnect.value = true;
      } else {
        if (action === 'revoke') forget();
        handle.value = channel.value;
        status.value = '';
      }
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
    if (action !== 'revoke') await connect();
  }

  watch(platform, value => {
    cancel();
    channel.value = '';
    handle.value = '';
    status.value = '';
    autoConnect.value = false;
    if (value === 'kick') {
      const last = storage.getItem(saved);
      if (validKickHandle(last)) handle.value = last;
      edited = false;
      void change('inspect');
    }
  }, { flush: 'sync' });

  return { channel, pending, autoConnect, change, cancel, remember, restore, pause, forget };
}
