import { ref, type Ref } from 'vue';
import type { Locale } from '@/shared/i18n/supported-locales.ts';
import { overlayPlayerUrl, type OverlayToken, type WebBackendClient } from './api/backend-client.ts';
import { copyText } from './clipboard.ts';
import type { WebAppCopy } from './copy.ts';
import { overlayRelayOrigin } from './origins.ts';
import type { stageSources } from './stage-sources.ts';

interface OverlaySessionOptions {
  client: WebBackendClient;
  sources: ReturnType<typeof stageSources>;
  account: () => number;
  signedIn: Ref<boolean>;
  projectId: Ref<string>;
  listening: Ref<boolean>;
  locale: Readonly<Ref<Locale>>;
  copy: Readonly<Ref<WebAppCopy>>;
  status: Ref<string>;
  selectForCopy: () => Promise<void> | undefined;
}

export function useOverlaySession(options: OverlaySessionOptions) {
  const { client, sources, account, signedIn, projectId, listening, locale, copy: t, status } = options;
  const outputReady = ref(false);
  const stageStatus = ref('');
  const overlayToken = ref<OverlayToken>();
  const overlayBusy = ref(false);
  const overlayUrl = ref('');
  const copied = ref(false);

  function setOverlayToken(value?: OverlayToken): void {
    listening.value = false;
    outputReady.value = false;
    overlayToken.value = value;
    overlayUrl.value = value ? overlayPlayerUrl(value.token, overlayRelayOrigin(), document.baseURI, locale.value) : '';
    copied.value = false;
    sources.remember(projectId.value, value);
  }

  async function withOverlay(task: () => Promise<void>): Promise<void> {
    if (overlayBusy.value || !signedIn.value) return;
    const owner = account();
    overlayBusy.value = true;
    status.value = '';
    stageStatus.value = '';
    try {
      await task();
    } catch {
      if (account() === owner) status.value = t.value.overlayFailed;
    } finally {
      if (account() === owner) overlayBusy.value = false;
    }
  }

  async function ensureOverlayToken(): Promise<void> {
    if (!overlayToken.value) setOverlayToken(await client.issueOverlayToken(projectId.value));
  }

  async function copyOverlay(): Promise<void> {
    await ensureOverlayToken();
    const owner = account();
    const success = await copyText(overlayUrl.value);
    if (owner !== account()) return;
    copied.value = success;
    if (copied.value) return;
    status.value = t.value.copyFailed;
    await options.selectForCopy();
  }

  async function rotateToken(): Promise<void> {
    if (!overlayToken.value) return;
    setOverlayToken(await client.rotateOverlayToken(overlayToken.value));
    status.value = t.value.overlayRotated;
  }

  async function revokeToken(): Promise<void> {
    if (!overlayToken.value) return;
    await client.revokeOverlayToken(overlayToken.value);
    setOverlayToken();
    status.value = t.value.overlayRevoked;
  }


  function resetOverlay(): void {
    stageStatus.value = '';
    outputReady.value = false;
    overlayBusy.value = false;
    overlayToken.value = undefined;
    overlayUrl.value = '';
    copied.value = false;
  }

  return {
    outputReady, stageStatus, overlayToken, overlayBusy, overlayUrl, copied,
    setOverlayToken, withOverlay, copyOverlay, rotateToken, revokeToken, resetOverlay,
  };
}
