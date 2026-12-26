const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/buttons-Y6CieRVX.js","assets/BaseTabs-Be4xmOR7-Bzj8XMva.js","assets/text-w0O4X4t1.js","assets/BaseButton-BkTLJt3d.js","assets/dist-CypY1slb.js","assets/buttons-B-K7eUtx.css","assets/change-review-BZnojeZh.js","assets/vue-i18n-Bhfjzw-A.js","assets/BaseAlert-6Xt0X9Sa.js","assets/BaseComboBox-CcXnv-xh.js","assets/BaseIconButton-DDO8OD05.js","assets/advanced--zEg01PG.js","assets/ChangeReviewWorkspace-B1vx2B-c.js","assets/IconFilter-uxSGJxdv.js","assets/IconWarning-Eqt5l3qk.js","assets/icons-BE2BFt7D.js","assets/v-tooltip-C837-Dzh.js","assets/IconRefresh-DarYIDNh.js","assets/BaseSegmented-Dshsx1uW.js","assets/media-query-Dt_epTmF.js","assets/change-review-CxUYBXps.css","assets/cloud-patterns-vRQZbDX6.js","assets/SyncPanel-BpSoi5Ww.js","assets/control-client-DcuCl6st.js","assets/BaseDialog-BTg6vdFP.js","assets/IconCloud-0RF0JopU.js","assets/IconDownload-D5aNQS8L.js","assets/IconGitMerge-mpzmfZH0.js","assets/BaseEmptyState-DoqP0wpm.js","assets/BaseMenu-DI6VQOBb.js","assets/IconMoreVertical-tV2EhwPl.js","assets/IconUpload-ClNWQQ9b.js","assets/BaseSwitch-0Mn6OMpj.js","assets/json-diff-C837-Dzh.js","assets/BaseJsonDiff-B0bJxdCB.js","assets/json-tokens-C837-Dzh.js","assets/BaseCheckbox-BDJARSal.js","assets/collections-9eExi11a.js","assets/BaseTable-DIcmKFZy.js","assets/collections-CXXhq1nr.css","assets/feedback-krBWEsIg.js","assets/BaseStatus-DyY4kjaF.js","assets/feedback-BRu8Uech.css","assets/fields-DGmB9d5k.js","assets/BaseTextField-BmIRCzET.js","assets/BaseSpinBox-Dpgbly5x.js","assets/fields-dGDSbIxG.css","assets/filters-m0MgMWDw.js","assets/filters-BxL8N7L7.css","assets/floating-2WBtLTiW.js","assets/BaseFloatingPanel-B3TqHk_u.js","assets/floating-CunZsypu.css","assets/forms-BJLb4YEL.js","assets/BaseFormRow-C5ZhzGNe.js","assets/BaseSchemaForm-XqhSOQYT.js","assets/forms-BaHSkVHy.css","assets/import-review-G3lkiVT8.js","assets/BaseImportDialog-DF25p0rB.js","assets/import-review-HvkD1KA1.css","assets/json-BHXOY70F.js","assets/BaseJsonView-C-nihJDR.js","assets/json-BZ7ndGU9.css","assets/layouts-DYLe-bcm.js","assets/layouts-CJVStRvk.css","assets/menus-ByZOdFIj.js","assets/menus-D3bYqszF.css","assets/overlay-patterns-c01o6OVi.js","assets/BasePanel-CVjOjDig.js","assets/panels-BpY5eQ6G.js","assets/panels-CNxlV6iq.css","assets/selects-C9zQwj-w.js","assets/BaseSearchSelect-BZ2-BA4K.js","assets/selects-buzvMLlZ.css","assets/switches-B8oA-vyz.js","assets/switches-BdIWEMZh.css","assets/tabs-D_EfU3XL.js","assets/BaseTabs-DNrMA9Si.js","assets/tabs-BZ2bCgWW.css"])))=>i.map(i=>d[i]);
import{Ot as e,Pt as t,Qt as n,Vt as r,at as i,dt as a,it as o,ln as s,lt as c,on as l,rt as u,st as d,un as f,ut as p}from"./BaseTabs-Be4xmOR7-Bzj8XMva.js";import{n as m,t as h}from"./useApi-d90e6499-CVebfoKP.js";import{n as g}from"./vue-i18n-Bhfjzw-A.js";import{t as _}from"./BaseComboBox-CcXnv-xh.js";import{t as v}from"./BaseButton-BkTLJt3d.js";import{t as y}from"./BaseDisclosure-D8wqFPYp.js";import{n as b,t as x}from"./text-w0O4X4t1.js";import{i as S,r as C}from"./scenarios-C4VJMdaY.js";import{t as w}from"./preload-helper-UB3p12Ww.js";var T=`<script setup lang="ts">
defineOptions({ name: "ButtonsExample" });
import { ref, computed } from 'vue';
import { exampleText } from './text.ts';
const props = withDefaults(defineProps<{ state?: string; locale?: string }>(), { state: 'normal', locale: 'en' });
const t = computed(() => exampleText(props.locale));
const disabled = computed(() => props.state === 'disabled' || props.state === 'loading');
import BaseButton from '@/shared/ui/button/BaseButton.vue';
const count = ref(0);
<\/script>
<template>
  <div class="component-example" :data-state="props.state"><BaseButton :disabled="disabled" @click="count++">{{ props.state === 'loading' ? t.loading : props.state === 'long' ? t.long : t.action }} · {{ count }}</BaseButton></div>
</template>
<style scoped>
.component-example { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; min-width: 0; padding: 12px; }
.component-example > :deep(*) { max-width: 100%; }
</style>
`,E=`<script setup lang="ts">
defineOptions({ name: 'ChangeReviewExample' });
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseAlert from '@/shared/ui/alert/BaseAlert.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseComboBox from '@/shared/ui/combo-box/BaseComboBox.vue';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import IconCheck from '@/shared/ui/icon/icons/IconCheck.vue';
import IconRefresh from '@/shared/ui/icon/icons/IconRefresh.vue';
import IconUndo from '@/shared/ui/icon/icons/IconUndo.vue';
import BaseSegmented from '@/shared/ui/segmented/BaseSegmented.vue';
import ChangeReviewWorkspace from '@/features/review-shared/ui/ChangeReviewWorkspace.vue';
import type { ChangeReviewItem } from '@/features/review-shared/model/change-review.ts';
import { useMediaQuery } from '@/shared/composables/media-query.ts';

/**
 * Preview of the production ChangeReviewWorkspace with static data: the same
 * surface the library review, the automation save conflict and — in a later
 * phase — the sync panel share. Nothing here is saved or sent.
 */
type ScenarioId = 'profile' | 'save' | 'sync';

const catalogs = {
  en: {
    scenario: 'Scenario',
    scenarios: { profile: 'Profile switch', save: 'Save automation', sync: 'Sync' },
    titles: { profile: 'Switch profile · 123', save: 'Save · Invocar Pato', sync: 'Sync · Actions' },
    cancel: 'Cancel', readCurrent: 'Read current version', useCurrent: 'Use current as base', apply: 'Apply reviewed changes', save: 'Save', sync: 'Sync',
    loading: 'Loading review preview…', error: 'The review preview could not be loaded.',
    draftChanges: 'Draft changes', hostChanges: 'Host changes',
  },
  es: {
    scenario: 'Escenario',
    scenarios: { profile: 'Cambio de perfil', save: 'Guardar automatización', sync: 'Sincronización' },
    titles: { profile: 'Cambiar perfil · 123', save: 'Guardar · Invocar Pato', sync: 'Sincronizar · Acciones' },
    cancel: 'Cancelar', readCurrent: 'Leer versión actual', useCurrent: 'Usar actual como base', apply: 'Aplicar cambios revisados', save: 'Guardar', sync: 'Sincronizar',
    loading: 'Cargando vista previa…', error: 'No se pudo cargar la vista previa.',
    draftChanges: 'Cambios de tu borrador', hostChanges: 'Cambios del anfitrión',
  },
  pt: {
    scenario: 'Cenário',
    scenarios: { profile: 'Troca de perfil', save: 'Salvar automação', sync: 'Sincronização' },
    titles: { profile: 'Trocar perfil · 123', save: 'Salvar · Invocar Pato', sync: 'Sincronizar · Ações' },
    cancel: 'Cancelar', readCurrent: 'Ler versão atual', useCurrent: 'Usar atual como base', apply: 'Aplicar alterações revisadas', save: 'Salvar', sync: 'Sincronizar',
    loading: 'Carregando prévia…', error: 'Não foi possível carregar a prévia.',
    draftChanges: 'Alterações do rascunho', hostChanges: 'Alterações do host',
  },
  fr: {
    scenario: 'Scénario',
    scenarios: { profile: 'Changement de profil', save: 'Enregistrer l’automatisation', sync: 'Synchronisation' },
    titles: { profile: 'Changer de profil · 123', save: 'Enregistrer · Invocar Pato', sync: 'Synchroniser · Actions' },
    cancel: 'Annuler', readCurrent: 'Lire la version actuelle', useCurrent: 'Utiliser la version actuelle comme base', apply: 'Appliquer les changements examinés', save: 'Enregistrer', sync: 'Synchroniser',
    loading: 'Chargement de l’aperçu…', error: 'Impossible de charger l’aperçu.',
    draftChanges: 'Changements du brouillon', hostChanges: 'Changements de l’hôte',
  },
  zh: {
    scenario: '场景',
    scenarios: { profile: '切换配置文件', save: '保存自动化', sync: '同步' },
    titles: { profile: '切换配置文件 · 123', save: '保存 · Invocar Pato', sync: '同步 · 操作' },
    cancel: '取消', readCurrent: '读取当前版本', useCurrent: '以当前版本为基础', apply: '应用已审阅的更改', save: '保存', sync: '同步',
    loading: '正在加载预览…', error: '无法加载预览。',
    draftChanges: '草稿更改', hostChanges: '主机更改',
  },
  ja: {
    scenario: 'シナリオ',
    scenarios: { profile: 'プロファイル切替', save: '自動化を保存', sync: '同期' },
    titles: { profile: 'プロファイルを切替 · 123', save: '保存 · Invocar Pato', sync: '同期 · アクション' },
    cancel: 'キャンセル', readCurrent: '現在のバージョンを読む', useCurrent: '現在のバージョンを基準にする', apply: '確認済みの変更を適用', save: '保存', sync: '同期',
    loading: 'プレビューを読み込み中…', error: 'プレビューを読み込めませんでした。',
    draftChanges: '下書きの変更', hostChanges: 'ホスト側の変更',
  },
} as const;

const props = withDefaults(defineProps<{ state?: string }>(), { state: 'normal' });
const { locale } = useI18n();
const copy = computed(() => catalogs[locale.value as keyof typeof catalogs] ?? catalogs.en);
const viewportMobile = useMediaQuery('(width < 700px)');
const mobile = computed(() => props.state === 'mobile' || viewportMobile.value);

const spawnBefore = {
  config: { enemyId: 'Enemy - Duck', positionMode: 'random_player', quantity: 1 },
  enabled: false,
  id: 'act-1795190561207-960eec12',
  name: 'Invocar Pato',
  schemaVersion: 2,
  typeId: 'repo.game.spawn-enemy',
};
const spawnAfter = { ...spawnBefore, enabled: true };
const playBefore = {
  config: { cooldownSeconds: 5, volume: 70 },
  enabled: false,
  id: 'act-play-01',
  name: '/play',
  schemaVersion: 2,
  typeId: 'audio.play',
};
const playAfter = { ...playBefore, enabled: true, config: { cooldownSeconds: 3, volume: 90 } };
const sonicBefore = {
  config: { message: 'Gracias {user}', voice: 'SonicBoom' },
  enabled: true,
  id: 'act-sonic-01',
  name: 'Speak with SonicBoom',
  schemaVersion: 2,
  typeId: 'tts.speak',
};
const sonicAfter = { ...sonicBefore, config: { message: 'Gracias {user} por el regalo', voice: 'SonicBoom' } };
const minecraftGifts = {
  id: 'evt-minecraft-gifts',
  name: 'Minecraft gifts',
  enabled: true,
  schemaVersion: 2,
  trigger: 'live.gift',
  actionIds: ['act-spawn-zombie', 'act-spawn-wall'],
};
const repoGifts = {
  id: 'evt-repo-gifts',
  name: 'R.E.P.O. regalos → mobs',
  enabled: true,
  schemaVersion: 2,
  trigger: 'live.gift',
  actionIds: ['act-1795190561207-960eec12'],
};
const giftWall = {
  id: 'evt-gift-wall',
  name: 'Minecraft gift wall',
  enabled: true,
  schemaVersion: 2,
  trigger: 'live.gift',
  actionIds: ['act-wall-01'],
};

const scenario = ref<ScenarioId>('profile');
const scenarioOptions = computed(() => [
  { value: 'profile' as const, label: copy.value.scenarios.profile },
  { value: 'save' as const, label: copy.value.scenarios.save },
  { value: 'sync' as const, label: copy.value.scenarios.sync },
]);

const profileItems = computed<ChangeReviewItem[]>(() => [
  { id: 'spawn-ducks', title: 'Invocar Pato', subtitle: 'repo.game.spawn-enemy · Enemy - Duck · #960eec12', count: 8, before: spawnBefore, after: spawnAfter },
  { id: 'play', title: '/play', subtitle: 'audio.play · comando de chat', before: playBefore, after: playAfter },
  { id: 'bang-play', title: '!play', subtitle: 'audio.play · alias de comando', before: { ...playBefore, id: 'act-bang-01', name: '!play' }, after: { ...playBefore, id: 'act-bang-01', name: '!play', enabled: true } },
  { id: 'sonic', title: 'Speak with SonicBoom', subtitle: 'tts.speak · voz del canal', before: sonicBefore, after: sonicAfter },
  { id: 'minecraft-gifts', title: 'Minecraft gifts', subtitle: 'live.gift · entra al perfil 123', before: undefined, after: minecraftGifts },
  { id: 'repo-gifts', title: 'R.E.P.O. regalos → mobs', subtitle: 'live.gift · sale del perfil activo', before: repoGifts, after: { ...repoGifts, enabled: false }, leaving: true },
  { id: 'gift-wall', title: 'Minecraft gift wall', subtitle: 'live.gift · permanece igual', before: giftWall, after: giftWall },
]);

const saveBase = structuredClone(spawnBefore);
const saveDraft = { ...structuredClone(spawnBefore), enabled: true, config: { enemyId: 'Enemy - Duck', positionMode: 'random_player', quantity: 2 } };
const saveCurrent = { ...structuredClone(spawnBefore), enabled: true };
const saveItems = computed<ChangeReviewItem[]>(() => [
  { id: 'draft-diff', title: copy.value.draftChanges, subtitle: 'base → borrador', before: saveBase, after: saveDraft },
  { id: 'host-diff', title: copy.value.hostChanges, subtitle: 'base → anfitrión', before: saveBase, after: saveCurrent },
]);

const syncItems = computed<ChangeReviewItem[]>(() => [
  { id: 'sync-spawn', title: 'Invocar Pato', subtitle: 'local · repo.game.spawn-enemy', before: spawnBefore, after: spawnAfter },
  { id: 'sync-minecraft', title: 'Minecraft gifts', subtitle: 'Cloud · evento nuevo', before: undefined, after: minecraftGifts },
  { id: 'sync-repo', title: 'R.E.P.O. regalos → mobs', subtitle: 'local · eliminado', before: repoGifts, after: undefined },
]);

const items = computed(() => {
  if (props.state === 'empty') return [];
  if (scenario.value === 'save') return saveItems.value;
  if (scenario.value === 'sync') return syncItems.value;
  const rows = profileItems.value;
  if (props.state !== 'long') return rows;
  return rows.map((row) => row.id === 'spawn-ducks' ? { ...row, title: 'Invocar Pato con un nombre de acción muy largo para probar el ajuste visual' } : row);
});
const meta = computed(() => ({
  title: copy.value.titles[scenario.value],
  primary: scenario.value === 'save' ? copy.value.save : scenario.value === 'sync' ? copy.value.sync : copy.value.apply,
  secondary: scenario.value === 'save' ? copy.value.useCurrent : copy.value.readCurrent,
}));
const disabled = computed(() => props.state === 'disabled' || props.state === 'loading');
<\/script>

<template>
  <div class="change-review-example">
    <div class="change-review-example__scenario">
      <span>{{ copy.scenario }}</span>
      <BaseComboBox
        v-if="mobile"
        v-model="scenario"
        class="change-review-example__scenario-select"
        :options="scenarioOptions"
        size="sm"
        :aria-label="copy.scenario"
      />
      <BaseSegmented
        v-else
        v-model="scenario"
        :options="scenarioOptions"
        size="sm"
        :aria-label="copy.scenario"
      />
    </div>
    <section
      class="change-review-frame"
      aria-labelledby="change-review-example-title"
    >
      <header class="change-review-frame__top">
        <h2 id="change-review-example-title">
          {{ meta.title }}
        </h2>
      </header>
      <div
        v-if="props.state === 'loading'"
        class="change-review-frame__loading"
        role="status"
      >
        <span />
        <span />
        <span />
        {{ copy.loading }}
      </div>
      <BaseAlert
        v-else-if="props.state === 'error'"
        tone="error"
        :title="copy.error"
      />
      <ChangeReviewWorkspace
        v-else
        :items="items"
        :profile-filter="scenario === 'profile'"
      >
        <template #actions>
          <BaseButton :disabled="disabled">
            {{ copy.cancel }}
          </BaseButton>
          <BaseIconButton
            :label="meta.secondary"
            variant="default"
            :disabled="disabled"
          >
            <IconUndo v-if="scenario === 'save'" />
            <IconRefresh v-else />
          </BaseIconButton>
          <BaseIconButton
            :label="meta.primary"
            variant="primary"
            :disabled="disabled || !items.length"
          >
            <IconCheck />
          </BaseIconButton>
        </template>
      </ChangeReviewWorkspace>
    </section>
  </div>
</template>

<style scoped>
.change-review-example {
  min-width: 0;
}

.change-review-example__scenario {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  margin-bottom: var(--space-3);
  overflow-x: auto;
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.change-review-example__scenario :deep(.base-segmented) {
  flex: none;
}

.change-review-example__scenario-select {
  flex: 1;
  min-width: 0;
}

.change-review-frame {
  display: flex;
  flex-direction: column;
  min-width: 0;
  height: clamp(520px, calc(100vh - 330px), 780px);
  overflow: hidden;
  padding: var(--space-3) var(--space-4);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-bg-panel);
  box-shadow: var(--shadow-popup);
}

.change-review-frame__top {
  padding-bottom: var(--space-2);
}

.change-review-frame__top h2 {
  margin: 0;
  overflow: hidden;
  font-size: var(--font-size-lg);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.change-review-frame :deep(.change-review) {
  flex: 1;
  min-height: 0;
}

.change-review-frame__loading {
  display: grid;
  flex: 1;
  align-content: center;
  gap: var(--space-3);
  color: var(--color-text-muted);
}

.change-review-frame__loading span {
  display: block;
  height: 34px;
  border-radius: var(--radius-md);
  background: linear-gradient(90deg, var(--color-bg-control), var(--color-bg-hover), var(--color-bg-control));
}

@media (width < 700px) {
  .change-review-frame {
    height: clamp(560px, calc(100vh - 200px), 760px);
    padding: var(--space-3) var(--space-2);
  }
}
</style>
`,D=`<script setup lang="ts">
import UiKitSync from '@/pages/ui-kit/ui/UiKitSync.vue';
defineOptions({ name: 'CloudPatternsExample' });
defineProps<{ state?: string }>();
<\/script>
<template><div class="component-example"><UiKitSync /></div></template>
`,O=`<script setup lang="ts">
defineOptions({ name: "CollectionsExample" });
import { ref, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { exampleText } from './text.ts';
const { locale } = useI18n();
const t = computed(() => exampleText(locale.value));
const props = withDefaults(defineProps<{ state?: string }>(), { state: 'normal' });
import BaseTable from '@/shared/ui/table/BaseTable.vue';
import BaseList from '@/shared/ui/list/BaseList.vue';
import type { TableSort } from '@/shared/ui/table/table-types.ts';
const selected = ref<string | null>(null);
const sort = ref<TableSort | null>(null);
const rows = computed(() => {
  if (props.state === 'empty') return [];
  const values = [3, 1, 2].map((score) => ({ id: String(score), name: \`\${props.state === 'long' ? t.value.long : t.value.item} \${score}\`, score }));
  const current = sort.value;
  if (current) values.sort((a, b) => (current.key === 'score' ? a.score - b.score : a.name.localeCompare(b.name, locale.value)) * (current.direction === 'asc' ? 1 : -1));
  return values;
});
<\/script>
<template>
  <div class="component-example" :data-state="props.state"><BaseTable v-model:selected="selected" v-model:sort="sort" :columns="[{ key: 'name', label: t.name, sortable: true }, { key: 'score', label: '#', sortable: true }]" :rows="rows" :row-key="row => row.id" selectable /><BaseList v-model:selected="selected" :items="rows" :item-key="row => row.id"><template #default="{ item }">{{ item.name }}</template><template #empty>{{ t.empty }}</template></BaseList><output aria-live="polite">{{ selected ?? '—' }}</output></div>
</template>
<style scoped>
.component-example { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; min-width: 0; padding: 12px; }
.component-example > :deep(*) { max-width: 100%; }
</style>
`,k=`<script setup lang="ts">
defineOptions({ name: "FeedbackExample" });
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { exampleText } from './text.ts';
const { locale } = useI18n();
const t = computed(() => exampleText(locale.value));
const props = withDefaults(defineProps<{ state?: string }>(), { state: 'normal' });
import BaseAlert from '@/shared/ui/alert/BaseAlert.vue';
import BaseEmptyState from '@/shared/ui/empty-state/BaseEmptyState.vue';
import BaseStatus from '@/shared/ui/status/BaseStatus.vue';
<\/script>
<template>
  <div class="component-example" :data-state="props.state"><BaseAlert v-if="props.state === 'error'" :title="t.error" /><BaseEmptyState v-else-if="props.state === 'empty'" :title="t.empty" :description="t.hint" /><BaseStatus v-else :label="props.state === 'loading' ? t.loading : t.ready" :tone="props.state === 'loading' ? 'info' : 'success'" /></div>
</template>
<style scoped>
.component-example { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; min-width: 0; padding: 12px; }
.component-example > :deep(*) { max-width: 100%; }
</style>
`,A=`<script setup lang="ts">
defineOptions({ name: "FieldsExample" });
import { ref, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { exampleText } from './text.ts';
const { locale } = useI18n();
const t = computed(() => exampleText(locale.value));
const props = withDefaults(defineProps<{ state?: string }>(), { state: 'normal' });
const disabled = computed(() => props.state === 'disabled' || props.state === 'loading');
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import BaseSpinBox from '@/shared/ui/spin-box/BaseSpinBox.vue';
const value = ref(''); const number = ref(5);
<\/script>
<template>
  <div class="component-example" :data-state="props.state"><BaseTextField v-model="value" :aria-label="t.name" :placeholder="t.name" :disabled="disabled" :invalid="props.state === 'error'" /><BaseSpinBox v-model="number" :min="0" :max="100" :disabled="disabled" :aria-label="t.count" /></div>
</template>
<style scoped>
.component-example { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; min-width: 0; padding: 12px; }
.component-example > :deep(*) { max-width: 100%; }
</style>
`,j=`<script setup lang="ts">
defineOptions({ name: "FiltersExample" });
import { ref, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { exampleText } from './text.ts';
const { locale } = useI18n();
const t = computed(() => exampleText(locale.value));
const props = withDefaults(defineProps<{ state?: string }>(), { state: 'normal' });
const disabled = computed(() => props.state === 'disabled' || props.state === 'loading');
import CollectionToolbar from '@/shared/ui/collection-toolbar/CollectionToolbar.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import BaseCheckbox from '@/shared/ui/checkbox/BaseCheckbox.vue';
const query = ref(''); const enabled = ref(false);
<\/script>
<template>
  <div class="component-example" :data-state="props.state"><CollectionToolbar :label="t.search" :count="'3'"><template #search><BaseTextField v-model="query" type="search" :aria-label="t.search" :disabled="disabled" /></template><BaseCheckbox v-model="enabled" :aria-label="t.enabled" :disabled="disabled" /></CollectionToolbar><output>{{ query }}</output></div>
</template>
<style scoped>
.component-example { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; min-width: 0; padding: 12px; }
.component-example > :deep(*) { max-width: 100%; }
</style>
`,M=`<script setup lang="ts">
defineOptions({ name: "FloatingExample" });
import { ref, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { exampleText } from './text.ts';
const { locale } = useI18n();
const t = computed(() => exampleText(locale.value));
const props = withDefaults(defineProps<{ state?: string }>(), { state: 'normal' });
const disabled = computed(() => props.state === 'disabled' || props.state === 'loading');
import BaseFloatingPanel from '@/shared/ui/floating-panel/BaseFloatingPanel.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
const open = ref(false);
<\/script>
<template>
  <div class="component-example" :data-state="props.state"><BaseButton :disabled="disabled" @click="open = true">{{ t.open }}</BaseButton><BaseFloatingPanel v-model:open="open" :title="t.name" :move-label="t.move" :close-label="t.close" :minimize-label="t.minimize" :restore-label="t.open" :reset-label="t.reset"><p>{{ t.hint }}</p></BaseFloatingPanel></div>
</template>
<style scoped>
.component-example { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; min-width: 0; padding: 12px; }
.component-example > :deep(*) { max-width: 100%; }
</style>
`,N=`<script setup lang="ts">
defineOptions({ name: "FormsExample" });
import { ref, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { exampleText } from './text.ts';
const { locale } = useI18n();
const t = computed(() => exampleText(locale.value));
const props = withDefaults(defineProps<{ state?: string }>(), { state: 'normal' });
const disabled = computed(() => props.state === 'disabled' || props.state === 'loading');
import BaseFormRow from '@/shared/ui/form/BaseFormRow.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import BaseSchemaForm from '@/shared/ui/schema-form/BaseSchemaForm.vue';
import type { JsonObject } from '../../../automation/types.ts';
const value = ref('');
const start = ref('');
const end = ref('');
const data = ref<JsonObject>({ mode: 'text', message: '' });
const schema = computed<JsonObject>(() => ({ type: 'object', properties: { mode: { type: 'string', title: t.value.name, enum: ['text', 'media'] }, message: { type: 'string', title: t.value.item }, path: { type: 'string', title: t.value.name } } }));
const uiHints: JsonObject = { fields: { message: { kind: 'textarea', showIf: { key: 'mode', equals: ['text'] } }, path: { kind: 'media', showIf: { key: 'mode', equals: ['media'] } } } };
<\/script>
<template>
  <div class="component-example" :data-state="props.state"><BaseFormRow v-slot="{ controlAttrs }" :label="t.name" :hint="t.hint" :error="props.state === 'error' ? t.error : undefined" required stacked><BaseTextField v-bind="controlAttrs" v-model="value" :disabled="disabled" /></BaseFormRow><BaseFormRow :label="t.name" :hint="t.hint" group stacked><BaseTextField v-model="start" :aria-label="\`\${t.name} 1\`" :disabled="disabled" /><BaseTextField v-model="end" :aria-label="\`\${t.name} 2\`" :disabled="disabled" /></BaseFormRow><BaseSchemaForm v-model="data" :schema="schema" :ui-hints="uiHints" :field-errors="props.state === 'error' ? { message: t.error } : {}" :disabled="disabled" /></div>
</template>
<style scoped>
.component-example { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; min-width: 0; padding: 12px; }
.component-example > :deep(*) { max-width: 100%; }
</style>
`,P=`<script setup lang="ts">
defineOptions({ name: "ImportReviewExample" });
import { ref, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { exampleText } from './text.ts';
const { locale } = useI18n();
const t = computed(() => exampleText(locale.value));
const props = withDefaults(defineProps<{ state?: string }>(), { state: 'normal' });
const disabled = computed(() => props.state === 'disabled' || props.state === 'loading');
import BaseImportDialog from '@/shared/ui/import-dialog/BaseImportDialog.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
const open = ref(false); const staged = ref<Array<{ key: string; label: string }>>([]); const errors = ref<string[]>([]); const done = ref(false);
const tab = ref('manual');
function content(text: string) { try { const value: unknown = JSON.parse(text); if (!value || typeof value !== 'object') throw new Error(); staged.value = [{ key: 'demo', label: 'Demo' }]; errors.value = []; } catch { errors.value = [t.value.error]; } }
<\/script>
<template>
  <div class="component-example" :data-state="props.state"><BaseButton :disabled="disabled" @click="open = true">{{ t.open }}</BaseButton><BaseImportDialog v-model:open="open" v-model:tab="tab" :title="t.name" :tabs="[{ value: 'manual', label: t.open }]" :staged="staged" :errors="errors" :busy="props.state === 'loading'" :success="done ? t.ready : ''" :max-bytes="4096" @content="content" @import="done = true" /></div>
</template>
<style scoped>
.component-example { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; min-width: 0; padding: 12px; }
.component-example > :deep(*) { max-width: 100%; }
</style>
`,F=`<script setup lang="ts">
defineOptions({ name: "JsonExample" });
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { exampleText } from './text.ts';
const { locale } = useI18n();
const t = computed(() => exampleText(locale.value));
const props = withDefaults(defineProps<{ state?: string }>(), { state: 'normal' });
import BaseJsonView from '@/shared/ui/json/BaseJsonView.vue';
import BaseJsonDiff from '@/shared/ui/json/BaseJsonDiff.vue';
const before = { title: 'Demo', enabled: false }; const after = { title: 'Demo', enabled: true };
<\/script>
<template>
  <div class="component-example" :data-state="props.state"><BaseJsonView :value="before" :label="t.name" /><BaseJsonDiff :before="before" :after="after" :label="t.name" switchable /></div>
</template>
<style scoped>
.component-example { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; min-width: 0; padding: 12px; }
.component-example > :deep(*) { max-width: 100%; }
</style>
`,I=`<script setup lang="ts">
defineOptions({ name: "LayoutsExample" });
import { ref, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { exampleText } from './text.ts';
const { locale } = useI18n();
const t = computed(() => exampleText(locale.value));
const props = withDefaults(defineProps<{ state?: string }>(), { state: 'normal' });
import MasterDetailLayout from '@/shared/ui/layout/MasterDetailLayout.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
const detail = ref(false); const size = ref(280);
<\/script>
<template>
  <div class="component-example" :data-state="props.state"><div style="height: 320px"><MasterDetailLayout v-model:size="size" :narrow="props.state === 'mobile'" :detail-open="detail" :back-label="t.back" :detail-title="t.name" @back="detail = false"><template #master><BaseButton @click="detail = true">{{ t.open }}</BaseButton></template><template #detail><p>{{ props.state === 'long' ? t.long : t.item }}</p></template></MasterDetailLayout></div></div>
</template>
<style scoped>
.component-example { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; min-width: 0; padding: 12px; }
.component-example > :deep(*) { max-width: 100%; }
</style>
`,L=`<script setup lang="ts">
defineOptions({ name: "MenusExample" });
import { ref, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { exampleText } from './text.ts';
const { locale } = useI18n();
const t = computed(() => exampleText(locale.value));
const props = withDefaults(defineProps<{ state?: string }>(), { state: 'normal' });
const disabled = computed(() => props.state === 'disabled' || props.state === 'loading');
import BaseMenu from '@/shared/ui/menu/BaseMenu.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
const open = ref(false); const anchor = ref<HTMLElement | null>(null); const result = ref('');
<\/script>
<template>
  <div class="component-example" :data-state="props.state"><span ref="anchor"><BaseButton :disabled="disabled" @click="open = !open">{{ t.action }}</BaseButton></span><BaseMenu v-model:open="open" :anchor="anchor" :items="[{ id: 'save', label: t.save }, { id: 'disabled', label: t.disabled, disabled: true }]" @select="result = $event.id" /><output>{{ result }}</output></div>
</template>
<style scoped>
.component-example { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; min-width: 0; padding: 12px; }
.component-example > :deep(*) { max-width: 100%; }
</style>
`,ee=`<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseDialog from '@/shared/ui/dialog/BaseDialog.vue';
import BasePanel from '@/shared/ui/panel/BasePanel.vue';

defineOptions({ name: 'OverlayPatternsExample' });
defineProps<{ state?: string }>();
const { t } = useI18n();
const open = ref(false);
<\/script>

<template>
  <div class="component-example">
    <BasePanel :title="t('navigation.settings')">
      <BaseButton :disabled="state === 'disabled'" @click="open = true">{{ t('settings.language.label') }}</BaseButton>
      <BaseDialog v-model:open="open" :title="t('settings.language.label')">
        {{ t('menu.languages.en') }}
      </BaseDialog>
    </BasePanel>
  </div>
</template>
`,R=`<script setup lang="ts">
defineOptions({ name: "PanelsExample" });
import { ref, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { exampleText } from './text.ts';
const { locale } = useI18n();
const t = computed(() => exampleText(locale.value));
const props = withDefaults(defineProps<{ state?: string }>(), { state: 'normal' });
const disabled = computed(() => props.state === 'disabled' || props.state === 'loading');
import BasePanel from '@/shared/ui/panel/BasePanel.vue';
import BaseDialog from '@/shared/ui/dialog/BaseDialog.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
const open = ref(false);
<\/script>
<template>
  <div class="component-example" :data-state="props.state"><BasePanel :title="t.name" :subtitle="t.hint"><BaseButton :disabled="disabled" @click="open = true">{{ t.open }}</BaseButton></BasePanel><BaseDialog v-model:open="open" :title="t.name"><p>{{ t.hint }}</p><template #footer><BaseButton @click="open = false">{{ t.close }}</BaseButton></template></BaseDialog></div>
</template>
<style scoped>
.component-example { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; min-width: 0; padding: 12px; }
.component-example > :deep(*) { max-width: 100%; }
</style>
`,z=`<script setup lang="ts">
defineOptions({ name: "SelectsExample" });
import { ref, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { exampleText } from './text.ts';
const { locale } = useI18n();
const t = computed(() => exampleText(locale.value));
const props = withDefaults(defineProps<{ state?: string }>(), { state: 'normal' });
const disabled = computed(() => props.state === 'disabled' || props.state === 'loading');
import BaseComboBox from '@/shared/ui/combo-box/BaseComboBox.vue';
import BaseSearchSelect from '@/shared/ui/search-select/BaseSearchSelect.vue';
const value = ref('one');
<\/script>
<template>
  <div class="component-example" :data-state="props.state"><BaseComboBox v-model="value" :aria-label="t.name" :disabled="disabled" :options="props.state === 'empty' ? [] : [{ value: 'one', label: t.item }, { value: 'two', label: t.long }]" /><BaseSearchSelect v-model="value" :aria-label="t.search" :disabled="disabled" :options="[{ value: 'one', label: t.item }, { value: 'two', label: t.long }]" /></div>
</template>
<style scoped>
.component-example { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; min-width: 0; padding: 12px; }
.component-example > :deep(*) { max-width: 100%; }
</style>
`,B=`<script setup lang="ts">
defineOptions({ name: "SwitchesExample" });
import { ref, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { exampleText } from './text.ts';
const { locale } = useI18n();
const t = computed(() => exampleText(locale.value));
const props = withDefaults(defineProps<{ state?: string }>(), { state: 'normal' });
const disabled = computed(() => props.state === 'disabled' || props.state === 'loading');
import BaseSwitch from '@/shared/ui/switch/BaseSwitch.vue';
const value = ref(false);
<\/script>
<template>
  <div class="component-example" :data-state="props.state"><BaseSwitch v-model="value" :disabled="disabled" :aria-label="t.enabled" /><output>{{ value ? t.enabled : t.disabled }}</output></div>
</template>
<style scoped>
.component-example { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; min-width: 0; padding: 12px; }
.component-example > :deep(*) { max-width: 100%; }
</style>
`,V=`<script setup lang="ts">
defineOptions({ name: "TabsExample" });
import { ref, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { exampleText } from './text.ts';
const { locale } = useI18n();
const t = computed(() => exampleText(locale.value));
const props = withDefaults(defineProps<{ state?: string }>(), { state: 'normal' });
const disabled = computed(() => props.state === 'disabled' || props.state === 'loading');
import BaseTabs from '@/shared/ui/tabs/BaseTabs.vue';
import BaseToolbar from '@/shared/ui/toolbar/BaseToolbar.vue';
const tab = ref('one');
// Drafts belong to this parent even when an editor is unmounted on tab change.
const drafts = ref<Record<string, string>>({ one: '', two: '' });
<\/script>
<template>
  <div class="component-example" :data-state="props.state"><BaseTabs v-model="tab" :label="t.name" :tabs="[{ value: 'one', label: t.item }, { value: 'two', label: t.long, disabled }]"><BaseToolbar><label :for="\`draft-\${tab}\`">{{ t.name }} {{ tab }}</label></BaseToolbar><textarea :id="\`draft-\${tab}\`" :key="tab" v-model="drafts[tab]" :disabled="disabled" /></BaseTabs></div>
</template>
<style scoped>
.component-example { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; min-width: 0; padding: 12px; }
.component-example > :deep(*) { max-width: 100%; }
</style>
`,H={en:{title:`Component reference`,family:`Component family`,state:`Preview state`,preview:`Interactive example`,source:`Example source`,guide:`Read the reference`,mobile:`Mobile`,description:`Try the shared Vue controls and inspect the exact source used by each example.`},es:{title:`Referencia de componentes`,family:`Familia de componentes`,state:`Estado del ejemplo`,preview:`Ejemplo interactivo`,source:`Código del ejemplo`,guide:`Leer la referencia`,mobile:`Móvil`,description:`Prueba los controles Vue compartidos y consulta el código exacto de cada ejemplo.`},pt:{title:`Referência de componentes`,family:`Família de componentes`,state:`Estado do exemplo`,preview:`Exemplo interativo`,source:`Código do exemplo`,guide:`Ler a referência`,mobile:`Celular`,description:`Teste os controles Vue compartilhados e consulte o código exato de cada exemplo.`},fr:{title:`Référence des composants`,family:`Famille de composants`,state:`État de l’exemple`,preview:`Exemple interactif`,source:`Code de l’exemple`,guide:`Lire la référence`,mobile:`Mobile`,description:`Testez les contrôles Vue partagés et consultez le code exact de chaque exemple.`},zh:{title:`组件参考`,family:`组件类别`,state:`预览状态`,preview:`交互式示例`,source:`示例源代码`,guide:`阅读参考文档`,mobile:`移动端`,description:`试用共享 Vue 控件，并查看各示例实际使用的源代码。`},ja:{title:`コンポーネントリファレンス`,family:`コンポーネントの種類`,state:`プレビューの状態`,preview:`操作できる例`,source:`サンプルのソースコード`,guide:`リファレンスを読む`,mobile:`モバイル`,description:`共通の Vue コントロールを試し、各サンプルで実際に使われているソースコードを確認できます。`}},U={__name:`ComponentCatalog`,setup(U){let W=e=>(e.split(`/`).at(-1)??``).replace(/\.vue$/,``),G=Object.fromEntries(Object.entries(Object.assign({"../examples/buttons.vue":()=>w(()=>import(`./buttons-Y6CieRVX.js`).then(e=>e.default),__vite__mapDeps([0,1,2,3,4,5])),"../examples/change-review.vue":()=>w(()=>import(`./change-review-BZnojeZh.js`).then(e=>e.default),__vite__mapDeps([6,1,7,8,4,3,9,10,11,12,13,14,15,16,17,18,19,20])),"../examples/cloud-patterns.vue":()=>w(()=>import(`./cloud-patterns-vRQZbDX6.js`).then(e=>e.default),__vite__mapDeps([21,1,7,22,4,23,3,11,15,17,8,10,24,12,13,14,16,25,26,27,28,29,18,30,31,32,33,34,35,36,2])),"../examples/collections.vue":()=>w(()=>import(`./collections-9eExi11a.js`).then(e=>e.default),__vite__mapDeps([37,1,7,2,38,11,4,39])),"../examples/feedback.vue":()=>w(()=>import(`./feedback-krBWEsIg.js`).then(e=>e.default),__vite__mapDeps([40,1,7,2,8,4,28,41,11,42])),"../examples/fields.vue":()=>w(()=>import(`./fields-DGmB9d5k.js`).then(e=>e.default),__vite__mapDeps([43,1,7,2,44,4,45,11,46])),"../examples/filters.vue":()=>w(()=>import(`./filters-m0MgMWDw.js`).then(e=>e.default),__vite__mapDeps([47,1,7,2,4,44,36,48])),"../examples/floating.vue":()=>w(()=>import(`./floating-2WBtLTiW.js`).then(e=>e.default),__vite__mapDeps([49,1,7,2,50,11,3,4,51])),"../examples/forms.vue":()=>w(()=>import(`./forms-BJLb4YEL.js`).then(e=>e.default),__vite__mapDeps([52,1,7,2,53,4,44,54,11,55])),"../examples/import-review.vue":()=>w(()=>import(`./import-review-G3lkiVT8.js`).then(e=>e.default),__vite__mapDeps([56,1,7,2,57,11,3,4,58])),"../examples/json.vue":()=>w(()=>import(`./json-BHXOY70F.js`).then(e=>e.default),__vite__mapDeps([59,1,7,2,60,11,35,34,61])),"../examples/layouts.vue":()=>w(()=>import(`./layouts-DYLe-bcm.js`).then(e=>e.default),__vite__mapDeps([62,1,7,2,11,3,4,63])),"../examples/menus.vue":()=>w(()=>import(`./menus-ByZOdFIj.js`).then(e=>e.default),__vite__mapDeps([64,1,7,2,29,11,3,4,65])),"../examples/overlay-patterns.vue":()=>w(()=>import(`./overlay-patterns-c01o6OVi.js`).then(e=>e.default),__vite__mapDeps([66,1,7,3,4,24,11,67])),"../examples/panels.vue":()=>w(()=>import(`./panels-BpY5eQ6G.js`).then(e=>e.default),__vite__mapDeps([68,1,7,2,67,11,24,3,4,69])),"../examples/selects.vue":()=>w(()=>import(`./selects-C9zQwj-w.js`).then(e=>e.default),__vite__mapDeps([70,1,7,2,9,4,71,11,72])),"../examples/switches.vue":()=>w(()=>import(`./switches-B8oA-vyz.js`).then(e=>e.default),__vite__mapDeps([73,1,7,2,32,4,74])),"../examples/tabs.vue":()=>w(()=>import(`./tabs-D_EfU3XL.js`).then(e=>e.default),__vite__mapDeps([75,1,7,2,76,11,4,77]))})).map(([e,t])=>[W(e),a(t)])),K=Object.fromEntries(Object.entries(Object.assign({"../examples/buttons.vue":T,"../examples/change-review.vue":E,"../examples/cloud-patterns.vue":D,"../examples/collections.vue":O,"../examples/feedback.vue":k,"../examples/fields.vue":A,"../examples/filters.vue":j,"../examples/floating.vue":M,"../examples/forms.vue":N,"../examples/import-review.vue":P,"../examples/json.vue":F,"../examples/layouts.vue":I,"../examples/menus.vue":L,"../examples/overlay-patterns.vue":ee,"../examples/panels.vue":R,"../examples/selects.vue":z,"../examples/switches.vue":B,"../examples/tabs.vue":V})).map(([e,t])=>[W(e),t])),q=h(),J=m(),{locale:Y}=g(),X=u(()=>x(Y.value)),Z=u(()=>H[C.includes(Y.value)?Y.value:`en`]),Q=u({get:()=>typeof q.params.family==`string`&&Object.hasOwn(G,q.params.family)?q.params.family:`buttons`,set:e=>{J.replace(`${S.components}/${e}`)}}),$=n(`normal`),te=u(()=>K[Q.value]),ne=u(()=>[`normal`,`loading`,`empty`,`error`,`disabled`,`long`,`mobile`].map(e=>({value:e,label:{normal:X.value.ready,loading:X.value.loading,empty:X.value.empty,error:X.value.error,disabled:X.value.disabled,long:X.value.long,mobile:Z.value.mobile}[e]??e}))),re=u(()=>new URL(`../${Y.value}/developer/components/${Q.value}.html`,location.href).href);return(n,a)=>(e(),d(`section`,{class:`component-catalog`,"aria-labelledby":`component-catalog-title`},[o(`header`,{class:`component-catalog__header`},[o(`div`,null,[o(`h1`,{id:`component-catalog-title`},f(Z.value.title),1),o(`p`,null,f(Z.value.description),1)]),p(v,{onClick:a[0]||=e=>l(J).push(l(S).feed)},{default:r(()=>[c(f(X.value.back),1)]),_:1})]),o(`div`,{class:`component-catalog__toolbar`},[o(`label`,null,[o(`span`,null,f(Z.value.family),1),p(_,{modelValue:Q.value,"onUpdate:modelValue":a[1]||=e=>Q.value=e,options:Object.keys(l(G)).map(e=>({value:e,label:l(b)(e,l(Y))})),"aria-label":Z.value.family},null,8,[`modelValue`,`options`,`aria-label`])]),o(`label`,null,[o(`span`,null,f(Z.value.state),1),p(_,{modelValue:$.value,"onUpdate:modelValue":a[2]||=e=>$.value=e,options:ne.value,"aria-label":Z.value.state},null,8,[`modelValue`,`options`,`aria-label`])]),o(`a`,{href:re.value},f(Z.value.guide)+` ↗`,9,[`href`])]),o(`section`,{class:`component-catalog__preview`,style:s({maxWidth:$.value===`mobile`?`360px`:`100%`}),"aria-label":Z.value.preview},[(e(),i(t(l(G)[Q.value]),{key:Q.value,state:$.value,locale:l(Y)},null,8,[`state`,`locale`]))],12,[`aria-label`]),p(y,{title:Z.value.source},{default:r(()=>[o(`pre`,null,[o(`code`,null,f(te.value),1)])]),_:1},8,[`title`])]))}};export{U as default};