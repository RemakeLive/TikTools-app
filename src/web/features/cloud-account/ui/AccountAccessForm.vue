<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { isLocale } from '@/shared/i18n/supported-locales.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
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
const { locale } = useI18n();
const t = computed(() => accessCopy[isLocale(locale.value) ? locale.value : 'en']);
const email = ref('');
const password = ref('');
const registering = ref(false);
const loginIssue = defineModel<AccessIssue>('issue');
const submitting = ref(false);
const busy = computed(() => props.busy || submitting.value);

function switchAccess() {
  if (busy.value) return;
  registering.value = !registering.value;
  loginIssue.value = undefined;
  password.value = '';
  document.getElementById('login-email')?.focus();
}

async function signIn(): Promise<void> {
  if (busy.value || !email.value.trim() || !password.value) return;
  if (registering.value && !validRegistrationPassword(password.value)) {
    loginIssue.value = 'passwordRule';
    document.getElementById('login-password')?.focus();
    return;
  }
  submitting.value = true;
  loginIssue.value = undefined;
  try {
    const issue = await props.authenticate(email.value.trim(), password.value, registering.value);
    loginIssue.value = issue;
    // An unconfirmed signup might already have created the account. Never replay it.
    if (!issue || issue === 'registrationUnknown' || issue === 'backendUnavailable') registering.value = false;
  } finally {
    password.value = '';
    submitting.value = false;
  }
}
</script>

<template>
  <form class="web-login__form" :aria-busy="busy" @submit.prevent="signIn">
    <div>
      <h2 id="sign-in-title">{{ registering ? t.register : t.signIn }}</h2>
      <p>{{ desktop ? t.desktopSubtitle : t.subtitle }}</p>
    </div>
    <div class="web-field">
      <label for="login-email">{{ t.email }}</label>
      <BaseTextField
        id="login-email" v-model="email" name="email" type="email" autocomplete="username"
        required :aria-label="t.email" :readonly="busy" autocapitalize="none" spellcheck="false"
      >
        <template #prefix><IconUser aria-hidden="true" /></template>
      </BaseTextField>
    </div>
    <div class="web-field">
      <label for="login-password">{{ t.password }}</label>
      <BaseTextField
        id="login-password" v-model="password" name="password" type="password" :autocomplete="registering ? 'new-password' : 'current-password'"
        :aria-describedby="registering ? 'password-rule' : undefined"
        required revealable :aria-label="t.password" :readonly="busy"
      >
        <template #prefix><IconLock aria-hidden="true" /></template>
      </BaseTextField>
      <p v-if="registering && loginIssue !== 'passwordRule'" id="password-rule">{{ t.passwordRule }}</p>
    </div>
    <p class="web-status" :id="loginIssue === 'passwordRule' ? 'password-rule' : undefined" role="status" :aria-label="t.title" aria-atomic="true">
      <template v-if="loginIssue">
        <IconWarning aria-hidden="true" />
        <span>{{ t[loginIssue] }}</span>
      </template>
    </p>
    <BaseButton block variant="primary" type="submit" :disabled="busy">
      {{ registering ? (submitting ? t.registering : t.register) : (submitting ? t.signingIn : t.signIn) }}
    </BaseButton>
    <p class="web-login__switch">
      {{ registering ? t.hasAccount : t.newAccount }}
      <BaseButton variant="ghost" type="button" :disabled="busy" @click="switchAccess">
        {{ registering ? t.signIn : t.register }}
      </BaseButton>
    </p>
  </form>
</template>
