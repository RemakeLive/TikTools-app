<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseDialog from '@/shared/ui/dialog/BaseDialog.vue';
import BaseFormGrid from '@/shared/ui/form/BaseFormGrid.vue';
import BaseFormRow from '@/shared/ui/form/BaseFormRow.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';

defineProps<{ title: string; confirmLabel: string; fieldId: string; disabled?: boolean }>();
const open = defineModel<boolean>('open', { required: true });
const name = defineModel<string>('name', { required: true });
const emit = defineEmits<{ confirm: [] }>();
const { t } = useI18n();
</script>

<template>
  <BaseDialog
    v-model:open="open"
    :title="title"
    :width="400"
  >
    <form @submit.prevent="emit('confirm')">
      <BaseFormGrid>
        <BaseFormRow
          :for="fieldId"
          :label="t('automations.profile.createName')"
        >
          <BaseTextField
            :id="fieldId"
            v-model="name"
            maxlength="80"
          />
        </BaseFormRow>
      </BaseFormGrid>
    </form>
    <template #footer>
      <BaseButton
        variant="primary"
        :disabled="disabled || !name.trim()"
        @click="emit('confirm')"
      >
        {{ confirmLabel }}
      </BaseButton>
      <BaseButton @click="open = false">
        {{ t('common.cancel') }}
      </BaseButton>
    </template>
  </BaseDialog>
</template>
