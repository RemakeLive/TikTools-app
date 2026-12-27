<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import LiveConnectionFrame from '@/entities/connection/ui/LiveConnectionFrame.vue';
import BasePanel from '@/shared/ui/panel/BasePanel.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseCheckbox from '@/shared/ui/checkbox/BaseCheckbox.vue';
import BaseSegmented from '@/shared/ui/segmented/BaseSegmented.vue';
import IconDownload from '@/shared/ui/icon/icons/IconDownload.vue';
import IconLock from '@/shared/ui/icon/icons/IconLock.vue';
import IconWarning from '@/shared/ui/icon/icons/IconWarning.vue';
import IconUser from '@/shared/ui/icon/icons/IconUser.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import { useI18n } from 'vue-i18n';
import { isLocale } from '@/shared/i18n/supported-locales.ts';
import { webAppCopy } from './copy.ts';
import { validRegistrationPassword } from './password.ts';
import DesktopDownloadLink from './DesktopDownloadLink.vue';
import { overlayRelayOrigin } from './origins.ts';
import { overlayPlayerUrl, WebBackendClient, WebBackendError, type CloudRecord, type OverlayToken } from './api/backend-client.ts';
import { connectWebLive } from './api/live-client.ts';
import { messageLimit } from '@tiktools/stage-alerts';
import { stageSources } from './stage-sources.ts';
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
const registering = ref(false);
const loginIssue = ref<'passwordRule' | 'registrationDisabled' | 'registrationFailed' | 'registrationUnknown' | 'loginFailed' | 'loginLimited' | 'backendUnavailable'>();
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
const sources = stageSources(client);
const sessionKey = 'tiktools-web-session';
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
  if (loginOnly) {
    parent.postMessage('tiktools:workspace-ready', location.origin);
    return;
  }
  signedIn.value = true;
  status.value = '';
}

function switchAccess() {
  if (busy.value) return;
  registering.value = !registering.value;
  loginIssue.value = undefined;
  password.value = '';
  document.getElementById('login-email')?.focus();
}

async function signIn(): Promise<void> {
  if (busy.value || !email.value.trim() || !password.value) return;
  if (registering.value && !validRegistrationPassword(password.value)) {
    loginIssue.value = 'passwordRule';
    document.getElementById('login-password')?.focus();
    return;
  }
  const owner = ++account;
  busy.value = true;
  loginIssue.value = undefined;
  status.value = t.value.signingIn;
  try {
    const session = await client.login(email.value.trim(), password.value, registering.value ? 'register' : 'login');
    registering.value = false;
    password.value = '';
    sources.clear();
    sessionStorage.setItem(sessionKey, session.token);
    await loadWorkspace(owner);
  } catch (error) {
    // A failed workspace request after authentication is not a password rejection.
    const rejected = !client.sessionToken && error instanceof WebBackendError && error.status === 401;
    resetWorkspace();
    if (rejected) loginIssue.value = 'loginFailed';
    else if (error instanceof WebBackendError && error.status === 429) loginIssue.value = 'loginLimited';
    else if (registering.value && error instanceof WebBackendError && error.status === 404) loginIssue.value = 'registrationDisabled';
    else if (registering.value && error instanceof WebBackendError && error.status === 400) loginIssue.value = 'registrationFailed';
    else if (registering.value) {
      // A lost response may follow successful account creation. Do not replay registration.
      registering.value = false;
      password.value = '';
      loginIssue.value = 'registrationUnknown';
    } else loginIssue.value = 'backendUnavailable';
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
  reset();
  outputReady.value = false;
  client.setSession(undefined);
  saving.value = false;
  preferenceRevision.value = 0;
  theme.value = 'system';
  reducedMotion.value = false;
  status.value = '';
  catalog.value = [...WEB_PLUGIN_CATALOG];
  sessionStorage.removeItem(sessionKey);
  sources.clear();
  stageStatus.value = '';
  project.clear();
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
      }, (room, event) => {
        if (isCurrent()) observe(room, event);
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
  listening.value = false;
  outputReady.value = false;
  overlayToken.value = value;
  overlayUrl.value = value ? overlayPlayerUrl(value.token, overlayRelayOrigin(), document.baseURI, locale.value) : '';
  copied.value = false;
  sources.remember(projectId.value, value);
}

async function withOverlay(task: () => Promise<void>): Promise<void> {
  if (overlayBusy.value || !signedIn.value) return;
  overlayBusy.value = true;
  status.value = '';
  stageStatus.value = '';
  try {
    await task();
  } catch {
    status.value = t.value.overlayFailed;
  } finally {
    overlayBusy.value = false;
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
  void loadWorkspace(++account).then(async () => {
    if (loginOnly || !catalog.value.some(plugin => plugin.id === STAGE_ALERTS_PLUGIN_ID && pluginInstallable(plugin))) return;
    const selected = sources.restore(projects.value.filter(item => item.available).map(item => item.id));
    const record = documents.value.find(item => item.id === selected);
    if (!record) return;
    await withOverlay(async () => {
      await selectProject(record);
      installed.add(STAGE_ALERTS_PLUGIN_ID);
    });
  }).catch(error => {
    resetWorkspace();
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
          <h2 id="sign-in-title">{{ registering ? t.register : t.signIn }}</h2>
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
            id="login-password" v-model="password" name="password" type="password" :autocomplete="registering ? 'new-password' : 'current-password'"
            :aria-describedby="registering ? 'password-rule' : undefined"
            required revealable :aria-label="t.password" :readonly="busy"
          >
            <template #prefix><IconLock aria-hidden="true" /></template>
          </BaseTextField>
          <p v-if="registering && loginIssue !== 'passwordRule'" id="password-rule">{{ t.passwordRule }}</p>
        </div>
        <p class="web-status" :id="loginIssue === 'passwordRule' ? 'password-rule' : undefined" role="status" :aria-label="t.title" aria-atomic="true">
          <template v-if="loginIssue">
            <IconWarning aria-hidden="true" />
            <span>{{ t[loginIssue] }}</span>
          </template>
        </p>
        <BaseButton block variant="primary" type="submit" :disabled="busy">
          {{ registering ? (busy ? t.registering : t.register) : (busy && status ? t.signingIn : t.signIn) }}
        </BaseButton>
        <p class="web-login__switch">
          {{ registering ? t.hasAccount : t.newAccount }}
          <BaseButton variant="ghost" type="button" :disabled="busy" @click="switchAccess">
            {{ registering ? t.signIn : t.register }}
          </BaseButton>
        </p>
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
    </template>
  </div>
</template>
