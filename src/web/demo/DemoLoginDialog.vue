<script setup lang="ts">
import { ref } from 'vue';
import type { useAccountStore } from '@/entities/cloud-account/model/account-store.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseCheckbox from '@/shared/ui/checkbox/BaseCheckbox.vue';
import BaseDialog from '@/shared/ui/dialog/BaseDialog.vue';
import IconCloud from '@/shared/ui/icon/icons/IconCloud.vue';
import { loginCopy } from './login-copy.ts';
import type { DemoLocale } from './scenarios.ts';

const props = defineProps<{ account: ReturnType<typeof useAccountStore>; locale: DemoLocale }>();
const emit = defineEmits<{ finish: [skip: boolean] }>();
const copy = loginCopy[props.locale];
const skip = ref(false);

async function enter() {
  await props.account.startLogin();
  if (props.account.status?.state === 'signed-in') emit('finish', skip.value);
}
</script>

<template>
  <BaseDialog
    :open="true"
    :closable="!account.working"
    :title="copy.title"
    :width="440"
    @update:open="open => { if (!open) emit('finish', skip) }"
  >
    <div class="grid gap-[var(--space-4)]">
      <p class="m-0 text-[color:var(--color-text-muted)]">{{ copy.detail }}</p>
      <BaseButton variant="primary" :disabled="account.working" @click="enter">
        <template #icon><IconCloud /></template>
        {{ copy.signIn }}
      </BaseButton>
      <BaseButton :disabled="account.working" @click="emit('finish', skip)">{{ copy.guest }}</BaseButton>
      <p v-if="account.error" role="alert">{{ account.error }}</p>
      <BaseCheckbox v-model="skip">{{ copy.skip }}</BaseCheckbox>
    </div>
  </BaseDialog>
</template>
