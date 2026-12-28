<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import WorkspaceShell from './WorkspaceShell.vue';
import WorkspaceActivity from './WorkspaceActivity.vue';
import FeedPage from '@/pages/feed/ui/FeedPage.vue';
import IconLayers from '@/shared/ui/icon/icons/IconLayers.vue';
import IconFlow from '@/shared/ui/icon/icons/IconFlow.vue';
import IconChevronRight from '@/shared/ui/icon/icons/IconChevronRight.vue';
import { useWebActivity } from './activity.ts';
import LiveConnectionFrame from '@/entities/connection/ui/LiveConnectionFrame.vue';
import BasePanel from '@/shared/ui/panel/BasePanel.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseCheckbox from '@/shared/ui/checkbox/BaseCheckbox.vue';
import BaseSegmented from '@/shared/ui/segmented/BaseSegmented.vue';
import IconDownload from '@/shared/ui/icon/icons/IconDownload.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import { useI18n } from 'vue-i18n';
import { isLocale } from '@/shared/i18n/supported-locales.ts';
import { webAppCopy } from './copy.ts';
import AccountAccessForm from '@/features/cloud-account/ui/AccountAccessForm.vue';
import type { AccessIssue } from '@/features/cloud-account/model/access-copy.ts';
import DesktopDownloadLink from './DesktopDownloadLink.vue';
import { overlayRelayOrigin } from './origins.ts';
import { overlayPlayerUrl, WebBackendClient, WebBackendError, type CloudRecord, type OverlayToken } from './api/backend-client.ts';
import { connectWebLive } from './api/live-client.ts';
import { messageLimit } from '@tiktools/stage-alerts';
import { stageSources } from './stage-sources.ts';
import { accountStorage } from './session-storage.ts';
import { useStageProjects } from './stage-projects.ts';
import { useStageAlerts } from './useStageAlerts.ts';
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

const { locale: activeLocale, t: translate } = useI18n();
const locale = computed(() => isLocale(activeLocale.value) ? activeLocale.value : 'en');
const loginOnly = parent !== window && new URLSearchParams(location.search).get('entry') === 'login';
const loginTheme = new URLSearchParams(location.search).get('theme');
const t = computed(() => webAppCopy[locale.value]);
const client = new WebBackendClient(undefined, () => {
  if (signedIn.value) resetWorkspace();
});
let account = 0;
const saving = ref(false);
const signedIn = ref(false);
const busy = ref(false);
const status = ref('');
const loginIssue = ref<AccessIssue>();
const theme = ref<'light' | 'dark' | 'system'>('system');
const reducedMotion = ref(false);
const preferenceRevision = ref(0);
const documents = ref<CloudRecord[]>([]);
const liveHandle = ref('');
const liveConnected = ref(false);
const activity = useWebActivity();
const waveform = [2, 5, 10, 6, 17, 26, 10, 15, 34, 16, 8, 12, 4, 10, 20, 27, 43, 20, 15, 26, 31, 14, 18, 10, 8, 4, 10, 18, 10, 6, 9, 4, 2];
const router = useRouter();
const route = useRoute();
const page = computed(() => String(route.name || 'connect'));
let attempt = 0;
watch(page, () => { if (!liveBusy.value) status.value = ''; });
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
const storage = accountStorage();
const sources = stageSources(client, storage);
const sessionKey = 'tiktools-web-session';
const expiryKey = sessionKey + '-expiry';
let expiryTimer: number | undefined;
function scheduleExpiry() {
  window.clearTimeout(expiryTimer);
  const seconds = Number(storage.getItem(expiryKey));
  if (!seconds || !Number.isFinite(seconds)) return;
  const remaining = seconds * 1000 - Date.now();
  if (remaining <= 0) resetWorkspace();
  else expiryTimer = window.setTimeout(scheduleExpiry, Math.min(remaining, 2_000_000_000));
}
const pluginSrc = new URL('plugin.html#locale=' + locale.value, document.baseURI).href;
const outputReady = ref(false);
const { settings, trigger, choices, message, variables, listening, preview, show, observe, reset } = useStageAlerts(
  locale, liveConnected,
  (value, abort): Promise<void> => client.publishOverlaySignal(projectId.value, value, abort),
  () => { status.value = t.value.overlayFailed; },
);
const project = useStageProjects(client, documents, locale, settings, trigger);
const { id: projectId, projects, conflict, valid } = project;
const stageStatus = ref('');
watch([trigger, message], () => { stageStatus.value = ''; }, { flush: 'sync' });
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
  await router.replace('/connections');
  if (owner !== account) return;
  signedIn.value = true;
  scheduleExpiry();
  if (!signedIn.value) return;
  if (loginOnly) {
    loginSize?.disconnect();
    window.removeEventListener('keydown', closeLogin);
    parent.postMessage('tiktools:workspace-ready', location.origin);
  }
  status.value = '';
}

async function signIn(email: string, password: string, registering: boolean): Promise<AccessIssue | undefined> {
  const owner = ++account;
  busy.value = true;
  status.value = t.value.signingIn;
  try {
    const session = await client.login(email, password, registering ? 'register' : 'login');
    sources.clear();
    storage.setItem(sessionKey, session.token);
    storage.setItem(expiryKey, String(session.expiresAt));
    await loadWorkspace(owner);
    return undefined;
  } catch (error) {
    const authenticated = Boolean(client.sessionToken);
    resetWorkspace();
    if (authenticated) return 'backendUnavailable';
    if (error instanceof WebBackendError) {
      if (error.status === 401) return 'loginFailed';
      if (error.status === 429) return 'loginLimited';
      if (registering && error.status === 404) return 'registrationDisabled';
      if (registering && error.status === 400) return 'registrationFailed';
    }
    return registering ? 'registrationUnknown' : 'backendUnavailable';
  } finally {
    busy.value = false;
  }
}

function clearLiveState(): void {
  disconnectLive(true);
  liveHandle.value = '';
}

function resetWorkspace(notify = true): void {
  window.clearTimeout(expiryTimer);
  storage.removeItem(expiryKey);
  const wasOpen = signedIn.value;
  account += 1;
  clearLiveState();
  reset();
  outputReady.value = false;
  client.setSession(undefined);
  saving.value = false;
  preferenceRevision.value = 0;
  theme.value = 'system';
  reducedMotion.value = false;
  status.value = '';
  catalog.value = [...WEB_PLUGIN_CATALOG];
  storage.removeItem(sessionKey);
  sources.clear();
  stageStatus.value = '';
  project.clear();
  signedIn.value = false;
  if (notify && wasOpen && loginOnly) parent.postMessage('tiktools:workspace-logout', location.origin);
  documents.value = [];
  overlayBusy.value = false;
  overlayToken.value = undefined;
  overlayUrl.value = '';
  copied.value = false;
  installed.clear();
  pluginReady.value = false;
}

async function signOut(): Promise<void> {
  if (!signedIn.value) return;
  busy.value = true;
  const logout = client.logout();
  resetWorkspace(false);
  try {
    await logout;
  } catch (error) {
    if (!(error instanceof WebBackendError && error.status === 401)) loginIssue.value = 'logoutUnconfirmed';
  } finally {
    if (loginOnly) parent.postMessage('tiktools:workspace-logout', location.origin);
    busy.value = false;
  }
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
  const handle = liveHandle.value.trim().replace(/^@/, '');
  if (liveBusy.value || !signedIn.value) return;
  const local = new URL(client.origin).hostname === '127.0.0.1';
  if (!(local && handle === 'local-test') && (!/^[a-zA-Z0-9._]{1,24}$/.test(handle) || handle.endsWith('.'))) {
    status.value = t.value.invalidChannel;
    return;
  }
  if (liveConnected.value && activity.connection.activeCreator.toLowerCase() === handle.toLowerCase()) {
    await router.push('/feed');
    return;
  }
  disconnectLive();
  const mine = ++attempt;
  liveBusy.value = true;
  status.value = t.value.liveConnecting;
  try {
    const connected = await live.connect(
      (isCurrent, signal) => connectWebLive(client, handle, signal, room => {
        if (!isCurrent()) return;
        activity.start(handle, room);
        liveConnected.value = true;
      }, (room, event) => {
        if (isCurrent() && activity.push(room, event)) observe(room, event);
      }),
      reason => {
        if (reason === 'session-ended') return resetWorkspace();
        disconnectLive();
        status.value = reason === 'limited' ? t.value.trafficLimit : t.value.liveEnded;
      },
    );
    if (!connected) return;
    status.value = '';
    if (page.value === 'connect') await router.push('/feed');
  } catch (error) {
    if (mine !== attempt) return;
    disconnectLive();
    const code = error instanceof WebBackendError ? error.status : 0;
    if (code === 401) return resetWorkspace();
    const messages: Record<number, string> = {
      400: t.value.invalidChannel, 404: t.value.offline, 409: t.value.inUse,
      424: t.value.platformSession, 429: t.value.tooMany,
    };
    status.value = messages[code] ?? t.value.liveFailed;
  } finally {
    if (mine === attempt) liveBusy.value = false;
  }
}

function disconnectLive(accountReset = false): void {
  attempt++;
  live.disconnect();
  liveBusy.value = false;
  liveConnected.value = false;
  activity.reset(accountReset);
  status.value = '';
}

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
  const owner = account;
  overlayBusy.value = true;
  status.value = '';
  stageStatus.value = '';
  try {
    await task();
  } catch {
    if (account === owner) status.value = t.value.overlayFailed;
  } finally {
    if (account === owner) overlayBusy.value = false;
  }
}

async function ensureOverlayToken(): Promise<void> {
  if (!overlayToken.value) setOverlayToken(await client.issueOverlayToken(projectId.value));
}

async function selectProject(record: CloudRecord) {
  listening.value = false;
  const token = await sources.select(record.id);
  project.activate(record);
  setOverlayToken(token);
}

async function changeProject(id?: string) {
  if (id === projectId.value) return;
  await withOverlay(async () => {
    const record = id ? documents.value.find(item => item.id === id) : await project.create();
    if (record) await selectProject(record);
  });
}

async function saveProject() {
  await withOverlay(async () => {
    try {
      await project.save();
      stageStatus.value = t.value.stageSaved;
    } catch (error) {
      if (!(error instanceof WebBackendError && error.status === 409)) throw error;
      listening.value = false;
      conflict.value = true;
    }
  });
}

async function installPlugin(listing: WebPluginListing): Promise<void> {
  if (!pluginInstallable(listing)) return;
  await withOverlay(async () => {
    if (listing.id === STAGE_ALERTS_PLUGIN_ID) {
      const first = projects.value.find(item => item.available);
      const record = documents.value.find(item => item.id === first?.id);
      await selectProject(record ?? await project.create());
    }
    installed.add(listing.id);
    await router.push('/stage');
  });
}

async function copyOverlay(): Promise<void> {
  await ensureOverlayToken();
  const owner = account;
  const success = await copyText(overlayUrl.value);
  if (owner !== account) return;
  copied.value = success;
  if (copied.value) return;
  status.value = t.value.copyFailed;
  overlayUrlField.value?.focus();
  overlayUrlField.value?.select();
}

async function sendTest(): Promise<void> {
  const value = preview.value;
  if (!value || !outputReady.value || !overlayToken.value) return;
  await client.publishOverlaySignal(projectId.value, value);
  show(value);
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
  if (event.origin === location.origin && event.data?.type === 'stage-alerts:output') {
    const frame = document.querySelector<HTMLIFrameElement>('iframe[data-overlay-preview]');
    if (frame && event.source === frame.contentWindow) {
      outputReady.value = event.data.ready === true;
      if (!outputReady.value) listening.value = false;
    }
    return;
  }
  if (event.origin !== 'null' || !event.data || event.data.type !== 'stage-alerts:ready') return;
  const frame = document.querySelector<HTMLIFrameElement>('iframe[data-plugin-frame]');
  if (frame && event.source === frame.contentWindow) {
    pluginReady.value = true;
    show(preview.value);
  }
}

const workspace = ref<HTMLElement>();
let loginSize: ResizeObserver | undefined;
function closeLogin(event: KeyboardEvent) {
  if (!signedIn.value && event.key === 'Escape') parent.postMessage('tiktools:login-close', location.origin);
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
  const saved = storage.getItem(sessionKey);
  if (!saved) {
    if (loginOnly && new URLSearchParams(location.search).get('resume') === '1') {
      parent.postMessage('tiktools:workspace-logout', location.origin);
    }
    return;
  }
  busy.value = true;
  client.setSession(saved);
  void loadWorkspace(++account).then(async () => {
    if (!signedIn.value || !catalog.value.some(plugin => plugin.id === STAGE_ALERTS_PLUGIN_ID && pluginInstallable(plugin))) return;
    const selected = sources.restore(projects.value.filter(item => item.available).map(item => item.id));
    const record = documents.value.find(item => item.id === selected);
    if (!record) return;
    await withOverlay(async () => {
      await selectProject(record);
      installed.add(STAGE_ALERTS_PLUGIN_ID);
      await router.push('/stage');
    });
  }).catch(error => {
    resetWorkspace();
    if (loginOnly) parent.postMessage('tiktools:workspace-logout', location.origin);
    if (!(error instanceof WebBackendError && error.status === 401)) loginIssue.value = 'backendUnavailable';
  }).finally(() => {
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
watch([theme, signedIn], ([value]) => {
  applyWebTheme(!signedIn.value && loginOnly && isWebThemePreference(loginTheme) ? loginTheme : value);
}, { immediate: true });
onBeforeUnmount(() => {
  window.clearTimeout(expiryTimer);
  loginSize?.disconnect();
  window.removeEventListener('keydown', closeLogin);
  window.removeEventListener('message', onPluginMessage);
  clearLiveState();
});
</script>

<template>
  <div ref="workspace" :class="{ 'web-app web-app--login': !signedIn, 'web-app--embedded': !signedIn && loginOnly }" data-web-app="true">
    <header v-if="!loginOnly && !signedIn" class="web-row web-heading">
      <h1>{{ t.title }}</h1>
      <a :href="demoHref()">{{ t.demoLink }}</a>
    </header>

    <section v-if="!signedIn" class="web-login" aria-labelledby="sign-in-title">
      <AccountAccessForm v-model:issue="loginIssue" :busy="busy" :authenticate="signIn" />
      <footer class="web-login__desktop">
        <p>{{ t.desktopAccess }}</p>
        <DesktopDownloadLink>
          <IconDownload aria-hidden="true" />
          {{ t.downloadDesktop }}
        </DesktopDownloadLink>
      </footer>
    </section>

    <WorkspaceShell
      v-else :locale="locale" :channel="liveConnected ? activity.connection.activeCreator : ''"
      :installed="installed.has(STAGE_ALERTS_PLUGIN_ID)" :status="status"
      @logout="signOut" @disconnect="disconnectLive()"
    >
      <FeedPage v-if="page === 'feed' && liveConnected" />
      <div v-else-if="page === 'connect' || page === 'feed'" class="web-pages">
        <div class="web-content web-setup">
          <div class="web-intro">
            <svg viewBox="0 0 264 96" aria-hidden="true">
              <path
                v-for="(height, index) in waveform" :key="index" :d="'M' + (index * 8 + 4) + ' ' + (48 - height) + 'v' + height * 2"
                :stroke="index < 15 ? 'currentColor' : 'var(--color-text-accent)'"
                stroke-width="4" stroke-linecap="round"
              />
            </svg>
            <h1>{{ translate(page === 'feed' ? 'navigation.feed' : 'navigation.connections') }}</h1>
            <p>{{ t.connectHint }}</p>
          </div>
          <LiveConnectionFrame
            class="web-live" :platform="{ name: 'TikTok LIVE' }"
            :status="liveBusy ? 'connecting' : liveConnected ? 'connected' : 'disconnected'"
          >
            <form class="web-row" @submit.prevent="connectLive">
              <label class="web-field">{{ t.liveHandle }}
                <BaseTextField v-model="liveHandle" :aria-label="t.liveHandle" :disabled="liveBusy" :maxlength="25">
                  <template #prefix>@</template>
                </BaseTextField>
              </label>
              <BaseButton v-if="liveBusy" @click="disconnectLive()">{{ t.liveDisconnect }}</BaseButton>
              <BaseButton v-else type="submit" variant="primary" :disabled="!liveHandle.trim()">
                {{ t.liveConnect }}
              </BaseButton>
            </form>
            <DesktopDownloadLink v-if="status === t.platformSession">{{ t.downloadDesktop }}</DesktopDownloadLink>
            <p v-else-if="!liveConnected && !liveBusy" class="web-empty" data-live-empty="true">{{ t.liveEmpty }}</p>
            <BaseButton v-else-if="liveConnected" @click="router.push('/feed')">{{ translate('navigation.feed') }}</BaseButton>
          </LiveConnectionFrame>
          <nav class="web-shortcuts" :aria-label="translate('navigation.sections.workspace')">
            <BaseButton variant="ghost" @click="router.push('/automations')">
              <IconFlow /><span>{{ translate('points.rules.title') }}<small>{{ translate('navigation.automations') }}</small></span>
              <IconChevronRight />
            </BaseButton>
            <BaseButton variant="ghost" @click="router.push(installed.has(STAGE_ALERTS_PLUGIN_ID) ? '/stage' : '/plugins')">
              <IconLayers /><span>{{ t.stageAlerts }}<small>{{ t.stageProjects }}</small></span>
              <IconChevronRight />
            </BaseButton>
          </nav>
        </div>
      </div>
      <WorkspaceActivity
        v-else-if="['points', 'analytics', 'behavior'].includes(page)" :page="page"
        :activity="activity" :locale="locale" :installed="installed.has(STAGE_ALERTS_PLUGIN_ID)"
      />
      <div v-else-if="page === 'settings'" class="web-pages">
        <div class="web-content">
          <h1>{{ translate('navigation.settings') }}</h1>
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

        </div>
      </div>
      <div v-else-if="page === 'plugins'" class="web-pages">
        <div class="web-content">
          <h1>{{ t.plugins }}</h1>
          <BasePanel class="web-plugins" :title="t.title">
            <article
              v-for="plugin in catalog.filter(pluginSupportsWeb)"
              :key="plugin.id"
              class="web-plugin"
              :data-plugin-id="plugin.id"
              :data-locked="pluginSupportsWeb(plugin) ? 'false' : 'true'"
            >
              <strong>{{ plugin.title }}</strong>
              <p>{{ plugin.summary }}</p>
              <template v-if="pluginInstallable(plugin)">
                <BaseButton variant="primary" :disabled="overlayBusy" @click="installed.has(plugin.id) ? router.push('/stage') : installPlugin(plugin)">
                  {{ installed.has(plugin.id) ? t.stageAlerts : t.install }}
                </BaseButton>
              </template>
              <template v-else>
                <p>{{ t.declarativeUnavailable }}</p>
                <BaseButton disabled>{{ t.install }}</BaseButton>
              </template>
            </article>
          </BasePanel>
          <div class="web-row">
            <p>{{ t.openDesktop }}</p>
            <DesktopDownloadLink>{{ t.downloadDesktop }}</DesktopDownloadLink>
          </div>
          <section class="web-native" :aria-label="t.desktopOnly">
            <article
              v-for="plugin in catalog.filter(item => !pluginSupportsWeb(item))" :key="plugin.id"
              :data-plugin-id="plugin.id" data-locked="true"
            >
              <div><strong>{{ plugin.title }}</strong><p>{{ plugin.summary }}</p></div>
              <BaseButton disabled :title="t.desktopOnly">{{ t.install }}</BaseButton>
            </article>
          </section>
        </div>
      </div>
      <div v-if="installed.has(STAGE_ALERTS_PLUGIN_ID)" v-show="page === 'stage'" class="web-pages">
        <div class="web-content">
          <BasePanel :title="t.stageAlerts" data-stage-alerts="true">
            <div class="web-stage">
              <nav class="web-row" :aria-label="t.stageProjects">
                <BaseButton
                  v-for="item in projects" :key="item.id" :pressed="item.id === projectId"
                  :disabled="overlayBusy || !item.available" :title="item.available ? undefined : t.stageUnsupported"
                  @click="changeProject(item.id)"
                >{{ item.id }} · r{{ item.revision }}</BaseButton>
                <BaseButton :disabled="overlayBusy" @click="changeProject()">{{ t.newOverlay }}</BaseButton>
              </nav>
              <p v-if="projects.some(item => !item.available)">{{ t.stageUnsupported }}</p>
              <div class="web-row">
                <BaseSegmented v-model="trigger" :options="choices" :disabled="overlayBusy" />
                <label class="web-field">{{ t.alertMessage }}
                  <BaseTextField
                    v-model="message" :maxlength="messageLimit" :aria-label="t.alertMessage"
                    :invalid="!preview" :disabled="overlayBusy"
                  />
                  <small>{{ variables }}</small>
                </label>
                <BaseButton :disabled="overlayBusy || !valid || conflict" @click="saveProject">{{ t.saveOverlay }}</BaseButton>
                <span data-overlay-test>
                  <BaseButton
                    variant="primary" :disabled="overlayBusy || !outputReady || !preview || !pluginReady"
                    @click="withOverlay(sendTest)"
                  >{{ t.test }}</BaseButton>
                </span>
              </div>
              <div v-if="conflict" class="web-row" role="alert">
                <p>{{ t.stageConflict }}</p>
                <BaseButton :disabled="overlayBusy" @click="withOverlay(project.reload)">{{ t.discardDraft }}</BaseButton>
              </div>
              <p v-else-if="stageStatus" role="status">{{ stageStatus }}</p>
              <div class="web-stage__players">
                <figure>
                  <figcaption>{{ t.preview }}</figcaption>
                  <iframe
                    data-plugin-frame class="web-frame" :title="t.pluginFrame"
                    sandbox="allow-scripts" referrerpolicy="no-referrer" :src="pluginSrc" @load="syncMotion"
                  />
                </figure>
                <figure v-if="overlayUrl">
                  <figcaption>{{ t.obsOutput }}</figcaption>
                  <iframe
                    :key="overlayUrl" data-overlay-preview class="web-frame" :title="t.overlayPreview"
                    referrerpolicy="no-referrer" :src="overlayUrl" @load="syncMotion"
                  />
                </figure>
              </div>
              <div>
                <BaseCheckbox v-model="listening" :disabled="!liveConnected || !outputReady || !preview || overlayBusy || conflict">
                  {{ t.listen }}
                </BaseCheckbox>
                <p>{{ liveConnected ? t.sendHint : t.connectForAlerts }}</p>
              </div>
              <div v-if="overlayUrl" data-overlay-url>
                <BaseTextField ref="overlayUrlField" :model-value="overlayUrl" readonly :aria-label="t.copyOverlay" />
              </div>
              <div class="web-row">
                <span data-overlay-copy>
                  <BaseButton :disabled="overlayBusy" @click="withOverlay(copyOverlay)">{{ copied ? t.copied : t.copyOverlay }}</BaseButton>
                </span>
                <span data-overlay-rotate>
                  <BaseButton :disabled="overlayBusy || !overlayToken" @click="withOverlay(rotateToken)">{{ t.rotateToken }}</BaseButton>
                </span>
                <span data-overlay-revoke>
                  <BaseButton :disabled="overlayBusy || !overlayToken" @click="withOverlay(revokeToken)">{{ t.revokeToken }}</BaseButton>
                </span>
              </div>
              <p>{{ t.overlayHint }}</p>
            </div>
          </BasePanel>
        </div>
      </div>
    </WorkspaceShell>
  </div>
</template>
