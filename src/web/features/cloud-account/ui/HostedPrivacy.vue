<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { SettingsSection } from '@remakelive/ui';
import { isLocale } from '@/shared/i18n/supported-locales.ts';
import { downloadTextFile } from '@/shared/lib/download-file.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseCheckbox from '@/shared/ui/checkbox/BaseCheckbox.vue';
import BaseDialog from '@/shared/ui/dialog/BaseDialog.vue';
import BaseSegmented from '@/shared/ui/segmented/BaseSegmented.vue';
import IconShield from '@/shared/ui/icon/icons/IconShield.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import IconDownload from '@/shared/ui/icon/icons/IconDownload.vue';
import { WebBackendError } from '@/web-app/api/backend-client.ts';
import type { HostedMembership, HostedPlan } from '@/web-app/api/plan.ts';
import ChangePasswordButton from './ChangePasswordButton.vue';
import GoogleAccess from '@/web-app/GoogleAccess.vue';
import { accessCopy } from '../model/access-copy.ts';
import { privacyCopy } from '../model/privacy-copy.ts';

const props = defineProps<{ api: HostedMembership; membership: HostedPlan }>();
const { locale, t } = useI18n();
const language = computed(() => isLocale(locale.value) ? locale.value : 'en');
const copy = computed(() => privacyCopy[language.value]);
const passwordLabel = computed(() => accessCopy[language.value].password);
const google = computed(() => props.membership.googleLinked && props.api.deleteChallenge);
const open = ref(false);
const confirmed = ref(false);
const pending = ref(false);
const password = ref('');
const selected = shallowRef<{ credential: string; nonce: string }>();
const error = ref<'retry' | 'wait' | 'failed'>();
const method = ref<'password' | 'google'>('password');
const useGoogle = computed(() => method.value === 'google');
const methods = computed(() => [
  { value: 'password', label: passwordLabel.value },
  { value: 'google', label: 'Google' },
] as const);

function download() {
  const { owner, email, verified, hasPassword, googleLinked, plan, source, expiresAt, limits } = props.membership;
  downloadTextFile('remakelive-studio-profile.json', JSON.stringify({
    owner, email, verified, hasPassword, googleLinked, plan, source, expiresAt, limits,
  }, null, 2));
}

function resetProof() {
  password.value = '';
  selected.value = undefined;
  error.value = undefined;
}

watch(open, () => {
  confirmed.value = false;
  method.value = props.membership.hasPassword ? 'password' : 'google';
  resetProof();
});
watch([useGoogle, confirmed], resetProof);
// A deletion challenge is shorter-lived than a login challenge. Discard a
// selected credential even if the dialog is left open on the last step.
watch(selected, (proof, _, onCleanup) => {
  if (!proof) return;
  const timeout = window.setTimeout(() => {
    selected.value = undefined;
    error.value = 'retry';
  }, 90_000);
  onCleanup(() => window.clearTimeout(timeout));
});
watch(() => props.membership.owner, () => { open.value = false; });

async function selectGoogle(credential: string, nonce: string) {
  if (!open.value || !confirmed.value || !useGoogle.value) return;
  error.value = undefined;
  selected.value = { credential, nonce };
}

async function remove() {
  if (!props.api.deleteAccount || !open.value || pending.value || !confirmed.value) return;
  const proof = useGoogle.value ? selected.value : password.value && { password: password.value };
  if (!proof) return;
  pending.value = true;
  resetProof();
  try {
    await props.api.deleteAccount(proof);
    open.value = false;
  } catch (cause) {
    const status = cause instanceof WebBackendError ? cause.status : 0;
    error.value = status === 429 ? 'wait' : status === 403 || status === 409 ? 'retry' : 'failed';
  } finally {
    pending.value = false;
  }
}
</script>

<template>
  <SettingsSection :title="copy.title" class="hosted-privacy">
    <template #icon><IconShield /></template>
    <div class="hosted-privacy__row">
      <p class="cloud-account__muted">{{ copy.hint }}</p>
      <ChangePasswordButton
        v-if="membership.hasPassword && api.changePassword" :email="membership.email" :change="api.changePassword"
      />
      <BaseButton @click="download">
        <template #icon><IconDownload :size="16" /></template>
        {{ copy.download }}
      </BaseButton>
      <BaseButton
        v-if="api.deleteAccount && (membership.hasPassword || google)"
        variant="ghost" class="hosted-privacy__remove" @click="open = true"
      >{{ copy.remove }}</BaseButton>
    </div>
    <BaseDialog v-if="open" v-model:open="open" :title="copy.remove" :closable="!pending" :width="460">
      <div class="hosted-privacy__confirm">
        <strong>{{ membership.email }}</strong>
        <p>{{ copy.warning }}</p>
        <BaseCheckbox v-model="confirmed" :disabled="pending">{{ copy.confirm }}</BaseCheckbox>
        <template v-if="confirmed && !pending">
          <p>{{ copy.verify }}</p>
          <BaseSegmented
            v-if="google && membership.hasPassword" v-model="method"
            :options="methods" :aria-label="t('account.plan.methods')"
          />
          <template v-if="useGoogle && google">
            <p v-if="selected" role="status">{{ copy.ready }}</p>
            <BaseButton v-else-if="error" @click="error = undefined">
              {{ accessCopy[language].retryGoogle }}
            </BaseButton>
            <GoogleAccess
              v-else :locale="language" :busy="pending" :challenge="google"
              :authenticate="selectGoogle" :retry-after-ms="105_000"
            />
          </template>
          <div v-else-if="membership.hasPassword" class="hosted-privacy__password">
            <span v-if="!google">{{ passwordLabel }}</span>
            <BaseTextField v-model="password" :aria-label="passwordLabel" type="password" autocomplete="current-password" revealable />
          </div>
        </template>
        <p v-if="error" class="hosted-plan__error" role="alert">{{ copy[error] }}</p>
      </div>
      <template #footer>
        <BaseButton :disabled="pending" @click="open = false">{{ t('common.cancel') }}</BaseButton>
        <BaseButton
          variant="danger" :disabled="pending || !confirmed || !(useGoogle ? selected : password)"
          @click="remove"
        >{{ copy.remove }}</BaseButton>
      </template>
    </BaseDialog>
  </SettingsSection>
</template>
