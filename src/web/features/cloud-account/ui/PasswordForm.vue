<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { isLocale } from '@/shared/i18n/supported-locales.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import { accessCopy } from '../model/access-copy.ts';
import { validRegistrationPassword } from '../model/password.ts';
import { passwordProblem, type PasswordChange, type PasswordRecovery } from '../model/password-actions.ts';
import { passwordCopy } from '../model/password-copy.ts';

const props = defineProps<{ flow: PasswordRecovery | PasswordChange }>();
const emit = defineEmits<{ cancel: []; saved: []; busy: [boolean] }>();
const { t, locale } = useI18n();
const labels = computed(() => {
  const language = isLocale(locale.value) ? locale.value : 'en';
  return { ...accessCopy[language], ...passwordCopy[language] };
});
const available = ref<boolean>();
const busy = ref(false);
const requested = ref(false);
const email = ref('');
const code = ref('');
const current = ref('');
const next = ref('');
const confirm = ref('');
const issue = ref<keyof typeof labels.value>();
const requesting = computed(() => props.flow.mode === 'recover' && !requested.value);

onMounted(async () => {
  try {
    available.value = props.flow.available ? await props.flow.available() : true;
  } catch {
    issue.value = 'backendUnavailable';
  }
});

async function submit() {
  if (!available.value || busy.value) return;
  const flow = props.flow;
  issue.value = undefined;
  if (!requesting.value) {
    if (flow.mode === 'recover' && !/^[0-9a-f]{32}$/.test(code.value.trim())) issue.value = 'badCode';
    else if (!validRegistrationPassword(next.value)) issue.value = 'passwordRule';
    else if (next.value !== confirm.value) issue.value = 'mismatch';
    else if (next.value === current.value) issue.value = 'different';
    if (issue.value) return;
  }
  busy.value = true;
  emit('busy', true);
  try {
    if (flow.mode === 'change') await flow.change(current.value, next.value);
    else if (!requested.value) {
      await flow.request(email.value.trim());
      requested.value = true;
      return;
    } else await flow.reset(email.value.trim(), code.value.trim(), next.value);
    emit('saved');
  } catch (error) {
    issue.value = passwordProblem(error, requesting.value);
    if (issue.value === 'badCode') code.value = '';
  } finally {
    current.value = next.value = confirm.value = '';
    busy.value = false;
    emit('busy', false);
  }
}
</script>

<template>
  <form class="rm-account-form" :aria-busy="busy" @submit.prevent="submit">
    <div v-if="flow.mode === 'recover'">
      <h2 id="sign-in-title">{{ labels.reset }}</h2>
      <p v-if="available" role="status">{{ requesting ? labels.intro : labels.sent }}</p>
      <p v-else-if="available === false">{{ labels.disabled }}</p>
      <p v-if="requesting">{{ labels.google }}</p>
    </div>
    <strong v-else>{{ flow.email }}</strong>
    <p v-if="available === undefined && !issue" role="status">{{ t('account.loading') }}</p>
    <p v-if="flow.mode === 'change' && available === false">{{ labels.google }}</p>
    <template v-if="available">
      <div v-if="flow.mode === 'recover'" class="rm-account-form__field">
        <label for="password-email">{{ labels.email }}</label>
        <BaseTextField id="password-email" v-model="email" type="email" autocomplete="username" required :readonly="busy || requested" />
      </div>
      <template v-if="!requesting">
        <div v-if="flow.mode === 'recover'" class="rm-account-form__field">
          <label for="password-code">{{ labels.code }}</label>
          <BaseTextField id="password-code" v-model="code" autocomplete="one-time-code" required :spellcheck="false" :readonly="busy" />
        </div>
        <div v-else class="rm-account-form__field">
          <label for="password-current">{{ labels.current }}</label>
          <BaseTextField id="password-current" v-model="current" type="password" autocomplete="current-password" required revealable :readonly="busy" />
        </div>
        <div class="rm-account-form__field">
          <label for="password-next">{{ labels.next }}</label>
          <BaseTextField
            id="password-next" v-model="next" type="password" autocomplete="new-password" required revealable
            :readonly="busy" aria-describedby="password-rule"
          />
          <small id="password-rule">{{ labels.passwordRule }}</small>
        </div>
        <div class="rm-account-form__field">
          <label for="password-confirm">{{ labels.confirm }}</label>
          <BaseTextField id="password-confirm" v-model="confirm" type="password" autocomplete="new-password" required revealable :readonly="busy" />
        </div>
        <p>{{ labels.warning }}</p>
      </template>
    </template>
    <p v-if="issue" role="alert">{{ labels[issue] }}</p>
    <BaseButton v-if="available" type="submit" block variant="primary" :disabled="busy">
      {{ requesting ? labels.send : flow.mode === 'recover' ? labels.reset : labels.change }}
    </BaseButton>
    <BaseButton type="button" variant="ghost" :disabled="busy" @click="emit('cancel')">
      {{ flow.mode === 'recover' ? t('common.back') : t('common.cancel') }}
    </BaseButton>
  </form>
</template>
