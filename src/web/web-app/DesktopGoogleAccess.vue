<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { isLocale } from '@/shared/i18n/supported-locales.ts';
import { accessCopy, type AccessIssue } from '@/features/cloud-account/model/access-copy.ts';
import { desktopGoogleCopy, desktopGoogleLifetime } from '@/features/cloud-account/model/desktop-google-copy.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import IconCopy from '@/shared/ui/icon/icons/IconCopy.vue';
import GoogleAccess from './GoogleAccess.vue';
import GoogleLinkForm from './GoogleLinkForm.vue';
import { GoogleLink, WebBackendClient, WebBackendError, type DesktopGrant } from './api/backend-client.ts';
import { copyText } from './clipboard.ts';
import { applyWebTheme } from './theme.ts';

// This page neither restores a browser account nor writes a browser session.
applyWebTheme('system');
const client = new WebBackendClient();
const { locale } = useI18n();
const language = computed(() => isLocale(locale.value) ? locale.value : 'en');
const text = computed(() => desktopGoogleCopy[language.value]);
const challenge = ref(window.parent === window ? /^#desktop-google=([0-9a-f]{64})$/.exec(location.hash)?.[1] : undefined);
history.replaceState(history.state, '', location.pathname + location.search + '#desktop-google');
const link = shallowRef<GoogleLink<DesktopGrant>>();
const grant = ref<DesktopGrant>();
const busy = ref(false);
const issue = ref<AccessIssue>();
const copied = ref<boolean>();

function clear() {
  challenge.value = undefined;
  grant.value = undefined;
  link.value = undefined;
  issue.value = undefined;
}
const timer = window.setTimeout(clear, desktopGoogleLifetime);
window.addEventListener('pagehide', clear);
onBeforeUnmount(() => {
  window.removeEventListener('pagehide', clear);
  window.clearTimeout(timer);
  clear();
});

async function authenticate(credential: string, nonce: string) {
  const proof = challenge.value;
  if (proof) await submit(() => client.googleDesktop(credential, nonce, proof));
}

async function confirm(password: string) {
  const offer = link.value;
  if (offer) await submit(() => offer.confirm(password));
}

function cancel(reason?: 'linkFailed') {
  if (busy.value) return;
  link.value = undefined;
  issue.value = reason;
}

async function submit(request: () => Promise<DesktopGrant | GoogleLink<DesktopGrant>>) {
  if (!challenge.value || busy.value) return;
  busy.value = true;
  issue.value = undefined;
  try {
    const result = await request();
    if (!challenge.value) return;
    if (result instanceof GoogleLink) link.value = result;
    else {
      link.value = undefined;
      grant.value = result;
    }
  } catch (error) {
    if (!challenge.value) return;
    const status = error instanceof WebBackendError ? error.status : 0;
    if (status === 429) issue.value = 'loginLimited';
    else if (status === 403) issue.value = 'registrationDisabled';
    else if (link.value) issue.value = 'linkFailed';
    else if (status === 409) issue.value = 'originalMethod';
    else issue.value = 'backendUnavailable';
    link.value = undefined;
  } finally {
    busy.value = false;
  }
}

async function copyCode() {
  if (grant.value) copied.value = await copyText(grant.value.code);
}
</script>

<template>
  <div class="web-app web-app--login" data-web-app="true">
    <header class="web-row web-heading"><h1>RemakeLive Studio</h1></header>
    <section class="web-login" aria-labelledby="sign-in-title">
      <GoogleLinkForm
        v-if="link" :locale="language" :email="link.email" :busy="busy" :confirm="confirm" @cancel="cancel"
      />
      <div v-else class="account-access">
        <div class="rm-account-form">
          <div>
            <h2 id="sign-in-title">{{ grant ? text.code : text.title }}</h2>
            <p v-if="grant">{{ grant.email }}</p>
          </div>
          <p v-if="!challenge" role="status">{{ text.expired }}</p>
          <template v-else-if="grant">
            <p>{{ text.returnToApp }}</p>
            <code class="web-desktop-code" dir="ltr">{{ grant.code }}</code>
            <BaseButton variant="primary" block @click="copyCode">
              <template #icon><IconCopy /></template>
              {{ copied ? text.copied : text.copy }}
            </BaseButton>
            <p v-if="copied === false" role="status">{{ text.manual }}</p>
          </template>
          <template v-else>
            <p>{{ text.purpose }}</p>
            <p v-if="issue" role="alert">{{ accessCopy[language][issue] }}</p>
            <GoogleAccess
              :locale="language" :busy="busy" :challenge="signal => client.googleChallenge(signal)"
              :authenticate="authenticate"
            />
          </template>
        </div>
      </div>
    </section>
  </div>
</template>
