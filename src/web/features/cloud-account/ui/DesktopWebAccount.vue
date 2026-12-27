<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { ControlCallError } from '@/shared/api/control-contracts.ts';
import { useControlClient } from '@/shared/api/use-control-client.ts';
import { isLocale } from '@/shared/i18n/supported-locales.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseDisclosure from '@/shared/ui/disclosure/BaseDisclosure.vue';
import BaseGroupBox from '@/shared/ui/group-box/BaseGroupBox.vue';
import { accessCopy, type AccessIssue } from '../model/access-copy.ts';
import AccountAccessForm from './AccountAccessForm.vue';

type Session = { signedIn: false } | { signedIn: true; email: string; expiresAt: number };

const { locale, t } = useI18n();
const copy = computed(() => accessCopy[isLocale(locale.value) ? locale.value : 'en']);
const client = useControlClient();
const session = ref<Session>();
const busy = ref(false);
const issue = ref<AccessIssue>();
let disposed = false;
let expiry: ReturnType<typeof setTimeout> | undefined;

function update(value: Session) {
  if (disposed) return;
  clearTimeout(expiry);
  session.value = value;
  if (value.signedIn) {
    const remaining = value.expiresAt * 1000 - Date.now();
    if (remaining > 0) expiry = setTimeout(refresh, Math.min(remaining, 2_147_483_647));
    else session.value = { signedIn: false };
  }
}

async function refresh() {
  if (busy.value || disposed) return;
  busy.value = true;
  try {
    update(await client.call<Session>('ui.webAccount.status', {}));
    issue.value = undefined;
  } catch {
    session.value = undefined;
    issue.value = 'backendUnavailable';
  } finally {
    busy.value = false;
  }
}

async function authenticate(email: string, password: string, registering: boolean): Promise<AccessIssue | undefined> {
  busy.value = true;
  try {
    const method = registering ? 'ui.webAccount.register' : 'ui.webAccount.login';
    update(await client.call<Session>(method, { email, password }));
    return undefined;
  } catch (error) {
    if (error instanceof ControlCallError) {
      switch (error.code) {
        case 'invalid_credentials': return 'loginFailed';
        case 'invalid_registration': return 'registrationFailed';
        case 'registration_disabled': return 'registrationDisabled';
        case 'rate_limited': return 'loginLimited';
        case 'already_signed_in':
          update(await client.call<Session>('ui.webAccount.status', {}).catch(() => ({ signedIn: false } as const)));
          if (session.value?.signedIn) return undefined;
      }
    }
    return registering ? 'registrationUnknown' : 'backendUnavailable';
  } finally {
    busy.value = false;
  }
}

async function signOut() {
  if (busy.value) return;
  busy.value = true;
  issue.value = undefined;
  try {
    update(await client.call<Session>('ui.webAccount.logout', {}));
  } catch (error) {
    if (error instanceof ControlCallError && error.code === 'logout_unconfirmed') {
      update({ signedIn: false });
      issue.value = 'logoutUnconfirmed';
    } else issue.value = 'backendUnavailable';
  } finally {
    busy.value = false;
  }
}

onMounted(refresh);
onBeforeUnmount(() => {
  disposed = true;
  clearTimeout(expiry);
});
</script>

<template>
  <div class="desktop-account">
    <BaseGroupBox :title="copy.title">
      <div v-if="!session" class="cloud-account__actions" role="status">
        {{ issue ? copy[issue] : t('account.loading') }}
        <BaseButton v-if="issue" :disabled="busy" @click="refresh">{{ t('connections.explore.retry') }}</BaseButton>
        <BaseButton v-if="issue" :disabled="busy" @click="signOut">{{ copy.signOut }}</BaseButton>
      </div>
      <div v-else-if="session.signedIn" class="cloud-account">
        <strong>{{ session.email }}</strong>
        <p class="cloud-account__muted">{{ t('account.signedIn') }} · {{ t('account.storedInMemory') }}</p>
        <p v-if="issue" role="alert">{{ copy[issue] }}</p>
        <div class="cloud-account__actions">
          <BaseButton :disabled="busy" @click="signOut">{{ copy.signOut }}</BaseButton>
        </div>
      </div>
      <AccountAccessForm v-else v-model:issue="issue" desktop :busy="busy" :authenticate="authenticate" />
    </BaseGroupBox>
    <BaseDisclosure :title="copy.cloudTools">
      <slot />
    </BaseDisclosure>
  </div>
</template>
