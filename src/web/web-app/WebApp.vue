<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseCheckbox from '@/shared/ui/checkbox/BaseCheckbox.vue';
import BaseSegmented from '@/shared/ui/segmented/BaseSegmented.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import { detectLocale } from '@/shared/i18n/locale-preference.ts';
import { isLocale, type Locale } from '@/shared/i18n/supported-locales.ts';
import { webAppCopy } from './copy.ts';
import { DESKTOP_DOWNLOAD_URL, overlayRelayOrigin } from './origins.ts';
import { overlayPlayerUrl, WebBackendClient, type CloudRecord, type OverlayToken } from './api/backend-client.ts';
import { connectWebLive } from './api/live-client.ts';
import { copyText } from './clipboard.ts';
import { createLiveSessionController } from './live-session.ts';
import { applyWebTheme, isWebThemePreference } from './theme.ts';
import {
  mergeCatalogTargets,
  pluginInstallable,
  pluginSupportsWeb,
  STAGE_ALERTS_PLUGIN_ID,
  WEB_PLUGIN_CATALOG,
  type WebPluginListing,
} from './plugins.ts';

const locale = computed<Locale>(() => {
  const requested = new URLSearchParams(location.search).get('locale');
  return isLocale(requested) ? requested : detectLocale();
});
const t = computed(() => webAppCopy[locale.value]);
const client = new WebBackendClient();
let account = 0;
const saving = ref(false);
const email = ref('');
const password = ref('');
const signedIn = ref(false);
const busy = ref(false);
const status = ref('');
const theme = ref<'light' | 'dark' | 'system'>('system');
const reducedMotion = ref(false);
const preferenceRevision = ref(0);
const documents = ref<CloudRecord[]>([]);
const liveHandle = ref('');
const liveConnected = ref(false);
const liveEvents = ref<string[]>([]);
const liveBusy = ref(false);
const catalog = ref<WebPluginListing[]>([...WEB_PLUGIN_CATALOG]);
const installed = reactive(new Set<string>());
const overlayToken = ref<OverlayToken>();
const overlayBusy = ref(false);
const overlayUrl = ref('');
const copied = ref(false);
const pluginReady = ref(false);
const live = createLiveSessionController();
const overlayUrlField = ref<{ focus(): void; select(): void }>();
const overlayId = 'stage-alerts';
const sessionKey = 'tiktools-web-session';
const pluginSrc = new URL('plugin.html', document.baseURI).href;
const themeOptions = computed(() => [
  { value: 'light', label: t.value.themeLight },
  { value: 'dark', label: t.value.themeDark },
  { value: 'system', label: t.value.themeSystem },
]);

function demoHref(): string {
  return new URL('../demo/', document.baseURI).href;
}

async function refreshDocuments(owner: number): Promise<void> {
  const records = await client.listDocuments();
  if (owner !== account) return;
  documents.value = records;
  const preferences = documents.value.find((record) => record.id === 'preferences');
  if (preferences?.document.schema === 'preferences/v1') {
    preferenceRevision.value = preferences.revision;
    if (isWebThemePreference(preferences.document.theme)) {
      theme.value = preferences.document.theme;
    }
    reducedMotion.value = preferences.document.reduced_motion === true;
  } else {
    preferenceRevision.value = 0;
  }
}

async function loadWorkspace(owner: number): Promise<void> {
  const [, listings] = await Promise.all([refreshDocuments(owner), client.listWebPlugins()]);
  if (owner !== account) return;
  catalog.value = mergeCatalogTargets(WEB_PLUGIN_CATALOG, listings);
  signedIn.value = true;
  status.value = '';
}

async function signIn(): Promise<void> {
  if (busy.value) return;
  const owner = ++account;
  busy.value = true;
  status.value = t.value.signingIn;
  try {
    const session = await client.login(email.value, password.value);
    password.value = '';
    sessionStorage.setItem(sessionKey, session.token);
    await loadWorkspace(owner);
  } catch (error) {
    resetWorkspace();
    status.value = error instanceof Error && error.message.includes('reached')
      ? t.value.backendUnavailable
      : t.value.loginFailed;
  } finally {
    busy.value = false;
  }
}

function clearLiveState(): void {
  live.disconnect();
  liveConnected.value = false;
  liveHandle.value = '';
  liveEvents.value = [];
  liveBusy.value = false;
}

function resetWorkspace(): void {
  account += 1;
  clearLiveState();
  client.setSession(undefined);
  saving.value = false;
  preferenceRevision.value = 0;
  theme.value = 'system';
  reducedMotion.value = false;
  status.value = '';
  catalog.value = [...WEB_PLUGIN_CATALOG];
  sessionStorage.removeItem(sessionKey);
  signedIn.value = false;
  documents.value = [];
  overlayToken.value = undefined;
  overlayUrl.value = '';
  copied.value = false;
  installed.clear();
  pluginReady.value = false;
}

async function signOut(): Promise<void> {
  if (overlayBusy.value || busy.value) return;
  busy.value = true;
  const logout = client.logout();
  resetWorkspace();
  await logout.catch(() => undefined);
  busy.value = false;
}

async function savePreferences(): Promise<void> {
  if (saving.value || !signedIn.value) return;
  const owner = account;
  saving.value = true;
  try {
    const record = await client.putDocument('preferences', preferenceRevision.value, {
      schema: 'preferences/v1',
      theme: theme.value,
      reduced_motion: reducedMotion.value,
    });
    if (owner !== account) return;
    preferenceRevision.value = record.revision;
    documents.value = [...documents.value.filter(item => item.id !== record.id), record];
    status.value = t.value.preferencesSaved;
  } catch {
    if (owner === account) status.value = t.value.preferencesFailed;
  } finally {
    if (owner === account) saving.value = false;
  }
}

async function connectLive(): Promise<void> {
  if (liveBusy.value || !signedIn.value) return;
  const owner = account;
  disconnectLive();
  liveBusy.value = true;
  status.value = t.value.liveConnecting;
  try {
    const connected = await live.connect(
      isCurrent => connectWebLive(liveHandle.value.trim(), (events) => {
        if (!isCurrent()) return;
        liveEvents.value = [...events.map((event) => event.text || event.kind), ...liveEvents.value].slice(0, 40);
      }),
      () => {
        liveConnected.value = false;
        liveEvents.value = [];
      },
    );
    if (!connected) return;
    liveConnected.value = true;
    status.value = '';
  } catch {
    if (owner !== account) return;
    disconnectLive();
    status.value = t.value.liveFailed;
  } finally {
    if (owner === account) liveBusy.value = false;
  }
}

function disconnectLive(): void {
  live.disconnect();
  liveConnected.value = false;
  liveEvents.value = [];
}

function setOverlayToken(value?: OverlayToken): void {
  overlayToken.value = value;
  overlayUrl.value = value ? overlayPlayerUrl(value.token, overlayRelayOrigin()) : '';
  copied.value = false;
}

async function withOverlay(task: () => Promise<void>): Promise<void> {
  if (overlayBusy.value || !signedIn.value) return;
  overlayBusy.value = true;
  status.value = '';
  try {
    await task();
  } catch {
    status.value = t.value.overlayFailed;
  } finally {
    overlayBusy.value = false;
  }
}

async function ensureOverlayToken(): Promise<void> {
  if (!overlayToken.value) setOverlayToken(await client.issueOverlayToken(overlayId));
}

async function installPlugin(listing: WebPluginListing): Promise<void> {
  if (!pluginInstallable(listing)) return;
  await withOverlay(async () => {
    if (listing.id === STAGE_ALERTS_PLUGIN_ID) await ensureOverlayToken();
    installed.add(listing.id);
  });
}

async function copyOverlay(): Promise<void> {
  await ensureOverlayToken();
  copied.value = await copyText(overlayUrl.value);
  if (copied.value) return;
  status.value = t.value.copyFailed;
  overlayUrlField.value?.focus();
  overlayUrlField.value?.select();
}

async function sendTest(): Promise<void> {
  await ensureOverlayToken();
  await client.publishOverlaySignal(overlayId, { kind: 'test', text: 'Test alert' });
  const frame = document.querySelector<HTMLIFrameElement>('iframe[data-plugin-frame]');
  frame?.contentWindow?.postMessage({ type: 'stage-alerts:preview', text: 'Test alert' }, '*');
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

function onPluginMessage(event: MessageEvent): void {
  if (event.origin !== 'null' || !event.data || event.data.type !== 'stage-alerts:ready') return;
  const frame = document.querySelector<HTMLIFrameElement>('iframe[data-plugin-frame]');
  if (frame && event.source === frame.contentWindow) pluginReady.value = true;
}

window.addEventListener('message', onPluginMessage);
onMounted(() => {
  const saved = sessionStorage.getItem(sessionKey);
  if (!saved) return;
  busy.value = true;
  client.setSession(saved);
  void loadWorkspace(++account).catch(resetWorkspace).finally(() => {
    busy.value = false;
  });
});

function syncMotion(): void {
  document.documentElement.toggleAttribute('data-reduced-motion', reducedMotion.value);
  for (const frame of document.querySelectorAll<HTMLIFrameElement>('iframe.web-frame')) {
    frame.contentWindow?.postMessage({ type: 'stage-alerts:motion', reduced: reducedMotion.value }, '*');
  }
}
watch(reducedMotion, syncMotion, { immediate: true });
watch(theme, (value) => applyWebTheme(value), { immediate: true });
onBeforeUnmount(() => {
  window.removeEventListener('message', onPluginMessage);
  live.disconnect();
});
</script>

<template>
  <div class="web-app" data-web-app="true">
    <header>
      <h1>{{ t.title }}</h1>
      <p>{{ t.subtitle }}</p>
      <p><a :href="demoHref()">{{ t.demoLink }}</a></p>
      <p class="web-status" role="status">{{ status }}</p>
    </header>

    <section v-if="!signedIn" class="web-panel">
      <h2>{{ t.signIn }}</h2>
      <form class="web-row" @submit.prevent="signIn">
        <label class="web-field">{{ t.email }}
          <BaseTextField v-model="email" type="email" :aria-label="t.email" />
        </label>
        <label class="web-field">{{ t.password }}
          <BaseTextField v-model="password" type="password" :aria-label="t.password" />
        </label>
        <BaseButton variant="primary" type="submit" :disabled="busy">{{ t.signIn }}</BaseButton>
      </form>
    </section>

    <template v-else>
      <section class="web-panel">
        <div class="web-row">
          <h2>{{ t.preferences }}</h2>
          <BaseButton :disabled="overlayBusy" @click="signOut">{{ t.signOut }}</BaseButton>
        </div>
        <div class="web-row">
          <div class="web-field">{{ t.theme }}
            <BaseSegmented v-model="theme" :options="themeOptions" />
          </div>
          <BaseCheckbox v-model="reducedMotion">{{ t.reducedMotion }}</BaseCheckbox>
          <BaseButton variant="primary" :disabled="saving" @click="savePreferences">{{ t.savePreferences }}</BaseButton>
        </div>
      </section>

      <section class="web-panel">
        <h2>{{ t.documents }}</h2>
        <p v-if="!documents.length" class="web-empty">{{ t.documentsEmpty }}</p>
        <ul v-else>
          <li v-for="record in documents" :key="record.id">{{ record.id }} · r{{ record.revision }}</li>
        </ul>
      </section>

      <section class="web-panel">
        <h2>{{ t.live }}</h2>
        <p v-if="!liveConnected" class="web-empty" data-live-empty="true">{{ t.liveEmpty }}</p>
        <div class="web-row">
          <label class="web-field">{{ t.liveHandle }}
            <BaseTextField v-model="liveHandle" :aria-label="t.liveHandle" />
          </label>
          <BaseButton variant="primary" :disabled="liveBusy || !liveHandle.trim()" @click="connectLive">
            {{ t.liveConnect }}
          </BaseButton>
          <BaseButton :disabled="!liveConnected" @click="disconnectLive">{{ t.liveDisconnect }}</BaseButton>
        </div>
        <p v-if="liveConnected && !liveEvents.length" class="web-empty">{{ t.liveEventsEmpty }}</p>
        <ul v-else-if="liveEvents.length">
          <li v-for="(event, index) in liveEvents" :key="index">{{ event }}</li>
        </ul>
      </section>

      <section class="web-panel">
        <h2>{{ t.plugins }}</h2>
        <p>{{ t.openDesktop }}</p>
        <article
          v-for="plugin in catalog"
          :key="plugin.id"
          class="web-plugin"
          :data-plugin-id="plugin.id"
          :data-locked="pluginSupportsWeb(plugin) ? 'false' : 'true'"
        >
          <strong>{{ plugin.title }}</strong>
          <p>{{ plugin.summary }}</p>
          <template v-if="pluginInstallable(plugin)">
            <BaseButton :disabled="overlayBusy || installed.has(plugin.id)" @click="installPlugin(plugin)">
              {{ installed.has(plugin.id) ? t.installed : t.install }}
            </BaseButton>
          </template>
          <template v-else-if="pluginSupportsWeb(plugin)">
            <p>{{ t.declarativeUnavailable }}</p>
            <BaseButton disabled>{{ t.install }}</BaseButton>
          </template>
          <template v-else>
            <p>{{ t.desktopOnly }}</p>
            <a :href="DESKTOP_DOWNLOAD_URL">{{ t.downloadDesktop }}</a>
            <BaseButton disabled>{{ t.install }}</BaseButton>
          </template>
        </article>
      </section>

      <section v-if="installed.has(STAGE_ALERTS_PLUGIN_ID)" class="web-panel" data-stage-alerts="true">
        <h2>{{ t.stageAlerts }}</h2>
        <p>{{ t.overlayHint }}</p>
        <div class="web-row">
          <span data-overlay-test="true"><BaseButton variant="primary" :disabled="overlayBusy" @click="withOverlay(sendTest)">{{ t.test }}</BaseButton></span>
          <span data-overlay-copy="true">
            <BaseButton :disabled="overlayBusy" @click="withOverlay(copyOverlay)">{{ copied ? t.copied : t.copyOverlay }}</BaseButton>
          </span>
          <span data-overlay-rotate="true"><BaseButton :disabled="overlayBusy || !overlayToken" @click="withOverlay(rotateToken)">{{ t.rotateToken }}</BaseButton></span>
          <span data-overlay-revoke="true"><BaseButton :disabled="overlayBusy || !overlayToken" @click="withOverlay(revokeToken)">{{ t.revokeToken }}</BaseButton></span>
        </div>
        <div v-if="overlayUrl" data-overlay-url="true">
          <BaseTextField
            ref="overlayUrlField"
            :model-value="overlayUrl"
            readonly
            :aria-label="t.copyOverlay"
          />
        </div>
        <iframe
          data-plugin-frame="true"
          class="web-frame"
          @load="syncMotion"
          :title="t.pluginFrame"
          sandbox="allow-scripts"
          referrerpolicy="no-referrer"
          :src="pluginSrc"
        />
        <iframe
          v-if="overlayUrl"
          :key="overlayUrl"
          data-overlay-preview="true"
          class="web-frame"
          @load="syncMotion"
          :title="t.overlayPreview"
          referrerpolicy="no-referrer"
          :src="overlayUrl"
        />
        <small v-if="pluginReady">{{ t.installed }}</small>
      </section>
    </template>
  </div>
</template>
