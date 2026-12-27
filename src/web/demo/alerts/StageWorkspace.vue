<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import IconGift from '@/shared/ui/icon/icons/IconGift.vue';
import IconHeart from '@/shared/ui/icon/icons/IconHeart.vue';
import IconChat from '@/shared/ui/icon/icons/IconChat.vue';
import IconTrophy from '@/shared/ui/icon/icons/IconTrophy.vue';
import IconResize from '@/shared/ui/icon/icons/IconResize.vue';
import IconCheck from '@/shared/ui/icon/icons/IconCheck.vue';
import IconCopy from '@/shared/ui/icon/icons/IconCopy.vue';
import IconLink from '@/shared/ui/icon/icons/IconLink.vue';
import IconPlay from '@/shared/ui/icon/icons/IconPlay.vue';
import type { DemoLocale } from '../scenarios.ts';
import { alertCopy } from './copy.ts';
import { guideCopy } from './guide.ts';
import type { createProjects } from './projects.ts';
import { durations, kinds, messageLimit, parseSettings, type AlertKind, type AlertSettings, type StyledAlert } from './settings.ts';

const props = defineProps<{ locale: DemoLocale; settings: AlertSettings; projects: ReturnType<typeof createProjects> }>();
const emit = defineEmits<{ preview: [alert: StyledAlert]; listen: [] }>();
const icons = { gift: IconGift, follow: IconHeart, chat: IconChat, winner: IconTrophy };
const setupCopy = {
  en: ['Alert message', 'Duration', 'Play', 'Other projects', 'Stage Alerts installed'],
  es: ['Mensaje de la alerta', 'Duración', 'Reproducir', 'Otros proyectos', 'Stage Alerts instalado'],
  pt: ['Mensagem do alerta', 'Duração', 'Reproduzir', 'Outros projetos', 'Stage Alerts instalado'],
  fr: ['Message de l’alerte', 'Durée', 'Lire', 'Autres projets', 'Stage Alerts installé'],
  zh: ['提醒消息', '持续时间', '播放', '其他项目', '已安装 Stage Alerts'],
  ja: ['アラートのメッセージ', '再生時間', '再生', '他のプロジェクト', 'Stage Alerts インストール済み'],
} as const;
const selected = ref<AlertKind>('gift');
const message = ref(props.settings.gift.message);
const seconds = ref(props.settings.gift.seconds);
const tokens = { gift: '{name} · {gift}', follow: '{name}', chat: '{name} · {message}', winner: '{name} · {score}' };
const draft = computed(() => parseSettings({
  ...props.settings,
  [selected.value]: { ...props.settings[selected.value], message: message.value, seconds: seconds.value },
}));
function choose(kind: AlertKind) {
  selected.value = kind;
  message.value = props.settings[kind].message;
  seconds.value = props.settings[kind].seconds;
}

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
  const [message, duration, play, more, installed] = setupCopy[props.locale];
  return { projects, choose, test, listen, component, copied, overlay, animation, message, duration, play, more, installed, webgl: 'WebGL', url };
});
const labels = computed(() => alertCopy[props.locale]);
const standalone = window === parent && window.origin !== 'null' && typeof BroadcastChannel !== 'undefined';
const studio = new URL('studio/index.html?embed=1&examples=0', document.baseURI).href;
const current = computed(() => props.projects.list[props.projects.state.selected]);
const source = computed(() => {
  const item = current.value?.item;
  return item?.document?.components[item.component]?.source ?? '';
});
const expanded = ref(false);
const expandLabel = computed(() => ({
  en: 'Expand editor', es: 'Ampliar editor', pt: 'Ampliar editor', fr: 'Agrandir l’éditeur', ja: 'エディターを拡大', zh: '展开编辑器',
})[props.locale]);
const fallback = ref('');
const copied = ref('');
const field = useTemplateRef<HTMLTextAreaElement>('field');
let timer: ReturnType<typeof setTimeout> | undefined;
watch(current, (_, previous) => {
  pending = undefined;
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
// A Play request belongs only to this newly created project. Switching tabs
// while its compiler loads must never replay it against another document.
let pending: typeof current.value;
function play() {
  if (!draft.value) return;
  props.projects.add(draft.value, labels.value[selected.value], selected.value);
  pending = current.value;
}
watch(() => current.value?.item.ready, ready => {
  if (ready && pending && pending === current.value) {
    pending = undefined;
    test();
  }
});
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
  <section class="stage-workspace" :class="{ 'stage-expanded': expanded }" @keydown.esc="expanded = false">
    <nav :aria-label="t.projects">
      <button type="button" class="stage-tab" :aria-pressed="!current" @click="projects.state.selected = -1">{{ t.projects }}</button>
      <button v-for="(entry, index) in projects.list" :key="entry.item.id" type="button" class="stage-tab"
        :aria-pressed="entry === current" @click="projects.state.selected = index">
        <i v-if="entry.item.listening" />{{ entry.item.document?.name || entry.item.label }} · {{ entry.item.id }}
      </button>
      <BaseButton class="stage-expand" variant="ghost" :pressed="expanded" :aria-label="expandLabel" :title="expandLabel" @click="expanded = !expanded">
        <template #icon><IconResize /></template>
      </BaseButton>
    </nav>
    <div v-if="!current" class="stage-picker">
      <small class="stage-installed"><i />{{ t.installed }}</small>
      <h2>{{ t.choose }}</h2>
      <div class="stage-kinds">
        <button v-for="kind in kinds" :key="kind" type="button" :data-kind="kind"
          :aria-pressed="selected === kind" @click="choose(kind)">
          <component :is="icons[kind]" />{{ labels[kind] }}
        </button>
      </div>
      <div class="stage-message">
        <label>{{ t.message }} <small>{{ tokens[selected] }}</small>
          <BaseTextField v-model="message" :aria-label="t.message" :maxlength="messageLimit" @keydown.enter.prevent="play" />
        </label>
      </div>
      <div class="stage-settings">
        <div role="group" :aria-label="t.duration">
          <span>{{ t.duration }}</span>
          <BaseButton v-for="duration in durations" :key="duration" size="sm" :pressed="seconds === duration"
            @click="seconds = duration">{{ duration }} s</BaseButton>
        </div>
        <BaseButton variant="primary" :disabled="!draft" class="stage-play" @click="play">
          <template #icon><IconPlay /></template>{{ t.play }}
        </BaseButton>
      </div>
      <details>
        <summary>{{ t.more }}</summary>
        <div class="stage-examples">
          <BaseButton @click="projects.add(settings, t.overlay, undefined, 'overlay')">{{ t.overlay }}</BaseButton>
          <BaseButton @click="projects.add(settings, t.animation, undefined, 'animation')">{{ t.animation }}</BaseButton>
          <BaseButton @click="projects.add(settings, t.webgl, undefined, 'webgl')">{{ t.webgl }}</BaseButton>
        </div>
      </details>
    </div>
    <template v-else>
      <div class="stage-controls">
        <BaseButton class="stage-test" size="sm" variant="primary" :disabled="!current.item.ready" @click="test"><template #icon><IconPlay /></template>{{ t.test }}</BaseButton>
        <BaseButton size="sm" :pressed="current.item.listening" :disabled="!current.item.ready" @click="listen">
          <i v-if="current.item.listening" />{{ t.listen }}
        </BaseButton>
        <BaseButton class="stage-copy" :disabled="!source" :aria-label="copied === 'source' ? t.copied : t.component"
          :title="t.component" @click="copyText(source, 'source')">
          <template #icon><IconCheck v-if="copied === 'source'" /><IconCopy v-else /></template><span class="stage-copy-label">{{ copied === 'source' ? t.copied : t.component }}</span>
        </BaseButton>
        <BaseButton v-if="standalone" class="stage-url" :aria-label="copied === 'url' ? t.copied : t.url" :title="t.url" :disabled="!current.item.ready" @click="copyText(current.url(), 'url')">
          <template #icon><IconCheck v-if="copied === 'url'" /><IconLink v-else /></template><span class="stage-copy-label">{{ copied === 'url' ? t.copied : t.url }}</span>
        </BaseButton>
        <small v-if="!current.item.ready" role="status">{{ current.item.error || guideCopy[locale].running }}</small>
      </div>
      <textarea v-if="fallback" ref="field" readonly :value="fallback" :aria-label="t.component" @blur="fallback = ''" />
      <iframe :key="current.item.id" title="Stage Engine" sandbox="allow-scripts allow-downloads" :src="studio" @load="attach" />
    </template>
  </section>
</template>
