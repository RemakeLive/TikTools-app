import type { RankingDefinition } from '@/entities/ranking/types.ts';

/** i18n keys for native metrics; plugin and custom metrics keep their technical name. */
const metricNames: Record<string, string> = {
  'live.like|like.count': 'likes', 'live.like|event.count': 'likePackets',
  'live.gift|gift.diamonds': 'giftDiamonds', 'live.gift|gift.count': 'giftCount', 'live.gift|event.count': 'giftPackets',
  'live.share|share.count': 'shares', 'live.share|event.count': 'shareEvents',
  'live.follow|event.count': 'follows', 'live.social|event.count': 'social', 'live.chat|event.count': 'chat',
  'live.join|event.count': 'joins', 'points.awarded|points.delta': 'points', 'competition.vote|event.count': 'votes',
  'plugin.event|event.count': 'pluginEvents', 'plugin.event|value': 'pluginValue',
};

/** Quick-add sources offered first in the ranking editor. */
export const presetMetrics = ['live.gift|gift.diamonds', 'live.like|like.count', 'live.share|share.count', 'live.follow|event.count', 'live.chat|event.count', 'points.awarded|points.delta'];

type Translate = (key: string, values?: Record<string, unknown>) => string;

export function metricLabel(t: Translate, source: string, metric: string): string {
  const name = metricNames[`${source}|${metric}`];
  return name ? t(`rankingsPage.metrics.${name}`) : `${source} · ${metric}`;
}

export function rankingSummary(t: Translate, definition: RankingDefinition): string {
  const window = definition.window;
  const period = window.type === 'rolling' ? t('rankingsPage.windows.rolling', { seconds: Math.round(window.durationMs / 1000) }) : t(`rankingsPage.windows.${window.type}`);
  const sources = definition.sources.map((source) => metricLabel(t, source.source, source.metric)).join(' + ');
  return `${sources} · ${t(`rankingsPage.groups.${definition.groupBy}`)} · ${period}`;
}
