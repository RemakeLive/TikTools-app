<script setup lang="ts">
import IconShield from '@/shared/ui/icon/icons/IconShield.vue';
import IconDiamond from '@/shared/ui/icon/icons/IconDiamond.vue';
import { useI18n } from 'vue-i18n';
import type { DisplayEvent } from '@/types.ts';

defineProps<{ event: DisplayEvent }>();
const { t } = useI18n();
</script>

<template>
  <span
    role="img"
    v-if="event.isModerator"
    class="event-role-badge event-role-badge--moderator"
    :title="t('feed.roles.moderator')"
    :aria-label="t('feed.roles.moderator')"
  ><IconShield :size="14" aria-hidden="true" /></span>
  <span
    role="img"
    v-if="event.isSubscriber"
    class="event-role-badge event-role-badge--subscriber"
    :title="t('feed.roles.subscriber')"
    :aria-label="t('feed.roles.subscriber')"
  ><IconDiamond :size="14" aria-hidden="true" /></span>
</template>
