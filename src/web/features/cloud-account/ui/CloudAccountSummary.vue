<script setup lang="ts">
import { PRODUCT_NAME } from '@/shared/lib/product.ts';
import BaseStatus from '@/shared/ui/status/BaseStatus.vue';
import { Badge } from '@remakelive/ui';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import IconLogOut from '@/shared/ui/icon/icons/IconLogOut.vue';

/** Who is signed in, the plan they are on, and how to sign out, in one compact card. */
const { t } = useI18n();
const props = defineProps<{
  name?: string | null;
  email?: string | null;
  accountId?: string | null;
  busy?: boolean;
  plan?: string;
  hideSignOut?: boolean;
}>();
const emit = defineEmits<{ signOut: [] }>();

const name = computed(() => props.name || props.email || props.accountId || PRODUCT_NAME);
/** Secondary line: the email, unless it is already the primary name. */
const handle = computed(() => {
  const email = props.email;
  return email && email !== name.value ? email : null;
});
const initials = computed(() => {
  const label = name.value.split('@')[0] ?? '';
  const letters = label.replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).filter(Boolean);
  const text = letters.length > 1 ? `${letters[0]![0]}${letters[1]![0]}` : (letters[0] ?? '?').slice(0, 2);
  return text.toLocaleUpperCase();
});
const planName = computed(() => {
  const plan = props.plan ?? '';
  return plan ? plan.charAt(0).toUpperCase() + plan.slice(1) : '';
});
</script>

<template>
  <section
    class="account-summary"
    :aria-label="t('account.group')"
  >
    <span
      class="account-summary__avatar"
      aria-hidden="true"
    >{{ initials }}</span>
    <div class="account-summary__text">
      <strong
        class="account-summary__name"
        :title="name"
      >{{ name }}</strong>
      <span
        v-if="handle"
        class="account-summary__handle"
      >{{ handle }}</span>
      <span class="account-summary__status">
        <slot name="status">
          <BaseStatus tone="success" :label="t('account.signedIn')" />
        </slot>
        <Badge
          v-if="planName"
          class="account-summary__plan"
        >{{ planName }}</Badge>
      </span>
    </div>
    <BaseIconButton
      v-if="!hideSignOut"
      variant="default"
      :label="t('account.signOut')"
      :disabled="busy"
      @click="emit('signOut')"
    >
      <IconLogOut />
    </BaseIconButton>
  </section>
</template>
