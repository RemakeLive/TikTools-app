<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { Popover } from '@remakelive/ui';
import IconGear from '@/shared/ui/icon/icons/IconGear.vue';
import SettingsRow from '@/shared/ui/settings-row/SettingsRow.vue';
import BaseSwitch from '@/shared/ui/switch/BaseSwitch.vue';
import BaseSlider from '@/shared/ui/slider/BaseSlider.vue';
import type { FeedDisplay } from '@/shared/lib/view-state.ts';

const display = defineModel<FeedDisplay>({ required: true });
const { t } = useI18n();
const fields = ['inline', 'compact', 'dividers', 'icons', 'timestamps'] as const;
</script>

<template>
  <Popover :label="t('settingsLayout.workspace.feed')" icon-only data-guide="feed-display">
    <template #trigger><IconGear /></template>
    <section class="feed-display" :aria-label="t('settingsLayout.workspace.feed')">
      <strong>{{ t('settingsLayout.workspace.feed') }}</strong>
      <SettingsRow
        v-for="field in fields" :key="field" :for="'display-' + field"
        :label="t('settingsLayout.workspace.' + field)" toggle
      >
        <BaseSwitch :id="'display-' + field" v-model="display[field]" />
      </SettingsRow>
      <div class="feed-display__desktop">
        <strong>{{ t('settingsLayout.workspace.side') }}</strong>
        <SettingsRow for="display-left" :label="t('settingsLayout.workspace.left')" toggle>
          <BaseSwitch id="display-left" v-model="display.left" />
        </SettingsRow>
        <SettingsRow for="display-width" :label="t('settingsLayout.workspace.width')">
          <BaseSlider id="display-width" v-model="display.width" :min="260" :max="500" :step="10" />
          <output for="display-width">{{ display.width }} px</output>
        </SettingsRow>
      </div>
    </section>
  </Popover>
</template>
