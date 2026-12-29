<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { isLocale } from '@/shared/i18n/supported-locales.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseDialog from '@/shared/ui/dialog/BaseDialog.vue';
import IconLock from '@/shared/ui/icon/icons/IconLock.vue';
import { passwordCopy } from '../model/password-copy.ts';
import PasswordForm from './PasswordForm.vue';

defineProps<{
  email: string;
  disabled?: boolean;
  available?: () => Promise<boolean>;
  change: (currentPassword: string, newPassword: string) => Promise<void>;
}>();
const { locale } = useI18n();
const title = computed(() => passwordCopy[isLocale(locale.value) ? locale.value : 'en'].change);
const open = ref(false);
const pending = ref(false);
</script>

<template>
  <BaseButton :disabled="disabled" @click="open = true">
    <template #icon><IconLock :size="16" /></template>
    {{ title }}
  </BaseButton>
  <BaseDialog v-if="open" v-model:open="open" :title="title" :closable="!pending" :width="460">
    <PasswordForm
      :flow="{ mode: 'change', email, available, change }"
      @busy="pending = $event" @cancel="open = false" @saved="open = false"
    />
  </BaseDialog>
</template>
