<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { Badge, SettingsSection } from '@remakelive/ui';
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
import HostedEmailVerification from './HostedEmailVerification.vue';

const props = defineProps<{ api: HostedMembership }>();
const { locale, t } = useI18n();
const paypal = paypalPaymentLink(import.meta.env.VITE_STUDIO_PAYPAL_LINK);
const membership = shallowRef<HostedPlan>();
const copied = ref<boolean>();
const loading = ref(true);
const failed = ref(false);
const lifetime = new AbortController();
const plans = [{ key: 'free', name: 'Free' }, { key: 'pro', name: 'Pro' }] as const;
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
  <SettingsSection
    v-if="loading || failed || membership"
    class="hosted-plan"
    :title="t('account.plan.plans')"
    :aria-busy="loading"
  >
    <template #icon><IconDiamond /></template>
    <template #actions>
      <BaseIconButton :label="t('account.plan.refresh')" :disabled="loading" @click="refresh">
        <IconRefresh />
      </BaseIconButton>
    </template>
    <template v-if="membership">
      <p class="cloud-account__muted">{{ t('account.plan.reconnect') }}</p>
      <dl>
        <div v-for="tier in plans" :key="tier.key">
          <dt>
            <strong>{{ tier.name }}</strong>
            <Badge v-if="membership.plan === tier.key" tone="ok">{{ t('account.plan.current') }}</Badge>
          </dt>
          <dd>{{ t('account.plan.events', { limit: membership.limits[tier.key] }) }}</dd>
        </div>
        <div class="cloud-account__muted">
          <dt>Max</dt>
          <dd>{{ t('account.plan.soon') }}</dd>
        </div>
      </dl>
      <p v-if="expires" class="hosted-plan__block cloud-account__muted">
        {{ membership.source === 'beta' ? t('account.plan.beta', { expires }) : t('account.plan.supporter', { expires }) }}
      </p>
      <p v-if="membership.verified" role="status" class="hosted-plan__block cloud-account__muted">
        {{ t('account.verify.verified') }}
      </p>
      <HostedEmailVerification
        v-else-if="membership.verificationEnabled"
        :api="api"
        :plan="membership"
        @verified="refresh"
      />
    </template>
    <p v-else role="status" class="cloud-account__muted">
      {{ loading ? t('account.plan.loading') : t('account.plan.unavailable') }}
    </p>
    <template v-if="membership" #footer>
      <div class="hosted-plan__support">
        <template v-if="paypal">
          <strong>{{ t('account.plan.paypalOffer') }}</strong>
          <p class="cloud-account__muted">{{ t('account.plan.paypalReview') }}</p>
          <WebResourceLink
            resource="reference" :url="paypal" referrerpolicy="no-referrer"
            class="inline-flex items-center gap-[var(--space-1)] underline"
          >
            {{ t('account.plan.paypalOpen') }}
            <IconArrowUpRight :size="14" aria-hidden="true" />
          </WebResourceLink>
        </template>
        <p v-else class="cloud-account__muted">{{ t('account.plan.supportHint') }}</p>
        <BaseButton @click="copyAccountId">
          <template #icon><IconCopy :size="16" /></template>
          {{ t('account.plan.copyId') }}
        </BaseButton>
        <span v-if="copied" role="status">{{ t('common.copied') }}</span>
        <div v-else-if="copied === false" role="status" class="cloud-account__waiting-url">
          <code dir="ltr">{{ membership.owner }}</code>
        </div>
      </div>
    </template>
  </SettingsSection>
</template>
