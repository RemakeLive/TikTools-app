<script setup lang="ts">
import { defineAsyncComponent, toRaw, nextTick, computed, onBeforeUnmount, onMounted, onUnmounted, provide, reactive, ref, watch } from 'vue';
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
import { useKickAccess } from './kick-access.ts';
import { type LivePlatform, validKickHandle, validLiveHandle, webLiveDiscovery } from './api/discovery.ts';
import { hostedControl } from './workspace.ts';
import { createHostedAutomation } from './hosted-automation.ts';
import { rulesId } from './hosted-rules.ts';
import GoogleAccess from './GoogleAccess.vue';
import GoogleLinkForm from './GoogleLinkForm.vue';
import InferenceDialog from './InferenceDialog.vue';
import { engineFor, providers } from './inference-plugins.ts';
import { useInferencePlugins } from './useInferencePlugins.ts';
import { useHostedProfiles } from './profile-controls.ts';
import { useWebActivity } from './activity.ts';
import BasePanel from '@/shared/ui/panel/BasePanel.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseCheckbox from '@/shared/ui/checkbox/BaseCheckbox.vue';
import IconLayers from '@/shared/ui/icon/icons/IconLayers.vue';
import IconCloudCheck from '@/shared/ui/icon/icons/IconCloudCheck.vue';
import StageComposer from './StageComposer.vue';
import StageAppearance from './StageAppearance.vue';
import StageMonitors from './StageMonitors.vue';
import StageSource from './StageSource.vue';
import { stageCopy } from './stage-copy.ts';
import { useI18n } from 'vue-i18n';
import { isLocale } from '@/shared/i18n/supported-locales.ts';
import { webAppCopy } from './copy.ts';
import AccountAccessForm from '@/features/cloud-account/ui/AccountAccessForm.vue';
import { accessCopy, type AccessIssue } from '@/features/cloud-account/model/access-copy.ts';
import WebResourceLink from './WebResourceLink.vue';
import { overlayRelayOrigin } from './origins.ts';
import { GoogleLink, overlayPlayerUrl, WebBackendClient, WebBackendError, type CloudRecord, type OverlayToken, type WebSession } from './api/backend-client.ts';
import { connectWebLive } from './api/live-client.ts';
import { downloadTextFile } from '@/shared/lib/download-file.ts';
import StageProjects from './StageProjects.vue';
import { parseSettings, stageManifest } from '@tiktools/stage-alerts';
import { stageSources } from './stage-sources.ts';
import { accountStorage } from './session-storage.ts';
import { useStageProjects } from './stage-projects.ts';
import { captionProject } from './stage-target.ts';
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
const exiting = ref(false);
const accountEmail = ref('');
const busy = ref(false);
const status = ref('');
const loginIssue = ref<AccessIssue>();
const pendingLink = ref<GoogleLink>();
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
const platform = ref<LivePlatform>('tiktok');
const storage = accountStorage();
const kick = useKickAccess(client, platform, liveHandle, status, t, connectLive, storage);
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
watch(kick.autoConnect, enabled => {
  if (!enabled) kick.pause();
  else if (liveConnected.value && platform.value === 'kick') kick.remember(activity.connection.activeCreator);
});
const sourcePanel = ref<InstanceType<typeof StageSource>>();
const sources = stageSources(client, storage);
const sessionKey = 'tiktools-web-session';
const expiryKey = sessionKey + '-expiry';
const displayEmailKey = sessionKey + '-email';
const restoring = ref(Boolean(storage.getItem(sessionKey)));
const googleState = ref<'hidden' | 'checking' | 'enabled' | 'retry'>('hidden');
const passwordUpdated = ref(false);
let recoveryAvailable = Promise.resolve(false);
const recovery = {
  mode: 'recover' as const,
  available: () => recoveryAvailable,
  request: (email: string) => client.requestPasswordReset(email),
  reset: (email: string, code: string, password: string) => client.resetPassword(email, code, password),
};
const discoveryAttempt = ref(0);
watch([signedIn, restoring, discoveryAttempt, exiting], ([open, waiting], _, onCleanup) => {
  googleState.value = 'hidden';
  if (open || waiting || exiting.value || (loginOnly && new URLSearchParams(location.search).get('resume') === '1')) return;
  googleState.value = 'checking';
  const request = new AbortController();
  onCleanup(() => request.abort());
  recoveryAvailable = client.authProviders(request.signal).then(providers => {
    if (!request.signal.aborted) googleState.value = providers.google ? 'enabled' : 'hidden';
    return providers.reset;
  }).catch(error => {
    // Servers without provider discovery still have a usable password form.
    if (request.signal.aborted) return false;
    googleState.value = 'hidden';
    if (!(error instanceof WebBackendError)) return false;
    if (error.status === 0 || error.status === 408 || error.status === 429 || error.status >= 500) {
      googleState.value = 'retry';
    }
    return false;
  });
}, { immediate: true });

function googleChallenge(signal: AbortSignal) {
  return client.googleChallenge(signal);
}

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
const { id: projectId, projects, conflict, valid, needsSave } = project;
const stageStatus = ref('');
watch([trigger, message, needsSave], () => {
  stageStatus.value = '';
  if (needsSave.value) listening.value = false;
}, { flush: 'sync' });
const StageStudio = defineAsyncComponent(() => import('./StageStudio.vue'));
const stagePage = stageManifest.ui.pages[0];
if (!stagePage) throw new Error('Missing Stage workspace page');
const stageMounted = ref(false);
const stageInstalled = computed(() => installed.has(STAGE_ALERTS_PLUGIN_ID));
const overlayPages = computed(() => [
  { pluginId: STAGE_ALERTS_PLUGIN_ID, id: stagePage.id, title: { default: t.value.stageAlerts, i18key: '' },
    icon: stagePage.icon, connectionOnly: false },
].filter(item => installed.has(item.pluginId)));
const overlayPlugin = computed(() => route.name === pluginPageRouteName
  ? overlayPages.value.find(item => route.params.pluginId === item.pluginId && route.params.pageId === item.id)?.pluginId
  : undefined);
const isCaption = computed(() => captionProject.test(projectId.value));
// Existing caption-only rules keep working without enabling other actions.
const stageEnabled = ref(false);
const destinations = computed(() => stageInstalled.value
  ? projects.value.filter(item => item.available && (captionProject.test(item.id) || stageEnabled.value))
    .map(item => ({ id: item.id }))
  : []);
// Refresh the action schema after a project is added, including JSON imports.
watch(() => destinations.value.map(item => item.id).join(','), () => {
  if (signedIn.value && control.current) void automation.refresh();
});

const openPlugin = (pluginId: string) => {
  const plugin = overlayPages.value.find(item => item.pluginId === pluginId);
  if (!plugin) return inference.open(pluginId);
  void router.push({ name: pluginPageRouteName, params: { pluginId, pageId: plugin.id } });
};

// Opening a project can issue a read-only overlay token. A guide may only visit an already mounted player.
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
    return overlayPages.value.some(item => to.params.pluginId === item.pluginId && to.params.pageId === item.id) || '/plugins';
  }
  return builtinPages.some(item => item.tab === to.meta.tab) || '/connections';
});

const home = computed(() => new URL(locale.value === 'en' ? '../' : '../landing/' + locale.value + '/', document.baseURI).href);

provide(hostedWorkspaceKey, {
  home,
  email: accountEmail, profiles: profiles.controls,
  membership: {
    load: signal => client.getPlan(signal),
    deleteChallenge: signal => client.deleteChallenge(signal),
    async changePassword(currentPassword, newPassword) {
      const owner = account;
      await client.changePassword(currentPassword, newPassword);
      if (owner !== account) return;
      resetWorkspace();
      passwordUpdated.value = true;
    },
    async deleteAccount(proof) {
      const owner = account;
      await client.deleteAccount(proof);
      if (owner === account) resetWorkspace();
    },
    requestVerification: signal => client.requestEmailVerification(signal),
    confirmVerification: (code, signal) => client.confirmEmailVerification(code, signal),
  },
  platform, kick, handle: liveHandle, busy: computed(() => liveBusy.value || kick.pending.value), connected: liveConnected, connect: connectLive,
  disconnect: () => disconnectLive(), status, copy: t, rates: activity.rates,
  conditionSamples: activity.samples,
  neuralSpeech: inference.neuralSpeech,
  plugins: createHostedPlugins({
    catalog, busy: computed(() => overlayBusy.value || inference.busy.value), install: installPlugin,
    installed: id => installed.has(id), copy: t, error: inference.error,
    open: openPlugin,
  }),
  discover: webLiveDiscovery(client, () => platform.value),
  pluginPages: overlayPages,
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

// A saved caption used to be the only installation marker for that layout.
function restoreStagePlugin() {
  stageEnabled.value = !!control.current?.rules.stage;
  const available = stageEnabled.value || projects.value.some(item => item.available && captionProject.test(item.id));
  if (available && catalog.value.some(row => row.id === STAGE_ALERTS_PLUGIN_ID && pluginInstallable(row))) {
    installed.add(STAGE_ALERTS_PLUGIN_ID);
  }
}

async function loadWorkspace(owner: number, session?: WebSession): Promise<void> {
  const [, listings] = await Promise.all([refreshDocuments(owner), client.listWebPlugins()]);
  if (owner !== account) return;
  catalog.value = mergeCatalogTargets(WEB_PLUGIN_CATALOG, listings);
  await router.replace('/connections');
  if (owner !== account) return;
  // Cached pages persist searches on unmount. Reset the isolated view before the next account mounts.
  appStorage().removeItem(VIEW_STATE_STORAGE_KEY);
  activity.connection.setOpenFeedAfterConnect(true);
  const rules = createHostedAutomation({
    extensions: { ...inference.extensions, overlays: () => destinations.value },
    backend: client, record: toRaw(documents.value.find(row => row.id === rulesId)),
    message: issue => t.value.cloud[issue],
    notify: control.notify,
    saved(record) {
      if (account !== owner) return;
      profiles.sync();
      documents.value = [...documents.value.filter(item => item.id !== rulesId), record];
    },
    async publish(id, payload, signal) {
      if (!destinations.value.some(item => item.id === id)) {
        throw Error('Unknown project');
      }
      await client.publishOverlaySignal(id, payload, signal);
      if (owner === account && !signal.aborted && id === projectId.value) show(payload, true);
    },
  });
  control.current = rules;
  inference.restore();
  profiles.sync();
  Object.assign(activity.rates, rules.rules.rates);
  restoreStagePlugin();
  // The authenticated rules are ready. Opening IndexedDB must not delay the LIVE page.
  void automation.refresh();
  if (owner !== account) return;
  // Closing the frame while documents are pending must cancel this sign-in.
  if (session) {
    kick.forget();
    storage.setItem(sessionKey, session.token);
    storage.setItem(expiryKey, String(session.expiresAt));
    storage.setItem(displayEmailKey, accountEmail.value);
  }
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

function signIn(email: string, password: string, registering: boolean) {
  return authenticate(async () => ({
    ...await client.login(email, password, registering ? 'register' : 'login'), email: email.trim(),
  }), registering ? 'register' : 'login');
}

async function googleSignIn(credential: string, nonce: string) {
  loginIssue.value = undefined;
  loginIssue.value = await authenticate(() => client.googleSession(credential, nonce), 'google');
}

async function cancelLink(issue?: AccessIssue) {
  if (busy.value) return;
  pendingLink.value = undefined;
  loginIssue.value = issue;
  await nextTick();
  workspace.value?.querySelector<HTMLInputElement>('#login-email')?.focus();
}

async function linkGoogle(password: string) {
  const link = pendingLink.value;
  if (!link || busy.value) return;
  const issue = await authenticate(() => link.confirm(password), 'link');
  if (issue) await cancelLink(issue);
}

async function authenticate(
  open: () => Promise<(WebSession & { email: string }) | GoogleLink>,
  method: 'google' | 'link' | 'register' | 'login',
): Promise<AccessIssue | undefined> {
  const registering = method === 'register';
  passwordUpdated.value = false;
  const owner = ++account;
  busy.value = true;
  status.value = t.value.signingIn;
  try {
    const session = await open();
    if (owner !== account) return;
    if (session instanceof GoogleLink) {
      pendingLink.value = session;
      return;
    }
    pendingLink.value = undefined;
    sources.clear();
    accountEmail.value = session.email;
    await loadWorkspace(owner, session);
    return undefined;
  } catch (error) {
    if (owner !== account) return;
    const authenticated = Boolean(client.sessionToken);
    resetWorkspace();
    if (authenticated) return 'backendUnavailable';
    if (error instanceof WebBackendError) {
      if (method === 'link' && error.status === 401) return 'linkFailed';
      if ((method === 'google' || method === 'link') && error.status === 409) return 'originalMethod';
      if (method === 'google' && error.status === 403) return 'registrationDisabled';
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
  platform.value = 'tiktok';
  liveHandle.value = '';
}

function resetWorkspace(notify = true): void {
  pendingLink.value = undefined;
  stopTour();
  restoring.value = false;
  window.clearTimeout(expiryTimer);
  kick.forget();
  storage.removeItem(expiryKey);
  storage.removeItem(displayEmailKey);
  const wasOpen = signedIn.value;
  // The parent owns navigation back to the landing. Never paint an access
  // form or start provider discovery in the outgoing full-screen iframe.
  if (wasOpen && loginOnly) exiting.value = true;
  account += 1;
  closeRules();
  stageMounted.value = false;
  stageEnabled.value = false;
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
  exiting.value = true;
  const logout = client.logout();
  resetWorkspace(false);
  try {
    await logout;
  } catch (error) {
    if (!(error instanceof WebBackendError && error.status === 401)) loginIssue.value = 'logoutUnconfirmed';
  } finally {
    if (loginOnly) parent.postMessage('tiktools:workspace-logout', location.origin);
    else exiting.value = false;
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
    if (document.schema === 'overlay/v1') restoreStagePlugin();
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
  const source = platform.value;
  const raw = liveHandle.value.trim().replace(/^@/, '');
  const handle = source === 'kick' ? raw.toLowerCase() : raw;
  if (liveBusy.value || kick.pending.value || !signedIn.value) return;
  if (source === 'kick' && !handle) {
    if (!kick.channel.value) {
      kick.prompt.value = true;
      return;
    }
    liveHandle.value = kick.channel.value;
    return connectLive();
  }
  if (source === 'kick' ? !validKickHandle(handle) : !validLiveHandle(handle, client.origin)) {
    status.value = t.value.invalidChannel;
    return;
  }
  if (liveConnected.value && activity.connection.activeCreator.toLowerCase() === handle.toLowerCase()) {
    await router.push('/feed');
    return;
  }
  // Manual selection supersedes an outstanding authorization lookup on reload.
  if (source === 'kick') kick.cancel();
  disconnectLive();
  const mine = ++attempt;
  let establishedRoom: string | undefined;
  liveBusy.value = true;
  status.value = t.value.liveConnecting;
  try {
    const connected = await live.connect(
      (isCurrent, signal) => connectWebLive(client, handle, signal, room => {
        if (!isCurrent()) return;
        if (establishedRoom) {
          if (establishedRoom !== room) throw new WebBackendError(403, 'Channel changed');
          status.value = '';
          return;
        }
        establishedRoom = room;
        if (source === 'kick') kick.remember(handle);
        else kick.forget();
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
      }, source),
      reason => {
        if (reason === 'session-ended') return resetWorkspace();
        disconnectLive();
        if (source === 'kick' && reason === 'revoked') void kick.change('inspect');
        status.value = reason === 'limited' ? t.value.trafficLimit : t.value.liveEnded;
      },
      source === 'kick' ? () => {
        if (!kick.autoConnect.value || handle !== kick.channel.value) return false;
        status.value = t.value.liveConnecting;
        return true;
      } : undefined,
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
    if (source === 'kick') {
      if (code === 403) return kick.denied(handle);
      messages[503] = t.value.kickUnavailable;
      messages[424] = t.value.kickFailed;
    }
    status.value = messages[code] ?? t.value.liveFailed;
  } finally {
    if (mine === attempt) liveBusy.value = false;
  }
}

function disconnectLive(accountReset = false): void {
  attempt++;
  if (!accountReset) kick.pause();
  if (accountReset || kick.pending.value) kick.cancel();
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

async function restoreOverlay(owner: number) {
  if (!signedIn.value || !overlayPages.value.length) return;
  const available = destinations.value;
  const selected = sources.restore(available.map(item => item.id));
  const record = documents.value.find(item => item.id === selected);
  if (!record) return;
  await withOverlay(async () => {
    await selectProject(record);
    if (owner === account) openPlugin(STAGE_ALERTS_PLUGIN_ID);
  });
}

// A sidebar change can happen while the previous editor is saving. Wait for it
// to settle, and attempt the new selection once per navigation.
let opening: string | undefined;
watch([overlayPlugin, overlayBusy], ([plugin, busy]) => {
  if (!plugin || stageMounted.value) {
    opening = undefined;
    return;
  }
  if (busy || opening === plugin) return;
  opening = plugin;
  const selected = sources.last(destinations.value.map(item => item.id));
  const record = documents.value.find(item => item.id === selected);
  if (record) void withOverlay(() => selectProject(record));
});

async function changeProject(id?: string, caption = false) {
  if (stageMounted.value && id === projectId.value) return;
  await withOverlay(async () => {
    const rules = control.current;
    if (!rules) return;
    if (!rules.rules.stage && !(id ? captionProject.test(id) : caption)) {
      await rules.installStage();
      if (control.current !== rules) return;
      stageEnabled.value = true;
    }
    const record = id ? documents.value.find(item => item.id === id) : await project.create(caption);
    if (record) await selectProject(record);
  });
}

function exportDesktop() {
  const draft = parseSettings(settings.value);
  if (draft && !isCaption.value) downloadTextFile(draft.document + '.json', JSON.stringify(draft, null, 2));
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
    const rules = control.current;
    if (!rules) return;
    const first = projects.value.find(item => item.available);
    const record = documents.value.find(item => item.id === first?.id);
    await selectProject(record ?? await project.create());
    await rules.installStage();
    if (control.current !== rules) return;
    restoreStagePlugin();
    await automation.refresh();
    if (control.current !== rules) return;
    openPlugin(listing.id);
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
  if (!value || needsSave.value || !outputReady.value || !overlayToken.value) return;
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
async function requireLogin() {
  restoring.value = false;
  if (!loginOnly) return;
  if (new URLSearchParams(location.search).get('resume') === '1') {
    parent.postMessage('tiktools:workspace-logout', location.origin);
    return;
  }
  await nextTick();
  const panel = workspace.value;
  if (!panel || signedIn.value) return;
  // The parent may keep the iframe hidden until it knows which view is ready.
  // In that case it has no layout yet, so readiness cannot depend on its size.
  parent.postMessage('tiktools:login-ready', location.origin);
  loginSize = new ResizeObserver(() => {
    if (panel.offsetHeight) parent.postMessage({ type: 'tiktools:login-size', height: panel.offsetHeight }, location.origin);
  });
  loginSize.observe(panel);
  window.addEventListener('keydown', closeLogin);
}

onMounted(() => {
  const saved = storage.getItem(sessionKey);
  const expiresAt = Number(storage.getItem(expiryKey));
  if (saved && expiresAt > 0 && expiresAt * 1000 <= Date.now()) {
    resetWorkspace();
    return void requireLogin();
  }
  if (!saved) return void requireLogin();
  busy.value = true;
  client.setSession(saved);
  accountEmail.value = storage.getItem(displayEmailKey) ?? '';
  const owner = ++account;
  void loadWorkspace(owner).then(async () => {
    if (owner !== account) return;
    restoring.value = false;
    if (!loginOnly) kick.restore();
    await restoreOverlay(owner);
  }).catch(error => {
    if (owner !== account) return;
    if (error instanceof WebBackendError && error.status === 401) resetWorkspace();
    else {
      // A failed document fetch does not invalidate the Studio session. A reload can retry it.
      client.setSession(undefined);
      closeRules();
      signedIn.value = false;
      loginIssue.value = 'backendUnavailable';
    }
    void requireLogin();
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
    <header v-if="!loginOnly && !signedIn && !restoring && !exiting" class="web-row web-heading">
      <h1><WebResourceLink resource="home" :url="home" :title="t.home">{{ t.title }}</WebResourceLink></h1>
      <a :href="demoHref()">{{ t.demoLink }}</a>
    </header>

    <div v-if="exiting || (restoring && !signedIn)" class="web-session-progress" role="status" aria-busy="true">
      <span>{{ exiting ? t.signingOut : t.signingIn }}</span>
      <progress :aria-label="exiting ? t.signingOut : t.signingIn" />
    </div>
    <section v-else-if="!signedIn" class="web-login" aria-labelledby="sign-in-title">
      <GoogleLinkForm
        v-if="pendingLink" :email="pendingLink.email" :locale="locale" :busy="busy"
        :confirm="linkGoogle" @cancel="cancelLink"
      />
      <AccountAccessForm v-else v-model:issue="loginIssue" :busy="busy" :authenticate="signIn" :recovery="recovery" :updated="passwordUpdated">
        <template v-if="googleState !== 'hidden'" #providers>
          <div v-if="googleState === 'checking'" class="web-google" aria-busy="true">
            <progress aria-label="Google" />
          </div>
          <GoogleAccess
            v-else-if="googleState === 'enabled'"
            :busy="busy" :locale="locale" :challenge="googleChallenge" :authenticate="googleSignIn"
          />
          <BaseButton v-else :disabled="busy" @click="discoveryAttempt++">{{ accessCopy[locale].retryGoogle }}</BaseButton>
        </template>
      </AccountAccessForm>
      <footer class="web-login__desktop">
        <WebResourceLink resource="download" :aria-label="t.downloadDesktop" aria-describedby="desktop-access">
          {{ t.downloadDesktop }}
          <small id="desktop-access">{{ t.desktopAccess }}</small>
        </WebResourceLink>
      </footer>
    </section>

    <App v-else>
      <template #plugin>
        <div v-if="overlayPlugin || stageMounted" v-show="!!overlayPlugin" class="web-pages">
          <div class="web-content">
            <BasePanel
              :title="t.stageAlerts" header-layout="inline"
              :data-stage-alerts="!isCaption ? 'true' : undefined" :data-caption-overlay="isCaption ? 'true' : undefined"
            >
              <template #leading><IconLayers /></template>
              <div class="web-stage" data-guide-scope="stage">
                <StageProjects
                  :text="stageText" :projects="projects" :selected="stageMounted ? projectId : ''"
                  :busy="overlayBusy" :valid="valid" :desktop="stageMounted && !isCaption"
                  @select="changeProject" @create="changeProject(undefined, $event)" @download="exportDesktop"
                />
                <p v-if="projects.some(item => !item.available)">{{ t.stageUnsupported }}</p>
                <template v-if="stageMounted">
                  <div class="web-stage__workbench">
                    <StageMonitors
                      :text="stageText" :preview-src="pluginSrc" :output-src="overlayUrl" :output-ready="outputReady"
                      :playing="outputPlaying" :invalid="!preview"
                      :can-test="!overlayBusy && outputReady && !!preview && pluginReady && !needsSave"
                      @test="withOverlay(sendTest)" @load="syncMotion"
                    />
                    <div class="web-stage__editor" data-guide="stage-message">
                      <StageComposer
                        v-model:trigger="trigger" v-model:message="message" :text="stageText" :choices="choices"
                        :variables="variables" :busy="overlayBusy" :invalid="!preview"
                      />
                      <StageAppearance
                        v-model:accent="settings[trigger].accent" v-model:seconds="settings[trigger].seconds"
                        :text="stageText" :busy="overlayBusy"
                      />
                      <div class="web-stage__actions">
                        <StageStudio
                          v-if="overlayPlugin" :key="projectId + trigger" :text="stageText"
                          :disabled="overlayBusy || !valid" :settings="settings" :trigger="trigger" :locale="locale"
                          @apply="Object.assign(settings[trigger], $event)"
                        />
                        <BaseButton variant="primary" :disabled="overlayBusy || !valid || conflict" @click="saveProject">
                          <template #icon><IconCloudCheck /></template>{{ t.saveOverlay }}
                        </BaseButton>
                      </div>
                      <div v-if="conflict" class="web-row" role="alert">
                        <p>{{ t.stageConflict }}</p>
                        <BaseButton :disabled="overlayBusy" @click="withOverlay(project.reload)">{{ t.discardDraft }}</BaseButton>
                      </div>
                      <p v-else-if="needsSave" role="status">{{ stageText.saveAppearance }}</p>
                      <p v-else-if="stageStatus" role="status">{{ stageStatus }}</p>
                    </div>
                  </div>
                  <div class="web-stage__listen" data-guide="stage-listen">
                    <BaseCheckbox
                      v-model="listening" :disabled="!liveConnected || !outputReady || !preview || overlayBusy || conflict || needsSave"
                    >
                      {{ t.listen }}
                    </BaseCheckbox>
                    <p>{{ liveConnected ? t.sendHint : t.connectForAlerts }}</p>
                  </div>
                  <StageSource
                    v-if="overlayPlugin" ref="sourcePanel" :text="stageText" :url="overlayUrl" :busy="overlayBusy" :copied="copied"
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
