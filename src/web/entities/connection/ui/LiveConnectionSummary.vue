<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { connectionStatusLabel, isConnectionBusy } from '../lib/connection-status.ts';
import type { LiveConnection } from '../model/live-connection-summary.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseMenu from '@/shared/ui/menu/BaseMenu.vue';
import type { MenuAction } from '@/shared/ui/menu/menu-types.ts';

const props = defineProps<{
  sessions: readonly LiveConnection[];
  reconnectAttempt?: number | null;
  reconnectDelayMs?: number | null;
  maxReconnectAttempts?: number;
}>();

const emit = defineEmits<{ select: [session: LiveConnection] }>();
const { t } = useI18n();
const anchor = useTemplateRef('anchor');
const openGroup = ref<string>();
const open = computed({
  get: () => openGroup.value !== undefined,
  set: (value) => { if (!value) openGroup.value = undefined; },
});

function statusText(session: LiveConnection): string {
  if (session.providerId && session.status === 'connected') return t('providers.chatConnected');
  const { key, params } = connectionStatusLabel(
    session.status,
    session.providerId ? null : props.reconnectAttempt,
    props.maxReconnectAttempts,
    props.reconnectDelayMs,
  );
  return t(key, params ?? {});
}

const groups = computed(() => {
  const platforms = new Map<string, LiveConnection[]>();
  for (const session of props.sessions) {
    const key = session.providerId ?? 'native';
    if (!platforms.has(key)) platforms.set(key, []);
    platforms.get(key)?.push(session);
  }
  return [...platforms].flatMap(([id, sessions]) => {
    const first = sessions[0];
    if (!first) return [];
    const session = sessions.find(item => item.status === 'connected')
      ?? sessions.find(item => isConnectionBusy(item.status)) ?? first;
    const label = sessions.length === 1 && session.channel && (session.status === 'connected' || isConnectionBusy(session.status))
      ? session.channel
      : session.platform;
    return [{ id, session, sessions, label }];
  });
});

const menuItems = computed(() => groups.value.find(group => group.id === openGroup.value)?.sessions.map(session => ({
  id: session.id,
  label: session.channel || session.platform,
  detail: statusText(session),
})) ?? []);
function select(action: MenuAction): void {
  const session = props.sessions.find(item => item.id === action.id);
  if (session) emit('select', session);
}

function activate(group: (typeof groups.value)[number], event: MouseEvent): void {
  if (group.sessions.length === 1) {
    emit('select', group.session);
    return;
  }
  const target = event.currentTarget;
  if (!(target instanceof HTMLElement) || !anchor.value?.contains(target)) return;
  menuAnchor.value = target;
  openGroup.value = openGroup.value === group.id ? undefined : group.id;
}

const menuAnchor = ref<HTMLElement | null>(null);
watch(menuItems, (items) => { if (items.length < 2) openGroup.value = undefined; });
</script>

<template>
  <div
    ref="anchor"
    class="flex min-w-0 items-center gap-[var(--space-2)] overflow-x-auto [scrollbar-width:none]"
    data-live-connection-summary
  >
    <BaseButton
      v-for="group in groups"
      :key="group.id"
      size="sm"
      variant="ghost"
      class="max-w-[11rem] shrink-0 max-[700px]:max-w-[7.5rem]"
      :data-connection-state="group.session.status"
      :title="`${group.session.platform} · ${statusText(group.session)}`"
      :aria-label="[group.session.platform, group.label === group.session.platform ? undefined : group.label, statusText(group.session)].filter(Boolean).join(' · ')"
      :aria-haspopup="group.sessions.length > 1 ? 'menu' : undefined"
      :aria-expanded="group.sessions.length > 1 ? openGroup === group.id : undefined"
      @click="activate(group, $event)"
    >
      <span class="flex min-w-0 items-center gap-[var(--space-2)]">
        <span
          class="grid size-[1rem] shrink-0 place-items-center rounded-full"
          :class="{
            'bg-[#53fc18]': group.session.status === 'connected' && group.id === 'org.remakelive.kick',
            'text-black': group.session.status === 'connected' && group.id === 'org.remakelive.kick',
            'bg-[#9147ff]': group.session.status === 'connected' && group.id === 'org.remakelive.twitch',
            'bg-[var(--color-bg-selected)]': group.session.status === 'connected' && !['org.remakelive.kick', 'org.remakelive.twitch'].includes(group.id),
            'text-white': group.session.status === 'connected' && group.id !== 'org.remakelive.kick',
            'bg-[var(--color-bg-control)]': group.session.status !== 'connected',
            'text-[color:var(--color-text-muted)]': group.session.status !== 'connected',
            'motion-pulse': isConnectionBusy(group.session.status),
          }"
          data-platform-mark
          aria-hidden="true"
        >{{ group.id === 'native' ? '♪' : group.session.platform.charAt(0) }}</span>
        <span class="truncate">{{ group.label }}</span>
      </span>
    </BaseButton>
    <BaseMenu v-model:open="open" :anchor="menuAnchor" :items="menuItems" placement="top-start" @select="select" />
  </div>
</template>
