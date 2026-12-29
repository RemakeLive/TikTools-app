<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { accessCopy } from '@/features/cloud-account/model/access-copy.ts';
import type { Locale } from '@/shared/i18n/supported-locales.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import IconLink from '@/shared/ui/icon/icons/IconLink.vue';
import IconLock from '@/shared/ui/icon/icons/IconLock.vue';

const props = defineProps<{
  email: string;
  locale: Locale;
  busy: boolean;
  confirm: (password: string) => Promise<void>;
}>();
const emit = defineEmits<{ cancel: [issue?: 'linkFailed'] }>();
const labels = computed(() => accessCopy[props.locale]);
const { t } = useI18n();
const password = ref('');
const field = useTemplateRef('passwordField');
let expiry: number | undefined;

function submit() {
  if (props.busy || !password.value) return;
  window.clearTimeout(expiry);
  void props.confirm(password.value);
  password.value = '';
}

onMounted(() => {
  field.value?.focus();
  // The server consumes the ticket at the first attempt and enforces the expiry.
  expiry = window.setTimeout(() => emit('cancel', 'linkFailed'), 120_000);
});
onBeforeUnmount(() => window.clearTimeout(expiry));
</script>

<template>
  <div class="account-access">
    <form class="rm-account-form" aria-labelledby="sign-in-title" :aria-busy="busy" @submit.prevent="submit">
      <div>
        <h2 id="sign-in-title">{{ labels.linkGoogle }}</h2>
        <p id="link-hint">{{ labels.linkHint }}</p>
      </div>
      <div class="rm-account-form__field">
        <label for="google-address">{{ labels.email }}</label>
        <BaseTextField id="google-address" :model-value="email" name="username" type="email" autocomplete="username" readonly>
          <template #prefix><IconLink aria-hidden="true" /></template>
        </BaseTextField>
      </div>
      <div class="rm-account-form__field">
        <label for="studio-password">{{ labels.studioPassword }}</label>
        <BaseTextField
          id="studio-password" ref="passwordField" v-model="password"
          name="password" type="password" required revealable :readonly="busy"
          autocomplete="current-password" aria-describedby="link-hint"
        >
          <template #prefix><IconLock aria-hidden="true" /></template>
        </BaseTextField>
      </div>
      <BaseButton type="submit" variant="primary" block :disabled="busy || !password">
        {{ busy ? labels.signingIn : labels.linkGoogle }}
      </BaseButton>
      <BaseButton type="button" variant="ghost" :disabled="busy" @click="emit('cancel')">
        {{ t('common.cancel') }}
      </BaseButton>
    </form>
  </div>
</template>
