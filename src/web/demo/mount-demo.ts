import { createAlertAudio, displayMessage, type WebAlert } from '@tiktools/overlay-sdk';
import { useCatalogStore } from '@/entities/catalog/model/catalog-store.ts';
import { guideAction, guideScope } from '@/features/guided-help/model/guide-vocabulary.ts';
import { runGuideAction } from '@/features/guided-help/model/guide-actions.ts';
import { abortableSleep } from './showcase/dom.ts';
import { walkthrough } from './showcase/walkthrough.ts';
import { usePackagesStore } from '@/entities/plugin-package/model/packages-store.ts';
import { stageVersion } from './alerts/release.ts';
import { showcaseSteps } from './showcase/script.ts';
import { stageManifest } from '@tiktools/stage-alerts';
import { pluginPageRouteName } from '@/app/router/tab-routes.ts';
import { guideCopy } from './alerts/guide.ts';
import { createProjection } from './alerts/projection.ts';
import { createProjects } from './alerts/projects.ts';
import StageWorkspace from './alerts/StageWorkspace.vue';
import TemplateEditor from './alerts/TemplateEditor.vue';
import { pluginPreviewKey, pluginWorkspaceKey, automationPreviewKey } from '@/entities/plugin/lib/plugin-preview.ts';
import { useConnectionStore } from '@/entities/connection/model/connection-store.ts';
import { menuAccessoryKey } from '@/shared/ui/menu/accessory.ts';
import { startupLoginKey } from '@/features/cloud-account/model/startup-login.ts';
import { providerGuideKey } from '@/entities/connection/lib/provider-guide.ts';
import DemoProviderGuide from './DemoProviderGuide.vue';
import { loginCopy } from './login-copy.ts';
import DemoPluginPreview from './DemoPluginPreview.vue';
import { createApp, h, defineComponent, reactive, ref, watch } from 'vue';
import { alertEditorKey, type StyledAlert } from './alerts/settings.ts';
import { overlayPreviewId } from './fixtures/catalog.ts';
import type { Router } from 'vue-router';
import { i18n } from '@/shared/i18n/i18n.ts';
import { installRemakeLocale } from '@/shared/i18n/remake-ui.ts';
import type { installDemoAppearance } from './appearance.ts';
import DemoToolbar from './DemoToolbar.vue';
import { createControlClient } from '@/shared/api/control-client.ts';
import { mountWorkspace } from '@/app/mount-workspace.ts';
import { createDemoHost, type DemoOverlayAlert } from './runtime/host.ts';
import { demoLiveModeUrl, demoRoute, validDemoRoute, type parseDemoOptions, type DemoLocale } from './scenarios.ts';
import { DEMO_STORAGE_PREFIX, demoParam, demoTiming, frameMessageType } from './contract.ts';
import { startTour, stopTour, type GuideSession } from '@/features/guided-help/index.ts';
import { guideCatalogContextKey } from '@/features/guided-help/model/catalog-context.ts';
import { tourRegistry } from '@/features/guided-help/model/registry.ts';
import { configureAppClock } from '@/shared/lib/app-clock.ts';
import { DEMO_AT } from './fixtures/scenario-state.ts';
import { diagnosticLog, diagnosticView } from '@/shared/diagnostics/log.ts';
import { createDemoPlayback, type PlaybackState } from './playback.ts';
import { demoTourScenarios, demoTourUrl, isDemoTour, scenarioTour, tourForRoute, demoTutorialIds } from './tours.ts';
import type { GuideOutcome } from '@/features/guided-help/model/types.ts';
import { connectionCopy } from './connection-copy.ts';
import { useNavigationStore } from '@/shared/model/navigation-store.ts';
import { useAutomationStore } from '@/entities/automation/model/automation-store.ts';
import type { BuiltinAppTab } from '@/types.ts';
import { parseFrameCommand, type ConnectionCase, type DemoFrameState } from './frame-messages.ts';
import { measureFrameHeight } from './frame-height.ts';
import { demoPreviewUrl } from './preview-url.ts';
import { mountShowcase, type ShowcaseHandle } from './showcase/mount-showcase.ts';
import type { ShowcaseFrameState } from './frame-messages.ts';
/** Guide states in which a tour owns the demo; playback and frame commands wait for them to end. */
const GUIDE_BUSY_STATES: readonly string[] = ['preparing', 'active'];
const isGuideBusy = (guideState: string) => GUIDE_BUSY_STATES.includes(guideState);
export async function bootDemo(options: ReturnType<typeof parseDemoOptions>, storage: { clear(): void }, appearance: ReturnType<typeof installDemoAppearance>, preferences?: Storage) {
  // Only the startup choice is shared across standalone tabs. Workspace state
  // and fictional account sessions stay isolated in their own demo instance.
  const preferenceKey = DEMO_STORAGE_PREFIX + 'startup-login';
  let choice: string | null = null;
  try { choice = preferences?.getItem(preferenceKey) ?? null; } catch { /* Storage may be blocked. */ }
  const promptEnabled = ref(!['hidden', 'guest', 'demo'].includes(choice ?? ''));
  const login = ref(false);
  const query = new URLSearchParams(location.search);
  const entry = !!preferences && !options.tour && !query.has(demoParam.scenario) && !query.has(demoParam.route)
    && (!location.hash || location.hash === '#' + demoRoute.connections);

  const overlayPreview = reactive<{ installed: boolean; blocked: boolean; received: StyledAlert | null; reveal: number; alert: DemoOverlayAlert | null; playback: StyledAlert | null }>({
    installed: false, blocked: false, received: null, reveal: 0, alert: null, playback: null,
  });
  const welcome = options.showcase && !options.record && !options.live && options.route === demoRoute.connections;
  const landing = options.showcase && options.framed && window.parent !== window;
  const projection = createProjection();
  const projects = createProjects(landing ? (scene, cue, alert) => {
    if (!host.overlayInstalled()) return;
    projection.send(scene, cue);
    if (alert) display(alert);
  } : undefined);
  const audio = createAlertAudio();
  let sequence = 0;
  function display(alert: StyledAlert) {
    if (!alertsAvailable || !host.overlayInstalled()) return false;
    if (landing) {
      const message = displayMessage(options.instance, ++sequence, alert);
      if (!message) return false;
      window.parent.postMessage(message, location.origin);
    } else if (alert.sound) {
      if (navigator.userActivation?.isActive) audio.unlock();
      overlayPreview.blocked = !audio.play(alert.volume);
    } else {
      audio.stop();
      overlayPreview.blocked = false;
    }
    return true;
  }
  function preview(alert: WebAlert) {
    if (!host.overlayInstalled()) return;
    const sample: StyledAlert = { ...alert, image: '', imageSize: 48, position: 'left' };
    overlayPreview.received = sample;
    showOverlayAlert(sample, true);
  }
  function replay() {
    if (!overlayPreview.received) return;
    if (!landing) overlayPreview.reveal++;
    showOverlayAlert({ ...overlayPreview.received }, true);
  }
  let playbackTimer: ReturnType<typeof setTimeout> | undefined;
  function onPlaybackAlert(alert: StyledAlert) {
    clearTimeout(playbackTimer);
    overlayPreview.playback = alert;

    playbackTimer = setTimeout(() => { overlayPreview.playback = null; }, alert.durationMs);
  }
  let alertTimer: ReturnType<typeof setTimeout> | undefined;
  function showOverlayAlert(alert: DemoOverlayAlert, manual = false) {
    if (manual) display(alert);
    else projects.action(alert);
    clearTimeout(alertTimer);
    overlayPreview.alert = alert;
    alertTimer = setTimeout(() => { overlayPreview.alert = null; }, alert.durationMs);
  }
  const host = createDemoHost(welcome ? 'connection' : options.scenario, options.locale, {
    // Explicit examples such as Cloud and Account need their seeded fixture.
    // The standalone welcome never provisions or signs in a visitor.
    startSignedOut: !!preferences && !options.tour && !query.has(demoParam.scenario),
    liveRelay: options.live, onOverlayAlert: showOverlayAlert, onPlaybackAlert, onSignal: projects.signal,
  });
  if (welcome) host.state.recentCreators = [];
  configureAppClock(() => DEMO_AT + host.diagnostics().ticks * demoTiming.tickMs);
  const client = createControlClient({ transport: host.transport });
  if (options.embed || !validDemoRoute(location.hash.slice(1))) location.hash = options.route;
  const recordFailure = () => diagnosticLog.record({ source: 'integrations', level: 'error', code: 'demo.simulated_action_failure', message: ({ en: 'Simulated action failed. Inspect the run result, then retry or reset.', es: 'Falló una acción simulada. Revisa el resultado y reintenta o reinicia.', pt: 'Uma ação simulada falhou. Confira o resultado e tente novamente ou reinicie.', fr: 'Une action simulée a échoué. Consultez le résultat, puis réessayez ou réinitialisez.', zh: '模拟操作失败。请检查执行结果，然后重试或重置。', ja: 'サンプルのアクションが失敗しました。実行結果を確認し、再試行するかリセットしてください。' })[options.locale], requestId: 'demo-request' });
  if (options.scenario === 'diagnostics') recordFailure();
  const toolbar = document.querySelector('#demo-controls');
  if (!(toolbar instanceof HTMLElement)) throw new Error('Demo controls element is missing.');
  const toolbarState = reactive({ paused: host.paused, busy: false, events: 0, status: 'ready' as PlaybackState['status'], guideState: 'idle', failure: false, ready: false, metrics: '', connectionCase: 'normal' as ConnectionCase, recommendedTour: scenarioTour(options.scenario), showStep: options.scenario === 'feed', showCases: options.scenario === 'connection' });
  let showcaseState: ShowcaseFrameState | undefined;
  let showcase: ShowcaseHandle | undefined;
  let height: number | undefined;
  function publishFrameState() {
    if (!options.framed || options.preview || window.parent === window) return;
    const state: DemoFrameState = { type: frameMessageType.state, instance: options.instance, ready: toolbarState.ready,
      paused: toolbarState.paused, busy: toolbarState.busy || isGuideBusy(toolbarState.guideState),
      events: toolbarState.events, status: toolbarState.status, connectionCase: toolbarState.connectionCase, ...(showcaseState ? { showcase: showcaseState } : {}) };
    if (height !== undefined) state.height = height;
    // The document URL retains the site's origin even when window.origin is opaque.
    window.parent.postMessage(state, location.origin);
  }
  const playback = createDemoPlayback(host, client, (state) => { Object.assign(toolbarState, state); publishFrameState(); });
  async function changeConnectionCase(kind: ConnectionCase) {
    playback.pause();
    await client.call('live.disconnect', {});
    toolbarState.connectionCase = kind;
    const copy = connectionCopy[options.locale];
    host.setConnectionExample(kind, kind === 'offline' ? copy.offlineHelp : kind === 'auth' ? copy.authHelp : '');
    publishFrameState();
  }
  const tourActions: { start?: (id: string, trigger?: HTMLElement) => void; stop?: () => void } = {};
  const onLocale = (locale: DemoLocale) => { const url = new URL(location.href); url.searchParams.set(demoParam.locale, locale); location.assign(url.href); };
  // The real-live toggle belongs only to the standalone demo: embedded,
  // framed, preview and showcase presentations must stay purely fictional so their
  // guided scripts never diverge. Switching modes is a navigation because the
  // host is constructed with the mode at boot.
  const liveToggleMode = options.embed || options.framed || options.preview || options.showcase ? undefined : options.live;
  const toggleLiveMode = () => {
    if (liveToggleMode === undefined) return;
    location.assign(demoLiveModeUrl(location.href, !options.live));
  };
  const alertsAvailable = !options.live && !options.record && !options.embed && !options.preview;
  const pageId = stageManifest.ui.pages[0]?.id;
  if (!pageId) throw new Error('Missing Stage workspace page');
  function openEditor() {
    if (!alertsAvailable || !host.overlayInstalled()) return;
    showcase?.interrupt();
    overlayPreview.installed = true;
    void workspaceRouter?.push({ name: pluginPageRouteName, params: { pluginId: overlayPreviewId, pageId } });
  }
  const controls = () => h(DemoToolbar, {
    onConfigureAlerts: openEditor,
    onReplay: replay,
    onEnableSound: () => {
      audio.unlock();
      const current = overlayPreview.alert ?? overlayPreview.playback;
      overlayPreview.blocked = !!current?.sound && !audio.play(current.volume);
    },
    ...toolbarState, locale: options.locale, embed: options.embed, liveMode: liveToggleMode, overlayPreview,
    onToggleLive: toggleLiveMode,
    onOverlayTemplates: () => {
      if (!options.live && host.overlayInstalled()) {
        void workspaceRouter?.push({ path: demoRoute.automations, query: { view: 'templates' } });
      }
    },
    docsUrl: new URL(`../${options.locale}/`, location.href).href,
    onLocale,
    onPlay: () => { if (!landing && overlayPreview.installed) audio.unlock(); void playback.play(); },
    onStep: () => { void playback.step(); }, onReset: resetDemo,
    onFailure: () => { toolbarState.failure = !toolbarState.failure; host.simulateError(toolbarState.failure); if (toolbarState.failure) recordFailure(); },
    onGuide: (id: string, trigger?: HTMLElement) => tourActions.start?.(id, trigger),
    onCancelGuide: () => tourActions.stop?.(),
    onConnectionCase: changeConnectionCase,
    welcome: login.value,
    onDismissWelcome(skip: boolean) {
      promptEnabled.value = !skip;
      login.value = false;
    },
  });
  const integrated = document.documentElement.dataset.demoStandalone === 'true';
  const toolbarApp = integrated ? undefined : createApp({ render: controls });
  if (toolbarApp) {
    toolbarApp.use(i18n);
    toolbarApp.use(installRemakeLocale);
    toolbarApp.config.idPrefix = 'demo-tools';
    toolbarApp.mount(toolbar);
  } else toolbar.remove();
  let workspaceRouter: Router | undefined;
  const app = await mountWorkspace({ client, locale: options.locale, configure(app) {
    if (integrated) app.provide(menuAccessoryKey, defineComponent({
      render: () => h('div', { id: 'demo-controls' }, [controls()]),
    }));
    app.provide(pluginPreviewKey, DemoPluginPreview);
    app.provide(providerGuideKey, DemoProviderGuide);
    if (preferences) {
      app.provide(startupLoginKey, { enabled: promptEnabled, label: loginCopy[options.locale].setting });
      const stop = watch(promptEnabled, enabled => {
        try {
          if (enabled) preferences.removeItem(preferenceKey);
          else preferences.setItem(preferenceKey, 'hidden');
        } catch { /* Keep the current session usable without durable storage. */ }
      }, { flush: 'sync' });
      app.onUnmount(stop);
    }
    if (alertsAvailable) {
      const studio = defineComponent({ setup: () => () => h(StageWorkspace, {
        locale: options.locale, projects, settings: host.stageSettings(), onPreview: preview,
        onListen: () => { if (host.paused) void playback.play(); },
      }) });
      app.provide(pluginWorkspaceKey, (id, page) => id === overlayPreviewId && page === pageId ? studio : undefined);
      app.provide(automationPreviewKey, {
        title: guideCopy[options.locale].title,
        component: defineComponent({ setup: () => () => h(TemplateEditor, {
          locale: options.locale, settings: host.stageSettings(),
        }) }),
      });
      app.provide(alertEditorKey, { open: openEditor, installed: () => overlayPreview.installed });
    }
    app.provide(guideCatalogContextKey, {
      tours: demoTutorialIds,
      onLaunch: (id, trigger) => tourActions.start?.(id, trigger),
      ...(options.preview ? {} : { previewUrl: (id) => demoPreviewUrl(id, options.locale) }),
    });
    const router = app.config.globalProperties.$router as Router;
    workspaceRouter = router;
    router.beforeEach((to) => options.embed && to.path !== options.route && to.path !== demoRoute.debug ? false : (to.name === pluginPageRouteName || validDemoRoute(to.fullPath)) ? true : demoRoute.feed);
    if (options.embed) {
      // Real connection actions normally open the feed. A focused lesson keeps
      // its panel visible so successes and failures can be inspected in place.
      const tabs: Record<NonNullable<typeof options.embed>, BuiltinAppTab> = { connection: 'connect', feed: 'feed', automation: 'behavior', points: 'points' };
      const target = tabs[options.embed];
      const navigation = app.runWithContext(() => useNavigationStore());
      navigation.open(target);
      const stop = watch(() => navigation.activeTab, (tab) => { if (tab !== target) navigation.open(target); }, { flush: 'sync' });
      app.onUnmount(stop);
    }
  } }).catch((error: unknown) => { playback.dispose(); toolbarApp?.unmount(); client.detach(); host.dispose(); configureAppClock(undefined); throw error; });
  if (workspaceRouter) {
    const refreshRecommendation = () => {
      const router = workspaceRouter;
      if (!router) return;
      toolbarState.recommendedTour = tourForRoute(router.currentRoute.value.fullPath, options.scenario);
      const path = router.currentRoute.value.path;
      toolbarState.showStep = path === demoRoute.feed;
      toolbarState.showCases = path === demoRoute.connections;
    };
    refreshRecommendation();
    const stopRecommendation = workspaceRouter.afterEach(refreshRecommendation);
    app.onUnmount(stopRecommendation);
  }
  const automation = app.runWithContext(() => useAutomationStore());
  // The shell validates plugin routes against the refreshed manifest snapshot.
  // Wait for that snapshot before navigating away from the installation job.
  const stopInstallListener = watch(() => automation.pluginUis.some(ui => ui.pluginId === overlayPreviewId), enabled => {
    if (enabled && landing) projection.prepare();
    if (enabled && workspaceRouter?.currentRoute.value.path === demoRoute.plugins) openEditor();
    if (!enabled) { projects.stop(); projection.close(); }
  });
  const connection = app.runWithContext(() => useConnectionStore());
  const catalog = app.runWithContext(() => useCatalogStore());
  const packages = app.runWithContext(() => usePackagesStore());
  if (welcome) {
    connection.setUniqueId('');
    connection.setOpenFeedAfterConnect(true);
  }
  let firstConnection = welcome;
  const guide = welcome && landing
    ? walkthrough(options.pace, () => showcase, resumeGuide, finishGuide)
    : undefined;
  if (guide) {
    app.onUnmount(guide.dispose);
    // Closing the review without submitting is an explicit opt-out, even
    // when the visitor leaves the package details visible.
    app.onUnmount(watch(() => packages.review, (next, previous) => {
      if (guide.enabled && previous.open && !previous.submitting && !next.open) finishGuide();
    }, { flush: 'sync' }));
  }
  const packageReview = '[data-guide="package-review"][data-package-id="' + overlayPreviewId + '"]';
  const onStagePage = () => workspaceRouter?.currentRoute.value.name === pluginPageRouteName &&
    workspaceRouter.currentRoute.value.params.pluginId === overlayPreviewId;
  function resumeGuide() {
    if (!guide || !showcase) return;
    if (!host.state.liveStatus.connected) {
      if (workspaceRouter?.currentRoute.value.path === demoRoute.connections) guide.run(introduce);
      return;
    }
    if (onStagePage()) {
      if (projects.state.selected === -1) guide.run(configure);
      else if (guide.enabled) finishGuide();
      else guide.run(async signal => {
        const button = await guide.point('.stage-controls .stage-test', signal, 650);
        button.click();
        finishGuide();
      });
    } else if (packages.review.open) {
      if (reviewMatches()) guide.run(install);
      else finishGuide();
    } else if (workspaceRouter?.currentRoute.value.path === demoRoute.plugins &&
      document.querySelector(packageReview) && showcaseSteps[showcase.state.step]?.id === 'alerts') {
      guide.run(reviewStage);
    } else if (showcase.state.paused) {
      guide.run(async () => { playback.pause(); showcase?.play(); });
    }
  }
  function finishGuide() {
    guide?.stop();
    showcase?.interrupt();
    if (showcase) {
      showcaseState = { ...showcase.state, paused: true, done: true };
      publishFrameState();
    }
  }
  async function introduce(signal: AbortSignal) {
    if (!guide) return;
    await guide.point('#live-handle', signal, 350);
    if (!connection.uniqueId.trim()) {
      for (const letter of 'demo_creator') {
        if (!showcase?.reducedMotion) await guide.sleep(145, signal);
        connection.setUniqueId(connection.uniqueId + letter);
      }
    }
    const submit = await guide.point('[data-guide="connection-submit"]', signal, 4500);
    if (!host.state.liveStatus.connected && connection.uniqueId.trim()) submit.click();
  }
  app.onUnmount(client.onTopic('live.connected', () => {
    if (!firstConnection) return;
    firstConnection = false;
    if (!guide?.enabled && !toolbarState.busy && host.paused) void playback.play();
  }));
  if (welcome && workspaceRouter) {
    app.onUnmount(workspaceRouter.afterEach((to, from, failure) => {
      if (!failure && guide?.enabled && from.path === demoRoute.connections && to.path === demoRoute.feed) resumeGuide();
    }));
  }
  function reviewMatches() {
    const { open, mode, spec, preview, submitting } = packages.review;
    return open && !submitting && mode === 'install' && spec?.kind === 'registry' && spec.id === overlayPreviewId &&
      preview?.id === overlayPreviewId && preview.version === stageVersion && !preview.incompatibility &&
      !preview.requiresSideloadConsent;
  }
  async function reviewStage(signal: AbortSignal) {
    if (!guide) return;
    await guide.point(packageReview, signal, 1800);
    const item = catalog.items.find(value => value.kind === 'plugin' && value.id === overlayPreviewId);
    if (!item || packages.review.open) { finishGuide(); return; }
    await catalog.install(item);
    signal.throwIfAborted();
    await install(signal);
  }
  async function install(signal: AbortSignal) {
    if (!guide || !reviewMatches()) { finishGuide(); return; }
    const button = await guide.point('[data-guide="package-confirm"]', signal, 3500);
    // Never confirm a different package, version, sideload or real installation.
    if (!reviewMatches() || options.live || !welcome || !landing) { finishGuide(); return; }
    button.click();
    await configure(signal);
  }
  async function configure(signal: AbortSignal) {
    if (!guide) return;
    await guide.point('.stage-picker [data-kind][aria-pressed="true"]', signal, 750, false);
    await guide.point('.stage-picker input', signal, 900, false);
    await guide.point('.stage-settings [aria-pressed="true"]', signal, 750, false);
    const play = await guide.point('.stage-picker .stage-play', signal, 1500);
    if (onStagePage() && host.overlayInstalled()) play.click();
    finishGuide();
  }
  async function showInstallation(signal: AbortSignal) {
    const guided = guide?.enabled;
    if (host.overlayInstalled()) {
      openEditor();
      if (guided && projects.state.selected === -1) guide?.run(configure);
      else finishGuide();
      return;
    }
    await abortableSleep((guided ? 1800 : 550) / options.pace, signal);
    const item = catalog.items.find(value => value.kind === 'plugin' && value.id === overlayPreviewId);
    if (signal.aborted) return;
    if (!item) { finishGuide(); return; }
    const opened = await runGuideAction(document, guideScope.plugins,
      guideAction.plugins.openResult + ':' + item.id, 'plugin-workspace');
    if (signal.aborted) return;
    if (!opened) { finishGuide(); return; }
    // The installer changes routes, ending the director. Hand the remaining
    // cursor sequence to the walkthrough before leaving the catalog.
    showcase?.interrupt();
    if (guided) guide?.run(reviewStage);
  }
  const discovery = await client.call<{ methods: Array<{ name: string }> }>('rpc.discover', {});
  let tour: GuideSession | undefined;
  const taskState = () => ({
    'connection.connected': host.state.liveStatus.connected,
    'automation.saved': host.wasSuccessful('automation.create') || host.wasSuccessful('automation.update'),
    'plugin.installed': host.wasSuccessful('plugins.install.set') && host.pluginInstalled(),
    'points.reviewed': host.wasSuccessful('points.config.set') || host.wasSuccessful('points.adjust'),
    'changes.reviewed': host.state.variableComparisons?.length === 0,
    'diagnostics.inspected': diagnosticLog.entries.value.some((entry) => entry.id === diagnosticView.selectedId.value),
  });
  const outcomeState = (outcome: GuideOutcome) => outcome === 'completed' || outcome === 'task-completed' ? 'completed' : outcome === 'unavailable' ? 'unavailable' : 'dismissed';
  const guideFrame = options.preview && options.framed && window.parent !== window;
  const opaqueGuide = guideFrame && window.origin === 'null';
  function reportGuide(message: { type: 'remake-tutorial:step'; step: string } | { type: 'remake-tutorial:end' }) {
    // The nested sandbox cannot target its opaque parent by origin. Keep this
    // protocol limited to public tutorial IDs, separate from demo commands.
    if (opaqueGuide) window.parent.postMessage({ ...message, instance: options.instance }, '*');
    else window.parent.postMessage(message, location.origin);
  }
  const launchTour = (id: string, trigger?: HTMLElement) => {
    if (!isDemoTour(id)) return;
    playback.pause();
    if (options.live || demoTourScenarios[id] !== options.scenario) {
      location.assign(demoTourUrl(location.href, id));
      return;
    }
    tour?.stop('replaced');
    toolbarState.guideState = 'preparing';
    const session = startTour(id, {
      demo: true,
      onStep: guideFrame ? step => reportGuide({ type: 'remake-tutorial:step', step }) : undefined,
      router: app.config.globalProperties.$router, capabilities: discovery.methods.map((method) => method.name), locale: options.locale, trigger, taskState, automationSnapshot: () => automation.behavior });
    tour = session;
    void session.ready.then((active) => { if (tour === session && active) toolbarState.guideState = 'active'; });
    void session.done.then((outcome) => {
      if (tour !== session) return;
      if (guideFrame) reportGuide({ type: 'remake-tutorial:end' });
      toolbarState.guideState = outcomeState(outcome);
      tour = undefined;
    });
  };
  tourActions.start = (id, trigger) => {
    if (tour?.id === id && toolbarState.guideState === 'active') tour.stop('dismissed');
    else launchTour(id, trigger);
  };
  tourActions.stop = () => { tour?.stop('dismissed'); tour = undefined; toolbarState.guideState = 'idle'; };

  if (entry && promptEnabled.value) login.value = true;
  toolbarState.ready = true;
  if (options.embed === 'feed') for (let index = 0; index < options.initialEvents; index += 1) await playback.step();
  // A direct inspector lesson needs a selectable event before the tour pauses playback.
  if (options.tour === 'feedInspector' && options.scenario === 'feed' && !toolbarState.events) await playback.step();
  if (options.tour) launchTour(options.tour);
  if (options.showcase && workspaceRouter) {
    showcase = mountShowcase({
      onCatalogReady: welcome ? showInstallation : undefined,
      router: workspaceRouter, record: options.record, pace: options.pace,
      stepEvent: (signal) => playback.step(signal),
      locale: options.locale,
      changed(state) {
        showcaseState = guide?.enabled && !firstConnection ? { ...state, paused: false } : state;
        publishFrameState();
      },
    });
    if (welcome) showcaseState = showcase.state;
    else showcase.start();
  }
  function onFrameCommand(event: MessageEvent) {
    if (!options.framed || !toolbarState.ready || event.source !== window.parent || window.parent === window) return;
    if (guideFrame) {
      if (event.origin !== (opaqueGuide ? 'null' : location.origin)) return;
      if (opaqueGuide && event.data?.instance !== options.instance) return;
      if (event.data?.type !== 'remake-tutorial:select' || !tour || tour.id !== options.tour || !isDemoTour(tour.id)) return;
      const step = event.data.step;
      if (tourRegistry[tour.id].steps.some(item => item.demo !== false && item.id === step)) tour.selectStep?.(step);
      return;
    }
    if (event.origin === 'null' || event.origin !== location.origin) return;
    const command = parseFrameCommand(event.data, options.instance);
    if (!command) return;
    if (command.action === 'showcase-play' && guide) {
      resumeGuide();
      if (guide.enabled && !firstConnection && showcase) {
        showcaseState = { ...showcase.state, paused: false };
        publishFrameState();
      }
      return;
    }
    if (command.action === 'showcase-goto' || command.action === 'showcase-pause') guide?.stop();
    if (command.action === 'showcase-goto' && welcome && !host.state.liveStatus.connected) {
      document.getElementById('live-handle')?.focus();
      return;
    }
    if (command.action === 'showcase-play' || command.action === 'showcase-goto') playback.pause();
    if (command.action === 'showcase-play') showcase?.play();
    else if (command.action === 'showcase-pause') {
      showcase?.pause();
      if (showcase) { showcaseState = showcase.state; publishFrameState(); }
    }
    else if (command.action === 'showcase-goto') {
      const quick = showcaseSteps[command.value]?.id === 'alerts' && overlayPreview.installed;
      if (welcome || quick) showcase?.pause();
      showcase?.goto(command.value, quick ? openEditor : undefined);
    } else if (command.action === 'reset') resetDemo();
    else if (command.action === 'theme') appearance.setHostTheme(command.value);
    else if (command.action === 'connection-case') void changeConnectionCase(command.value);
    else if (!toolbarState.busy && !isGuideBusy(toolbarState.guideState)) {
      showcase?.interrupt();
      if (command.action === 'play') void playback.play();
      else void playback.step();
    }
  }
  if (options.framed) window.addEventListener('message', onFrameCommand);
  publishFrameState();
  const timer = setInterval(() => playback.tick(), demoTiming.autoplayMs);
  // Observable state has no mutators or test-only globals, and is useful for support diagnostics.
  const publishMetrics = () => {
    if (projects.list.length && !host.stagePresent()) projects.reset();
    overlayPreview.installed = host.overlayInstalled();
    if (!overlayPreview.installed) {
      overlayPreview.alert = null;
      overlayPreview.received = null;
      overlayPreview.blocked = false;
      audio.stop();
      overlayPreview.playback = null;
    }
    // Sample layout only for opt-in fit frames, never on each playback mutation.
    if (options.fit && !options.showcase && !options.preview && window.parent !== window) height = measureFrameHeight();
    toolbarState.paused = host.paused;
    toolbarState.metrics = JSON.stringify({ host: host.diagnostics(), client: client.diagnostics?.() });
    publishFrameState();
  };
  // Publish once now so the first sample does not wait a whole interval.
  publishMetrics();
  const metricsTimer = setInterval(publishMetrics, demoTiming.metricsMs);
  let disposed = false;
  function cleanup() { if (disposed) return; disposed = true; appearance.dispose(); guide?.dispose(); projection.close(); audio.dispose(); stopInstallListener(); projects.reset(); clearTimeout(playbackTimer); clearTimeout(alertTimer); showcase?.dispose(); tour?.stop('disposed'); stopTour(); playback.dispose(); clearInterval(timer); clearInterval(metricsTimer); toolbarApp?.unmount(); client.detach(); host.dispose(); configureAppClock(undefined); window.removeEventListener('message', onFrameCommand); window.removeEventListener('pagehide', onPageHide); window.removeEventListener('pageshow', restore); }
  function dispose() { if (disposed) return; cleanup(); app.unmount(); }
  function resetDemo() {
    // Stop pending preference writes before clearing this instance's storage.
    dispose();
    storage.clear();
    location.reload();
  }
  function restore(event: PageTransitionEvent) { if (event.persisted) location.reload(); }
  function onPageHide(event: PageTransitionEvent) { dispose(); if (event.persisted) window.addEventListener('pageshow', restore, { once: true }); }
  window.addEventListener('pagehide', onPageHide);
  app.onUnmount(cleanup);
  return { app, host, dispose };
}
