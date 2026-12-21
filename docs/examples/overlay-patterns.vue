<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseDialog from '@/shared/ui/dialog/BaseDialog.vue';
import BasePanel from '@/shared/ui/panel/BasePanel.vue';

defineOptions({ name: 'OverlayPatternsExample' });
defineProps<{ state?: string }>();
const { t } = useI18n();
const open = ref(false);
</script>

<template>
  <div class="component-example">
    <BasePanel :title="t('navigation.settings')">
      <BaseButton :disabled="state === 'disabled'" @click="open = true">{{ t('settings.language.label') }}</BaseButton>
      <BaseDialog v-model:open="open" :title="t('settings.language.label')">
        {{ t('menu.languages.en') }}
      </BaseDialog>
    </BasePanel>
  </div>
</template>
