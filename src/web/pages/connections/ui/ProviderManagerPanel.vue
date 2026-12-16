<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { errorMessage } from '@/shared/api/control-contracts.ts';
import BaseAlert from '@/shared/ui/alert/BaseAlert.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseEmptyState from '@/shared/ui/empty-state/BaseEmptyState.vue';
import BasePanel from '@/shared/ui/panel/BasePanel.vue';
import BaseSwitch from '@/shared/ui/switch/BaseSwitch.vue';
import BaseStatus from '@/shared/ui/status/BaseStatus.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import { TIKTOK_PROVIDER_ID, type ProviderManager } from '../model/provider-manager.ts';

const props = defineProps<{ manager: ProviderManager; keepTiktok?: boolean }>();
const { t } = useI18n();
const keyId = ref('');
const selected = ref('');
const managing = ref(false);
const platforms = computed(() => {
  const ids = props.manager.rows.value.map(row => row.id);
  if (props.keepTiktok || ids.includes(TIKTOK_PROVIDER_ID)) {
    return [TIKTOK_PROVIDER_ID, ...ids.filter(id => id !== TIKTOK_PROVIDER_ID)];
  }
  return ids;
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

function install(): void {
  if (!keyId.value.trim()) return;
  void run('', async () => {
    const id = await props.manager.install(keyId.value.trim());
    if (id && platforms.value.includes(id)) select(id);
  });
}

function connect(id: string): void {
  const channel = channelFor(id);
  if (!channel || !props.manager.canConnect(id)) return;
  void run(id, () => props.manager.connect(id, channel), true);
}
</script>

<template>
  <section class="connections-platforms">
    <nav
      v-if="manager.available.value"
      class="connections-platforms__nav"
      :aria-label="t('providers.title')"
    >
      <BaseButton
        v-for="id in platforms"
        :key="id"
        size="sm"
        :pressed="id === selected"
        :variant="id === selected ? 'primary' : 'ghost'"
        @click="select(id)"
      >
        {{ platformName(id) }}
      </BaseButton>
      <BaseButton
        size="sm"
        :aria-label="t('providers.add')"
        :title="t('providers.add')"
        :aria-expanded="managing"
        @click="managing = !managing"
      >
        +
      </BaseButton>
      <BaseButton
        v-if="managing || manager.error.value || manager.sessionError.value || !platforms.length"
        size="sm"
        :disabled="manager.loading.value"
        @click="manager.refresh()"
      >
        {{ t('providers.refresh') }}
      </BaseButton>
    </nav>
    <form
      v-if="managing && manager.desktop"
      class="provider-manager__connect"
      @submit.prevent="install"
    >
      <label class="provider-manager__field">
        {{ t('providers.key') }}
        <BaseTextField
          v-model="keyId"
          maxlength="64"
          :disabled="pending.has('')"
        />
      </label>
      <BaseButton
        type="submit"
        :disabled="!keyId.trim() || pending.has('')"
      >
        {{ t('providers.install') }}
      </BaseButton>
    </form>
    <BaseAlert
      v-if="failures.has('')"
      :title="t('providers.actionError')"
    >
      {{ failures.get('') }}
    </BaseAlert>
    <p
      v-if="managing && !manager.desktop && manager.rows.value.length"
      class="provider-manager__hint"
    >
      {{ t('providers.installHint') }}
    </p>
    <BaseAlert
      v-if="manager.error.value"
      :title="t('providers.inventoryError')"
    >
      {{ manager.error.value }}
    </BaseAlert>
    <BaseAlert
      v-if="manager.sessionError.value"
      :title="t('providers.sessionsError')"
    >
      {{ manager.sessionError.value }}
    </BaseAlert>
    <BaseEmptyState
      v-if="manager.available.value && !manager.rows.value.length && !manager.error.value"
      :title="manager.loading.value ? t('providers.loading') : t('providers.empty')"
      :description="manager.loaded.value && !manager.loading.value && !manager.desktop ? t('providers.installHint') : undefined"
    />
    <slot v-if="!manager.available.value || !selected || selected === TIKTOK_PROVIDER_ID" />
    <BasePanel
      v-if="manager.available.value && selected && (selected !== TIKTOK_PROVIDER_ID || managing || !keepTiktok)"
      :title="platformName(selected)"
    >
      <ul class="provider-manager__list">
        <li
          v-for="{ id, entry, sessions } in manager.rows.value.filter(row => row.id === selected)"
          :key="id"
          class="provider-manager__row"
        >
          <div class="provider-manager__heading">
            <BaseSwitch
              v-if="managing && manager.desktop && entry"
              :model-value="entry.enabled"
              :disabled="pending.has(id)"
              @update:model-value="enabled => run(id, () => manager.setEnabled(id, enabled))"
            >
              {{ t('providers.enabled') }}
            </BaseSwitch>
            <BaseStatus
              :label="entry?.error || !entry ? t('providers.unavailable') : entry.enabled ? t('providers.ready') : t('providers.disabled')"
              :tone="entry?.error || !entry ? 'warning' : entry.enabled ? 'success' : 'neutral'"
            />
          </div>
          <p
            v-if="managing && manager.desktop && entry?.enabled"
            class="provider-manager__hint"
          >
            {{ t('providers.disableHint') }}
          </p>
          <div
            v-if="managing && entry?.manifest"
            class="provider-manager__meta"
          >
            <span v-if="entry.source">{{ t(`providers.source.${entry.source}`) }}</span>
            <span>{{ t('providers.version', { version: entry.manifest.version }) }}</span>
            <span>{{ t('providers.protocol', { version: entry.manifest.protocol }) }}</span>
          </div>
          <p
            v-if="managing && entry?.manifest?.capabilities?.length"
            class="provider-manager__capabilities"
          >
            {{ t('providers.capabilities', { capabilities: entry.manifest.capabilities.join(', ') }) }}
          </p>
          <BaseAlert
            v-if="entry?.error"
            :title="t('providers.packageError')"
            compact
          >
            {{ entry.error }}
          </BaseAlert>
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
          <BaseAlert
            v-if="failures.has(id)"
            :title="t('providers.actionError')"
            compact
          >
            {{ failures.get(id) }}
          </BaseAlert>
        </li>
      </ul>
    </BasePanel>
  </section>
</template>
