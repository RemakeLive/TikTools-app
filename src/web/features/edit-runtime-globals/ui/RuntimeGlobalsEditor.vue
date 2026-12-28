<script setup lang="ts">
import BaseEmptyState from '@/shared/ui/empty-state/BaseEmptyState.vue';
import BaseAlert from '@/shared/ui/alert/BaseAlert.vue';
import { storeToRefs } from 'pinia';
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useGlobalsStore } from '@/entities/runtime-global/model/globals-store.ts';
import { useHostedWorkspace } from '@/shared/model/hosted-workspace.ts';
import { HOSTED_VARIABLE_LIMIT } from '@/web-app/variable-limits.ts';
import BaseComboBox from '@/shared/ui/combo-box/BaseComboBox.vue';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import IconCheck from '@/shared/ui/icon/icons/IconCheck.vue';
import IconInfo from '@/shared/ui/icon/icons/IconInfo.vue';
import IconPlus from '@/shared/ui/icon/icons/IconPlus.vue';
import IconTrash from '@/shared/ui/icon/icons/IconTrash.vue';
import IconUndo from '@/shared/ui/icon/icons/IconUndo.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import { vTooltip } from '@/shared/ui/tooltip/v-tooltip.ts';
import { globalsFromRows, variablesFromRows, useGlobalsDraft } from '../model/globals-draft.ts';
import { variableKinds } from '@/entities/runtime-global/lib/runtime-variable.ts';

const { t } = useI18n();
const hosted = useHostedWorkspace();
const hint = computed(() => t(hosted ? 'globals.hostedHint' : 'globals.hint', { token: '{{ globals.key }}', limit: HOSTED_VARIABLE_LIMIT }));
const kindOptions = computed(() => variableKinds
  .filter(value => !hosted || value !== 'secret')
  .map(value => ({ value, label: t(`globals.types.${value}`) })));
const booleanOptions = computed(() => [
  { value: 'true', label: t('globals.true') },
  { value: 'false', label: t('globals.false') },
]);
const store = useGlobalsStore();
const { globals, variables, revision, typedSupported, loading, error } = storeToRefs(store);
const draft = useGlobalsDraft(globals, computed(() => ({ variables: variables.value, revision: revision.value })), !!hosted);
const { rows, dirty, baseRevision, errors, blocked } = draft;
const saving = ref(false);
const hostedUnavailable = computed(() => !!hosted && !typedSupported.value);
const incompatibleDraft = computed(() => hostedUnavailable.value || (!typedSupported.value && baseRevision.value !== null)
  || (!!hosted && rows.value.some(row => row.kind === 'secret')));

function rowError(id: number): string {
  const reason = errors.value.get(id);
  if (hosted && reason === 'invalidList') return t('globals.errors.hostedList');
  if (hosted && reason === 'valueTooLong') return t('globals.errors.hostedText');
  return t(`globals.errors.${reason}`);
}

async function save(): Promise<void> {
  if (blocked.value || saving.value || incompatibleDraft.value) return;
  saving.value = true;
  try {
    if (typedSupported.value) {
      if (!baseRevision.value) return;
      await store.saveTyped(baseRevision.value, variablesFromRows(rows.value));
    } else {
      await store.save(globalsFromRows(rows.value));
    }
    draft.markSaved();
  } catch {
  } finally {
    saving.value = false;
  }
}

function refreshIfIdle(): void {
  if (!loading.value && (!hosted || typedSupported.value)) void store.loadTyped();
}

// The app starts capability discovery in its parent mount hook.
onMounted(() => { void nextTick(refreshIfIdle); });
watch(typedSupported, refreshIfIdle);
</script>

<template>
  <div
    class="globals-editor"
    :class="{ 'globals-editor--typed': typedSupported }"
  >
    <!-- The tab already names the area: the bar holds the explanation (as a tooltip) and the icon actions. -->
    <header class="globals-editor__bar" data-guide="variables-toolbar">
      <span
        v-tooltip="hint"
        class="globals-editor__info"
        role="img"
        :aria-label="hint"
      >
        <IconInfo :size="16" />
      </span>
      <span class="globals-editor__spacer" />
      <slot
        name="sync"
        :dirty="dirty || saving || loading || incompatibleDraft"
      />
      <BaseIconButton
        :label="t('globals.add')"
        variant="default"
        :disabled="loading || saving || hostedUnavailable || (!!hosted && rows.length >= HOSTED_VARIABLE_LIMIT)"
        @click="draft.add()"
      >
        <IconPlus />
      </BaseIconButton>
      <BaseIconButton
        :label="t('globals.discard')"
        variant="default"
        :disabled="(!dirty && !incompatibleDraft) || saving || hostedUnavailable"
        @click="draft.discard(); store.loadTyped()"
      >
        <IconUndo />
      </BaseIconButton>
      <BaseIconButton
        :label="saving ? t('globals.saving') : t('globals.save')"
        variant="primary"
        :disabled="blocked || saving || loading || !dirty || incompatibleDraft || (typedSupported && !baseRevision)"
        @click="save"
      >
        <IconCheck />
      </BaseIconButton>
    </header>
    <BaseAlert
      v-if="error || (incompatibleDraft && !loading)"
      class="globals-editor__failure"
      inline
      :title="error ?? t('globals.typedUnavailable')"
    />
    <div
      class="globals-editor__table"
      data-guide="variables-table"
      role="table"
      :aria-label="t('globals.title')"
    >
      <div
        class="globals-editor__row globals-editor__row--header"
        role="row"
      >
        <span role="columnheader">{{ t('globals.key') }}</span>
        <span
          v-if="typedSupported"
          role="columnheader"
        >{{ t('globals.type') }}</span>
        <span role="columnheader">{{ t('globals.value') }}</span>
        <span role="columnheader" />
      </div>
      <BaseEmptyState
        v-if="!rows.length"
        class="globals-editor__empty"
        inline
        role="none"
        :title="t(hosted ? 'globals.hostedEmpty' : 'globals.empty')"
      />
      <div
        v-for="row in rows"
        :key="row.id"
        class="globals-editor__row"
        role="row"
      >
        <span role="cell">
          <BaseTextField
            class="globals-editor__field"
            :model-value="row.key"
            :aria-label="t('globals.key')"
            :placeholder="hosted ? 'greeting' : 'commandPort'"
            :invalid="errors.has(row.id)"
            :disabled="loading || saving"
            spellcheck="false"
            @update:model-value="(key) => draft.update(row.id, { key })"
          />
        </span>
        <span
          v-if="typedSupported"
          role="cell"
        >
          <BaseComboBox
            class="globals-editor__select"
            :model-value="row.kind ?? 'text'"
            :options="kindOptions"
            :aria-label="t('globals.type')"
            :disabled="loading || saving"
            @update:model-value="kind => draft.update(row.id, { kind })"
          />
        </span>
        <span role="cell">
          <BaseComboBox
            v-if="row.kind === 'boolean'"
            class="globals-editor__select"
            :model-value="row.value"
            :options="booleanOptions"
            :placeholder="t('globals.value')"
            :aria-label="t('globals.value')"
            :disabled="loading || saving"
            @update:model-value="value => draft.update(row.id, { value })"
          />
          <BaseTextField
            v-else
            class="globals-editor__field"
            :type="row.kind === 'secret' ? 'password' : 'text'"
            :model-value="row.value"
            :aria-label="t('globals.value')"
            :placeholder="row.kind === 'list' ? '[&quot;a&quot;, &quot;b&quot;]' : '8080'"
            :disabled="loading || saving"
            :invalid="errors.has(row.id)"
            autocomplete="off"
            spellcheck="false"
            @update:model-value="(value) => draft.update(row.id, { value })"
          />
        </span>
        <span role="cell">
          <BaseIconButton
            variant="danger"
            :label="t('globals.remove')"
            :disabled="loading || saving"
            @click="draft.remove(row.id)"
          >
            <IconTrash />
          </BaseIconButton>
        </span>
        <BaseAlert
          v-if="errors.has(row.id)"
          class="globals-editor__error"
          inline
          :title="rowError(row.id)"
        />
      </div>
    </div>
  </div>
</template>
