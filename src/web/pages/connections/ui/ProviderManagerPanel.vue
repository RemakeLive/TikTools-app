<script setup lang="ts">
import { computed, onDeactivated, reactive, ref, useId, watch } from 'vue';
import { useOpenFeedPreference } from '@/entities/connection/model/open-feed-preference.ts';
import { useI18n } from 'vue-i18n';
import { errorMessage } from '@/shared/api/control-contracts.ts';
import BaseAlert from '@/shared/ui/alert/BaseAlert.vue';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import IconTrash from '@/shared/ui/icon/icons/IconTrash.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseEmptyState from '@/shared/ui/empty-state/BaseEmptyState.vue';
import LiveConnectionFrame from '@/entities/connection/ui/LiveConnectionFrame.vue';
import { isConnectionBusy } from '@/entities/connection/lib/connection-status.ts';
import BaseConfirmDialog from '@/shared/ui/dialog/BaseConfirmDialog.vue';
import BaseSwitch from '@/shared/ui/switch/BaseSwitch.vue';
import ConnectionIndicator from '@/entities/connection/ui/ConnectionIndicator.vue';
import BaseDialog from '@/shared/ui/dialog/BaseDialog.vue';
import PlatformHeader from './PlatformHeader.vue';
import ProviderDirectory from './ProviderDirectory.vue';
import PlatformDiscoveryGuide from './PlatformDiscoveryGuide.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import {
  TIKTOK_PROVIDER_ID, normalizedHandle, providerDisplayName, providerSessionStatus, type ProviderManager, type CatalogItem,
} from '@/entities/connection/model/provider-manager.ts';

const props = defineProps<{ manager: ProviderManager; keepTiktok?: boolean; hasControls?: boolean; preferredProvider?: string }>();
const emit = defineEmits<{ 'select-platform': [id: string]; 'open-feed': [provider: string, name: string, room?: string] }>();
const { t } = useI18n();
const catalog = ref<CatalogItem[]>([]);
const selected = ref('');
const managing = ref(false);
const confirmingRemoval = ref(false);
const removalId = ref('');
const failedRemovals = reactive(new Map<string, string>());
const formId = useId();
const platforms = computed(() => {
  const ids = props.manager.rows.value.map(row => row.id);
  // Keep controls for an active session even if its package was removed.
  return props.keepTiktok && !ids.includes(TIKTOK_PROVIDER_ID) ? [...ids, TIKTOK_PROVIDER_ID] : ids;
});
watch(platforms, (ids) => {
  if (!ids.includes(selected.value)) selected.value = ids[0] ?? '';
}, { immediate: true });

watch(() => platforms.value.find(id => id === props.preferredProvider), (id) => {
  if (id) select(id);
}, { immediate: true });

function platformName(id: string): string {
  if (id === TIKTOK_PROVIDER_ID) return t('connections.live.title');
  return props.manager.rows.value.find(row => row.id === id)?.entry?.manifest?.name ?? providerDisplayName(id);
}

function choosePlatform(id: string): void {
  select(id);
  emit('select-platform', id);
}

function select(id: string): void {
  selected.value = id;
  managing.value = false;
}

const channels = reactive(new Map<string, string>());
const pending = reactive(new Set<string>());
const failures = reactive(new Map<string, string>());
// Retained failures predate a retry. Only a new session can acknowledge it.
const requested = reactive(new Map<string, Set<string>>());

function channelFor(id: string): string {
  const draft = props.manager.canConnect(id) ? channels.get(id) : undefined;
  return draft ?? singleSession.value?.channel?.handle ?? '';
}

async function run(id: string, action: () => Promise<void>, connect = false): Promise<void> {
  if (pending.has(id)) return;
  pending.add(id);
  failures.delete(id);
  requested.delete(id);
  if (connect) {
    const sessions = props.manager.rows.value.find(row => row.id === id)?.sessions ?? [];
    requested.set(id, new Set(sessions.map(session => session.sessionId)));
  }
  try {
    await action();
  } catch (error) {
    requested.delete(id);
    failures.set(id, errorMessage(error));
  } finally {
    pending.delete(id);
  }
}

const tiktok = computed(() => selected.value === TIKTOK_PROVIDER_ID);
const current = computed(() => props.manager.rows.value.find(row => row.id === selected.value));
const singleSession = computed(() => current.value?.sessions.length === 1 ? current.value.sessions[0] : undefined);
const channelAlreadyActive = computed(() => {
  const handle = normalizedHandle(channelFor(selected.value));
  return current.value?.sessions.some(session =>
    !session.ended && session.channel?.handle && normalizedHandle(session.channel.handle) === handle);
});
const showSessionInField = computed(() => {
  const session = singleSession.value;
  if (!session?.channel?.handle) return false;
  const draft = channels.get(selected.value)?.trim();
  return !props.manager.canConnect(selected.value) || draft === undefined || normalizedHandle(draft) === normalizedHandle(session.channel.handle);
});
const activeInField = computed(() => showSessionInField.value && !singleSession.value?.ended);
const canDisconnectSingle = computed(() => activeInField.value && props.manager.canDisconnect.value);
const sessionStatus = computed(() => {
  const session = singleSession.value;
  if (session && !session.ended) return providerSessionStatus[session.state];
  if (failures.has(selected.value)) return 'error';
  if (pending.has(selected.value) || requested.has(selected.value)) return 'connecting';
  return session ? providerSessionStatus[session.state] : 'disconnected';
});
const sessionLabel = computed(() => {
  if (sessionStatus.value === 'connected') return t('providers.chatConnected');
  if (requested.has(selected.value) && !pending.has(selected.value)) return t('providers.requested');
  return undefined;
});

function disconnectSingle(): void {
  const session = singleSession.value;
  const id = selected.value;
  if (session && canDisconnectSingle.value) disconnect(id, session);
}

const installed = computed(() => props.manager.desktop ? props.manager.rows.value.flatMap(({ entry }) => entry ? [entry] : []) : []);
watch(() => props.manager.rows.value, (rows) => {
  for (const [id, previous] of requested) {
    const row = rows.find(item => item.id === id);
    if (!row || row.sessions.some(session => !previous.has(session.sessionId))) requested.delete(id);
  }
});
// A live session can outlast the package that started it.
const choices = computed(() => {
  const installed = new Set(props.manager.rows.value.filter(row => row.entry).map(row => row.id));
  return catalog.value.filter(item => !installed.has(item.id));
});
const visiblePlatforms = computed(() => platforms.value
  .filter(id => {
    const row = props.manager.rows.value.find(item => item.id === id);
    return id === selected.value || !row?.entry || row.entry.enabled || row.sessions.length;
  })
  .map(id => ({ id, name: platformName(id) })));

const singlePlatform = computed(() => {
  const platform = visiblePlatforms.value.length === 1 ? visiblePlatforms.value[0] : undefined;
  if (!platform) return undefined;
  return { name: platform.name, manage: props.manager.desktop || props.manager.available.value ? openManager : undefined };
});

function openManager(): void {
  managing.value = true;
  refresh();
}

function refresh(): void {
  void run('', async () => {
    await props.manager.refresh();
    catalog.value = props.manager.desktop ? await props.manager.catalog() : [];
  });
}

// A failed file cleanup can outlive the package's inventory entry. Never
// offer a second removal action for a package that was installed again.
const cleanupRetries = computed(() => [...failedRemovals].filter(([id]) =>
  !installed.value.some(entry => entry.id === id)));

function askToRemove(id: string): void {
  removalId.value = id;
  confirmingRemoval.value = true;
}

function remove(): void {
  const id = removalId.value;
  confirmingRemoval.value = false;
  void run('', async () => {
    try {
      await props.manager.remove(id);
      failedRemovals.delete(id);
    } catch (error) {
      if (installed.value.some(entry => entry.id === id)) throw error;
      failedRemovals.set(id, errorMessage(error));
    }
    catalog.value = await props.manager.catalog();
  });
}

function add(item: CatalogItem): void {
  void run('', async () => {
    const id = await props.manager.install(item);
    failedRemovals.delete(id);
    if (platforms.value.includes(id)) choosePlatform(id);
  });
}

const openFeed = useOpenFeedPreference(() => selected.value);
let intent: { stream: string; acknowledged: boolean; seen: boolean } | undefined;
function cancelNavigation() {
  intent = undefined;
}
onDeactivated(cancelNavigation);
watch([selected, openFeed], cancelNavigation, { flush: 'sync' });

function disconnect(id: string, session: { stream: string; sessionId: string }): void {
  if (intent?.stream === session.stream) cancelNavigation();
  void run(id, () => props.manager.disconnect(id, session.stream, session.sessionId));
}

// Observe transitions synchronously, including ones preceding the RPC reply.
// An ended or retrying stream must never navigate from a later snapshot.
function confirmConnection() {
  const row = current.value;
  if (!intent) return;
  if (!row) return cancelNavigation();
  const session = row.sessions.find(item => item.stream === intent?.stream);
  if (!session) {
    if (intent.seen) cancelNavigation();
    return;
  }
  intent.seen = true;
  if (session.ended || session.state === 'error' || session.state === 'reconnecting') return cancelNavigation();
  if (session.state !== 'connected' || !intent.acknowledged) return;
  cancelNavigation();
  emit('open-feed', row.id, platformName(row.id), session.channel?.roomId);
}
watch(current, confirmConnection, { flush: 'sync' });

function connect(id: string): void {
  const channel = channelFor(id).trim();
  if (!channel || !props.manager.canConnect(id) || channelAlreadyActive.value || pending.has(id)) return;
  const stream = props.manager.newStream();
  intent = openFeed.value && props.manager.connectionOptions(id).openFeed
    ? { stream, acknowledged: false, seen: false } : undefined;
  void run(id, async () => {
    try {
      await props.manager.connect(id, channel, stream);
    } catch (error) {
      if (intent?.stream === stream) cancelNavigation();
      throw error;
    }
    if (intent?.stream === stream) {
      intent.acknowledged = true;
      confirmConnection();
    }
  }, true);
}
</script>

<template>
  <div
    class="connections-page__top grid shrink-0 grid-cols-1 gap-[var(--space-4)]"
    :class="visiblePlatforms.length > 1
      ? 'min-[1050px]:grid-cols-[minmax(12rem,15rem)_minmax(0,1fr)_minmax(0,1fr)]'
      : 'min-[1050px]:grid-cols-2'"
  >
    <PlatformHeader
      v-if="!singlePlatform"
      data-guide="connection-platforms"
      :platforms="visiblePlatforms"
      :selected="selected"
      :can-manage="manager.desktop || manager.available.value"
      @select="choosePlatform"
      @manage="openManager"
    />
    <LiveConnectionFrame
      v-if="!tiktok || !hasControls"
      data-guide="connection-form"
      class="connections-page__live min-w-0"
      :status="current && (showSessionInField || (!current.sessions.length && manager.canConnect(current.id))) ? sessionStatus : undefined"
      :label="sessionLabel"
      :platform="singlePlatform"
    >
      <BaseEmptyState
        v-if="!selected"
        :title="manager.loading.value ? t('providers.loading') : t('providers.empty')"
      />
      <div
        v-for="{ id, entry, sessions } in current ? [current] : []"
        :key="id"
        class="provider-manager__row grid min-w-0 gap-[var(--space-2)]"
      >
        <BaseAlert
          v-if="entry?.error"
          :title="t('providers.packageError')"
        >
          {{ entry.error }}
        </BaseAlert>
        <BaseEmptyState
          v-else-if="!entry?.enabled || tiktok"
          :title="entry && !entry.enabled ? t('providers.disabled') : t('providers.unavailable')"
        />
        <form
          v-if="manager.canConnect(id) || showSessionInField"
          :id="formId"
          class="provider-manager__connect grid min-w-0 gap-[var(--space-2)]"
          @submit.prevent="connect(id)"
        >
          <BaseTextField
            :model-value="channelFor(id)"
            :aria-label="t('providers.channel')"
            :placeholder="t('connections.live.handlePlaceholder')"
            maxlength="256"
            autocomplete="off"
            spellcheck="false"
            :disabled="pending.has(id) || !manager.canConnect(id)"
            @update:model-value="channels.set(id, $event)"
          >
            <template #prefix>@</template>
          </BaseTextField>
          <BaseSwitch
            v-if="manager.connectionOptions(id).openFeed"
            v-model="openFeed"
          >
            {{ t('connections.live.openFeedAfterConnect') }}
          </BaseSwitch>
          <p
            v-if="showSessionInField && singleSession?.error && !requested.has(id)"
            class="m-0 text-[color:var(--color-text-muted)] [overflow-wrap:anywhere]"
          >
            {{ singleSession.error.message }}
          </p>
        </form>
        <ul
          v-if="sessions.length && !showSessionInField"
          class="provider-manager__sessions provider-manager__list m-0 grid list-none gap-[var(--space-3)] p-0"
        >
          <li
            v-for="session in sessions"
            :key="session.sessionId"
            class="provider-manager__session flex flex-wrap items-center gap-[var(--space-2)]"
          >
            <strong>{{ session.channel?.handle || session.stream }}</strong>
            <ConnectionIndicator
              :status="providerSessionStatus[session.state]"
              :label="session.state === 'connected' ? t('providers.chatConnected') : undefined"
            />
            <BaseButton
              v-if="manager.canDisconnect.value && !session.ended"
              size="sm"
              :disabled="pending.has(id)"
              @click="disconnect(id, session)"
            >
              {{ t('connection.disconnect') }}
            </BaseButton>
            <p
              v-if="session.error"
              class="provider-manager__hint m-0 text-[length:var(--font-size-sm)] text-[color:var(--color-text-muted)] [overflow-wrap:anywhere]"
            >
              {{ session.error.message }}
            </p>
          </li>
        </ul>
      </div>
      <template v-if="current && (canDisconnectSingle || (!activeInField && manager.canConnect(current.id)))" #footer>
        <BaseButton
          v-if="canDisconnectSingle"
          variant="danger"
          :disabled="pending.has(current.id)"
          @click="disconnectSingle"
        >
          {{ isConnectionBusy(sessionStatus) ? t('common.cancel') : t('connection.disconnect') }}
        </BaseButton>
        <BaseButton
          v-else
          variant="primary"
          type="submit"
          :form="formId"
          :disabled="!channelFor(current.id).trim() || channelAlreadyActive || pending.has(current.id)"
        >
          {{ t('connection.connect') }}
        </BaseButton>
      </template>
    </LiveConnectionFrame>
    <slot v-if="tiktok && hasControls" :package-error="current?.entry?.error" :platform="singlePlatform" />
    <slot v-if="tiktok && $slots.discover" name="discover" />
    <ProviderDirectory
      v-else-if="selected && manager.canBrowse(selected)"
      :key="selected"
      :provider="selected"
      :manager="manager"
      :channel="channelFor(selected)"
      :disabled="pending.has(selected)"
      @select="channels.set(selected, $event)"
    />
    <PlatformDiscoveryGuide v-else :platform="selected ? platformName(selected) : ''" />
    <BaseAlert
      v-if="failures.has(selected) && selected"
      class="col-span-full"
      :title="t('providers.actionError')"
    >
      {{ failures.get(selected) }}
    </BaseAlert>
    <BaseAlert
      v-if="manager.error.value || manager.sessionError.value"
      class="col-span-full"
      :title="t('providers.inventoryError')"
    >
      {{ manager.error.value || manager.sessionError.value }}
    </BaseAlert>
    <BaseDialog
      v-model:open="managing"
      :title="t('providers.add')"
      :width="460"
    >
      <template #header-actions>
        <BaseButton
          size="sm"
          :disabled="pending.has('')"
          @click="refresh"
        >
          {{ t('providers.refresh') }}
        </BaseButton>
      </template>
      <BaseAlert
        v-if="failures.has('') || manager.error.value"
        :title="t('providers.actionError')"
      >
        {{ failures.get('') || manager.error.value }}
      </BaseAlert>
      <BaseAlert
        v-for="[id, message] in cleanupRetries"
        :key="id"
        :title="t('providers.actionError')"
      >
        {{ message }}
        <BaseButton size="sm" :disabled="pending.has('') || !!manager.error.value" @click="askToRemove(id)">
          {{ t('providers.removeNamed', { platform: platformName(id) }) }}
        </BaseButton>
      </BaseAlert>
      <ul v-if="installed.length" class="provider-manager__list provider-manager__installed m-0 grid list-none gap-[var(--space-3)] p-0">
        <li v-for="entry in installed" :key="entry.id" class="provider-manager__choice flex min-h-[var(--control-height-lg)] items-center justify-between gap-[var(--space-4)] [overflow-wrap:anywhere]">
          <strong>{{ platformName(entry.id) }}</strong>
          <div class="provider-manager__actions grid shrink-0 grid-cols-[auto_var(--control-height-sm)] items-center gap-[var(--space-3)]">
            <BaseSwitch
              :model-value="entry.enabled"
              :aria-label="t('providers.enableNamed', { platform: platformName(entry.id) })"
              :title="entry.enabled ? t('providers.disableHint') : undefined"
              :disabled="pending.has('')"
              @update:model-value="enabled => run('', () => manager.setEnabled(entry.id, enabled))"
            />
            <BaseIconButton
              size="sm"
              class="enabled:hover:text-[color:var(--color-text-danger)] enabled:focus-visible:text-[color:var(--color-text-danger)]"
              :label="t('providers.removeNamed', { platform: platformName(entry.id) })"
              :hint="entry.source === 'bundled' ? t('providers.source.bundled') : undefined"
              :disabled="pending.has('') || (entry.source !== 'installed' && entry.source !== 'local')"
              @click="askToRemove(entry.id)"
            >
              <IconTrash />
            </BaseIconButton>
          </div>
        </li>
      </ul>
      <ul v-if="choices.length" class="provider-manager__list provider-manager__catalog m-0 grid list-none gap-[var(--space-3)] p-0">
        <li
          v-for="item in choices"
          :key="item.id"
          class="provider-manager__choice flex min-h-[var(--control-height-lg)] items-center justify-between gap-[var(--space-4)] [overflow-wrap:anywhere]"
        >
          <div>
            <strong>{{ item.name }}</strong>
            <p class="provider-manager__hint m-0 text-[length:var(--font-size-sm)] text-[color:var(--color-text-muted)] [overflow-wrap:anywhere]">
              {{ t('providers.compatible', { publisher: item.publisher }) }}
            </p>
          </div>
          <BaseButton
            variant="primary"
            size="sm"
            :disabled="pending.has('')"
            @click="add(item)"
          >
            {{ t('common.add') }}
          </BaseButton>
        </li>
      </ul>
      <p
        v-if="!choices.length && !failures.has('') && !manager.error.value"
        class="provider-manager__hint m-0 text-[length:var(--font-size-sm)] text-[color:var(--color-text-muted)] [overflow-wrap:anywhere]"
      >
        {{ pending.has('') ? t('providers.loading') : t('providers.noMore') }}
      </p>
    </BaseDialog>
    <BaseConfirmDialog
      v-model:open="confirmingRemoval"
      :title="t('providers.removeNamed', { platform: platformName(removalId) })"
      :message="t('providers.removeMessage')"
      :confirm-label="t('common.remove')"
      danger
      @confirm="remove"
    />
  </div>
</template>
