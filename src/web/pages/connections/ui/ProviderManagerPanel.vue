<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { errorMessage } from '@/shared/api/control-contracts.ts';
import BaseAlert from '@/shared/ui/alert/BaseAlert.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseEmptyState from '@/shared/ui/empty-state/BaseEmptyState.vue';
import BasePanel from '@/shared/ui/panel/BasePanel.vue';
import BaseDialog from '@/shared/ui/dialog/BaseDialog.vue';
import PlatformHeader from './PlatformHeader.vue';
import BaseStatus from '@/shared/ui/status/BaseStatus.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import { TIKTOK_PROVIDER_ID, type ProviderManager, type CatalogItem } from '../model/provider-manager.ts';

const props = defineProps<{ manager: ProviderManager; keepTiktok?: boolean; hasControls?: boolean; hasExplorer?: boolean }>();
const { t } = useI18n();
const catalog = ref<CatalogItem[]>([]);
const selected = ref('');
const managing = ref(false);
const platforms = computed(() => {
  const ids = props.manager.rows.value.map(row => row.id);
  // Keep controls for an active session even if its package was removed.
  return props.keepTiktok && !ids.includes(TIKTOK_PROVIDER_ID) ? [...ids, TIKTOK_PROVIDER_ID] : ids;
});
watch(platforms, (ids) => {
  if (!ids.includes(selected.value)) selected.value = ids[0] ?? '';
}, { immediate: true });

function platformName(id: string): string {
  if (id === TIKTOK_PROVIDER_ID) return t('connections.live.title');
  return props.manager.rows.value.find(row => row.id === id)?.entry?.manifest?.name ?? id;
}

function select(id: string): void {
  selected.value = id;
  managing.value = false;
}

const channels = reactive(new Map<string, string>());
const pending = reactive(new Set<string>());
const failures = reactive(new Map<string, string>());
const requested = reactive(new Set<string>());

function channelFor(id: string): string {
  return channels.get(id)?.trim() ?? '';
}

async function run(id: string, action: () => Promise<void>, connect = false): Promise<void> {
  if (pending.has(id)) return;
  pending.add(id);
  failures.delete(id);
  requested.delete(id);
  try {
    await action();
    if (connect) requested.add(id);
  } catch (error) {
    failures.set(id, errorMessage(error));
  } finally {
    pending.delete(id);
  }
}

const tiktok = computed(() => selected.value === TIKTOK_PROVIDER_ID);
const current = computed(() => props.manager.rows.value.find(row => row.id === selected.value));
const inactive = computed(() => props.manager.desktop
  ? props.manager.rows.value.filter(row => row.entry && !row.entry.enabled && !row.entry.error)
  : []);
// A live session can outlast the package that started it.
const choices = computed(() => {
  const installed = new Set(props.manager.rows.value.filter(row => row.entry).map(row => row.id));
  return catalog.value.filter(item => !installed.has(item.id));
});
const header = computed(() => ({
  others: platforms.value
    .filter(id => id !== selected.value && !inactive.value.some(row => row.id === id && !row.sessions.length))
    .map(id => ({ id, name: platformName(id) })),
  enabled: props.manager.desktop ? current.value?.entry?.enabled ?? null : null,
  pending: pending.has(selected.value),
  select,
  open: () => {
    managing.value = true;
    refresh();
  },
  toggle: (enabled: boolean) => {
    const id = selected.value;
    void run(id, () => props.manager.setEnabled(id, enabled));
  },
}));

function refresh(): void {
  void run('', async () => {
    await props.manager.refresh();
    catalog.value = props.manager.desktop ? await props.manager.catalog() : [];
  });
}

function enable(id: string): void {
  void run('', async () => {
    await props.manager.setEnabled(id, true);
    if (platforms.value.includes(id)) select(id);
  });
}

function add(item: CatalogItem): void {
  void run('', async () => {
    const id = await props.manager.install(item);
    if (platforms.value.includes(id)) select(id);
  });
}

function connect(id: string): void {
  const channel = channelFor(id);
  if (!channel || !props.manager.canConnect(id)) return;
  void run(id, () => props.manager.connect(id, channel), true);
}
</script>

<template>
  <div
    class="connections-page__top"
    :class="{ 'connections-page__top--single': !tiktok || !hasExplorer }"
  >
    <BasePanel
      v-if="!tiktok || !hasControls"
      :title="selected ? platformName(selected) : t('providers.title')"
      class="connections-page__live"
    >
      <template #status>
        <PlatformHeader v-bind="header" />
      </template>
      <BaseEmptyState
        v-if="!selected"
        :title="manager.loading.value ? t('providers.loading') : t('providers.empty')"
      />
      <div
        v-for="{ id, entry, sessions } in current ? [current] : []"
        :key="id"
        class="provider-manager__row"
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
          v-if="manager.canConnect(id)"
          class="provider-manager__connect"
          @submit.prevent="connect(id)"
        >
          <label class="provider-manager__field">
            {{ t('providers.channel') }}
            <BaseTextField
              :model-value="channels.get(id) ?? ''"
              maxlength="256"
              :disabled="pending.has(id)"
              @update:model-value="channels.set(id, $event)"
            />
          </label>
          <BaseButton
            type="submit"
            :disabled="!channelFor(id) || pending.has(id)"
          >
            {{ t('providers.connect') }}
          </BaseButton>
        </form>
        <p
          v-if="requested.has(id) && !sessions.length && !pending.has(id)"
          class="provider-manager__hint"
          role="status"
        >
          {{ t('providers.requested') }}
        </p>
        <ul
          v-if="sessions.length"
          class="provider-manager__sessions"
        >
          <li
            v-for="session in sessions"
            :key="session.sessionId"
            class="provider-manager__session"
          >
            <strong>{{ session.channel?.handle || session.stream }}</strong>
            <BaseStatus
              :label="t(`providers.session.${session.state}`)"
              :tone="session.state === 'connected' ? 'success' : session.state === 'error' ? 'error' : 'info'"
            />
            <BaseButton
              v-if="manager.canDisconnect.value && !session.ended"
              size="sm"
              :disabled="pending.has(id)"
              @click="run(id, () => manager.disconnect(id, session.stream, session.sessionId))"
            >
              {{ t('providers.disconnect') }}
            </BaseButton>
            <p
              v-if="session.error"
              class="provider-manager__hint"
            >
              {{ session.error.message }}
            </p>
          </li>
        </ul>
      </div>
    </BasePanel>
    <slot
      :package-error="current?.entry?.error"
      v-if="tiktok"
      :header="header"
    />
    <BaseAlert
      v-if="failures.has(selected) && selected"
      :title="t('providers.actionError')"
    >
      {{ failures.get(selected) }}
    </BaseAlert>
    <BaseAlert
      v-if="manager.error.value || manager.sessionError.value"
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
      <ul class="provider-manager__list">
        <li
          v-for="item in choices"
          :key="item.id"
          class="provider-manager__choice"
        >
          <div>
            <strong>{{ item.name }}</strong>
            <p class="provider-manager__hint">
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
        <li
          v-for="row in inactive"
          :key="row.id"
          class="provider-manager__choice"
        >
          <strong>{{ platformName(row.id) }}</strong>
          <BaseButton
            size="sm"
            :disabled="pending.has('')"
            @click="enable(row.id)"
          >
            {{ t('common.add') }}
          </BaseButton>
        </li>
      </ul>
      <p
        v-if="!choices.length && !inactive.length && !failures.has('') && !manager.error.value"
        class="provider-manager__hint"
      >
        {{ pending.has('') ? t('providers.loading') : t('providers.noMore') }}
      </p>
    </BaseDialog>
  </div>
</template>
