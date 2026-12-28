<script setup lang="ts">
import { useGuideTaskState } from '@/features/guided-help/model/guide-task-state.ts';
import BaseAlert from '@/shared/ui/alert/BaseAlert.vue';
import { storeToRefs } from 'pinia';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PointsConfig } from '@shared/messages.ts';
import { usePointsStore } from '@/entities/points/model/points-store.ts';
import { useHostedWorkspace } from '@/shared/model/hosted-workspace.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseCheckbox from '@/shared/ui/checkbox/BaseCheckbox.vue';
import BaseFormGrid from '@/shared/ui/form/BaseFormGrid.vue';
import BaseFormRow from '@/shared/ui/form/BaseFormRow.vue';
import IconChat from '@/shared/ui/icon/icons/IconChat.vue';
import IconCoins from '@/shared/ui/icon/icons/IconCoins.vue';
import IconGift from '@/shared/ui/icon/icons/IconGift.vue';
import IconHeart from '@/shared/ui/icon/icons/IconHeart.vue';
import IconLink from '@/shared/ui/icon/icons/IconLink.vue';
import IconUser from '@/shared/ui/icon/icons/IconUser.vue';
import IconUsers from '@/shared/ui/icon/icons/IconUsers.vue';
import BasePanel from '@/shared/ui/panel/BasePanel.vue';
import BaseSpinBox from '@/shared/ui/spin-box/BaseSpinBox.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import { vTooltip } from '@/shared/ui/tooltip/v-tooltip.ts';
import { isConfigDirty, MIN_POINTS_PER_LEVEL, normalizePointsConfig, pointsRules, type PointsRule } from '../model/points-rules.ts';

const { t } = useI18n();
const hosted = useHostedWorkspace();
const rates = hosted?.rates;
const sourceIcons = { coin: IconGift, chat: IconChat, like: IconHeart, share: IconLink, follow: IconUser, join: IconUsers };
const store = usePointsStore();
const { pointsConfig } = storeToRefs(store);
const draft = ref<PointsConfig>({ ...pointsConfig.value });
const saving = ref(false);
const saved = ref(false);

const dirty = computed(() => isConfigDirty(draft.value, pointsConfig.value));
const editable = computed(() => !saving.value);

// The public feed reports gift quantities, not their value in coins.
function sessionKey(rule: PointsRule) {
  return rule.id === 'coin' ? 'gift' : rule.id;
}

function label(rule: PointsRule) {
  return rates && rule.id === 'coin' ? t('feed.filters.gift') : t(`points.rules.sources.${rule.id}.label`);
}

function changeRate(rule: PointsRule, value: number): void {
  if (rates) rates[sessionKey(rule)] = value;
  else draft.value[rule.rate] = value;
}

watch(pointsConfig, (config, previous) => {
  if (!isConfigDirty(draft.value, previous)) draft.value = { ...config };
});

function discard(): void {
  draft.value = { ...pointsConfig.value };
}

async function save(): Promise<void> {
  if (rates || !editable.value || !dirty.value) return;
  saving.value = true;
  try {
    await store.updateConfig(normalizePointsConfig(draft.value));
    draft.value = { ...pointsConfig.value };
    saved.value = true;
    setTimeout(() => (saved.value = false), 2500);
  } catch {
  } finally {
    saving.value = false;
  }
}
useGuideTaskState(() => ({ 'points.reviewed': saved.value }));
</script>

<template>
  <BasePanel
    class="points-rules"
    :title="t('points.rules.title')"
  >
    <template #leading><IconCoins /></template>
    <form
      class="points-rules__form"
      @submit.prevent="save"
    >
      <p v-if="hosted" class="points-rules__hint">{{ hosted.copy.value.sessionHint }}</p>
      <BaseFormGrid v-else>
        <BaseFormRow
          for="points-currency"
          :label="t('points.rules.currency')"
        >
          <BaseTextField
            id="points-currency"
            v-model="draft.currencyName"
            :disabled="!editable"
          />
        </BaseFormRow>
      </BaseFormGrid>

      <table class="points-rules__table" data-guide="points-rule-values">
        <thead>
          <tr>
            <th scope="col">
              {{ t('points.rules.source') }}
            </th>
            <th scope="col">
              {{ t('points.rules.rate', { currency: rates ? t('navigation.points') : draft.currencyName }) }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="rule in pointsRules"
            :key="rule.id"
            :class="{ 'points-rules__row--off': !rates && !draft[rule.enabled] }"
          >
            <td>
              <span v-if="rates" class="points-rules__source">
                <component :is="sourceIcons[rule.id]" aria-hidden="true" />
                {{ label(rule) }}
              </span>
              <BaseCheckbox
                v-else
                v-model="draft[rule.enabled]"
                v-tooltip="t(`points.rules.sources.${rule.id}.hint`)"
                :disabled="!editable"
              >
                {{ label(rule) }}
              </BaseCheckbox>
            </td>
            <td>
              <BaseSpinBox
                :model-value="rates ? rates[sessionKey(rule)] : draft[rule.rate]"
                class="points-rules__rate"
                orientation="horizontal"
                :min="0"
                :step="rates ? 1 : rule.step"
                :max="rates ? 10000 : undefined"
                :precision="rates ? 0 : 2"
                :aria-label="label(rule)"
                :disabled="!editable || (!rates && !draft[rule.enabled])"
                @update:model-value="changeRate(rule, $event)"
              />
            </td>
          </tr>
        </tbody>
      </table>

      <BaseFormGrid v-if="!rates">
        <BaseFormRow
          for="points-sub-bonus"
          :label="t('points.rules.subBonus')"
          :hint="t('points.rules.subBonusHint')"
        >
          <BaseSpinBox
            id="points-sub-bonus"
            v-model="draft.subBonusMultiplier"
            :min="0"
            :max="500"
            :step="5"
            suffix="%"
            :disabled="!editable"
          />
        </BaseFormRow>
        <BaseFormRow
          for="points-per-level"
          :label="t('points.rules.perLevel')"
          :hint="t('points.rules.perLevelHint')"
        >
          <BaseSpinBox
            id="points-per-level"
            v-model="draft.pointsPerLevel"
            :min="MIN_POINTS_PER_LEVEL"
            :step="10"
            :disabled="!editable"
          />
        </BaseFormRow>
      </BaseFormGrid>
    </form>
    <template v-if="!rates" #footer>
      <BaseAlert
        v-if="saved"
        class="points-rules__saved"
        inline
        tone="info"
        :title="t('points.rules.saved')"
      />
      <span class="points-rules__spacer" />
      <div class="flex items-center gap-2" data-guide="points-rule-actions">
        <BaseButton
          :disabled="!dirty || !editable"
          @click="discard"
        >
          {{ t('points.rules.discard') }}
        </BaseButton>
        <BaseButton
          variant="primary"
          :disabled="!dirty || !editable"
          @click="save"
        >
          {{ saving ? t('points.rules.saving') : t('points.rules.save') }}
        </BaseButton>
      </div>
    </template>
  </BasePanel>
</template>
