import { normalizeLocale, type Locale } from '@/shared/i18n/supported-locales.ts';

const labels = {
  en: {
    session: 'These statistics reset when you disconnect.',
    all: 'View all',
    noSamples: 'No activity for this metric in the selected period.',
    hourlyPeak: 'Highest viewer count in each hour across the selected days.',
    estimates: 'Chat, like and gift counts are estimated from hourly totals.',
    share: 'Ranking share',
  },
  es: {
    session: 'Estas estadísticas se reinician al desconectar el canal.',
    all: 'Ver todos',
    noSamples: 'No hay actividad para esta métrica en el período seleccionado.',
    hourlyPeak: 'Máximo de espectadores por hora entre los días seleccionados.',
    estimates: 'Los mensajes, Me gusta y regalos se estiman con los totales por hora.',
    share: '% del ranking',
  },
  fr: {
    session: 'Ces statistiques sont réinitialisées à la déconnexion.',
    all: 'Tout voir',
    noSamples: 'Aucune activité pour cette mesure sur la période sélectionnée.',
    hourlyPeak: 'Pic de spectateurs par heure sur les jours sélectionnés.',
    estimates: 'Les messages, mentions J’aime et cadeaux sont estimés par heure.',
    share: 'Part du classement',
  },
  pt: {
    session: 'Estas estatísticas são zeradas ao desconectar o canal.',
    all: 'Ver todos',
    noSamples: 'Nenhuma atividade nesta métrica no período selecionado.',
    hourlyPeak: 'Pico de espectadores por hora nos dias selecionados.',
    estimates: 'Mensagens, curtidas e presentes são estimados pelos totais por hora.',
    share: '% do ranking',
  },
  ja: {
    session: '接続を切ると統計はリセットされます。',
    all: 'すべて表示',
    noSamples: '選択した期間にはこの指標のデータがありません。',
    hourlyPeak: '選択期間の時間帯ごとの最大視聴者数です。',
    estimates: 'チャット、いいね、ギフトの件数は時間別の集計による推定値です。',
    share: 'ランキング内の割合',
  },
  zh: {
    session: '断开连接后，这些统计数据将重置。',
    all: '查看全部',
    noSamples: '所选时段内此指标暂无活动。',
    hourlyPeak: '所选日期内各时段的观众峰值。',
    estimates: '聊天、点赞和礼物数根据每小时的统计估算。',
    share: '排名内占比',
  },
} satisfies Record<Locale, Record<string, string>>;

export function analyticsCopy(locale: string) {
  return labels[normalizeLocale(locale) ?? 'en'];
}
