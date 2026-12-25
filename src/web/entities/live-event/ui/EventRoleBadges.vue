<script setup lang="ts">
import { Badge } from '@remakelive/ui';
import { useI18n } from 'vue-i18n';
import type { DisplayEvent } from '@/types.ts';

defineProps<{ event: DisplayEvent }>();
const { t } = useI18n();
</script>

<template>
  <Badge
    v-if="event.isModerator"
    class="event-role-badge event-role-badge--moderator"
    :title="t('feed.roles.moderator')"
    :aria-label="t('feed.roles.moderator')"
  >{{ t('feed.roles.moderatorShort') }}</Badge>
  <Badge
    v-if="event.isSubscriber"
    class="event-role-badge event-role-badge--subscriber"
    :title="t('feed.roles.subscriber')"
    :aria-label="t('feed.roles.subscriber')"
  >{{ t('feed.roles.subscriberShort') }}</Badge>
</template>
