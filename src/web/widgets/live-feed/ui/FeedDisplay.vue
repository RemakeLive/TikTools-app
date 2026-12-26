<script setup lang="ts">
import { nextTick, onBeforeUnmount, onDeactivated, ref, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import IconGear from '@/shared/ui/icon/icons/IconGear.vue';
import IconClose from '@/shared/ui/icon/icons/IconClose.vue';
import SettingsRow from '@/shared/ui/settings-row/SettingsRow.vue';
import BaseSwitch from '@/shared/ui/switch/BaseSwitch.vue';
import BaseSlider from '@/shared/ui/slider/BaseSlider.vue';
import type { FeedDisplay } from '@/shared/lib/view-state.ts';

const display = defineModel<FeedDisplay>({ required: true });
const { t } = useI18n();
const fields = ['inline', 'compact', 'dividers', 'icons', 'timestamps'] as const;
const panel = useTemplateRef('panel');
const open = ref(false);
const position = ref({ top: '0px', right: '0px' });
let anchor: HTMLElement | null = null;

function place() {
  if (!anchor) return;
  const rect = anchor.getBoundingClientRect();
  position.value = {
    top: Math.max(8, Math.min(rect.bottom + 6, innerHeight - (panel.value?.offsetHeight ?? 0) - 8)) + 'px',
    right: Math.max(8, Math.min(innerWidth - rect.right, innerWidth - 340)) + 'px',
  };
}
function dismiss(restore = true) {
  open.value = false;
  window.removeEventListener('resize', place);
  document.removeEventListener('pointerdown', outside, true);
  document.removeEventListener('keydown', escape, true);
  document.removeEventListener('focusin', outside);
  if (restore) anchor?.focus({ preventScroll: true });
  anchor = null;
}
function outside(event: Event) {
  if (event.target instanceof Node && !anchor?.contains(event.target) && !panel.value?.contains(event.target)) {
    dismiss(event.type === 'pointerdown');
  }
}
function escape(event: KeyboardEvent) {
  if (event.key !== 'Escape') return;
  event.preventDefault();
  event.stopPropagation();
  dismiss();
}
async function toggle(event: MouseEvent) {
  if (open.value) return dismiss();
  if (!(event.currentTarget instanceof HTMLElement)) return;
  anchor = event.currentTarget;
  open.value = true;
  await nextTick();
  if (!open.value) return;
  place();
  panel.value?.querySelector('input')?.focus({ preventScroll: true });
  window.addEventListener('resize', place);
  document.addEventListener('pointerdown', outside, true);
  document.addEventListener('keydown', escape, true);
  document.addEventListener('focusin', outside);
}
onDeactivated(() => dismiss(false));
onBeforeUnmount(() => dismiss(false));
</script>

<template>
  <BaseIconButton
    size="sm" :label="t('settingsLayout.workspace.feed')" aria-haspopup="dialog"
    :aria-expanded="open" data-guide="feed-display" @click="toggle"
  ><IconGear /></BaseIconButton>
  <Teleport to="body">
    <section
      v-if="open" ref="panel" class="feed-display" :style="position"
      role="dialog" :aria-label="t('settingsLayout.workspace.feed')"
    >
      <header>
        <strong>{{ t('settingsLayout.workspace.feed') }}</strong>
        <BaseIconButton size="sm" :label="t('common.close')" @click="dismiss()"><IconClose /></BaseIconButton>
      </header>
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
  </Teleport>
</template>
