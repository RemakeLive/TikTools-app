import type { DemoLocale } from '../scenarios.ts';
import type { ShowcaseStepId } from './script.ts';

/** Tooltip text: one short line per step, so it never competes with the UI it points at. */
export const showcaseCopy: Record<DemoLocale, Record<ShowcaseStepId, string>> = {
  en: { feed: 'Events arrive in real time', inspector: 'Open any viewer’s profile', automation: 'Turn events into actions', points: 'Points update with every event', alerts: 'Quick template · Stage Alerts' },
  es: { feed: 'Los eventos llegan en tiempo real', inspector: 'Abre el perfil de cualquier espectador', automation: 'Convierte eventos en acciones', points: 'Los puntos cambian con cada evento', alerts: 'Plantilla rápida · Stage Alerts' },
  pt: { feed: 'Os eventos chegam em tempo real', inspector: 'Abra o perfil de qualquer espectador', automation: 'Transforme eventos em ações', points: 'Os pontos mudam a cada evento', alerts: 'Modelo rápido · Stage Alerts' },
  fr: { feed: 'Les événements arrivent en direct', inspector: 'Ouvrez le profil d’un spectateur', automation: 'Transformez les événements en actions', points: 'Les points évoluent à chaque événement', alerts: 'Modèle rapide · Stage Alerts' },
  zh: { feed: '事件实时到达', inspector: '打开任意观众的资料', automation: '把事件变成动作', points: '积分随每个事件更新', alerts: '快速模板 · Stage Alerts' },
  ja: { feed: 'イベントがリアルタイムで届く', inspector: '視聴者のプロフィールを開く', automation: 'イベントをアクションに変える', points: 'イベントごとにポイントが更新される', alerts: 'クイックテンプレート · Stage Alerts' },
};
