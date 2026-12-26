import type { DemoLocale } from '../scenarios.ts';
import type { ShowcaseStepId } from './script.ts';

/** Tooltip text: one short line per step, so it never competes with the UI it points at. */
export const showcaseCopy: Record<DemoLocale, Record<ShowcaseStepId, string>> = {
  en: { feed: 'Events arrive in real time', inspector: 'Open any viewer’s profile', automation: 'Turn events into actions', points: 'Points update with every event', alerts: 'Open Stage Alerts to install and test alerts' },
  es: { feed: 'Los eventos llegan en tiempo real', inspector: 'Abre el perfil de cualquier espectador', automation: 'Convierte eventos en acciones', points: 'Los puntos cambian con cada evento', alerts: 'Abre Stage Alerts para instalar y probar alertas' },
  pt: { feed: 'Os eventos chegam em tempo real', inspector: 'Abra o perfil de qualquer espectador', automation: 'Transforme eventos em ações', points: 'Os pontos mudam a cada evento', alerts: 'Abra Stage Alerts para instalar e testar alertas' },
  fr: { feed: 'Les événements arrivent en direct', inspector: 'Ouvrez le profil d’un spectateur', automation: 'Transformez les événements en actions', points: 'Les points évoluent à chaque événement', alerts: 'Ouvrez Stage Alerts pour installer et tester les alertes' },
  zh: { feed: '事件实时到达', inspector: '打开任意观众的资料', automation: '把事件变成动作', points: '积分随每个事件更新', alerts: '打开 Stage Alerts，安装并测试提醒' },
  ja: { feed: 'イベントがリアルタイムで届く', inspector: '視聴者のプロフィールを開く', automation: 'イベントをアクションに変える', points: 'イベントごとにポイントが更新される', alerts: 'Stage Alerts を開いてインストールし、通知をテスト' },
};
