<script setup lang="ts">
import { onBeforeUnmount, onMounted, provide } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import { DesignDevtools, designAdapterKey } from '@remakelive/ui/devtools';
import './devtools.generated.css';
import { followModalHost } from './modal-host.ts';
import {
  IconArrowUpRight, IconChevronRight, IconClose, IconColumns, IconGrip, IconInspect,
  IconRedo, IconRefresh, IconRows, IconSliders, IconTree, IconUndo, IconSearch,
  IconLayers, IconCode, IconCopy, IconDistributeX, IconGrid, IconImage, IconPencil, IconResize,
} from '@remakelive/ui/icons';
import { designFields } from '@/shared/composables/design-props.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import BaseCompactSelect from '@/shared/ui/combo-box/BaseCompactSelect.vue';
import BaseColorField from '@/shared/ui/color-field/BaseColorField.vue';
import BaseSpinBox from '@/shared/ui/spin-box/BaseSpinBox.vue';
import BaseSwitch from '@/shared/ui/switch/BaseSwitch.vue';
import BaseTabs from '@/shared/ui/tabs/BaseTabs.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';

const Inspector = DesignDevtools;
let stopFollowing: (() => void) | undefined;
onMounted(() => { stopFollowing = followModalHost(); });
onBeforeUnmount(() => stopFollowing?.());
const { t } = useI18n();
const route = useRoute();
provide(designAdapterKey, {
  t: key => t(key),
  route,
  fields: designFields,
  components: {
    BaseButton, BaseIconButton, BaseCompactSelect, BaseColorField, BaseSpinBox, BaseSwitch, BaseTabs, BaseTextField,
    IconArrowUpRight, IconChevronRight, IconClose, IconColumns, IconGrip, IconInspect, IconRedo, IconRefresh,
    IconRows, IconSliders, IconTree, IconUndo, IconSearch, IconLayers, IconCode, IconCopy, IconDistributeX,
    IconGrid, IconImage, IconPencil, IconResize,
  },
});
</script>

<template>
  <Inspector />
</template>
