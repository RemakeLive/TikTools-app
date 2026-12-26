<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import IconGift from '@/shared/ui/icon/icons/IconGift.vue';
import IconHeart from '@/shared/ui/icon/icons/IconHeart.vue';
import IconChat from '@/shared/ui/icon/icons/IconChat.vue';
import IconTrophy from '@/shared/ui/icon/icons/IconTrophy.vue';
import IconPlay from '@/shared/ui/icon/icons/IconPlay.vue';
import type { DemoLocale } from '../scenarios.ts';
import { alertCopy } from './copy.ts';
import { guideCopy } from './guide.ts';
import type { createProjects } from './projects.ts';
import { kinds, type AlertSettings, type StyledAlert } from './settings.ts';

const props = defineProps<{ locale: DemoLocale; settings: AlertSettings; projects: ReturnType<typeof createProjects> }>();
const emit = defineEmits<{ preview: [alert: StyledAlert]; listen: [] }>();
const icons = { gift: IconGift, follow: IconHeart, chat: IconChat, winner: IconTrophy };
const examples = ['overlay', 'animation', 'webgl'] as const;
const copy = {
  en: ['Projects', 'Start with a template', 'Test', 'Listen', 'Copy component', 'Copied', 'Scoreboard', 'Motion', 'Copy local URL'],
  es: ['Proyectos', 'Elige una plantilla', 'Probar', 'Escuchar', 'Copiar componente', 'Copiado', 'Marcador', 'Movimiento', 'Copiar URL local'],
  pt: ['Projetos', 'Escolha um modelo', 'Testar', 'Escutar', 'Copiar componente', 'Copiado', 'Placar', 'Movimento', 'Copiar URL local'],
  fr: ['Projets', 'Choisir un modèle', 'Tester', 'Écouter', 'Copier le composant', 'Copié', 'Score', 'Mouvement', 'Copier l’URL locale'],
  zh: ['项目', '选择模板', '测试', '监听', '复制组件', '已复制', '记分牌', '动效', '复制本地网址'],
  ja: ['プロジェクト', 'テンプレートを選択', 'テスト', '受信', 'コンポーネントをコピー', 'コピー済み', 'スコア', 'モーション', 'ローカルURLをコピー'],
} as const;
const t = computed(() => {
  const [projects, choose, test, listen, component, copied, overlay, animation, url] = copy[props.locale];
  return { projects, choose, test, listen, component, copied, overlay, animation, webgl: 'WebGL', url };
});
const labels = computed(() => alertCopy[props.locale]);
const standalone = window === parent && window.origin !== 'null' && typeof BroadcastChannel !== 'undefined';
const studio = new URL('studio/index.html?embed=1', document.baseURI).href;
const current = computed(() => props.projects.list[props.projects.state.selected]);
const source = computed(() => {
  const item = current.value?.item;
  return item?.document?.components[item.component]?.source ?? '';
});
const fallback = ref('');
const copied = ref('');
const field = useTemplateRef<HTMLTextAreaElement>('field');
let timer: ReturnType<typeof setTimeout> | undefined;
watch(current, (_, previous) => {
  previous?.detach();
  fallback.value = copied.value = '';
}, { flush: 'sync' });
onBeforeUnmount(() => {
  clearTimeout(timer);
  current.value?.detach();
});
function attach(event: Event) {
  const frame = event.target;
  if (frame instanceof HTMLIFrameElement && frame.contentWindow) current.value?.attach(frame.contentWindow, props.locale);
}
function test() {
  const alert = current.value?.test();
  if (alert) emit('preview', alert);
}
function listen() {
  const item = current.value?.item;
  if (!item) return;
  item.listening = !item.listening;
  if (item.listening) emit('listen');
}
async function copyText(value: string, type: string) {
  const active = current.value;
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    if (active !== current.value) return;
    fallback.value = value;
    await nextTick();
    field.value?.select();
    if (!document.execCommand('copy')) return;
  }
  if (active !== current.value) return;
  fallback.value = '';
  copied.value = type;
  clearTimeout(timer);
  timer = setTimeout(() => { copied.value = ''; }, 1800);
}
</script>
<template>
  <section class="stage-workspace">
    <nav :aria-label="t.projects">
      <BaseButton size="sm" :pressed="!current" @click="projects.state.selected = -1">{{ t.projects }}</BaseButton>
      <BaseButton v-for="(entry, index) in projects.list" :key="entry.item.id" size="sm" :pressed="entry === current"
        @click="projects.state.selected = index">
        <i v-if="entry.item.listening" />{{ entry.item.document?.name || entry.item.label }} · {{ entry.item.id }}
      </BaseButton>
    </nav>
    <div v-if="!current" class="stage-picker">
      <small>Stage Alerts</small>
      <h2>{{ t.choose }}</h2>
      <div class="stage-kinds">
        <button v-for="kind in kinds" :key="kind" type="button" :data-kind="kind"
          @click="projects.add(settings, labels[kind], kind)">
          <component :is="icons[kind]" />{{ labels[kind] }}
        </button>
      </div>
      <h3>Stage Engine</h3>
      <div class="stage-examples">
        <BaseButton v-for="example in examples" :key="example"
          @click="projects.add(settings, t[example], undefined, example)">{{ t[example] }}</BaseButton>
      </div>
    </div>
    <template v-else>
      <div class="stage-controls">
        <BaseButton size="sm" variant="primary" :disabled="!current.item.ready" @click="test"><IconPlay />{{ t.test }}</BaseButton>
        <BaseButton size="sm" :pressed="current.item.listening" :disabled="!current.item.ready" @click="listen">
          <i v-if="current.item.listening" />{{ t.listen }}
        </BaseButton>
        <BaseButton size="sm" :disabled="!source" @click="copyText(source, 'source')">{{ copied === 'source' ? t.copied : t.component }}</BaseButton>
        <BaseButton v-if="standalone" size="sm" :disabled="!current.item.ready" @click="copyText(current.url(), 'url')">
          {{ copied === 'url' ? t.copied : t.url }}
        </BaseButton>
        <small v-if="!current.item.ready" role="status">{{ current.item.error || guideCopy[locale].running }}</small>
      </div>
      <textarea v-if="fallback" ref="field" readonly :value="fallback" :aria-label="t.component" @blur="fallback = ''" />
      <iframe :key="current.item.id" title="Stage Engine" sandbox="allow-scripts allow-downloads" :src="studio" @load="attach" />
    </template>
  </section>
</template>
