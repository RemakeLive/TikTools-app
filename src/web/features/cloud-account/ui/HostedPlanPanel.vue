<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { SettingsSection } from '@remakelive/ui';
import { isLocale } from '@/shared/i18n/supported-locales.ts';
import BaseStatus from '@/shared/ui/status/BaseStatus.vue';
import IconCheck from '@/shared/ui/icon/icons/IconCheck.vue';
import IconCloudCheck from '@/shared/ui/icon/icons/IconCloudCheck.vue';
import IconKey from '@/shared/ui/icon/icons/IconKey.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import IconArrowUpRight from '@/shared/ui/icon/icons/IconArrowUpRight.vue';
import IconCopy from '@/shared/ui/icon/icons/IconCopy.vue';
import IconDiamond from '@/shared/ui/icon/icons/IconDiamond.vue';
import IconRefresh from '@/shared/ui/icon/icons/IconRefresh.vue';
import type { HostedMembership, HostedPlan } from '@/web-app/api/plan.ts';
import { copyText } from '@/web-app/clipboard.ts';
import { paypalPaymentLink } from '@/web-app/payment-link.ts';
import WebResourceLink from '@/web-app/WebResourceLink.vue';
import { accessCopy } from '../model/access-copy.ts';
import CloudAccountSummary from './CloudAccountSummary.vue';
import HostedEmailVerification from './HostedEmailVerification.vue';

const props = defineProps<{ api: HostedMembership; email?: string }>();
const { locale, t } = useI18n();
const paypal = paypalPaymentLink(import.meta.env.VITE_STUDIO_PAYPAL_LINK);
const membership = shallowRef<HostedPlan>();
// Privacy controls use this same server snapshot. They disappear while a
// different account is loading or if the host does not implement plans.
defineExpose({ membership });
const copied = ref<boolean>();
const loading = ref(true);
const failed = ref(false);
const lifetime = new AbortController();
const plans = [{ key: 'free', name: 'Free' }, { key: 'pro', name: 'Pro' }] as const;
const loginMethods = computed(() => {
  const account = membership.value;
  const language = isLocale(locale.value) ? locale.value : 'en';
  return [
    ...(account?.hasPassword ? [accessCopy[language].password] : []),
    ...(account?.googleLinked ? ['Google'] : []),
  ];
});
const expires = computed(() => {
  const seconds = membership.value?.expiresAt;
  if (!seconds) return;
  return new Date(seconds * 1000).toLocaleString(locale.value, { dateStyle: 'medium', timeStyle: 'short' });
});
let timer: ReturnType<typeof setTimeout> | undefined;

async function copyAccountId() {
  const plan = membership.value;
  if (!plan) return;
  const result = await copyText(plan.owner);
  if (membership.value === plan) copied.value = result;
}

async function refresh() {
  copied.value = undefined;
  clearTimeout(timer);
  loading.value = true;
  failed.value = false;
  membership.value = undefined;
  try {
    const plan = await props.api.load(lifetime.signal);
    if (lifetime.signal.aborted) return;
    membership.value = plan;
    if (plan?.expiresAt) {
      // A supporter grant can overlap a beta grant. Only the server knows the next plan.
      timer = setTimeout(refresh, Math.min(plan.expiresAt * 1000 - Date.now(), 2_147_483_647));
    }
  } catch {
    failed.value = true;
  } finally {
    loading.value = false;
  }
}

onMounted(refresh);
onBeforeUnmount(() => {
  lifetime.abort();
  clearTimeout(timer);
});
</script>

<template>
  <div v-if="loading || failed || membership" class="hosted-plan" :aria-busy="loading">
    <div class="hosted-profile">
      <CloudAccountSummary data-guide="account-summary" :email="membership?.email || email" hide-sign-out>
        <template v-if="membership" #status>
          <BaseStatus
            :class="{ 'hosted-profile__unverified': !membership.verified }"
            :tone="membership.verified ? 'success' : 'warning'"
            :label="membership.verified ? t('account.verify.verified') : t('account.verify.unverified')"
          />
        </template>
      </CloudAccountSummary>
      <template v-if="membership">
        <div v-if="loginMethods.length" class="hosted-profile__methods">
          <span><IconKey :size="15" aria-hidden="true" />{{ t('account.plan.methods') }}</span>
          <ul>
            <li v-for="method in loginMethods" :key="method">{{ method }}</li>
          </ul>
        </div>
        <div class="hosted-profile__plan">
          <span><IconDiamond :size="16" aria-hidden="true" />{{ t('account.plan.active') }}</span>
          <strong>{{ membership.plan === 'pro' ? 'Pro' : 'Free' }}</strong>
          <p v-if="expires" class="cloud-account__muted">
            {{ membership.source === 'beta' ? t('account.plan.beta', { expires }) : t('account.plan.supporter', { expires }) }}
          </p>
        </div>
        <HostedEmailVerification
          v-if="!membership.verified && membership.verificationEnabled"
          :api="api" :plan="membership" @verified="refresh"
        />
        <div class="hosted-plan__support">
          <BaseButton @click="copyAccountId">
            <template #icon><IconCopy :size="16" /></template>
            {{ t('account.plan.copyId') }}
          </BaseButton>
          <span v-if="copied" role="status">{{ t('common.copied') }}</span>
          <div v-else-if="copied === false" role="status" class="cloud-account__waiting-url">
            <code dir="ltr">{{ membership.owner }}</code>
          </div>
          <p class="cloud-account__muted">{{ t('account.plan.supportHint') }}</p>
        </div>
      </template>
    </div>
    <SettingsSection class="hosted-plan__compare" :title="t('account.plan.plans')">
      <template #icon><IconDiamond /></template>
      <template #actions>
        <BaseIconButton :label="t('account.plan.refresh')" :disabled="loading" @click="refresh">
          <IconRefresh />
        </BaseIconButton>
      </template>
      <template v-if="membership">
        <strong>{{ t('account.plan.history') }}</strong>
        <p class="cloud-account__muted">{{ t('account.plan.reconnect') }}</p>
        <dl>
          <div v-for="tier in plans" :key="tier.key" :class="{ 'is-current': membership.plan === tier.key }">
            <dt>
              <strong>{{ tier.name }}</strong>
              <span v-if="membership.plan === tier.key" class="hosted-plan__current">
                <IconCheck :size="14" aria-hidden="true" />{{ t('account.plan.current') }}
              </span>
            </dt>
            <dd>
              <span class="hosted-plan__track" aria-hidden="true">
                <span :style="{ width: (membership.limits[tier.key] / membership.limits.pro) * 100 + '%' }" />
              </span>
              {{ t('account.plan.events', { limit: membership.limits[tier.key] }) }}
            </dd>
          </div>
          <div class="cloud-account__muted">
            <dt>Max</dt>
            <dd>{{ t('account.plan.soon') }}</dd>
          </div>
        </dl>
        <div v-if="paypal" class="hosted-plan__block">
          <strong>{{ t('account.plan.paypalOffer') }}</strong>
          <p class="cloud-account__muted">{{ t('account.plan.paypalReview') }}</p>
          <WebResourceLink
            resource="reference" :url="paypal" referrerpolicy="no-referrer"
            class="inline-flex items-center gap-[var(--space-1)] underline"
          >
            {{ t('account.plan.paypalOpen') }}
            <IconArrowUpRight :size="14" aria-hidden="true" />
          </WebResourceLink>
        </div>
      </template>
      <p v-else role="status" class="cloud-account__muted">
        {{ loading ? t('account.plan.loading') : t('account.plan.unavailable') }}
      </p>
      <template v-if="membership" #footer>
        <p class="hosted-plan__included cloud-account__muted">
          <IconCloudCheck :size="17" aria-hidden="true" />
          {{ t('account.plan.included') }}
        </p>
      </template>
    </SettingsSection>
  </div>
  <CloudAccountSummary v-else-if="email" data-guide="account-summary" :email="email" hide-sign-out />
</template>
