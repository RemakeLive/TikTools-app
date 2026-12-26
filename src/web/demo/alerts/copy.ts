import type { DemoLocale } from '../scenarios.ts';

export const alertCopy = {
  en: {
    title: 'Configure alerts', gift: 'Gift', follow: 'Follow', chat: 'Chat', winner: 'Winner',
    giftText: '{name} sent {gift}!', followText: 'Welcome, {name}!', failed: 'Could not load or save alerts. Reopen the editor.',
  },
  es: {
    title: 'Configurar alertas', gift: 'Regalo', follow: 'Seguidor', chat: 'Chat', winner: 'Ganador',
    giftText: '¡{name} envió {gift}!', followText: '¡Bienvenido, {name}!', failed: 'No se pudieron cargar o guardar las alertas. Vuelve a abrir el editor.',
  },
  pt: {
    title: 'Configurar alertas', gift: 'Presente', follow: 'Seguidor', chat: 'Chat', winner: 'Vencedor',
    giftText: '{name} enviou {gift}!', followText: 'Boas-vindas, {name}!', failed: 'Erro ao carregar ou salvar. Abra o editor novamente.',
  },
  fr: {
    title: 'Configurer les alertes', gift: 'Cadeau', follow: 'Abonnement', chat: 'Chat', winner: 'Gagnant',
    giftText: '{name} a envoyé {gift} !', followText: 'Bienvenue, {name} !', failed: 'Échec de lecture ou de sauvegarde. Rouvrez l’éditeur.',
  },
  zh: {
    title: '配置提醒', gift: '礼物', follow: '关注', chat: '聊天', winner: '获胜者',
    giftText: '{name} 送出了 {gift}！', followText: '欢迎 {name}！', failed: '无法加载或保存提醒，请重新打开编辑器。',
  },
  ja: {
    title: 'アラート設定', gift: 'ギフト', follow: 'フォロー', chat: 'チャット', winner: '優勝者',
    giftText: '{name} が {gift} を送りました！', followText: 'ようこそ、{name}！', failed: '読み込みまたは保存に失敗しました。もう一度開いてください。',
  },
} as const satisfies Record<DemoLocale, Record<string, string>>;
