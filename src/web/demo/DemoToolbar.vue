<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import StageOutput from './alerts/StageOutput.vue';
import { guideCopy } from './alerts/guide.ts';
import { alertCopy } from './alerts/copy.ts';
import type { StyledAlert } from './alerts/settings.ts';
import type { DemoOverlayAlert } from './runtime/host.ts';
import { useMediaQuery } from '@/shared/composables/media-query.ts';
import { useI18n } from 'vue-i18n';
import { currentAppTheme } from '@/shared/lib/app-theme.ts';
import { isLocale } from '@/shared/i18n/supported-locales.ts';
import { tutorialCard } from '@/features/guided-help/model/tutorial-catalog.ts';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseComboBox from '@/shared/ui/combo-box/BaseComboBox.vue';
import { demoParam } from './contract.ts';
import { loginCopy } from './login-copy.ts';
import BaseCheckbox from '@/shared/ui/checkbox/BaseCheckbox.vue';
import BaseDialog from '@/shared/ui/dialog/BaseDialog.vue';
import BasePanel from '@/shared/ui/panel/BasePanel.vue';
import BaseMenu from '@/shared/ui/menu/BaseMenu.vue';
import type { MenuAction, MenuEntry } from '@/shared/ui/menu/menu-types.ts';
import IconPlay from '@/shared/ui/icon/icons/IconPlay.vue';
import IconPause from '@/shared/ui/icon/icons/IconPause.vue';
import IconRefresh from '@/shared/ui/icon/icons/IconRefresh.vue';
import IconChevronRight from '@/shared/ui/icon/icons/IconChevronRight.vue';
import IconMoreVertical from '@/shared/ui/icon/icons/IconMoreVertical.vue';
import IconClose from '@/shared/ui/icon/icons/IconClose.vue';
import IconGear from '@/shared/ui/icon/icons/IconGear.vue';
import LanguageSwitcher from '@/shared/ui/language-switcher/LanguageSwitcher.vue';
import TutorialCatalogDialog from '@/features/guided-help/ui/TutorialCatalogDialog.vue';
import { type PlaybackStatus } from './playback.ts';
import { demoTutorialIds, type DemoTourId } from './tours.ts';
import type { DemoLocale, EmbeddedPanel } from './scenarios.ts';
import { demoPreviewUrl as buildDemoPreviewUrl } from './preview-url.ts';
import { toolbarCopy } from './toolbar-copy.ts';
import { demoTestId } from './test-ids.ts';
import { connectionCopy } from './connection-copy.ts';

const relayAvailable = Boolean(import.meta.env.VITE_TIKTOOLS_DEMO_RELAY);
const props = defineProps<{
  locale: DemoLocale;
  overlayPreview?: { installed: boolean; blocked?: boolean; received?: StyledAlert | null; reveal?: number; alert: DemoOverlayAlert | null; playback?: StyledAlert | null };
  welcome?: boolean;
  paused: boolean;
  busy: boolean;
  events: number;
  status: PlaybackStatus;
  guideState: string;
  failure: boolean;
  ready: boolean;
  docsUrl: string;
  metrics: string;
  embed?: EmbeddedPanel | null;
  connectionCase?: 'normal' | 'offline' | 'auth';
  /** Tour matching the section currently open in the workspace. */
  recommendedTour?: DemoTourId;
  /** Sample events are only visible on the feed; elsewhere the step control is hidden. */
  showStep?: boolean;
  /** Connection states are explained where the connection is being configured. */
  showCases?: boolean;
  /**
   * Real-live mode state for the standalone demo toggle. `undefined` hides the
   * toggle entirely (embedded, framed and showcase presentations stay purely
   * fictional so their guided scripts never diverge).
   */
  liveMode?: boolean;
}>();
const emit = defineEmits<{
  dismissWelcome: [skip: boolean];
  locale: [value: DemoLocale];
  play: [];
  step: [];
  reset: [];
  failure: [];
  guide: [id: DemoTourId];
  cancelGuide: [];
  connectionCase: [value: 'normal' | 'offline' | 'auth'];
  toggleLive: [];
  overlayTemplates: [];
  replay: [];
  enableSound: [];
  configureAlerts: [launcher: EventTarget | null];
}>();

const { t: translate } = useI18n();
const t = computed(() => toolbarCopy[props.locale]);
const copy = computed(() => connectionCopy[props.locale]);
const recommended = computed(() => props.recommendedTour ?? 'connection');
const guidesLabel = computed(() => translate('guides.catalog.button'));
const recommendedTitle = computed(() => tutorialCard(isLocale(props.locale) ? props.locale : 'en', recommended.value).title);
const connectionOptions = computed(() => (['normal', 'offline', 'auth'] as const).map((value) => ({ value, label: copy.value[value] })));
const playbackLabel = computed(() => {
  const labels = { ready: t.value.ready, connecting: t.value.connecting, playing: t.value.playing, paused: t.value.paused, disconnected: t.value.disconnected, limit: t.value.limitReached, error: t.value.playbackError };
  return labels[props.status];
});
const guideLabel = computed(() => ({ preparing: t.value.preparingGuide, active: t.value.activeGuide, completed: t.value.guideComplete, dismissed: t.value.guideDismissed, unavailable: t.value.guideUnavailable })[props.guideState]);
const playbackDisabled = computed(() => !props.ready || props.busy || props.status === 'limit' || ['preparing', 'active'].includes(props.guideState));
const compact = useMediaQuery('(max-width: 600px)');
const standalone = document.documentElement.dataset.demoStandalone === 'true';
const canOpenApp = standalone && window === window.top;
const welcomeCopy = computed(() => loginCopy[props.locale]);
const skipWelcome = ref(false);
const accessOpen = ref(false);
function dismissWelcome(signIn = false) {
  emit('dismissWelcome', skipWelcome.value);
  if (signIn) {
    loginTheme.value = currentAppTheme();
    accessButton.value = document.querySelector('.demo-toolbar__open-app');
    accessOpen.value = true;
  }
}
const accessFrame = ref<HTMLIFrameElement>();
const loginHeight = ref(440);
const accessButton = shallowRef<HTMLElement | null>(null);
const loginTheme = ref(currentAppTheme());

function openLogin(event: MouseEvent) {
  accessButton.value = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
  loginTheme.value = currentAppTheme();
  accessOpen.value = true;
}
const appUrl = computed(() => new URL(`../app/?locale=${props.locale}`, document.baseURI).href);

function onLoginMessage(event: MessageEvent) {
  if (!accessOpen.value || !accessFrame.value || event.source !== accessFrame.value.contentWindow
    || event.origin !== location.origin) return;
  if (event.data === 'tiktools:login-close') accessOpen.value = false;
  if (event.data?.type === 'tiktools:login-size' && Number.isFinite(event.data.height)) {
    loginHeight.value = Math.max(240, Math.min(1200, event.data.height));
  }
  if (event.data !== 'tiktools:workspace-ready') return;
  // The authenticated page restores its own session. No credentials cross the bridge.
  location.assign(appUrl.value);
}
watch(accessOpen, open => {
  if (open) window.addEventListener('message', onLoginMessage);
  else {
    window.removeEventListener('message', onLoginMessage);
    void nextTick(() => accessButton.value?.focus());
  }
});
onBeforeUnmount(() => window.removeEventListener('message', onLoginMessage));

const compactStandalone = computed(() => compact.value && standalone);
const controlsOpen = ref(!compact.value && (!standalone || new URLSearchParams(location.search).has(demoParam.scenario)));
watch(compact, (small) => {
  const focused = document.activeElement;
  const ownedFocus = Boolean(focused?.closest('.demo-dock, .demo-dock__trigger'));
  if (ownedFocus) void setControls(!small);
  else controlsOpen.value = !small;
});
async function setControls(open: boolean) {
  controlsOpen.value = open;
  await nextTick();
  const id = open ? demoTestId.closeControls : demoTestId.openControls;
  document.querySelector<HTMLElement>(`#demo-controls [data-testid="${id}"]`)?.focus();
}
function closePhoneControls(event: KeyboardEvent) {
  if (!compactStandalone.value || !controlsOpen.value || event.defaultPrevented) return;
  event.preventDefault();
  void setControls(false);
}
function closePhoneControlsOnFocusLeave(event: FocusEvent) {
  if (!compactStandalone.value || !controlsOpen.value || moreOpen.value) return;
  const root = event.currentTarget;
  if (root instanceof HTMLElement && !root.contains(event.relatedTarget instanceof Node ? event.relatedTarget : null)) {
    // Let the next focused workspace control become visible without moving focus back to the gear.
    controlsOpen.value = false;
  }
}
const overlayOpen = ref(false);
const overlayTarget = ref('');
watch(() => props.overlayPreview?.reveal, value => {
  if (!value) return;
  setControls(true);
  overlayOpen.value = true;
});
const visibleAlert = computed(() => {
  const target = overlayTarget.value.trim();
  return [props.overlayPreview?.alert, props.overlayPreview?.playback]
    .find(alert => alert && (!target || !alert.document || alert.document === target)) ?? null;
});
watch(() => props.overlayPreview?.installed, installed => {
  if (!installed) {
    overlayOpen.value = false;
    overlayTarget.value = '';
  }
});
const catalogOpen = ref(false);
const moreOpen = ref(false);
const menuAnchor = shallowRef<HTMLElement | null>(null);
const menuItems = computed<MenuEntry[]>(() => [{ id: 'failure', label: t.value.error, checked: props.failure }]);
function openMenu(event: MouseEvent) { menuAnchor.value = event.currentTarget as HTMLElement; moreOpen.value = !moreOpen.value; }
function selectAction(action: MenuAction) { if (action.id === 'failure') emit('failure'); }
function launchGuide(id: string) { if (demoTutorialIds.includes(id as DemoTourId)) emit('guide', id as DemoTourId); }

function demoPreviewUrl(id: string): string {
  return demoTutorialIds.includes(id as DemoTourId) ? buildDemoPreviewUrl(id as DemoTourId, props.locale) : '';
}
</script>
<template>
  <div
    class="demo-toolbar"
    :class="{ 'demo-toolbar--embedded': embed, 'demo-toolbar--phone': compactStandalone }"
    @keydown.esc="closePhoneControls"
    @focusout="closePhoneControlsOnFocusLeave"
  >
    <div
      v-if="!embed"
      class="demo-toolbar__heading"
    >
      <div class="demo-toolbar__identity">
        <a
          v-if="!standalone"
          class="demo-toolbar__brand"
          :href="docsUrl"
        >TikTools<span
          class="demo-toolbar__brand-divider"
          aria-hidden="true"
        >/</span><span>{{ t.demo }}</span></a>
        <span
          class="demo-toolbar__badge"
          :class="{ 'demo-toolbar__badge--live': liveMode }"
        ><span aria-hidden="true" />{{ liveMode ? t.realLive : t.fictional }}</span>
        <Teleport defer to="#demo-phone-options" :disabled="!compactStandalone || !controlsOpen">
          <button
            v-if="relayAvailable && liveMode !== undefined"
            v-show="!compactStandalone || controlsOpen"
            type="button"
            class="demo-toolbar__live-toggle"
            :title="t.realLiveHint"
            :aria-label="liveMode ? t.useSampleData : t.useRealLive"
            :data-testid="demoTestId.liveToggle"
            @click="emit('toggleLive')"
          >{{ liveMode ? t.useSampleData : t.useRealLive }}</button>
        </Teleport>
      </div>
      <Teleport defer to="#demo-phone-options" :disabled="!compactStandalone || !controlsOpen">
        <div v-show="!compactStandalone || controlsOpen" class="demo-toolbar__utilities">
          <a
            class="demo-toolbar__docs"
            :href="docsUrl"
          >{{ t.docs }}<span aria-hidden="true">↗</span></a>
          <LanguageSwitcher
            class="demo-toolbar__language"
            variant="select"
            :locale="locale"
            :label="t.language"
            @change="emit('locale', $event)"
          />
          <BaseButton
            variant="ghost"
            :disabled="!ready"
            :aria-label="t.more"
            :title="t.more"
            aria-haspopup="menu"
            :aria-expanded="moreOpen"
            :data-testid="demoTestId.more"
            @click="openMenu"
          >
            <template #icon>
              <IconMoreVertical />
            </template>
          </BaseButton>
        </div>
      </Teleport>
      <BaseButton
        v-if="canOpenApp"
        class="demo-toolbar__open-app"
        size="sm"
        variant="primary"
        aria-haspopup="dialog"
        @click="openLogin"
      >{{ t.openApp }}</BaseButton>
    </div>

    <BaseDialog v-if="welcome && canOpenApp" :open="true" :title="welcomeCopy.title" :width="420"
      @update:open="open => { if (!open) dismissWelcome() }">
      <div class="demo-welcome">
        <p>{{ welcomeCopy.detail }}</p>
        <BaseButton block variant="primary" @click="dismissWelcome()">
          <template #icon><IconPlay /></template>{{ welcomeCopy.tryDemo }}
        </BaseButton>
        <BaseButton block @click="dismissWelcome(true)">{{ welcomeCopy.signIn }}</BaseButton>
        <BaseCheckbox v-model="skipWelcome">{{ welcomeCopy.skip }}</BaseCheckbox>
      </div>
    </BaseDialog>
    <BaseDialog v-if="accessOpen" v-model:open="accessOpen" :title="t.webTitle" :width="432">
      <iframe
        ref="accessFrame"
        class="demo-app-access"
        :height="loginHeight"
        :src="appUrl + '&entry=login&theme=' + loginTheme"
        :title="t.webTitle"
        referrerpolicy="no-referrer"
      />
    </BaseDialog>

    <BaseButton
      v-if="standalone || !controlsOpen"
      class="demo-dock__trigger"
      :variant="standalone ? 'ghost' : 'primary'"
      :data-testid="demoTestId.openControls"
      data-demo-alert-return
      :aria-label="t.openControls"
      :aria-expanded="controlsOpen"
      @click="setControls(!controlsOpen)"
    >
      <template #icon>
        <IconGear />
      </template><span v-if="!standalone">{{ t.controls }}</span>
    </BaseButton>

    <!-- Standalone teleports need a stable destination across viewport changes. -->
    <BasePanel
      v-if="controlsOpen || standalone"
      v-show="controlsOpen"
      class="demo-dock"
      :data-testid="demoTestId.controlsPanel"
      :title="t.controls"
      header-layout="inline"
    >
      <template #actions>
        <BaseButton
          variant="ghost"
          :data-testid="demoTestId.closeControls"
          :aria-label="t.closeControls"
          aria-expanded="true"
          :title="t.closeControls"
          @click="setControls(false)"
        >
          <template #icon>
            <IconClose />
          </template>
        </BaseButton>
      </template>
      <div class="demo-toolbar__controls">
        <label
          v-if="showCases && !liveMode"
          class="demo-toolbar__field demo-toolbar__case"
        ><span>{{ copy.label }}</span><BaseComboBox
          :aria-label="copy.label"
          :options="connectionOptions"
          :model-value="connectionCase ?? 'normal'"
          :disabled="!ready || busy"
          @update:model-value="emit('connectionCase', $event as 'normal' | 'offline' | 'auth')"
        /></label>
        <div
          class="demo-toolbar__playback"
          role="group"
          :aria-label="t.demo"
        >
          <BaseButton
            v-if="!liveMode"
            variant="primary"
            :data-testid="demoTestId.play"
            :disabled="playbackDisabled"
            :pressed="!paused"
            @click="emit('play')"
          >
            <template #icon>
              <IconPlay v-if="paused" /><IconPause v-else />
            </template>{{ paused ? t.play : t.pause }}
          </BaseButton>
          <BaseButton
            v-if="showStep && !liveMode"
            :data-testid="demoTestId.step"
            :disabled="playbackDisabled"
            @click="emit('step')"
          >
            <template #icon>
              <IconChevronRight />
            </template>{{ t.step }}
          </BaseButton>
          <BaseButton
            variant="ghost"
            :data-testid="demoTestId.reset"
            :aria-label="t.reset"
            :title="t.reset"
            @click="emit('reset')"
          >
            <template #icon>
              <IconRefresh />
            </template>
          </BaseButton>
        </div>
        <div
          v-if="!embed"
          class="demo-toolbar__guides"
        >
          <p class="demo-toolbar__recommendation">
            <span>{{ t.recommended }}</span>
            <strong>{{ recommendedTitle }}</strong>
          </p>
          <BaseButton
            :data-testid="demoTestId.guide"
            :disabled="!ready"
            @click="catalogOpen = true"
          >
            {{ guidesLabel }}
          </BaseButton>
          <BaseButton
            v-if="['preparing', 'active'].includes(guideState)"
            variant="ghost"
            :data-testid="demoTestId.closeGuide"
            :aria-label="t.closeGuide"
            @click="emit('cancelGuide')"
          >
            {{ t.closeGuide }}
          </BaseButton>
        </div>
      </div>
      <div v-if="overlayPreview?.installed && !liveMode && !embed" class="demo-overlay-preview">
        <BaseButton v-if="liveMode === false" @click="emit('configureAlerts', $event.currentTarget)">{{ alertCopy[locale].title }}</BaseButton>
        <BaseButton v-if="overlayPreview.blocked" @click="emit('enableSound')">{{ guideCopy[locale].enable }}</BaseButton>
        <BaseButton :pressed="overlayOpen" @click="overlayOpen = !overlayOpen">{{ overlayOpen ? t.hideOverlayPreview : t.openOverlayPreview }}</BaseButton>
        <div v-if="overlayOpen" class="demo-overlay-preview__canvas" role="region" :aria-label="t.overlayPreview">
          <small>{{ t.overlayPreview }}</small>
          <BaseButton v-if="overlayPreview.received" @click="emit('replay')">{{ guideCopy[locale].replay }}</BaseButton>
          <BaseButton @click="emit('overlayTemplates'); setControls(false)">{{ translate('automations.templates.open') }}</BaseButton>
          <BaseTextField v-model="overlayTarget" :aria-label="t.overlayTarget" :placeholder="t.overlayTarget" />
          <div v-if="visibleAlert" role="status" class="demo-overlay-preview__alert" data-testid="demo-overlay-alert">
            <small v-if="visibleAlert.document">{{ visibleAlert.document }}</small>
            <StageOutput :alert="visibleAlert" :locale="locale" :title="t.overlayPreview" />
          </div>
          <p v-else>{{ t.overlayWaiting }}</p>
        </div>
      </div>
      <div v-if="standalone" v-show="compactStandalone" id="demo-phone-options" class="demo-toolbar__phone-options" />
      <div
        class="demo-toolbar__status"
        role="status"
        aria-live="polite"
      >
        <span
          v-if="!liveMode"
          :data-testid="demoTestId.playbackStatus"
          :data-status="status"
        >{{ playbackLabel }}</span>
        <span
          v-if="guideLabel"
          :data-testid="demoTestId.guideStatus"
          :data-status="guideState"
        >{{ guideLabel }}</span>
      </div>
    </BasePanel>
    <output
      :data-testid="demoTestId.eventCount"
      aria-live="off"
      hidden
    >{{ events }} / 300</output>
    <output
      :data-testid="demoTestId.metrics"
      aria-live="off"
      hidden
    >{{ metrics }}</output>
    <BaseMenu
      v-model:open="moreOpen"
      :anchor="menuAnchor"
      :items="menuItems"
      placement="bottom-end"
      @select="selectAction"
    />
    <TutorialCatalogDialog
      v-if="!embed"
      v-model:open="catalogOpen"
      :tours="demoTutorialIds"
      :initial-tour="recommended"
      :on-launch="launchGuide"
      :preview-url="demoPreviewUrl"
    />
  </div>
</template>
