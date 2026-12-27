/** Automation action type ids. */
export const ACTION_TYPE = {
  coreLog: 'core.log',
  overlayShowAlert: 'overlay.show-alert',
  coreDelay: 'core.delay',
  corePoints: 'core.points',
  corePointsSubtract: 'core.points.subtract',
  coreCode: 'core.code',
  coreFetch: 'core.fetch',
  deckScene: 'deck.scene',
  demoTts: 'demo.tts',
} as const;
export type ActionType = (typeof ACTION_TYPE)[keyof typeof ACTION_TYPE];
