<script setup lang="ts">
import { Badge } from '@remakelive/ui';
import { ChangeReview } from '@remakelive/ui/advanced';
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import IconFilter from '@/shared/ui/icon/icons/IconFilter.vue';
import IconWarning from '@/shared/ui/icon/icons/IconWarning.vue';
import { vTooltip } from '@/shared/ui/tooltip/v-tooltip.ts';
import { profileReviewItems, type ChangeReviewItem } from '../model/change-review.ts';

const props = defineProps<{
  items: readonly ChangeReviewItem[];
  profileFilter?: boolean;
  initiallyOpen?: readonly string[];
}>();
const emit = defineEmits<{ rename: [id: string, name: string]; toggle: [id: string, open: boolean] }>();
const { t } = useI18n();
const onlyNew = ref(true);
const records = computed(() => profileReviewItems(props.items, !!props.profileFilter && onlyNew.value));
</script>

<template>
  <ChangeReview
    :items="records"
    :initially-open="initiallyOpen"
    @rename="(id, name) => emit('rename', id, name)"
    @toggle="(id, open) => emit('toggle', id, open)"
  >
    <template
      v-if="profileFilter"
      #tools="{ hiddenCount }"
    >
      <BaseIconButton
        :label="t('changeReview.onlyNew')"
        :pressed="onlyNew"
        size="sm"
        @click="onlyNew = !onlyNew"
      >
        <IconFilter />
      </BaseIconButton>
      <Badge
        v-if="hiddenCount"
        v-tooltip="t('changeReview.hiddenLeaving', { count: hiddenCount })"
        class="change-review__hidden-badge"
        role="status"
        :aria-label="t('changeReview.hiddenLeaving', { count: hiddenCount })"
      >
        <IconWarning :size="13" />
        {{ hiddenCount }}
      </Badge>
    </template>
    <template #leading="{ item }">
      <slot
        name="leading"
        :item="item"
      />
    </template>
    <template #detail="{ item }">
      <slot
        name="detail"
        :item="item"
      />
    </template>
    <template #resolution="{ item }">
      <slot name="resolution" :item="item" />
    </template>
    <template
      v-if="$slots.actions"
      #actions
    >
      <slot name="actions" />
    </template>
  </ChangeReview>
</template>
