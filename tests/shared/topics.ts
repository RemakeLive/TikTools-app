/** Event topics pushed by the host and delivered through `control.onTopic`. */
export const TOPIC = {
  creatorChanged: 'creator.changed',
  liveUiEvent: 'live.ui-event',
  roomStats: 'room.stats',
  liveConnected: 'live.connected',
  liveDisconnected: 'live.disconnected',
  livePlatformSession: 'live.platform.session',
  liveEvent: 'live.event',
  pointsChanged: 'points.changed',
  pluginEvent: 'plugin.event',
  workflowChanged: 'workflow.changed',
  automationLibraryCommand: 'automation.library.command',
  liveLikesRanking: 'live.likes-ranking',
  rankingUpdated: 'ranking.updated',
  eventGap: 'event.gap',
} as const;
export type Topic = (typeof TOPIC)[keyof typeof TOPIC];
