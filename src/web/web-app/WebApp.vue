<script setup lang="ts">
import { toRaw, computed, onBeforeUnmount, onMounted, onUnmounted, provide, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import App from '@/app/App.vue';
import { builtinPages } from '@/app/model/use-shell-navigation.ts';
import { guideCatalogContextKey } from '@/features/guided-help/model/catalog-context.ts';
import { hostedTutorialIds } from '@/features/guided-help/tours/index.ts';
import { stopTour } from '@/features/guided-help/index.ts';
import { pluginPageRouteName } from '@/app/router/tab-routes.ts';
import { hostedWorkspaceKey } from '@/shared/model/hosted-workspace.ts';
import { appStorage, configureAppStorage } from '@/shared/lib/app-storage.ts';
import { VIEW_STATE_STORAGE_KEY } from '@/shared/lib/view-state.ts';
import { useControlClient } from '@/shared/api/use-control-client.ts';
import { useAutomationStore } from '@/entities/automation/model/automation-store.ts';
import { validLiveHandle, webLiveDiscovery } from './api/discovery.ts';
import { hostedControl } from './workspace.ts';
import { createHostedAutomation } from './hosted-automation.ts';
import { rulesId } from './hosted-rules.ts';
import InferenceDialog from './InferenceDialog.vue';
import { engineFor, providers } from './inference-plugins.ts';
import { useInferencePlugins } from './useInferencePlugins.ts';
import { useHostedProfiles } from './profile-controls.ts';
import { useWebActivity } from './activity.ts';
import BasePanel from '@/shared/ui/panel/BasePanel.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseCheckbox from '@/shared/ui/checkbox/BaseCheckbox.vue';
import IconLayers from '@/shared/ui/icon/icons/IconLayers.vue';
import IconPlus from '@/shared/ui/icon/icons/IconPlus.vue';
import StageComposer from './StageComposer.vue';
import StageMonitors from './StageMonitors.vue';
import StageSource from './StageSource.vue';
import { stageCopy } from './stage-copy.ts';
import { useI18n } from 'vue-i18n';
import { isLocale } from '@/shared/i18n/supported-locales.ts';
import { webAppCopy } from './copy.ts';
import AccountAccessForm from '@/features/cloud-account/ui/AccountAccessForm.vue';
import type { AccessIssue } from '@/features/cloud-account/model/access-copy.ts';
import WebResourceLink from './WebResourceLink.vue';
import { overlayRelayOrigin } from './origins.ts';
import { overlayPlayerUrl, WebBackendClient, WebBackendError, type CloudRecord, type OverlayToken } from './api/backend-client.ts';
import { connectWebLive } from './api/live-client.ts';
import { stageManifest } from '@tiktools/stage-alerts';
import { stageSources } from './stage-sources.ts';
import { accountStorage } from './session-storage.ts';
import { useStageProjects } from './stage-projects.ts';
import { createDocumentFiles } from './document-files.ts';
import { useStageAlerts } from './useStageAlerts.ts';
import { copyText } from './clipboard.ts';
import { createLiveSessionController } from './live-session.ts';
import { applyWebTheme, isWebThemePreference } from './theme.ts';
import {
  createHostedPlugins,
  mergeCatalogTargets,
  pluginInstallable,
  STAGE_ALERTS_PLUGIN_ID,
  WEB_PLUGIN_CATALOG,
  type WebPluginListing,
} from './plugins.ts';

const { locale: activeLocale } = useI18n();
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
const accountEmail = ref('');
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
const automation = useAutomationStore();
const control = hostedControl(useControlClient());
const profiles = useHostedProfiles(() => control.current, automation.refresh, () => t.value);
const router = useRouter();
const route = useRoute();
const page = computed(() => route.meta.tab);
let attempt = 0;
watch(page, () => { if (!liveBusy.value) status.value = ''; });
const liveBusy = ref(false);
const catalog = ref<WebPluginListing[]>([...WEB_PLUGIN_CATALOG]);
const installed = reactive(new Set<string>());
const inference = useInferencePlugins({
  client, owner: () => control.current, installed, records: documents, refresh: automation.refresh, copy: t,
});
const activePlugin = inference.active;
const overlayToken = ref<OverlayToken>();
const overlayBusy = ref(false);
const overlayUrl = ref('');
const copied = ref(false);
const pluginReady = ref(false);
const live = createLiveSessionController();
const sourcePanel = ref<InstanceType<typeof StageSource>>();
const storage = accountStorage();
const sources = stageSources(client, storage);
const sessionKey = 'tiktools-web-session';
const expiryKey = sessionKey + '-expiry';
const displayEmailKey = sessionKey + '-email';
let expiryTimer: number | undefined;
function scheduleExpiry() {
  window.clearTimeout(expiryTimer);
  const seconds = Number(storage.getItem(expiryKey));
  if (!seconds || !Number.isFinite(seconds)) return;
  const remaining = seconds * 1000 - Date.now();
  if (remaining <= 0) resetWorkspace();
  else expiryTimer = window.setTimeout(scheduleExpiry, Math.min(remaining, 2_000_000_000));
}
const pluginSrc = computed(() => new URL('plugin.html#locale=' + locale.value, document.baseURI).href);
const outputReady = ref(false);
const outputPlaying = ref(false);
const stageText = computed(() => ({ ...t.value, ...stageCopy[locale.value] }));
watch(outputReady, ready => { if (!ready) outputPlaying.value = false; }, { flush: 'sync' });
const { settings, trigger, choices, message, variables, listening, preview, show, observe, reset } = useStageAlerts(
  locale, liveConnected,
  (value, abort): Promise<void> => client.publishOverlaySignal(projectId.value, value, abort),
  () => { status.value = t.value.overlayFailed; },
);
const project = useStageProjects(client, documents, locale, settings, trigger);
const { id: projectId, projects, conflict, valid } = project;
const stageStatus = ref('');
watch([trigger, message], () => { stageStatus.value = ''; }, { flush: 'sync' });
const stagePage = stageManifest.ui.pages[0];
if (!stagePage) throw new Error('Missing Stage workspace page');
const stageMounted = ref(false);
const stageInstalled = computed(() => installed.has(STAGE_ALERTS_PLUGIN_ID));
const stageActive = computed(() => route.name === pluginPageRouteName &&
  route.params.pluginId === STAGE_ALERTS_PLUGIN_ID && route.params.pageId === stagePage.id);

const openStage = () => {
  if (!stageInstalled.value) return void router.push('/plugins');
  void router.push({ name: pluginPageRouteName, params: { pluginId: STAGE_ALERTS_PLUGIN_ID, pageId: stagePage.id } });
};

// Opening a project can issue an OBS token. A guide may only visit an already mounted player.
provide(guideCatalogContextKey, {
  signedIn: true,
  get tours() {
    return hostedTutorialIds.filter(id => {
      if (id === 'webStageAlerts') return stageInstalled.value && stageMounted.value;
      const provider = providers.find(item => item.tutorial === id);
      return !provider || installed.has(provider.id);
    });
  },
});
const removeGuard = router.beforeEach(to => {
  if (to.name === pluginPageRouteName) {
    return (stageInstalled.value && to.params.pluginId === STAGE_ALERTS_PLUGIN_ID && to.params.pageId === stagePage.id) || '/plugins';
  }
  return builtinPages.some(item => item.tab === to.meta.tab) || '/connections';
});

const home = computed(() => new URL(locale.value === 'en' ? '../' : '../landing/' + locale.value + '/', document.baseURI).href);

provide(hostedWorkspaceKey, {
  home,
  email: accountEmail, profiles: profiles.controls,
  handle: liveHandle, busy: liveBusy, connected: liveConnected, connect: connectLive,
  disconnect: () => disconnectLive(), status, copy: t, rates: activity.rates,
  neuralSpeech: inference.neuralSpeech,
  plugins: createHostedPlugins({
    catalog, busy: computed(() => overlayBusy.value || inference.busy.value), install: installPlugin,
    installed: id => installed.has(id), copy: t, error: inference.error,
    open: id => id === STAGE_ALERTS_PLUGIN_ID ? openStage() : inference.open(id),
  }),
  discover: webLiveDiscovery(client),
  pluginPages: computed(() => stageInstalled.value ? [{
    pluginId: STAGE_ALERTS_PLUGIN_ID, id: stagePage.id, title: { default: t.value.stageAlerts, i18key: '' },
    icon: stagePage.icon, connectionOnly: false,
  }] : []),
  theme, reducedMotion, saving, savePreferences, signOut,
  documents: createDocumentFiles({
    records: () => documents.value,
    owner: () => signedIn.value ? control.current : undefined,
    locale: () => locale.value,
    write: savePortableDocument,
    rulesChanged() {
      restoringRates = true;
      try { Object.assign(activity.rates, control.current?.rules.rates); } finally { restoringRates = false; }
      void automation.refresh();
    },
  }),
});

function demoHref(): string {
  return new URL(`../demo/?locale=${locale.value}`, document.baseURI).href;
}

async function refreshDocuments(owner: number): Promise<void> {
  const records = await client.listDocuments();
  if (owner !== account) return;
  documents.value = records;
  applyPreferences(records.find(record => record.id === 'preferences'));
}

function applyPreferences(preferences?: CloudRecord) {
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
  // Cached pages persist searches on unmount. Reset the isolated view before the next account mounts.
  appStorage().removeItem(VIEW_STATE_STORAGE_KEY);
  activity.connection.setOpenFeedAfterConnect(true);
  const rules = createHostedAutomation({
    extensions: inference.extensions,
    backend: client, record: toRaw(documents.value.find(row => row.id === rulesId)),
    message: issue => t.value.cloud[issue],
    notify: control.notify,
    saved(record) {
      if (account !== owner) return;
      profiles.sync();
      documents.value = [...documents.value.filter(item => item.id !== rulesId), record];
    },
    async publish(id, payload, signal) {
      if (!stageInstalled.value || !projects.value.some(item => item.id === id && item.available)) throw Error('Unknown project');
      await client.publishOverlaySignal(id, payload, signal);
      if (owner === account && !signal.aborted && id === projectId.value) show(payload);
    },
  });
  control.current = rules;
  inference.restore();
  profiles.sync();
  Object.assign(activity.rates, rules.rules.rates);
  if (rules.rules.stage && catalog.value.some(row => row.id === STAGE_ALERTS_PLUGIN_ID && pluginInstallable(row))) {
    installed.add(STAGE_ALERTS_PLUGIN_ID);
  }
  // The authenticated rules are ready. Opening IndexedDB must not delay the LIVE page.
  void automation.refresh();
  if (owner !== account) return;
  signedIn.value = true;
  if (!loginOnly && location.pathname.endsWith('/login.html')) {
    const app = new URL('./', location.href);
    app.searchParams.set('locale', locale.value);
    history.replaceState(history.state, '', app);
  }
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
    if (owner !== account) return;
    sources.clear();
    storage.setItem(sessionKey, session.token);
    storage.setItem(expiryKey, String(session.expiresAt));
    accountEmail.value = email.trim();
    storage.setItem(displayEmailKey, accountEmail.value);
    await loadWorkspace(owner);
    return undefined;
  } catch (error) {
    if (owner !== account) return;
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

let restoringRates = false;
let rateEdit = 0;
watch(activity.rates, rates => {
  const rules = control.current;
  if (!signedIn.value || !rules || restoringRates) return;
  const next = { ...rates };
  const edit = ++rateEdit;
  void rules.saveRates(next).catch(error => {
    if (control.current !== rules || edit !== rateEdit) return;
    status.value = error instanceof Error ? error.message : t.value.cloud.failed;
    restoringRates = true;
    try { Object.assign(activity.rates, rules.rules.rates); } finally { restoringRates = false; }
  });
}, { flush: 'sync' });

function closeRules() {
  control.current?.close();
  inference.reset();
  control.current = undefined;
  profiles.clear();
  accountEmail.value = '';
  automation.clearSession();
}

function clearLiveState(): void {
  disconnectLive(true);
  liveHandle.value = '';
}

function resetWorkspace(notify = true): void {
  stopTour();
  window.clearTimeout(expiryTimer);
  storage.removeItem(expiryKey);
  storage.removeItem(displayEmailKey);
  const wasOpen = signedIn.value;
  account += 1;
  closeRules();
  stageMounted.value = false;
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

async function savePortableDocument({ id, revision, document }: CloudRecord): Promise<void> {
  if (saving.value || !signedIn.value) throw Error('Workspace unavailable');
  const owner = account;
  saving.value = true;
  try {
    const record = await client.putDocument(id, revision, document);
    if (owner !== account) throw Error('Session changed');
    if (revision && record.revision !== revision + 1) throw new WebBackendError(409, 'Revision changed');
    documents.value = [...documents.value.filter(item => item.id !== record.id), record];
    if (id === 'preferences') applyPreferences(record);
  } finally {
    if (owner === account) saving.value = false;
  }
}

async function savePreferences(): Promise<void> {
  if (saving.value || !signedIn.value) return;
  const owner = account;
  try {
    await savePortableDocument({ id: 'preferences', revision: preferenceRevision.value, document: {
      schema: 'preferences/v1',
      theme: theme.value,
      reduced_motion: reducedMotion.value,
    } });
    if (owner === account) status.value = t.value.preferencesSaved;
  } catch {
    if (owner === account) status.value = t.value.preferencesFailed;
  }
}

async function connectLive(): Promise<void> {
  const handle = liveHandle.value.trim().replace(/^@/, '');
  if (liveBusy.value || !signedIn.value) return;
  if (!validLiveHandle(handle, client.origin)) {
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
        if (!isCurrent()) return;
        if (event.type === 'roomUser') {
          activity.push(room, event);
          return;
        }
        const routed = control.current?.observe(room, handle, event, bonus => activity.push(room, event, bonus));
        const forward = (targets?: Set<string>) => {
          if (isCurrent() && targets && !targets.has(projectId.value)) observe(room, event);
        };
        if (routed instanceof Promise) void routed.then(forward);
        else forward(routed);
      }),
      reason => {
        if (reason === 'session-ended') return resetWorkspace();
        disconnectLive();
        status.value = reason === 'limited' ? t.value.trafficLimit : t.value.liveEnded;
      },
    );
    if (!connected) return;
    status.value = '';
    if (page.value === 'connect' && activity.connection.openFeedAfterConnect) await router.push('/feed');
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
  control.current?.disconnect();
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
  stageMounted.value = true;
  setOverlayToken(token);
}

watch(stageActive, active => {
  if (!active || stageMounted.value) return;
  const first = projects.value.find(item => item.available);
  const record = documents.value.find(item => item.id === first?.id);
  if (record) void withOverlay(() => selectProject(record));
});

async function changeProject(id?: string) {
  if (stageMounted.value && id === projectId.value) return;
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
  if (listing.runtime === 'browser') return inference.change(listing.id, true);
  await withOverlay(async () => {
    if (listing.id === STAGE_ALERTS_PLUGIN_ID) {
      const first = projects.value.find(item => item.available);
      const record = documents.value.find(item => item.id === first?.id);
      await selectProject(record ?? await project.create());
    }
    const rules = control.current;
    if (!rules) return;
    await rules.installStage();
    if (control.current !== rules) return;
    installed.add(listing.id);
    await automation.refresh();
    if (control.current !== rules) return;
    openStage();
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
  await sourcePanel.value?.selectForCopy();
}

async function sendTest(): Promise<void> {
  const value = preview.value;
  if (!value || !outputReady.value || !overlayToken.value) return;
  await client.publishOverlaySignal(projectId.value, value);
  if (value === preview.value) show(value, true);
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
      outputPlaying.value = outputReady.value && event.data.playing === true;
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
  accountEmail.value = storage.getItem(displayEmailKey) ?? '';
  const owner = ++account;
  void loadWorkspace(owner).then(async () => {
    if (owner !== account) return;
    if (!signedIn.value || !stageInstalled.value) return;
    const selected = sources.restore(projects.value.filter(item => item.available).map(item => item.id));
    const record = documents.value.find(item => item.id === selected);
    if (!record) return;
    await withOverlay(async () => {
      await selectProject(record);
      if (owner === account) openStage();
    });
  }).catch(error => {
    if (owner !== account) return;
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
  account += 1;
  closeRules();
  client.setSession(undefined);
  removeGuard();
  stopTour();
  window.clearTimeout(expiryTimer);
  loginSize?.disconnect();
  window.removeEventListener('keydown', closeLogin);
  window.removeEventListener('message', onPluginMessage);
  clearLiveState();
  activity.feed.dispose();
});
// Cached pages flush their searches during teardown. Keep those writes in memory.
onUnmounted(() => configureAppStorage(undefined));
</script>

<template>
  <div ref="workspace" :class="signedIn ? 'web-workspace' : ['web-app web-app--login', { 'web-app--embedded': loginOnly }]" data-web-app="true">
    <header v-if="!loginOnly && !signedIn" class="web-row web-heading">
      <h1><WebResourceLink resource="home" :url="home" :title="t.home">{{ t.title }}</WebResourceLink></h1>
      <a :href="demoHref()">{{ t.demoLink }}</a>
    </header>

    <section v-if="!signedIn" class="web-login" aria-labelledby="sign-in-title">
      <AccountAccessForm v-model:issue="loginIssue" :busy="busy" :authenticate="signIn" />
      <footer class="web-login__desktop">
        <p>{{ t.desktopAccess }}</p>
        <WebResourceLink resource="download">{{ t.downloadDesktop }}</WebResourceLink>
      </footer>
    </section>

    <App v-else>
      <template #plugin>
        <div v-if="stageInstalled && (stageActive || stageMounted)" v-show="stageActive" class="web-pages">
          <div class="web-content">
            <BasePanel :title="t.stageAlerts" header-layout="inline" data-stage-alerts="true">
              <template #leading><IconLayers /></template>
              <template #actions>
                <BaseButton :disabled="overlayBusy" @click="changeProject()">
                  <template #icon><IconPlus /></template>
                  {{ t.newOverlay }}
                </BaseButton>
              </template>
              <div class="web-stage" data-guide-scope="stage">
                <nav class="web-stage__projects" data-guide="stage-projects" :aria-label="t.stageProjects">
                  <BaseButton
                    v-for="item in projects" :key="item.id" :pressed="stageMounted && item.id === projectId"
                    :disabled="overlayBusy || !item.available" :title="item.available ? undefined : t.stageUnsupported"
                    @click="changeProject(item.id)"
                  >{{ item.id }} · r{{ item.revision }}</BaseButton>
                </nav>
                <p v-if="projects.some(item => !item.available)">{{ t.stageUnsupported }}</p>
                <template v-if="stageMounted">
                  <StageComposer
                    v-model:trigger="trigger" v-model:message="message" :text="stageText" :choices="choices"
                    :variables="variables" :busy="overlayBusy" :can-save="valid && !conflict" :invalid="!preview"
                    @save="saveProject"
                  />
                  <div v-if="conflict" class="web-row" role="alert">
                    <p>{{ t.stageConflict }}</p>
                    <BaseButton :disabled="overlayBusy" @click="withOverlay(project.reload)">{{ t.discardDraft }}</BaseButton>
                  </div>
                  <p v-else-if="stageStatus" role="status">{{ stageStatus }}</p>
                  <StageMonitors
                    :text="stageText" :preview-src="pluginSrc" :output-src="overlayUrl" :output-ready="outputReady"
                    :playing="outputPlaying" :invalid="!preview" :can-test="!overlayBusy && outputReady && !!preview && pluginReady"
                    @test="withOverlay(sendTest)" @load="syncMotion"
                  />
                  <div class="web-stage__listen" data-guide="stage-listen">
                    <BaseCheckbox v-model="listening" :disabled="!liveConnected || !outputReady || !preview || overlayBusy || conflict">
                      {{ t.listen }}
                    </BaseCheckbox>
                    <p>{{ liveConnected ? t.sendHint : t.connectForAlerts }}</p>
                  </div>
                  <StageSource
                    v-if="stageActive" ref="sourcePanel" :text="stageText" :url="overlayUrl" :busy="overlayBusy" :copied="copied"
                    @copy="withOverlay(copyOverlay)" @rotate="withOverlay(rotateToken)" @revoke="withOverlay(revokeToken)"
                  />
                </template>
              </div>
            </BasePanel>
          </div>
        </div>
      </template>
    </App>
    <InferenceDialog
      v-if="signedIn && activePlugin" :key="activePlugin.id" :plugin="activePlugin" :locale="locale"
      :engine="inference.engines[engineFor(activePlugin)]" :text="t.inference"
      :busy="inference.busy.value" :error="inference.error.value"
      @stop="control.current?.cancelPending()" @close="activePlugin = undefined; inference.error.value = ''"
      @remove="inference.change(activePlugin.id, false)"
    />
  </div>
</template>
