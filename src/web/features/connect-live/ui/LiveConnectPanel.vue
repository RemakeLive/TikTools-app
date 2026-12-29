<script setup lang="ts">
import { useGuideTaskState } from '@/features/guided-help/model/guide-task-state.ts';
import DiagnosticStatusAction from "@/shared/diagnostics/DiagnosticStatusAction.vue";
import { computed, markRaw, ref, useId, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { isConnectionBusy } from '@/entities/connection/lib/connection-status.ts';
import LiveConnectionFrame from '@/entities/connection/ui/LiveConnectionFrame.vue';
import BaseAlert from '@/shared/ui/alert/BaseAlert.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import BaseSwitch from '@/shared/ui/switch/BaseSwitch.vue';
import IconHistory from '@/shared/ui/icon/icons/IconHistory.vue';
import IconUser from '@/shared/ui/icon/icons/IconUser.vue';
import BaseMenu from '@/shared/ui/menu/BaseMenu.vue';
import type { MenuAction, MenuEntry } from '@/shared/ui/menu/menu-types.ts';
import BasePasswordField from '@/shared/ui/text-field/BasePasswordField.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import type { ProviderManager } from '@/entities/connection/model/provider-manager.ts';
import type { ConnectionStatus } from '@/types.ts';

const props = defineProps<{
  options?: ReturnType<ProviderManager['connectionOptions']>;
  cookieAvailable?: boolean;
  packageError?: string;
  platform?: { name: string; manage?: () => void };
  status: ConnectionStatus;
  recents?: readonly string[];
  handleMaxLength?: number;
  allowEmptyHandle?: boolean;
  error: string;
  reconnectAttempt?: number | null;
  reconnectDelayMs?: number | null;
  maxReconnectAttempts?: number;
  monitorEnabled?: boolean;
  monitorPhase?: string;
  monitorBusy?: boolean;
  monitorError?: string;
}>();

const handle = defineModel<string>('handle', { required: true });
const cookie = defineModel<string>('cookie', { required: true });
const useCookie = defineModel<boolean>('useCookie', { default: false });
const autoConnect = defineModel<boolean>('autoConnect', { default: false });
const openFeedAfterConnect = defineModel<boolean>('openFeedAfterConnect', { default: false });

const emit = defineEmits<{
  connect: [];
  disconnect: [];
  reconnect: [];
  'stop-monitor': [];
  'select-recent': [handle: string];
}>();

const { t } = useI18n();
const formId = useId();
const recentsButton = useTemplateRef('recentsButton');
const recentsOpen = ref(false);

const live = computed(() => props.status === 'connected');
const busy = computed(() => isConnectionBusy(props.status));
const locked = computed(() => live.value || busy.value || props.monitorEnabled || props.monitorBusy);
const recentItems = computed<MenuEntry[]>(() =>
  (props.recents ?? []).map((entry) => {
    const clean = entry.replace(/^@/, '');
    return { id: clean, label: `@${clean}`, icon: markRaw(IconUser) };
  }),
);

function submit(): void {
  if (!locked.value && (props.allowEmptyHandle || handle.value.trim())) emit('connect');
}

// Embedded demos disallow native form submission. Preserve IME confirmation
// and use the same guarded connection path as the footer button.
function confirmCreator(event: KeyboardEvent): void {
  if (event.isComposing || event.repeat) return;
  event.preventDefault();
  submit();
}

function onRecent(action: MenuAction): void {
  emit('select-recent', action.id);
}
useGuideTaskState(() => ({ 'connection.connected': props.status === 'connected' }));
</script>

<template>
  <LiveConnectionFrame
    :platform="platform"
    :status="status"
    :reconnect-attempt="reconnectAttempt"
    :reconnect-delay-ms="reconnectDelayMs"
    :max-reconnect-attempts="maxReconnectAttempts"
  >
    <template v-if="error || $slots.status" #status>
      <DiagnosticStatusAction v-if="error" :label="t('diagnostics.connectionFailed')" source="live" />
      <slot v-else name="status" />
    </template>
    <BaseAlert
      v-if="packageError"
      :title="t('providers.packageError')"
      compact
    >
      {{ packageError }}
    </BaseAlert>
    <form
      :id="formId"
      class="live-connect"
      @submit.prevent="submit"
    >
      <slot name="platform" />
      <span class="live-connect__handle" data-guide="connection-handle">
        <BaseTextField
          id="live-handle"
          @keydown.enter="confirmCreator"
          v-model="handle"
          class="live-connect__field"
          :placeholder="t('connections.live.handlePlaceholder')"
          :aria-label="t('connections.live.creator')"
          :maxlength="handleMaxLength"
          :title="live ? t('connections.live.lockedHint') : t('connections.live.handleHint')"
          :disabled="locked"
          autocomplete="off"
          spellcheck="false"
        >
          <template #prefix>
            @
          </template>
        </BaseTextField>
        <span v-if="recents" ref="recentsButton">
          <BaseIconButton
            :label="t('connections.live.recents')"
            variant="default"
            :disabled="locked || !recents.length"
            @click="recentsOpen = !recentsOpen"
          >
            <IconHistory />
          </BaseIconButton>
        </span>
      </span>
      <BaseSwitch
        v-if="!options || options.authentication"
        v-model="useCookie"
        :disabled="locked || !cookieAvailable"
      >
        {{ cookieAvailable ? t('connections.live.useCookie') : t('connections.live.cookieDesktop') }}
      </BaseSwitch>
      <BasePasswordField
        v-if="cookieAvailable && useCookie && (!options || options.authentication)"
        id="live-cookie"
        v-model="cookie"
        :placeholder="t('connections.live.cookiePlaceholder')"
        :aria-label="t('connections.live.cookie')"
        :title="t('connections.live.cookieHint')"
        :disabled="locked"
        autocomplete="off"
      />
      <span v-if="!options || options.autoConnect || monitorEnabled" data-guide="connection-options" :title="t('connections.monitor.startHint')">
        <BaseSwitch
          v-model="autoConnect"
          :disabled="monitorBusy || (!monitorEnabled && (live || busy))"
        >
          {{ t('connections.monitor.start') }}
        </BaseSwitch>
      </span>
      <span v-if="!options || options.openFeed" data-guide="connection-open-feed">
        <BaseSwitch
          v-model="openFeedAfterConnect"
          data-testid="connection-open-feed"
        >
          {{ t('connections.live.openFeedAfterConnect') }}
        </BaseSwitch>
      </span>
      <BaseAlert
        v-if="monitorEnabled"
        inline
        tone="info"
        :title="t('connections.monitor.status', { phase: t(`connections.monitor.phases.${monitorPhase || 'waiting'}`) })"
      />
      <DiagnosticStatusAction
        v-if="monitorError"
        :label="t('diagnostics.monitorFailed')"
        source="monitor"
      />
      <BaseAlert
        v-if="error && !handle.trim()"
        class="live-connect__error"
        inline
        :title="t('connection.handleRequired')"
      />
      <slot name="hint" />
    </form>
    <BaseMenu
      v-if="recents"
      v-model:open="recentsOpen"
      :items="recentItems"
      :anchor="recentsButton"
      placement="bottom-end"
      @select="onRecent"
    />
    <template #footer>
      <BaseButton
        v-if="monitorEnabled"
        variant="danger"
        :disabled="monitorBusy"
        @click="emit('stop-monitor')"
      >
        {{ t('connections.monitor.stop') }}
      </BaseButton>
      <template v-else-if="live">
        <BaseButton @click="emit('reconnect')">
          {{ t('connection.reconnect') }}
        </BaseButton>
        <BaseButton
          variant="danger"
          @click="emit('disconnect')"
        >
          {{ t('connection.disconnect') }}
        </BaseButton>
      </template>
      <BaseButton
        v-else-if="busy"
        variant="danger"
        @click="emit('disconnect')"
      >
        {{ t('common.cancel') }}
      </BaseButton>
      <template v-else>
        <BaseButton
          v-if="status === 'error'"
          @click="emit('reconnect')"
        >
          {{ t('connection.reconnect') }}
        </BaseButton>
        <BaseButton
          variant="primary"
          type="submit"
          :form="formId"
          data-guide="connection-submit"
          :disabled="!allowEmptyHandle && !handle.trim()"
          @click.prevent="submit"
        >
          {{ t('connection.connect') }}
        </BaseButton>
      </template>
    </template>
  </LiveConnectionFrame>
</template>
