const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/buttons-aftkPHz-.js","assets/navigation-motion-DGaW1oDx-B85XYpPk.js","assets/text-L_hMJM8V.js","assets/BaseButton-BryfvOW1.js","assets/buttons-b9pFMxwT.css","assets/change-review-vFB6qCpI.js","assets/vue-i18n-Bg1KW4rC.js","assets/BaseAlert-BZ8FIYI2.js","assets/dist-B8rDLv4Y.js","assets/IconArrowUpRight-0wL9P5Eg-9GReIk6K.js","assets/BaseComboBox-CeO7zpPX.js","assets/BaseIconButton-B9taUeO4.js","assets/advanced-0I8Z8mAe.js","assets/IconCheck-McgogwV3.js","assets/IconRefresh-BRgPeFqw.js","assets/ChangeReviewWorkspace-CPstHUP6.js","assets/IconFilter-CYPfjf40.js","assets/IconWarning-Ceiira6E.js","assets/icons-BoMNvVwH.js","assets/v-tooltip-BO_g0bzN.js","assets/BaseSegmented-B9b9qsTb.js","assets/media-query-DZu1n7De.js","assets/change-review-Cop1HqMB.css","assets/cloud-patterns-CRdSKif5.js","assets/SyncPanel-BjmdXhr4.js","assets/BaseDialog-DS9JHbHb.js","assets/BaseMenu-BUuhaqLW.js","assets/IconCloud-BvOnzfCM.js","assets/IconDownload-BdyTwtDb.js","assets/IconMoreVertical-CDcjXYC-.js","assets/IconUpload-pdBO_kra.js","assets/BaseSwitch-GkdEpYnJ.js","assets/control-client-Bqe-hVjJ.js","assets/json-diff-BO_g0bzN.js","assets/BaseEmptyState-DqjZW2Bl.js","assets/IconGitMerge-CuyJ11di.js","assets/BaseJsonDiff-Bekc_JNR.js","assets/json-tokens-BO_g0bzN.js","assets/BaseCheckbox-KLtpXi-x.js","assets/collections-B7U2dNKz.js","assets/BaseTable-CWJhB4e1.js","assets/collections-B-igieM-.css","assets/feedback-B9V9goOI.js","assets/BaseStatus-Bg1gFG86.js","assets/feedback-DDQB8IM1.css","assets/fields-OI_33szN.js","assets/BaseTextField-D8kDnYQl.js","assets/BaseSpinBox-CJz171Xt.js","assets/fields-Dzyq__aL.css","assets/filters-BR0PYkfT.js","assets/filters-Cqv6zp0_.css","assets/floating-CPvFkaVi.js","assets/BaseFloatingPanel-D3SItysJ.js","assets/floating-DdLRXVo8.css","assets/forms-BTK9SNhj.js","assets/BaseFormRow-Blm287Zh.js","assets/BaseSchemaForm-CD3WzCue.js","assets/forms-DFxZu0iO.css","assets/import-review-Cal-wGBT.js","assets/BaseImportDialog-CqRhJ0rn.js","assets/import-review-Y0zFXsbH.css","assets/json-DMfJE6Sm.js","assets/BaseJsonView-DpXdg8MI.js","assets/json-C9ZiKCvb.css","assets/layouts-DebEhOVW.js","assets/layouts-B5CMzFBN.css","assets/menus-B_H5_Xd9.js","assets/menus-CZPHaRyK.css","assets/overlay-patterns-B6tCdfIi.js","assets/panels-svIaCqoy.js","assets/BasePanel-B_IeIOlq.js","assets/panels-Dl0P9Tk-.css","assets/selects-DLyE6Elo.js","assets/BaseSearchSelect-km_fcR7b.js","assets/selects-SY-waJ4D.css","assets/switches-BNYq030G.js","assets/switches-zJjOVQiR.css","assets/tabs-CLkCKyN2.js","assets/BaseTabs-BhhX-ld5.js","assets/tabs-CRIg7-RP.css"])))=>i.map(i=>d[i]);
import{Ft as e,G as t,H as n,J as r,Kt as i,U as a,Ut as o,V as s,Y as c,_t as l,dt as u,q as d,qt as f,wt as p}from"./navigation-motion-DGaW1oDx-B85XYpPk.js";import{n as m,t as h}from"./useApi-d90e6499-B14stMLg.js";import{n as g}from"./vue-i18n-Bg1KW4rC.js";import{t as _}from"./BaseComboBox-CeO7zpPX.js";import{t as v}from"./BaseButton-BryfvOW1.js";import{t as y}from"./BaseDisclosure-Bv5gwRv0.js";import{n as b,t as x}from"./text-L_hMJM8V.js";import{n as S,r as C}from"./scenarios-1ZdtBKgA.js";import{t as w}from"./preload-helper-CqftnDR9.js";var T=`<script setup lang="ts">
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
import { useMediaQuery } from '@/shared/lib/media-query.ts';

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
  trigger: 'tiktok.gift',
  actionIds: ['act-spawn-zombie', 'act-spawn-wall'],
};
const repoGifts = {
  id: 'evt-repo-gifts',
  name: 'R.E.P.O. regalos → mobs',
  enabled: true,
  schemaVersion: 2,
  trigger: 'tiktok.gift',
  actionIds: ['act-1795190561207-960eec12'],
};
const giftWall = {
  id: 'evt-gift-wall',
  name: 'Minecraft gift wall',
  enabled: true,
  schemaVersion: 2,
  trigger: 'tiktok.gift',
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
  { id: 'minecraft-gifts', title: 'Minecraft gifts', subtitle: 'tiktok.gift · entra al perfil 123', before: undefined, after: minecraftGifts },
  { id: 'repo-gifts', title: 'R.E.P.O. regalos → mobs', subtitle: 'tiktok.gift · sale del perfil activo', before: repoGifts, after: { ...repoGifts, enabled: false }, leaving: true },
  { id: 'gift-wall', title: 'Minecraft gift wall', subtitle: 'tiktok.gift · permanece igual', before: giftWall, after: giftWall },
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
import type { JsonObject } from '../../src/automation/types.ts';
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
import UiKitOverlayLibrary from '@/pages/ui-kit/ui/UiKitOverlayLibrary.vue';
defineOptions({ name: 'OverlayPatternsExample' });
defineProps<{ state?: string }>();
<\/script>
<template><div class="component-example"><UiKitOverlayLibrary /></div></template>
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
`,H={en:{title:`Component reference`,family:`Component family`,state:`Preview state`,preview:`Interactive example`,source:`Example source`,guide:`Read the reference`,mobile:`Mobile`,description:`Try the shared Vue controls and inspect the exact source used by each example.`},es:{title:`Referencia de componentes`,family:`Familia de componentes`,state:`Estado del ejemplo`,preview:`Ejemplo interactivo`,source:`Código del ejemplo`,guide:`Leer la referencia`,mobile:`Móvil`,description:`Prueba los controles Vue compartidos y consulta el código exacto de cada ejemplo.`},pt:{title:`Referência de componentes`,family:`Família de componentes`,state:`Estado do exemplo`,preview:`Exemplo interativo`,source:`Código do exemplo`,guide:`Ler a referência`,mobile:`Celular`,description:`Teste os controles Vue compartilhados e consulte o código exato de cada exemplo.`},fr:{title:`Référence des composants`,family:`Famille de composants`,state:`État de l’exemple`,preview:`Exemple interactif`,source:`Code de l’exemple`,guide:`Lire la référence`,mobile:`Mobile`,description:`Testez les contrôles Vue partagés et consultez le code exact de chaque exemple.`},zh:{title:`组件参考`,family:`组件类别`,state:`预览状态`,preview:`交互式示例`,source:`示例源代码`,guide:`阅读参考文档`,mobile:`移动端`,description:`试用共享 Vue 控件，并查看各示例实际使用的源代码。`},ja:{title:`コンポーネントリファレンス`,family:`コンポーネントの種類`,state:`プレビューの状態`,preview:`操作できる例`,source:`サンプルのソースコード`,guide:`リファレンスを読む`,mobile:`モバイル`,description:`共通の Vue コントロールを試し、各サンプルで実際に使われているソースコードを確認できます。`}},U={__name:`ComponentCatalog`,setup(U){let W=e=>(e.split(`/`).at(-1)??``).replace(/\.vue$/,``),G=Object.fromEntries(Object.entries(Object.assign({"../../../docs/examples/buttons.vue":()=>w(()=>import(`./buttons-aftkPHz-.js`).then(e=>e.default),__vite__mapDeps([0,1,2,3,4])),"../../../docs/examples/change-review.vue":()=>w(()=>import(`./change-review-vFB6qCpI.js`).then(e=>e.default),__vite__mapDeps([5,1,6,7,8,9,3,10,11,12,13,14,15,16,17,18,19,20,21,22])),"../../../docs/examples/cloud-patterns.vue":()=>w(()=>import(`./cloud-patterns-CRdSKif5.js`).then(e=>e.default),__vite__mapDeps([23,1,6,24,8,9,3,7,12,11,18,13,14,15,16,17,19,20,25,26,27,28,29,30,31,32,33,34,35,36,37,38,2])),"../../../docs/examples/collections.vue":()=>w(()=>import(`./collections-B7U2dNKz.js`).then(e=>e.default),__vite__mapDeps([39,1,6,2,40,12,9,8,41])),"../../../docs/examples/feedback.vue":()=>w(()=>import(`./feedback-B9V9goOI.js`).then(e=>e.default),__vite__mapDeps([42,1,6,2,7,8,9,34,43,12,44])),"../../../docs/examples/fields.vue":()=>w(()=>import(`./fields-OI_33szN.js`).then(e=>e.default),__vite__mapDeps([45,1,6,2,46,47,12,9,48])),"../../../docs/examples/filters.vue":()=>w(()=>import(`./filters-BR0PYkfT.js`).then(e=>e.default),__vite__mapDeps([49,1,6,2,8,9,46,38,50])),"../../../docs/examples/floating.vue":()=>w(()=>import(`./floating-CPvFkaVi.js`).then(e=>e.default),__vite__mapDeps([51,1,6,2,52,12,9,3,53])),"../../../docs/examples/forms.vue":()=>w(()=>import(`./forms-BTK9SNhj.js`).then(e=>e.default),__vite__mapDeps([54,1,6,2,55,8,9,46,56,12,57])),"../../../docs/examples/import-review.vue":()=>w(()=>import(`./import-review-Cal-wGBT.js`).then(e=>e.default),__vite__mapDeps([58,1,6,2,59,12,9,3,60])),"../../../docs/examples/json.vue":()=>w(()=>import(`./json-DMfJE6Sm.js`).then(e=>e.default),__vite__mapDeps([61,1,6,2,62,12,9,37,36,63])),"../../../docs/examples/layouts.vue":()=>w(()=>import(`./layouts-DebEhOVW.js`).then(e=>e.default),__vite__mapDeps([64,1,6,2,12,9,3,65])),"../../../docs/examples/menus.vue":()=>w(()=>import(`./menus-B_H5_Xd9.js`).then(e=>e.default),__vite__mapDeps([66,1,6,2,26,12,9,3,67])),"../../../docs/examples/overlay-patterns.vue":()=>w(()=>import(`./overlay-patterns-B6tCdfIi.js`).then(e=>e.default),__vite__mapDeps([68,1,12,9,6,3,25,34])),"../../../docs/examples/panels.vue":()=>w(()=>import(`./panels-svIaCqoy.js`).then(e=>e.default),__vite__mapDeps([69,1,6,2,70,12,9,25,3,71])),"../../../docs/examples/selects.vue":()=>w(()=>import(`./selects-DLyE6Elo.js`).then(e=>e.default),__vite__mapDeps([72,1,6,2,10,73,12,9,74])),"../../../docs/examples/switches.vue":()=>w(()=>import(`./switches-BNYq030G.js`).then(e=>e.default),__vite__mapDeps([75,1,6,2,31,76])),"../../../docs/examples/tabs.vue":()=>w(()=>import(`./tabs-CLkCKyN2.js`).then(e=>e.default),__vite__mapDeps([77,1,6,2,78,12,9,8,79]))})).map(([e,t])=>[W(e),c(t)])),K=Object.fromEntries(Object.entries(Object.assign({"../../../docs/examples/buttons.vue":T,"../../../docs/examples/change-review.vue":E,"../../../docs/examples/cloud-patterns.vue":D,"../../../docs/examples/collections.vue":O,"../../../docs/examples/feedback.vue":k,"../../../docs/examples/fields.vue":A,"../../../docs/examples/filters.vue":j,"../../../docs/examples/floating.vue":M,"../../../docs/examples/forms.vue":N,"../../../docs/examples/import-review.vue":P,"../../../docs/examples/json.vue":F,"../../../docs/examples/layouts.vue":I,"../../../docs/examples/menus.vue":L,"../../../docs/examples/overlay-patterns.vue":ee,"../../../docs/examples/panels.vue":R,"../../../docs/examples/selects.vue":z,"../../../docs/examples/switches.vue":B,"../../../docs/examples/tabs.vue":V})).map(([e,t])=>[W(e),t])),q=h(),J=m(),{locale:Y}=g(),X=s(()=>x(Y.value)),Z=s(()=>H[S.includes(Y.value)?Y.value:`en`]),Q=s({get:()=>typeof q.params.family==`string`&&Object.hasOwn(G,q.params.family)?q.params.family:`buttons`,set:e=>{J.replace(`${C.components}/${e}`)}}),$=e(`normal`),te=s(()=>K[Q.value]),ne=s(()=>[`normal`,`loading`,`empty`,`error`,`disabled`,`long`,`mobile`].map(e=>({value:e,label:{normal:X.value.ready,loading:X.value.loading,empty:X.value.empty,error:X.value.error,disabled:X.value.disabled,long:X.value.long,mobile:Z.value.mobile}[e]??e}))),re=s(()=>new URL(`../${Y.value}/developer/components/${Q.value}.html`,location.href).href);return(e,s)=>(u(),t(`section`,{class:`component-catalog`,"aria-labelledby":`component-catalog-title`},[n(`header`,{class:`component-catalog__header`},[n(`div`,null,[n(`h1`,{id:`component-catalog-title`},f(Z.value.title),1),n(`p`,null,f(Z.value.description),1)]),r(v,{onClick:s[0]||=e=>o(J).push(o(C).feed)},{default:p(()=>[d(f(X.value.back),1)]),_:1})]),n(`div`,{class:`component-catalog__toolbar`},[n(`label`,null,[n(`span`,null,f(Z.value.family),1),r(_,{modelValue:Q.value,"onUpdate:modelValue":s[1]||=e=>Q.value=e,options:Object.keys(o(G)).map(e=>({value:e,label:o(b)(e,o(Y))})),"aria-label":Z.value.family},null,8,[`modelValue`,`options`,`aria-label`])]),n(`label`,null,[n(`span`,null,f(Z.value.state),1),r(_,{modelValue:$.value,"onUpdate:modelValue":s[2]||=e=>$.value=e,options:ne.value,"aria-label":Z.value.state},null,8,[`modelValue`,`options`,`aria-label`])]),n(`a`,{href:re.value},f(Z.value.guide)+` ↗`,9,[`href`])]),n(`section`,{class:`component-catalog__preview`,style:i({maxWidth:$.value===`mobile`?`360px`:`100%`}),"aria-label":Z.value.preview},[(u(),a(l(o(G)[Q.value]),{key:Q.value,state:$.value,locale:o(Y)},null,8,[`state`,`locale`]))],12,[`aria-label`]),r(y,{title:Z.value.source},{default:p(()=>[n(`pre`,null,[n(`code`,null,f(te.value),1)])]),_:1},8,[`title`])]))}};export{U as default};