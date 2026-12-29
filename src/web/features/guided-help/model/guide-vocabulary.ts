/**
 * Names a page registers with `registerGuideActions` and that tours or the demo showcase call.
 * One definition keeps the registering page, tour layouts and the showcase script from drifting.
 */
export const guideScope = {
  feed: 'feed',
  automations: 'automations',
  points: 'points',
  plugins: 'plugins',
  analytics: 'analytics',
} as const;

export const guideAction = {
  settings: { selectGeneral: 'settings.selectGeneral' },
  account: {
    selectCloud: 'account.selectCloud', selectLocal: 'account.selectLocal',
    showProfile: 'account.showProfile', showDocuments: 'account.showDocuments',
  },
  rankings: {
    selectRankings: 'rankings.selectRankings',
    selectCompetitions: 'rankings.selectCompetitions',
  },
  feed: {
    showTools: 'feed.showTools',
    showSearch: 'feed.showSearch',
    hideTools: 'feed.hideTools',
    closeInspector: 'feed.closeInspector',
    openInspector: 'feed.openInspector',
    showViewers: 'feed.showViewers',
    showEvent: 'feed.showEvent',
    showViewer: 'feed.showViewer',
  },
  analytics: {
    selectOverview: 'analytics.selectOverview',
    selectContributors: 'analytics.selectContributors',
    selectSessions: 'analytics.selectSessions',
  },
  plugins: {
    showCatalog: 'plugins.showCatalog',
    search: 'plugins.search',
    openResult: 'plugins.openResult',
    openInstalled: 'plugins.openInstalled',
    showSettings: 'plugins.showSettings',
    showConnection: 'plugins.showConnection',
  },
  automation: {
    selectEvents: 'automation.selectEvents',
    selectActions: 'automation.selectActions',
    selectVariables: 'automation.selectVariables',
    openEvent: 'automation.openEvent',
    createChatEvent: 'automation.createChatEvent',
    openAction: 'automation.openAction',
    revealActionField: 'automation.revealActionField',
  },
} as const;
