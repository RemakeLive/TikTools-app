import { handleQuery, includesSearchText } from '@/shared/lib/search-text.ts';
import type { GiftCatalogEntry, UiEvent, ViewerRecord } from '../../../shared/messages.ts';
import type { AutomationEventType, JsonObject } from '../../../automation/types.ts';
import type { DemoLocale } from '../scenarios.ts';
import roseUrl from '../assets/rose-128.png';

// All identities and activity are fictional and repeat deterministically.
const audience = [
  { uniqueId: 'luna', nickname: 'Luna', points: 120, totalChats: 40, totalCoins: 10, totalLikes: 5, totalShares: 1, isSubscriber: true },
  { uniqueId: 'milo', nickname: 'Milo', points: 85, totalChats: 18, totalCoins: 5, totalLikes: 30, totalShares: 2, isSubscriber: false },
  { uniqueId: 'sofia', nickname: 'Sofía', points: 64, totalChats: 12, totalCoins: 8, totalLikes: 15, totalShares: 1, isSubscriber: false },
  { uniqueId: 'kai', nickname: 'Kai', points: 42, totalChats: 9, totalCoins: 3, totalLikes: 20, totalShares: 1, isSubscriber: true },
  { uniqueId: 'nora', nickname: 'Nora', points: 28, totalChats: 6, totalCoins: 2, totalLikes: 10, totalShares: 0, isSubscriber: false },
  { uniqueId: 'leo', nickname: 'Leo', points: 15, totalChats: 3, totalCoins: 1, totalLikes: 8, totalShares: 0, isSubscriber: false },
] as const;
// Fictional creators reuse the same handles and room IDs as simulated connections.
export function demoRooms(keyword: string) {
  const search = handleQuery(keyword);
  return audience.slice(0, 4).map(({ uniqueId, nickname }, index) => ({
    uniqueId, nickname, roomId: `demo-room-${uniqueId}`, title: `${nickname} LIVE`, viewers: 96 - index * 23,
  })).filter(room => includesSearchText(search, room.uniqueId, room.title));
}

type ViewerId = typeof audience[number]['uniqueId'];
const moderators = new Set<ViewerId>(['milo']);
export function demoViewers(at: number): ViewerRecord[] {
  return audience.map((viewer, index) => ({ ...viewer, userId: `demo-viewer-${index + 1}`, level: Math.floor(viewer.points / 100) + 1, firstSeen: at - (index + 1) * 86400000, lastSeen: at }));
}
export const demoGifts: readonly GiftCatalogEntry[] = [
  { id: 'demo-rose', name: 'Rose', diamondCount: 1, iconUrl: roseUrl },
  { id: 'demo-heart', name: 'Finger Heart', diamondCount: 5 },
  { id: 'demo-galaxy', name: 'Galaxy', diamondCount: 1000 },
];

type Activity = { viewer: ViewerId } & (
  { type: 'chat'; message: number } | { type: 'gift' | 'like'; count: number } | { type: 'join' | 'follow' | 'share' }
);
const activity: readonly Activity[] = [
  { viewer: 'luna', type: 'chat', message: 0 },
  { viewer: 'milo', type: 'like', count: 12 },
  { viewer: 'sofia', type: 'gift', count: 1 },
  { viewer: 'kai', type: 'chat', message: 1 },
  { viewer: 'nora', type: 'join' },
  { viewer: 'leo', type: 'follow' },
  { viewer: 'milo', type: 'chat', message: 2 },
  { viewer: 'luna', type: 'like', count: 5 },
  { viewer: 'nora', type: 'gift', count: 3 },
  { viewer: 'sofia', type: 'chat', message: 3 },
  { viewer: 'kai', type: 'share' },
  { viewer: 'leo', type: 'chat', message: 4 },
  { viewer: 'nora', type: 'like', count: 20 },
  { viewer: 'milo', type: 'gift', count: 2 },
  { viewer: 'luna', type: 'chat', message: 1 },
  { viewer: 'sofia', type: 'follow' },
  { viewer: 'kai', type: 'gift', count: 5 },
  { viewer: 'leo', type: 'like', count: 8 },
  { viewer: 'nora', type: 'chat', message: 5 },
  { viewer: 'milo', type: 'share' },
  { viewer: 'sofia', type: 'like', count: 15 },
  { viewer: 'kai', type: 'join' },
  { viewer: 'leo', type: 'gift', count: 1 },
  { viewer: 'luna', type: 'chat', message: 6 },
];
export const DEMO_ACTIVITY_LENGTH = activity.length;

export function firstActivityData(type: string, locale: DemoLocale): JsonObject | undefined {
  const index = activity.findIndex(entry => 'live.' + entry.type === type);
  return index < 0 ? undefined : demoActivity(index + 1, locale).data;
}
const comments: Record<DemoLocale, readonly string[]> = {
  en: ['Hello RemakeLive Studio!', '!hello', 'Hello from Lima 👋', 'How do I set up audience points?', 'Great stream ✨', 'Let’s reach the goal!', 'Thanks for joining us 🌹'],
  es: ['Hello RemakeLive Studio!', '!hello', 'Saludos desde Lima 👋', '¿Cómo configuro los puntos?', 'Qué buen directo ✨', '¡Vamos por la meta!', 'Gracias por acompañarnos 🌹'],
  pt: ['Hello RemakeLive Studio!', '!hello', 'Olá de Lima 👋', 'Como configuro os pontos?', 'Que ótima live ✨', 'Vamos alcançar a meta!', 'Obrigado por estar aqui 🌹'],
  fr: ['Hello RemakeLive Studio!', '!hello', 'Bonjour de Lima 👋', 'Comment configurer les points ?', 'Super direct ✨', 'Atteignons l’objectif !', 'Merci d’être là 🌹'],
  zh: ['Hello RemakeLive Studio!', '!hello', '来自利马的问候 👋', '如何设置观众积分？', '直播真精彩 ✨', '一起达成目标！', '感谢大家的陪伴 🌹'],
  ja: ['Hello RemakeLive Studio!', '!hello', 'リマからこんにちは 👋', 'ポイントはどう設定しますか？', '楽しい配信です ✨', '目標を達成しましょう！', 'ご参加ありがとうございます 🌹'],
};

export function demoActivity(tick: number, locale: DemoLocale): { event: UiEvent; data: JsonObject; type: AutomationEventType } {
  const entry = activity[(tick - 1) % activity.length];
  if (entry === undefined) throw new Error('Demo activity schedule is empty.');
  const viewer = audience.find((user) => user.uniqueId === entry.viewer);
  if (viewer === undefined) throw new Error(`Demo audience is missing viewer ${entry.viewer}.`);
  const msgId = `demo-message-${tick}`;
  const event: UiEvent = { kind: 'chat', author: viewer.uniqueId, nickname: viewer.nickname, isSubscriber: viewer.isSubscriber, isModerator: moderators.has(viewer.uniqueId), text: '', msgId, correlationId: msgId, feedCursor: tick, roomId: 'demo-room', creatorId: 'demo_creator', sourceType: `live.${entry.type}` };
  const common = { msgId, isHistory: false, method: `demo.${entry.type}` };
  let data: JsonObject;
  if (entry.type === 'chat') {
    event.text = comments[locale][entry.message] ?? '';
    data = { ...common, comment: event.text };
  } else if (entry.type === 'gift') {
    event.kind = 'gift'; event.text = 'Rose'; event.i18nKey = 'giftSent';
    event.giftDetails = { giftId: 'demo-rose', name: 'Rose', count: entry.count, diamonds: entry.count, imageUrl: roseUrl, groupId: `demo-gift-${tick}`, repeatEnd: true, streakable: true };
    data = { ...common, giftId: 'demo-rose', giftName: 'Rose', giftIconUrl: roseUrl, diamondCount: 1, repeatCount: entry.count, comboCount: entry.count, groupId: `demo-gift-${tick}`, repeatEnd: true, streakable: true, aggregation: { cumulative: entry.count, increment: entry.count, diamonds: entry.count } };
  } else if (entry.type === 'like') {
    event.kind = 'like'; event.text = `${entry.count} likes`; event.i18nKey = 'likeSent'; event.likeCount = entry.count;
    data = { ...common, count: entry.count };
  } else if (entry.type === 'join') {
    event.kind = 'member'; event.text = 'Joined the LIVE'; event.i18nKey = 'joinedLive';
    data = { ...common, action: 1, memberCount: audience.length };
  } else {
    event.kind = 'social'; event.text = entry.type === 'follow' ? 'Followed the creator' : 'Shared the LIVE'; event.i18nKey = entry.type === 'follow' ? 'followedCreator' : 'sharedLive';
    data = { ...common, action: entry.type === 'follow' ? 1 : 3, followCount: entry.type === 'follow' ? 1 : 0, shareCount: entry.type === 'share' ? 1 : 0 };
  }
  return { event, data, type: `live.${entry.type}` };
}
