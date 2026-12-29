<script setup lang="ts">
import { AccountForm } from '@remakelive/ui';
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { isLocale } from '@/shared/i18n/supported-locales.ts';
import IconLock from '@/shared/ui/icon/icons/IconLock.vue';
import IconWarning from '@/shared/ui/icon/icons/IconWarning.vue';
import IconUser from '@/shared/ui/icon/icons/IconUser.vue';
import { accessCopy, type AccessIssue } from '../model/access-copy.ts';
import { validRegistrationPassword } from '../model/password.ts';

const props = defineProps<{
  busy: boolean;
  desktop?: boolean;
  authenticate: (email: string, password: string, registering: boolean) => Promise<AccessIssue | undefined>;
}>();
// Provider buttons are separate from the password form and never receive its fields.
defineSlots<{
  providers?(state: { registering: boolean; busy: boolean }): unknown;
}>();
const { locale, t } = useI18n();
const labels = computed(() => ({
  ...accessCopy[isLocale(locale.value) ? locale.value : 'en'],
  showPassword: t('common.showValue'),
  hidePassword: t('common.hideValue'),
}));
const registering = ref(false);
const loginIssue = defineModel<AccessIssue>('issue');

function switchMode(next: boolean) {
  registering.value = next;
  loginIssue.value = undefined;
}

async function submit(email: string, password: string, creating: boolean) {
  loginIssue.value = undefined;
  const issue = await props.authenticate(email, password, creating);
  loginIssue.value = issue;
  // An unconfirmed signup might already have created the account. Never replay it.
  if (!issue || issue === 'registrationUnknown' || issue === 'backendUnavailable') registering.value = false;
}
</script>

<template>
  <div class="account-access" :class="{ 'account-access--providers': $slots.providers }">
    <fieldset v-if="$slots.providers" class="account-access__providers" :disabled="busy">
      <legend>{{ labels.otherMethods }}</legend>
      <slot name="providers" :registering="registering" :busy="busy" />
      <span class="account-access__divider" aria-hidden="true">{{ labels.emailAlternative }}</span>
    </fieldset>
    <AccountForm
      field-prefix="login" heading-id="sign-in-title" password-hint-id="password-rule"
      :labels="labels" :busy="busy" :compact="desktop" :registering="registering"
      :error="loginIssue ? labels[loginIssue] : undefined"
      :validate-registration-password="validRegistrationPassword" :authenticate="submit" @update:registering="switchMode"
    >
      <template #description>{{ desktop ? labels.desktopSubtitle : registering ? labels.registerSubtitle : labels.subtitle }}</template>
      <template #emailPrefix><IconUser aria-hidden="true" /></template>
      <template #passwordPrefix><IconLock aria-hidden="true" /></template>
      <template #feedback="{ message }">
        <IconWarning aria-hidden="true" />
        <span>{{ message }}</span>
      </template>
    </AccountForm>
  </div>
</template>
