import { markRaw, type Component } from 'vue';
import IconChat from '@/shared/ui/icon/icons/IconChat.vue';
import IconCode from '@/shared/ui/icon/icons/IconCode.vue';
import IconLayers from '@/shared/ui/icon/icons/IconLayers.vue';
import IconPlus from '@/shared/ui/icon/icons/IconPlus.vue';
import IconShield from '@/shared/ui/icon/icons/IconShield.vue';
import IconStop from '@/shared/ui/icon/icons/IconStop.vue';
import IconUser from '@/shared/ui/icon/icons/IconUser.vue';
import IconZap from '@/shared/ui/icon/icons/IconZap.vue';
import { pluginIcon } from '@/shared/ui/icon/plugin-icon-registry.ts';

// Use the same glyph in the chooser and in saved actions. Prefer declared
// icons, then action-specific hints, then the shared plugin registry.
const families: ReadonlyArray<readonly [string, Component]> = [
  ['hazard', IconStop],
  ['entity', IconUser],
  ['item', IconPlus],
  ['log', IconChat],
  ['moderation', IconShield],
  ['decision', IconShield],
  ['overlay', IconLayers],
  ['quickjs', IconCode],
  ['emit', IconZap],
];

export function actionTypeIcon(typeId: string, icon?: string, tag?: string): Component {
  const key = typeId.toLowerCase();
  const family = families.find(([name]) => key.includes(name) || tag === name);
  return markRaw(icon ? pluginIcon(icon) : family?.[1] ?? pluginIcon(tag || typeId));
}
