<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import LiveConnectionFrame from '@/entities/connection/ui/LiveConnectionFrame.vue';
import BasePanel from '@/shared/ui/panel/BasePanel.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseCheckbox from '@/shared/ui/checkbox/BaseCheckbox.vue';
import BaseSegmented from '@/shared/ui/segmented/BaseSegmented.vue';
import IconDownload from '@/shared/ui/icon/icons/IconDownload.vue';
import IconLock from '@/shared/ui/icon/icons/IconLock.vue';
import IconUser from '@/shared/ui/icon/icons/IconUser.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import { useI18n } from 'vue-i18n';
import { isLocale } from '@/shared/i18n/supported-locales.ts';
import { webAppCopy } from './copy.ts';
import DesktopDownloadLink from './DesktopDownloadLink.vue';
import { overlayRelayOrigin } from './origins.ts';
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

const { locale: activeLocale } = useI18n();
const locale = computed(() => isLocale(activeLocale.value) ? activeLocale.value : 'en');
const loginOnly = parent !== window && new URLSearchParams(location.search).get('entry') === 'login';
const loginTheme = new URLSearchParams(location.search).get('theme');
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
  return new URL(`../demo/?locale=${locale.value}`, document.baseURI).href;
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
  if (loginOnly) {
    parent.postMessage('tiktools:workspace-ready', location.origin);
    return;
  }
  signedIn.value = true;
  status.value = '';
}

async function signIn(): Promise<void> {
  if (busy.value || !email.value.trim() || !password.value) return;
  const owner = ++account;
  busy.value = true;
  status.value = t.value.signingIn;
  try {
    const session = await client.login(email.value.trim(), password.value);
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
  if (liveBusy.value || !signedIn.value || !liveHandle.value.trim()) return;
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

const workspace = ref<HTMLElement>();
let loginSize: ResizeObserver | undefined;
function closeLogin(event: KeyboardEvent) {
  if (event.key === 'Escape') parent.postMessage('tiktools:login-close', location.origin);
}

window.addEventListener('message', onPluginMessage);
onMounted(() => {
  if (loginOnly && workspace.value) {
    const panel = workspace.value;
    loginSize = new ResizeObserver(() => {
      parent.postMessage({ type: 'tiktools:login-size', height: panel.offsetHeight }, location.origin);
    });
    loginSize.observe(panel);
    window.addEventListener('keydown', closeLogin);
  }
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
watch(theme, (value) => {
  applyWebTheme(loginOnly && isWebThemePreference(loginTheme) ? loginTheme : value);
}, { immediate: true });
onBeforeUnmount(() => {
  loginSize?.disconnect();
  window.removeEventListener('keydown', closeLogin);
  window.removeEventListener('message', onPluginMessage);
  live.disconnect();
});
</script>

<template>
  <div ref="workspace" class="web-app" :class="{ 'web-app--login': !signedIn, 'web-app--embedded': loginOnly }" data-web-app="true">
    <header v-if="!loginOnly" class="web-row web-heading">
      <h1>{{ t.title }}</h1>
      <BaseButton v-if="signedIn" :disabled="overlayBusy" @click="signOut">{{ t.signOut }}</BaseButton>
      <a v-else :href="demoHref()">{{ t.demoLink }}</a>
    </header>

    <section v-if="!signedIn" class="web-login" aria-labelledby="sign-in-title">
      <form class="web-login__form" :aria-busy="busy" @submit.prevent="signIn">
        <div>
          <h2 id="sign-in-title">{{ t.signIn }}</h2>
          <p>{{ t.subtitle }}</p>
        </div>
        <div class="web-field">
          <label for="login-email">{{ t.email }}</label>
          <BaseTextField
            id="login-email" v-model="email" name="email" type="email" autocomplete="username"
            required :aria-label="t.email" :readonly="busy" autocapitalize="none" spellcheck="false"
          >
            <template #prefix><IconUser aria-hidden="true" /></template>
          </BaseTextField>
        </div>
        <div class="web-field">
          <label for="login-password">{{ t.password }}</label>
          <BaseTextField
            id="login-password" v-model="password" name="password" type="password" autocomplete="current-password"
            required revealable :aria-label="t.password" :readonly="busy"
          >
            <template #prefix><IconLock aria-hidden="true" /></template>
          </BaseTextField>
        </div>
        <p class="web-status" role="status" :aria-label="t.title">{{ busy ? '' : status }}</p>
        <BaseButton block variant="primary" type="submit" :disabled="busy">
          {{ busy && status ? t.signingIn : t.signIn }}
        </BaseButton>
      </form>
      <footer class="web-login__desktop">
        <p>{{ t.desktopAccess }}</p>
        <DesktopDownloadLink>
          <IconDownload aria-hidden="true" />
          {{ t.downloadDesktop }}
        </DesktopDownloadLink>
      </footer>
    </section>

    <template v-else>
      <p class="web-status" role="status" :aria-label="t.title">{{ status }}</p>
      <LiveConnectionFrame
        class="web-live"
        :platform="{ name: t.live }"
        :status="liveBusy ? 'connecting' : liveConnected ? 'connected' : 'disconnected'"
      >
        <form class="web-row" @submit.prevent="connectLive">
          <label class="web-field">{{ t.liveHandle }}
            <BaseTextField v-model="liveHandle" :aria-label="t.liveHandle" :disabled="liveBusy">
              <template #prefix>@</template>
            </BaseTextField>
          </label>
          <BaseButton type="submit" variant="primary" :disabled="liveBusy || !liveHandle.trim()" @click.prevent="connectLive">
            {{ t.liveConnect }}
          </BaseButton>
          <BaseButton v-if="liveConnected" @click="disconnectLive">{{ t.liveDisconnect }}</BaseButton>
        </form>
        <p v-if="!liveConnected" class="web-empty" data-live-empty="true">{{ t.liveEmpty }}</p>
        <p v-else-if="!liveEvents.length" class="web-empty">{{ t.liveEventsEmpty }}</p>
        <ul v-else>
          <li v-for="(event, index) in liveEvents" :key="index">{{ event }}</li>
        </ul>
      </LiveConnectionFrame>

      <BasePanel :title="t.preferences">
        <div class="web-row">
          <div class="web-field">{{ t.theme }}
            <BaseSegmented v-model="theme" :options="themeOptions" />
          </div>
          <BaseCheckbox v-model="reducedMotion">{{ t.reducedMotion }}</BaseCheckbox>
          <BaseButton variant="primary" :disabled="saving" @click="savePreferences">{{ t.savePreferences }}</BaseButton>
        </div>
      </BasePanel>

      <BasePanel :title="t.documents">
        <p v-if="!documents.length" class="web-empty">{{ t.documentsEmpty }}</p>
        <ul v-else>
          <li v-for="record in documents" :key="record.id">{{ record.id }} · r{{ record.revision }}</li>
        </ul>
      </BasePanel>

      <BasePanel class="web-plugins" :title="t.plugins">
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
            <DesktopDownloadLink>{{ t.downloadDesktop }}</DesktopDownloadLink>
            <BaseButton disabled>{{ t.install }}</BaseButton>
          </template>
        </article>
      </BasePanel>

      <BasePanel v-if="installed.has(STAGE_ALERTS_PLUGIN_ID)" :title="t.stageAlerts" data-stage-alerts="true">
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
      </BasePanel>
    </template>
  </div>
</template>
