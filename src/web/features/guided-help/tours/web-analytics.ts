import { defineHostedTour } from '../model/define-tour.ts';
import { guideAction } from '../model/guide-vocabulary.ts';

export default defineHostedTour({
  id: 'webAnalytics',
  route: '/analytics',
  scope: 'analytics',
  tags: ['analytics'],
  icon: 'chart',
  shape: 'custom',
  layout: [
    { id: 'summary', target: 'analytics-tab-overview', policy: 'cancel', prepareAlways: true, prepareActions: [guideAction.analytics.selectOverview] },
    { id: 'chart', target: 'analytics-activity', policy: 'skip', prepareActions: [guideAction.analytics.selectOverview] },
    { id: 'viewers', target: 'analytics-tab-contributors', policy: 'cancel', prepareAlways: true, prepareActions: [guideAction.analytics.selectContributors] },
    { id: 'sessions', target: 'analytics-tab-sessions', policy: 'cancel', prepareAlways: true, prepareActions: [guideAction.analytics.selectSessions] },
  ],
  card: {
    en: ['Review a LIVE', 'Compare chat and gift peaks before disconnecting.'],
    es: ['Analizar un directo', 'Compara los picos de chat y regalos antes de desconectar.'],
    pt: ['Analisar uma live', 'Compare os picos de chat e presentes antes de desconectar.'],
    fr: ['Analyser un LIVE', 'Comparez les pics de chat et de cadeaux avant de vous déconnecter.'],
    ja: ['配信を分析', '切断前にチャットとギフトのピークを比較します。'],
    zh: ['分析直播', '断开前对比聊天和礼物的高峰。'],
  },
  steps: {
    summary: {
      en: ['Wait for activity', 'Connect to a public LIVE. The first new event fills the overview.'],
      es: ['Espera actividad', 'Conecta un LIVE público. El resumen aparece con el primer evento nuevo.'],
      pt: ['Aguarde atividade', 'Conecte uma live pública. O primeiro evento novo preenche o resumo.'],
      fr: ['Attendre une activité', 'Rejoignez un LIVE public. Le premier événement remplit le résumé.'],
      ja: ['イベントを待つ', '公開配信に接続します。最初のイベントで概要が表示されます。'],
      zh: ['等待互动', '连接公开直播，收到首个新事件后即可看到概览。'],
    },
    chart: {
      en: ['Compare peaks', 'Switch from chats to gifts. Did both rise at the same time?'],
      es: ['Compara los picos', 'Alterna entre chat y regalos. ¿Subieron a la vez?'],
      pt: ['Compare os picos', 'Alterne entre chat e presentes. Os dois subiram juntos?'],
      fr: ['Comparer les pics', 'Passez du chat aux cadeaux. Les pics coïncident-ils ?'],
      ja: ['ピークを比較', 'チャットとギフトを切り替え、同じ時間に増えたか確認します。'],
      zh: ['对比峰值', '切换聊天和礼物图表，查看两者是否同时增长。'],
    },
    viewers: {
      en: ['Find a viewer', 'Search by handle and compare their interactions with their score in Points.'],
      es: ['Busca a un espectador', 'Busca por usuario y compara sus interacciones con el saldo en Puntos.'],
      pt: ['Busque um espectador', 'Pesquise por usuário e compare as interações com o saldo em Pontos.'],
      fr: ['Trouver un spectateur', 'Cherchez son identifiant et comparez ses interactions avec son score dans Points.'],
      ja: ['視聴者を検索', 'ユーザー名で検索し、反応数と「ポイント」の得点を比較します。'],
      zh: ['查找观众', '按用户名搜索，将互动次数与积分榜得分对比。'],
    },
    sessions: {
      en: ['Check peak viewers', 'Note the peak before disconnecting. Web analytics reset on disconnect.'],
      es: ['Revisa el máximo', 'Anota el pico de espectadores antes de desconectar. Al hacerlo se borran las estadísticas.'],
      pt: ['Confira o máximo', 'Anote o pico de espectadores antes de desconectar. A desconexão apaga as estatísticas.'],
      fr: ['Relever le pic', 'Notez le pic de spectateurs avant de vous déconnecter. La déconnexion efface les statistiques.'],
      ja: ['最大視聴者数を確認', '切断すると統計が消えるため、先に最大視聴者数を控えます。'],
      zh: ['查看观众峰值', '断开前记下最高观众数。断开后统计会清空。'],
    },
  },
});
