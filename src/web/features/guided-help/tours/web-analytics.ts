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
    en: ['Read a LIVE session', 'Find activity peaks, compare viewers and understand an empty dashboard.'],
    es: ['Analizar un directo', 'Encuentra picos de actividad, compara espectadores y descubre por qué el panel puede estar vacío.'],
    pt: ['Analisar uma LIVE', 'Identifique picos de atividade, compare espectadores e entenda por que o painel está vazio.'],
    fr: ['Analyser un direct', 'Repérez les pics d’activité, comparez les spectateurs et comprenez pourquoi le tableau est vide.'],
    ja: ['LIVE セッションを分析', '反応のピークや視聴者ごとの違いを確認し、画面が空のときの対処法を学びます。'],
    zh: ['分析一场直播', '找到互动高峰，对比观众，了解为什么面板可能没有数据。'],
  },
  steps: {
    summary: {
      en: ['Check the current broadcast', 'An empty dashboard needs a public channel and at least one new event. Connect from Connections, wait for activity in Live feed, then return here.'],
      es: ['Comprueba la emisión actual', 'El resumen necesita un canal público y al menos un evento nuevo. Conecta desde Conexiones, espera a ver actividad en el Feed en vivo y vuelve aquí.'],
      pt: ['Confira a transmissão atual', 'O resumo precisa de um canal público e de pelo menos um evento novo. Conecte em Conexões, aguarde atividade no feed ao vivo e volte aqui.'],
      fr: ['Vérifiez le direct en cours', 'Le tableau attend une chaîne publique et un premier événement. Connectez une chaîne depuis Connexions, attendez une activité dans le flux puis revenez ici.'],
      ja: ['現在の配信を確認', '何も表示されない場合は「接続」で公開配信に接続します。ライブフィードに新しいイベントが届いてから、この画面に戻ります。'],
      zh: ['检查当前直播', '空面板需要连接公开频道并收到新事件。请先在连接页连接，等实时动态中出现活动后再回来。'],
    },
    chart: {
      en: ['Compare the peaks', 'Switch between chat and gifts on the chart. Look for a time when both rose. Gift counts include the final quantity of each streak.'],
      es: ['Compara los picos', 'Alterna entre chat y regalos en el gráfico. Busca cuándo subieron ambos. Los regalos incluyen la cantidad final de cada racha.'],
      pt: ['Compare os picos', 'Alterne entre chat e presentes no gráfico. Descubra quando ambos subiram. Os presentes incluem a quantidade final de cada sequência.'],
      fr: ['Comparez les pics', 'Passez du chat aux cadeaux sur le graphique. Repérez quand les deux augmentent. Les cadeaux comprennent la quantité finale de chaque série.'],
      ja: ['ピークを比較', 'グラフをチャットとギフトで切り替え、両方が増えた時間を探します。連続ギフトは最後に確定した個数で集計されます。'],
      zh: ['比较互动高峰', '切换聊天和礼物图表，找到两者同时上升的时间。连续送礼按最后确认的数量统计。'],
    },
    viewers: {
      en: ['Trace a viewer’s activity', 'When data arrives, search by handle and sort the columns. The interaction count adds chats, gifts, likes and shares. Compare it with the weighted score in Points.'],
      es: ['Consulta la actividad de un espectador', 'Cuando lleguen datos, busca por usuario y ordena las columnas. Las interacciones suman mensajes, regalos, me gusta y compartidos. Compara con la puntuación de Puntos.'],
      pt: ['Confira a atividade individual', 'Quando houver dados, busque pelo usuário e ordene as colunas. As interações somam mensagens, presentes, curtidas e compartilhamentos. Compare com o placar em Pontos.'],
      fr: ['Suivez un spectateur', 'Une fois les données reçues, recherchez un identifiant et triez les colonnes. Les interactions additionnent messages, cadeaux, mentions J’aime et partages. Comparez le score dans Points.'],
      ja: ['視聴者の反応を確認', 'データが届いたらユーザー名で検索し、列を並べ替えます。反応数はチャット、ギフト、いいね、シェアの合計です。ポイント画面の得点と比べます。'],
      zh: ['查看单个观众的活动', '收到数据后，按用户名搜索并排序。互动数为消息、礼物、点赞和分享的总和。可与积分页的加权分数比较。'],
    },
    sessions: {
      en: ['Review before disconnecting', 'Check the current session’s start time and peak viewers here. Disconnecting clears web analytics. Review the figures before switching creators.'],
      es: ['Revisa antes de desconectar', 'Consulta la hora de inicio y el pico de espectadores del directo actual. Al desconectar se borran las analíticas web. Revisa las cifras antes de cambiar de creador.'],
      pt: ['Revise antes de desconectar', 'Confira o início e o pico de espectadores da LIVE atual. Desconectar limpa as análises da web. Confira os números antes de trocar de criador.'],
      fr: ['Vérifiez avant de quitter', 'Consultez le début de la session et le pic de spectateurs. La déconnexion efface les statistiques web. Vérifiez les chiffres avant de changer de créateur.'],
      ja: ['切断する前に確認', '現在の配信の開始時刻と最大視聴者数を確認します。切断するとウェブ版の統計は消えるため、配信者を切り替える前に確認します。'],
      zh: ['断开前核对数据', '在这里查看当前直播开始时间和在线人数峰值。断开连接后网页统计会清空，请先核对再换主播。'],
    },
  },
});
