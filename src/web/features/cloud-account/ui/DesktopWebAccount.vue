<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useSlots } from 'vue';
import { useI18n } from 'vue-i18n';
import { ControlCallError } from '@/shared/api/control-contracts.ts';
import { useControlClient } from '@/shared/api/use-control-client.ts';
import { isLocale } from '@/shared/i18n/supported-locales.ts';
import { useAccountStore } from '@/entities/cloud-account/model/account-store.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import { SettingsSection } from '@remakelive/ui';
import IconArrowUpRight from '@/shared/ui/icon/icons/IconArrowUpRight.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import { desktopGoogleCopy, desktopGoogleLifetime } from '../model/desktop-google-copy.ts';
import IconUser from '@/shared/ui/icon/icons/IconUser.vue';
import { accessCopy, type AccessIssue } from '../model/access-copy.ts';
import type { PasswordRecovery } from '../model/password-actions.ts';
import ChangePasswordButton from './ChangePasswordButton.vue';
import AccountAccessForm from './AccountAccessForm.vue';
import PortableAccount from './PortableAccount.vue';

type Session = { signedIn: false } | { signedIn: true; email: string; expiresAt: number };
type Summary = { id: string; revision: number };
type Inventory = { signedIn: false } | { signedIn: true; documents: Summary[] };

const { locale, t } = useI18n();
const language = computed(() => isLocale(locale.value) ? locale.value : 'en');
const copy = computed(() => accessCopy[language.value]);
const google = computed(() => desktopGoogleCopy[language.value]);
const client = useControlClient();
const session = ref<Session>();
const busy = ref(false);
const issue = ref<AccessIssue>();
const documents = ref<Summary[]>([]);
const documentsLoading = ref(false);
const documentsFailed = ref(false);

// A previously authenticated backup account, or an operator-provisioned
// server, may have its own tools. Never re-use RemakeLive Studio credentials there.
const sync = useSlots().default ? useAccountStore() : null;
const hasTools = computed(() => Boolean(sync && (
  window.__tiktoolsCustomSyncAvailable === true || sync.status?.state === 'signed-in'
  || sync.status?.state === 'signing-in' || sync.loginActive || sync.loginCode
)));
const toolsSelected = ref(false);
let disposed = false;
let expiry: ReturnType<typeof setTimeout> | undefined;

async function update(value: Session) {
  if (disposed) return;
  clearTimeout(expiry);
  documents.value = [];
  documentsFailed.value = false;
  session.value = value;
  if (value.signedIn) {
    const remaining = value.expiresAt * 1000 - Date.now();
    if (remaining <= 0) {
      session.value = { signedIn: false };
      return;
    }
    documentsLoading.value = true;
    try {
      const result = await client.call<Inventory>('ui.webAccount.documents', {});
      if (disposed) return;
      if (!result.signedIn) {
        session.value = { signedIn: false };
        return;
      }
      documents.value = result.documents;
    } catch {
      // A failed read is not evidence of a revoked account. Keep logout accessible.
      documentsFailed.value = true;
    } finally {
      documentsLoading.value = false;
    }
    if (!disposed) expiry = setTimeout(refresh, Math.min(value.expiresAt * 1000 - Date.now(), 2_147_483_647));
  }
}

async function refresh() {
  if (busy.value || disposed) return;
  busy.value = true;
  try {
    await update(await client.call<Session>('ui.webAccount.status', {}));
    issue.value = undefined;
  } catch {
    session.value = undefined;
    issue.value = 'backendUnavailable';
  } finally {
    busy.value = false;
  }
}

const passwordUpdated = ref(false);
async function passwordOptions() {
  const owner = session.value;
  try {
    const options = await client.call<{ reset: boolean; hasPassword?: boolean }>('ui.webAccount.passwordOptions', {});
    if (owner !== session.value) throw Error('Session changed');
    return options;
  } catch (error) {
    if (owner === session.value && error instanceof ControlCallError && error.code === 'signed_out') {
      await update({ signedIn: false });
    }
    throw error;
  }
}

const recovery: PasswordRecovery = {
  mode: 'recover',
  available: async () => (await passwordOptions()).reset === true,
  async request(email) {
    const result = await client.call<{ ok: boolean }>('ui.webAccount.passwordRequest', { email });
    if (!result.ok) throw Error('Request not confirmed');
  },
  async reset(email, code, newPassword) {
    const result = await client.call<{ ok: boolean }>('ui.webAccount.passwordReset', { email, code, newPassword });
    if (!result.ok) throw Error('Reset not confirmed');
  },
};

async function hasPassword() {
  return (await passwordOptions()).hasPassword === true;
}

async function changePassword(currentPassword: string, newPassword: string) {
  busy.value = true;
  try {
    const result = await client.call<{ ok: boolean }>('ui.webAccount.passwordChange', { currentPassword, newPassword });
    if (!result.ok) throw Error('Change not confirmed');
    issue.value = undefined;
    passwordUpdated.value = true;
    await update({ signedIn: false });
  } catch (error) {
    if (error instanceof ControlCallError && error.code === 'signed_out') await update({ signedIn: false });
    throw error;
  } finally {
    busy.value = false;
  }
}

async function authenticate(email: string, password: string, registering: boolean): Promise<AccessIssue | undefined> {
  busy.value = true;
  try {
    passwordUpdated.value = false;
    const method = registering ? 'ui.webAccount.register' : 'ui.webAccount.login';
    await update(await client.call<Session>(method, { email, password }));
    return undefined;
  } catch (error) {
    if (error instanceof ControlCallError) {
      switch (error.code) {
        case 'invalid_credentials': return 'loginFailed';
        case 'invalid_registration': return 'registrationFailed';
        case 'registration_disabled': return 'registrationDisabled';
        case 'rate_limited': return 'loginLimited';
        case 'already_signed_in':
          await update(await client.call<Session>('ui.webAccount.status', {}).catch(() => ({ signedIn: false } as const)));
          if (session.value?.signedIn) return undefined;
      }
    }
    return registering ? 'registrationUnknown' : 'backendUnavailable';
  } finally {
    busy.value = false;
  }
}

const waiting = ref(false);
const code = ref('');
const validCode = computed(() => /^[a-f0-9]{32}$/.test(code.value.trim()));
const googleError = ref('');
let deadline: ReturnType<typeof setTimeout> | undefined;

function resetGoogle() {
  clearTimeout(deadline);
  code.value = '';
  waiting.value = false;
  googleError.value = '';
}

async function cancelGoogle() {
  if (busy.value || !waiting.value) return;
  resetGoogle();
  busy.value = true;
  try {
    await update(await client.call<Session>('ui.webAccount.googleCancel', {}));
  } catch {
    issue.value = 'backendUnavailable';
  } finally {
    busy.value = false;
  }
}

async function googleAccess() {
  if (busy.value || (waiting.value && !validCode.value)) return;
  busy.value = true;
  issue.value = undefined;
  googleError.value = '';
  try {
    if (waiting.value) {
      const value = code.value.trim();
      code.value = '';
      const result = await client.call<Session>('ui.webAccount.googleComplete', { code: value });
      if (!result.signedIn) throw new Error();
      resetGoogle();
      await update(result);
    } else {
      const result = await client.call<{ started: boolean }>('ui.webAccount.googleBegin', { locale: language.value });
      if (!result.started) throw new Error();
      if (disposed) {
        void client.call('ui.webAccount.googleCancel', {}).catch(() => undefined);
        return;
      }
      waiting.value = true;
      deadline = setTimeout(() => {
        if (!busy.value) void cancelGoogle();
      }, desktopGoogleLifetime);
    }
  } catch (error) {
    const reason = error instanceof ControlCallError ? error.code : undefined;
    if (reason === 'already_signed_in') {
      resetGoogle();
      busy.value = false;
      await refresh();
      return;
    }
    const problem = reason === 'rate_limited' ? 'loginLimited' : 'backendUnavailable';
    if (waiting.value) googleError.value = reason === 'invalid_desktop_code' ? google.value.invalid : copy.value[problem];
    else issue.value = problem;
  } finally {
    busy.value = false;
  }
}

async function signOut() {
  if (busy.value) return;
  busy.value = true;
  issue.value = undefined;
  try {
    await update(await client.call<Session>('ui.webAccount.logout', {}));
  } catch (error) {
    if (error instanceof ControlCallError && error.code === 'logout_unconfirmed') {
      await update({ signedIn: false });
      issue.value = 'logoutUnconfirmed';
    } else issue.value = 'backendUnavailable';
  } finally {
    busy.value = false;
  }
}

onMounted(() => {
  void refresh();
  void sync?.ensureRestored();
});
onBeforeUnmount(() => {
  disposed = true;
  if (waiting.value && !busy.value) void client.call('ui.webAccount.googleCancel', {}).catch(() => undefined);
  resetGoogle();
  clearTimeout(expiry);
});
</script>

<template>
  <div class="desktop-account">
    <template v-if="hasTools && toolsSelected">
      <BaseButton
        class="desktop-account__switch"
        :disabled="sync?.working || sync?.backupWorking"
        @click="toolsSelected = false"
      >
        {{ t('common.back') }}
      </BaseButton>
      <slot />
    </template>
    <template v-else>
      <PortableAccount
        v-if="session?.signedIn"
        desktop
        :email="session.email"
        :documents="documents"
        :loading="documentsLoading"
        :failed="documentsFailed"
        :busy="busy"
        @sign-out="signOut"
        @refresh="refresh"
      >
        <template #security>
          <ChangePasswordButton
            v-if="session?.signedIn" :email="session.email" :disabled="busy || documentsLoading"
            :available="hasPassword" :change="changePassword"
          />
        </template>
      </PortableAccount>
      <SettingsSection v-else class="desktop-account__access" data-guide-scope="account" :title="t('account.group')">
        <template #icon><IconUser /></template>
        <div v-if="!session" class="cloud-account__actions" role="status">
          {{ issue ? copy[issue] : t('account.loading') }}
          <BaseButton v-if="issue" :disabled="busy" @click="refresh">{{ t('connections.explore.retry') }}</BaseButton>
          <BaseButton v-if="issue" :disabled="busy" @click="signOut">{{ copy.signOut }}</BaseButton>
        </div>
        <form
          v-else-if="waiting" class="rm-account-form" aria-labelledby="google-title"
          :aria-busy="busy" @submit.prevent="googleAccess"
        >
          <div>
            <h2 id="google-title">{{ google.start }}</h2>
            <p id="google-hint">{{ google.browser }}</p>
          </div>
          <div class="rm-account-form__field">
            <label for="desktop-code">{{ google.code }}</label>
            <BaseTextField
              id="desktop-code" v-model="code" required autofocus autocomplete="one-time-code"
              :readonly="busy" :spellcheck="false" aria-describedby="google-hint"
            />
          </div>
          <p v-if="googleError" role="alert">{{ googleError }}</p>
          <BaseButton type="submit" variant="primary" block :disabled="busy || !validCode">
            {{ busy ? copy.signingIn : copy.signIn }}
          </BaseButton>
          <BaseButton type="button" variant="ghost" :disabled="busy" @click="cancelGoogle">
            {{ t('common.cancel') }}
          </BaseButton>
        </form>
        <AccountAccessForm v-else v-model:issue="issue" desktop :busy="busy" :authenticate="authenticate" :updated="passwordUpdated" :recovery="recovery">
          <template #providers>
            <BaseButton type="button" block :disabled="busy" @click="googleAccess">
              <template #icon><IconArrowUpRight /></template>
              {{ google.start }}
            </BaseButton>
          </template>
        </AccountAccessForm>
      </SettingsSection>
      <p v-if="session?.signedIn && issue" role="alert">{{ copy[issue] }}</p>
      <BaseButton v-if="hasTools && !waiting" class="desktop-account__switch" :disabled="busy" @click="toolsSelected = true">
        {{ copy.cloudTools }}
      </BaseButton>
    </template>
  </div>
</template>
