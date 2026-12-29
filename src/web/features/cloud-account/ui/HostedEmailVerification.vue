<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import { validVerificationCode, type HostedMembership, type HostedPlan } from '@/web-app/api/plan.ts';

const props = defineProps<{ api: HostedMembership; plan: HostedPlan }>();
const emit = defineEmits<{ verified: [] }>();
const { t } = useI18n();
const lifetime = new AbortController();
const input = useTemplateRef('input');
const code = ref('');
const entering = ref(false);
const pending = ref<'send' | 'confirm'>();
const error = ref<'invalid' | 'limited' | 'failed'>();
const minutes = ref(0);
const wait = ref(0);
const valid = computed(() => validVerificationCode(code.value));
let countdown: ReturnType<typeof setInterval> | undefined;

function delayResend(seconds: number) {
  clearInterval(countdown);
  const until = Date.now() + seconds * 1000;
  wait.value = seconds;
  countdown = setInterval(() => {
    wait.value = Math.max(0, Math.ceil((until - Date.now()) / 1000));
    if (!wait.value) clearInterval(countdown);
  }, 1000);
}

async function enterCode() {
  entering.value = true;
  await nextTick();
  input.value?.focus();
}

async function submit(action: 'send' | 'confirm') {
  if (pending.value || (action === 'send' ? wait.value > 0 : !valid.value)) return;
  pending.value = action;
  error.value = undefined;
  try {
    if (action === 'send') {
      const timing = await props.api.requestVerification(lifetime.signal);
      if (lifetime.signal.aborted) return;
      code.value = '';
      minutes.value = Math.ceil(timing.expiresIn / 60);
      delayResend(timing.retryAfter);
      await enterCode();
    } else {
      await props.api.confirmVerification(code.value, lifetime.signal);
      if (!lifetime.signal.aborted) emit('verified');
    }
  } catch (reason) {
    if (lifetime.signal.aborted) return;
    const status = reason instanceof Error && 'status' in reason ? reason.status : undefined;
    // Another tab may already have confirmed the address.
    if (status === 409) return emit('verified');
    if (status === 429) error.value = 'limited';
    else if (status === 400 && action === 'confirm') error.value = 'invalid';
    else error.value = 'failed';
  } finally {
    pending.value = undefined;
  }
}

onBeforeUnmount(() => {
  lifetime.abort();
  clearInterval(countdown);
  code.value = '';
});
</script>

<template>
  <form class="hosted-plan__block" :aria-busy="!!pending" @submit.prevent="submit('confirm')">
    <strong>{{ t('account.verify.title') }}</strong>
    <p v-if="plan.betaAvailable" class="cloud-account__muted">{{ t('account.verify.beta') }}</p>
    <template v-if="entering">
      <p v-if="minutes" class="cloud-account__muted" role="status">
        {{ t('account.verify.sent', { email: plan.email, minutes }) }}
      </p>
      <BaseTextField
        ref="input"
        v-model="code"
        inputmode="numeric"
        autocomplete="one-time-code"
        maxlength="8"
        :readonly="!!pending"
        :invalid="error === 'invalid'"
        :aria-label="t('account.verify.code')"
        :placeholder="t('account.verify.code')"
        @input="error = undefined"
      />
      <BaseButton variant="primary" type="submit" :disabled="!!pending || !valid">
        {{ t('account.verify.confirm') }}
      </BaseButton>
    </template>
    <BaseButton :variant="entering ? 'ghost' : 'primary'" :disabled="!!pending || !!wait" @click="submit('send')">
      {{ wait ? t('account.verify.wait', { seconds: wait }) : t('account.verify.send') }}
    </BaseButton>
    <BaseButton v-if="!entering" variant="ghost" :disabled="!!pending" @click="enterCode">
      {{ t('account.verify.haveCode') }}
    </BaseButton>
    <p v-if="error" class="hosted-plan__error" role="alert">{{ t(`account.verify.${error}`) }}</p>
  </form>
</template>
