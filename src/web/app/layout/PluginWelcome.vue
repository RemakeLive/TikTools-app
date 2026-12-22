<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import type { PluginRecommendation } from '@/entities/plugin/lib/recommendation.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseDialog from '@/shared/ui/dialog/BaseDialog.vue';

const props = defineProps<{ recommendation: PluginRecommendation }>();
const { t } = useI18n();
const router = useRouter();
const open = props.recommendation.open;

function review(): void {
  open.value = false;
  void router.push({ name: 'plugins', query: { official: props.recommendation.id } });
}
</script>

<template>
  <BaseDialog v-model:open="open" :title="t('pluginWelcome.title')">
    <h3>{{ recommendation.name }}</h3>
    <p>{{ t('pluginWelcome.description') }}</p>
    <template #footer>
      <BaseButton @click="open = false">{{ t('pluginWelcome.skip') }}</BaseButton>
      <BaseButton variant="primary" @click="review">{{ t('pluginWelcome.view') }}</BaseButton>
    </template>
  </BaseDialog>
</template>
