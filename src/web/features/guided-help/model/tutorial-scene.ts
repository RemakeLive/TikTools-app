import type { TutorialSceneRow } from '@remakelive/ui';
import { documentCopy } from '../../cloud-account/model/document-copy.ts';
import { actionCopy } from '../../../web-app/action-copy.ts';
import { webAppCopy } from '../../../web-app/copy.ts';
import { localeNames, type Locale } from '../../../shared/i18n/supported-locales.ts';

type Kind = TutorialSceneRow['kind'];
function row(kind: Kind, value: string, label?: string): TutorialSceneRow {
  return label ? { kind, value, label } : { kind, value };
}

function focus(index: number, ...rows: TutorialSceneRow[]) {
  return rows.map((item, i) => i === index ? { ...item, active: true } : item);
}

const greetings = { en: 'Hello', es: 'Hola', pt: 'Olá', fr: 'Bonjour', ja: 'こんにちは', zh: '你好' };
const names = {
  en: ['Hello bonus', 'Chat greeting', 'Quiet mode'],
  es: ['Premio al saludo', 'Saludo del chat', 'Modo silencio'],
  pt: ['Bônus de saudação', 'Saudação do chat', 'Modo silencioso'],
  fr: ['Bonus de bienvenue', 'Accueil du chat', 'Mode silencieux'],
  ja: ['挨拶ボーナス', 'チャット挨拶', '静音モード'],
  zh: ['问候奖励', '聊天问候', '静音模式'],
} as const;
const gifts = {
  en: 'Thanks {name} for {gift}!', es: '¡Gracias {name} por {gift}!', pt: 'Valeu {name} por {gift}!',
  fr: 'Merci {name} pour {gift} !', ja: '{name}さん、{gift}ありがとう！', zh: '谢谢 {name} 送的 {gift}！',
};

/** The app and the published guide snapshot use the same examples. No account, room or draft is read. */
export function tutorialScene(
  tour: string, step: { id: string; target: string }, locale: Locale, t: (key: string) => string,
): TutorialSceneRow[] {
  const web = webAppCopy[locale];
  const action = actionCopy[locale];
  const target = step.target;
  const hello = greetings[locale];
  const chat = t('feed.filters.chat');
  const profile = row('select', 'Chat', t('automations.profile.label'));
  const events = row('select', t('automations.library.events'), t('navigation.automations'));
  const actions = row('select', t('automations.library.actions'), t('navigation.automations'));
  const isAction = tour.startsWith('automationAction') || ['webSpeak', 'webModerate', 'webBonus'].includes(tour);
  const type = tour === 'webModerate' ? action.moderate : tour === 'webBonus' ? action.bonus :
    tour === 'webSpeak' || tour === 'automationActionTts' ? action.speak :
    tour === 'automationActionHttp' ? 'HTTP' : tour === 'automationActionMedia' ? 'audio.play' : 'core.log';
  const [bonus, greeting, quiet] = names[locale];
  const actionName = tour === 'webModerate' ? quiet : tour === 'webBonus' ? bonus : tour === 'webSpeak' ? greeting : type;
  const keyword = tour === 'automationEventChat' ? '!dice' : '!hello';
  const triggerKey = tour === 'automationEventGift' ? 'gift' : tour === 'automationEventSocial' ? 'like' :
    tour === 'automationEventRoom' ? 'join' : 'chat';
  const trigger = row('select', t('automations.triggers.tiktok-' + triggerKey), t('automations.event.trigger'));
  const filter = row('field', triggerKey === 'gift' ? 'Rose' : triggerKey === 'chat' ? keyword :
    triggerKey === 'like' ? '10' : t('feed.roles.subscriber'),
    t('automations.event.conditions'));
  const save = row('button', t('automations.editor.save'));
  const creator = row('field', '@luna_live', t('connections.live.creator'));
  const connect = row('button', t('connection.connect'));
  const openFeed = row('toggle', t('connections.live.openFeedAfterConnect'));
  const leaderboard = row('metric', '30', 'Ana');
  const example = row('code', '{{ globals.greeting }} {{ event.user.nickname }}');
  const gift = gifts[locale];
  const renderedGift = gift.replace('{name}', 'Ana').replace('{gift}', 'Rose');
  const stage = row('select', 'main', web.stageAlerts);

  switch (target) {
    case 'connection-platforms': return focus(0, row('select', 'TikTok LIVE', t('navigation.connections')), creator);
    case 'connection-form':
    case 'connection-handle':
    case 'connection-open-feed':
      return focus(target === 'connection-handle' || (target === 'connection-form' && tour !== 'webConnection')
        ? 0 : target === 'connection-form' ? 2 : 1, creator, openFeed, connect);
    case 'connection-options': return focus(1, creator, row('toggle', t('connections.monitor.start')), connect);
    case 'connection-explorer': return focus(0, row('search', 'luna', t('connections.explore.title')),
      row('button', t('connection.connect'), '@luna_live'));
    case 'connection-plugins':
    case 'plugin-connection': return focus(1, row('select', t('connections.tabs.servers'), t('navigation.connections')),
      row('button', t('connections.servers.test')));
    case 'automation-profiles': return focus(0, profile, row('check', tour === 'webEvents' ? bonus : t('automations.library.events')));
    case 'automation-tab-events':
    case 'automation-events':
    case 'automation-library':
      return focus(target === 'automation-tab-events' ? 0 : 1, events, row('search', filter.value), trigger);
    case 'automation-tab-actions':
    case 'automation-actions':
      if (tour === 'webVariables') return focus(0, example, row('success', hello + ' Ana'));
      return focus(target === 'automation-tab-actions' ? 0 : 1, actions, row('search', type));
    case 'automation-templates': return focus(0, row('button', t('automations.templates.title')), trigger);
    case 'automation-new-record':
      return focus(1, isAction ? actions : events,
        row('button', t(isAction ? 'automations.library.newAction' : 'automations.library.newEvent')),
        isAction ? row('check', type) : trigger);
    case 'automation-editor':
      return isAction ? focus(0, actions, row('field', type, t('automations.editor.name'))) : focus(0, trigger, filter);
    case 'event-editor-trigger': return tour === 'webEvents'
      ? focus(1, row('field', bonus, t('automations.editor.name')), trigger, row('field', t('automations.editor.disabled')))
      : focus(0, trigger, filter);
    case 'event-editor-conditions':
      if (tour === 'webEvents') return focus(1,
        row('select', t('automations.conditionPresets.chatCommand'), t('automations.conditions.templates')),
        row('field', keyword, t('automations.conditionPresets.command')), row('button', t('automations.conditions.apply')));
      if (step.id === 'quantifiers') return focus(0,
        row('select', t('automations.conditions.matchAll'), t('automations.conditions.matchMode')),
        filter, row('check', t('feed.roles.subscriber')));
      return focus(1, trigger, filter, row('select',
        t('conditionBuilder.operators.' + (triggerKey === 'like' ? 'gte' : 'eq')),
        t('conditionBuilder.operator')));
    case 'event-editor-run':
      if (step.id === 'runMode') return focus(1, row('check', 'core.log'), row('toggle', t('automations.event.random')));
      return focus(1, filter, row('check', tour === 'webEvents' ? bonus : 'core.log', t('automations.event.run')));
    case 'event-editor-cooldown': return focus(0, row('field', '30 s', t('automations.event.cooldown')),
      row('select', t('automations.event.scopeUser'), t('automations.event.scope')));
    case 'event-editor-controls': return focus(1, row('code', keyword, 'data.comment'), row('button', t('automations.editor.test')),
      row('success', t('automations.runs.ok'), t('automations.runs.columns.result')));
    case 'automation-runs': return focus(1, row('field', '12:30', t('automations.runs.columns.time')),
      row('code', 'Ana · !hello', t('automations.runs.columns.event')),
      row('success', t('automations.runs.ok'), t('automations.runs.columns.status')));
    case 'action-editor-general': return focus(0, row('field', actionName, t('automations.editor.name')), row('toggle', t('automations.editor.enabled')));
    case 'action-editor-permissions': return focus(1, row('field', type), row('button', t('automations.action.permissions')));
    case 'action-editor-settings':
      if (tour === 'webModerate') return focus(0, row('select', action.mute, action.mode), row('field', '!quiet', chat));
      if (tour === 'webBonus') return focus(0, row('select', '10', action.amount), row('metric', '1 + 10 = 11', chat));
      if (tour === 'automationActionHttp') return focus(1, row('select', 'POST'), row('code', 'https://example.invalid/events'));
      if (tour === 'automationActionMedia') return focus(1, row('field', 'intro.wav'), row('metric', '15%'), row('button', t('automations.editor.test')));
      if (tour === 'automationActionTts') return focus(0, row('select', localeNames[locale], type), row('code', hello + ' Ana'));
      return focus(0, row('code', hello + ' {{ event.user.nickname }}'),
        row('success', hello + ' Ana'));
    case 'action-editor-controls':
      if (tour === 'webModerate') return focus(0, save, row('field', '!quiet', chat), row('field', '0 s', t('automations.event.cooldown')));
      if (tour === 'webBonus') return focus(1, row('check', bonus), save, row('field', '!hello', chat));
      return focus(1, row('check', type), row('button', t('automations.editor.test')), save);
    case 'automation-tab-variables': return focus(0, row('select', t('automations.library.variables')), row('button', t('globals.add')));
    case 'automation-variables':
    case 'variables-table':
    case 'variables-toolbar':
      return focus(target === 'variables-toolbar' ? 2 : 0, row('field', 'greeting', t('globals.key')),
        row('field', hello, t('globals.value')), row('button', t('globals.save')));
    case 'plugin-tab-browse':
    case 'plugins-search':
    case 'plugin-catalog':
    case 'plugins-install':
      if (target === 'plugin-tab-browse' && tour === 'webPlugins') return focus(0, row('select', web.webPlugins),
        row('check', 'Local TTS'), row('check', 'Neural Moderation'), row('check', web.stageAlerts));
      if (target === 'plugin-catalog' && tour === 'plugin') return focus(0,
        row('select', t('plugins.catalog.installed')), row('check', web.stageAlerts));
      if (target === 'plugins-install') return focus(1, row('field', web.stageAlerts),
        row('button', t('plugins.details.permissions')), row('button', t('plugins.install.button')));
      return focus(target === 'plugin-tab-browse' ? 0 : target === 'plugins-search' ? 1 : 2,
        row('select', t('plugins.catalog.browse'), t('navigation.plugins')), row('search', web.stageAlerts),
        row('button', t('plugins.install.button')));
    case 'plugins-desktop': return focus(1, row('select', web.hotkeysTitle, web.desktopPlugins), row('button', web.downloadDesktop));
    case 'plugins-more':
    case 'plugins-rescan': return focus(target === 'plugins-more' ? 0 : 1,
      row('button', t('plugins.install.package')), row('button', t('plugins.tools.rescan')));
    case 'plugin-tab-installed': return focus(0, row('select', t('plugins.catalog.installed')), row('check', web.stageAlerts));
    case 'plugin-details': return focus(1, row('field', web.stageAlerts), row('button', t('plugins.details.permissions')));
    case 'plugin-settings': return focus(1, row('select', t('navigation.settings'), web.stageAlerts), save);
    case 'stage-projects': return focus(0, stage, row('check', web.stageSaved));
    case 'stage-message': return focus(0, row('code', gift, web.alertMessage), row('button', web.saveOverlay));
    case 'stage-players': return focus(1, stage, row('success', renderedGift, web.preview));
    case 'stage-source': return focus(1, row('code', '••••••••', 'URL'), row('button', web.copyOverlay));
    case 'stage-test': return focus(0, row('button', web.test), row('success', renderedGift, web.overlayOutput));
    case 'stage-listen': return focus(1, stage, row('toggle', web.listen));
    case 'points-rules':
    case 'points-rule-values':
    case 'points-rule-actions':
      return focus(target === 'points-rule-actions' ? 2 : target === 'points-rule-values' ? 1 : 0,
        row('field', '1', chat), row('field', '10', t('feed.filters.gift')),
        tour === 'webPoints' ? row('metric', '3 × 10 = 30', 'Ana') : row('button', t('points.rules.save')));
    case 'points-leaderboard':
    case 'rankings-list':
    case 'rankings-detail': return focus(1, row('select', t('points.leaderboard.title')), leaderboard, row('metric', '12', 'Leo'));
    case 'analytics-tab-overview':
    case 'analytics-metrics':
    case 'analytics-activity': return focus(1,
      row('select', t('analytics.ranges.today'), t('analytics.tabs.overview')),
      row('chart', '24', t('analytics.metrics.chats')), row('metric', '3', t('analytics.metrics.gifts')));
    case 'analytics-range': return focus(0, row('select', t('analytics.ranges.custom')),
      row('field', '05/01 – 05/07'));
    case 'analytics-facts': return focus(1, row('metric', '42', t('analytics.insights.bestDay')),
      row('metric', '24', t('analytics.kpi.average')));
    case 'analytics-tab-contributors':
    case 'analytics-contributors': return focus(1, row('select', t('analytics.tabs.contributors')), row('search', 'Ana'), leaderboard);
    case 'analytics-tab-sessions':
    case 'analytics-sessions': return focus(2, row('select', t('analytics.tabs.sessions')),
      row('metric', '00:24:10', '@luna_live'), row('metric', '48', t('analytics.metrics.peakViewers')));
    case 'feed-view': return focus(0, row('select', t('feed.stage.viewList')), row('field', '!hello', 'Ana'));
    case 'feed-filters': return focus(0, row('select', t('feed.filters.gift'), t('feed.filterLabel')), row('field', 'Rose', 'Ana'));
    case 'feed-stage':
    case 'feed-search':
    case 'feed-controls': return focus(target === 'feed-search' ? 1 : 2,
      row('select', chat, t('feed.filterLabel')), row('search', 'Ana'),
      target === 'feed-controls' ? row('button', t(tour === 'feedInspector' ? 'feed.inspector.title' : 'feed.pause')) : row('field', '!hello', 'Ana'));
    case 'feed-inspector': return focus(0, row('select', t('feed.inspector.viewers')), row('select', t('feed.inspector.details')));
    case 'feed-inspector-viewers': return focus(1, row('select', t('feed.viewers.filterTop')),
      row('select', t('feed.viewers.filterLikes')), leaderboard);
    case 'feed-inspector-details':
    case 'feed-inspector-profile': return focus(target === 'feed-inspector-details' ? 1 : 0,
      row('check', 'Ana', t('feed.inspector.profile')), row('field', '!hello', '12:30'),
      row('metric', '30', t('navigation.points')));
    case 'settings-sections': return focus(0, row('select', t('settings.sections.general')),
      row('select', t('settingsLayout.labels.account')));
    case 'settings-review': return focus(0, row('select', t('settingsLayout.resolution.manual'), t('settingsLayout.resolution.label')),
      row('select', t('settingsLayout.resolution.automatic')));
    case 'settings-language':
    case 'settings-appearance':
    case 'settings-motion':
    case 'settings-save':
      return focus(target === 'settings-motion' ? 2 : target === 'settings-appearance' ? 1 :
        target === 'settings-save' ? 3 : 0,
        row('select', localeNames[locale], t('settings.language.group')), row('select', web.themeSystem, web.theme),
        row('toggle', web.reducedMotion), row('button', tour === 'webSettings' ? web.savePreferences : t('automations.editor.save')));
    case 'settings-updater': return focus(1, row('select', t('settings.sections.updates')), row('button', t('plugins.catalog.checkUpdates')));
    case 'account-plan': return focus(1, row('select', t('account.plan.title')), row('metric', '1 / 3', t('account.plan.backups')));
    case 'account-summary': return focus(0, row('field', 'ana@example.test', t('account.group')), row('button', t('account.signOut')));
    case 'account-documents':
      if (step.id === 'conflict') return focus(1, row('code', 'preferences · r2 ≠ r3'), row('button', web.discardDraft));
      return focus(1, row('field', 'preferences · r2'), row('button', t('account.backup.download')),
        row('button', documentCopy[locale].importFile));
    case 'backup-excludes': return focus(1, row('select', t('account.backup.columns.contents')),
      row('check', t('navigation.automations')), row('check', t('navigation.settings')));
    case 'backup-tools': return focus(0, row('select', t('account.backup.tabCloud')), row('select', t('account.backup.tabLocal')));
    case 'backup-create': return focus(0, row('field', 'Studio-1', t('account.backup.namePlaceholder')),
      row('button', t('account.backup.createNamed')));
    case 'backup-list': return focus(tour === 'backupRestore' ? 1 : 0, row('select', 'Studio-1', t('account.backup.listTitle')),
      row('button', t('account.backup.restore')));
    case 'backup-export':
    case 'backup-import': return focus(1, row('field', 'Studio-1.json', t('account.backup.tabLocal')),
      row('button', t(target === 'backup-import' ? 'account.backup.uploadFile' : 'account.backup.downloadFile')));
    case 'diagnostics-log':
    case 'diagnostics-filters':
      return focus(target === 'diagnostics-filters' ? 0 : 1,
      row('search', 'LIVE', t('diagnostics.title')), row('field', 'TikTok LIVE', t('diagnostics.connectionFailed')));
    case 'diagnostics-actions': return focus(1, row('search', 'LIVE'), row('button', t('diagnostics.export')));
    case 'changes': return focus(1, profile, row('button', t('plugins.catalog.review')));
    case 'rankings-tabs': case 'rankings-form': case 'rankings-tab-competitions': case 'rankings-competitions':
      return focus(0, row('select', t('navigation.rankings')), leaderboard);
    default: return [];
  }
}
