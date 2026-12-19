<script setup lang="ts">
import BaseEmptyState from '@/shared/ui/empty-state/BaseEmptyState.vue';
import BaseAlert from '@/shared/ui/alert/BaseAlert.vue';
import { storeToRefs } from 'pinia';
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useGlobalsStore } from '@/entities/runtime-global/model/globals-store.ts';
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
const kindOptions = computed(() => variableKinds.map(value => ({ value, label: t(`globals.types.${value}`) })));
const booleanOptions = computed(() => [
  { value: 'true', label: t('globals.true') },
  { value: 'false', label: t('globals.false') },
]);
const store = useGlobalsStore();
const { globals, variables, revision, typedSupported, loading, error } = storeToRefs(store);
const draft = useGlobalsDraft(globals, computed(() => ({ variables: variables.value, revision: revision.value })));
const { rows, dirty, baseRevision, errors, blocked } = draft;
const saving = ref(false);
const incompatibleDraft = computed(() => !typedSupported.value && baseRevision.value !== null);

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
  if (!loading.value) void store.loadTyped();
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
    <header class="globals-editor__bar">
      <span
        v-tooltip="t('globals.hint', { token: '{{ globals.key }}' })"
        class="globals-editor__info"
        role="img"
        :aria-label="t('globals.hint', { token: '{{ globals.key }}' })"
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
        :disabled="loading || saving"
        @click="draft.add()"
      >
        <IconPlus />
      </BaseIconButton>
      <BaseIconButton
        :label="t('globals.discard')"
        variant="default"
        :disabled="(!dirty && !incompatibleDraft) || saving"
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
      v-if="error || incompatibleDraft"
      class="globals-editor__failure"
      inline
      :title="error ?? t('globals.typedUnavailable')"
    />
    <div
      class="globals-editor__table"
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
        :title="t('globals.empty')"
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
            placeholder="commandPort"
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
          :title="t(`globals.errors.${errors.get(row.id)}`)"
        />
      </div>
    </div>
  </div>
</template>
