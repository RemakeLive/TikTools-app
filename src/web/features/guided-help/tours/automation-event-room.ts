import { automationGuideCopy, defineTour } from '../model/define-tour.ts';
import { guideScope } from '../model/guide-vocabulary.ts';

export default defineTour({
  id: 'automationEventRoom',
  version: 1,
  route: '/automations',
  scope: guideScope.automations,
  tags: ['events'],
  icon: 'users',
  shape: 'event',
  steps: {
    eventsTab: {
      es: ['Elige un evento de sala', 'Prueba un saludo cuando entre un espectador.'],
      en: ['Choose a room event', 'Try a welcome message when a viewer joins.'],
      pt: ['Escolha o evento da sala', 'Teste uma saudação para quem entrar.'],
      fr: ['Choisir un événement', 'Essayez un message d’accueil à l’arrivée d’un spectateur.'],
      ja: ['ルームイベントを選択', '視聴者が入室したときの挨拶を例にします。'],
      zh: ['选择直播间事件', '以观众进入直播间时显示欢迎提示为例。'],
    },
    events: {
      es: ['Revisa los saludos', 'Busca saludos repetidos con el mismo disparador.'],
      en: ['Review welcomes', 'Check for duplicate greetings on the same trigger.'],
      pt: ['Revise as saudações', 'Procure saudações repetidas com o mesmo gatilho.'],
      fr: ['Vérifier les messages', 'Repérez les messages d’accueil en double sur le même déclencheur.'],
      ja: ['挨拶を確認', '同じトリガーの挨拶が重複していないか確認します。'],
      zh: ['检查欢迎提示', '检查同一触发器是否有重复欢迎提示。'],
    },
    newRecord: automationGuideCopy.newEvent,
    linkedActions: automationGuideCopy.linkedActions,
    trigger: {
      es: ['Elige live.join', 'Selecciona live.join para detectar entradas a la sala.'],
      en: ['Choose live.join', 'Select live.join to react when a viewer enters the room.'],
      pt: ['Escolha live.join', 'Use live.join para detectar entradas na sala.'],
      fr: ['Choisir live.join', 'Sélectionnez live.join pour détecter les entrées dans le salon.'],
      ja: ['live.join を選択', '入室時に反応する live.join を選びます。'],
      zh: ['选择 live.join', '使用 live.join 检测观众进入直播间。'],
    },
    conditions: {
      es: ['Filtra las entradas', 'En salas concurridas, limita el saludo por rol o estado de seguidor.'],
      en: ['Filter arrivals', 'Limit greetings by role or follower status in busy rooms.'],
      pt: ['Filtre as entradas', 'Em salas cheias, limite saudações por função ou status de seguidor.'],
      fr: ['Filtrer les arrivées', 'En cas d’affluence, limitez l’accueil par rôle ou statut d’abonné.'],
      ja: ['入室を絞り込む', '人が多い場合は役割やフォロー状況で挨拶を制限します。'],
      zh: ['筛选进场观众', '人多时可按角色或关注状态限制欢迎提示。'],
    },
  },
  card: {
      es: ['Eventos de sala', 'Entradas, estadísticas y ciclo de vida de la conexión.'],
      en: ['Room events', 'Joins, stats and the connection lifecycle.'],
      pt: ['Eventos de sala', 'Entradas, estatísticas e ciclo de vida da conexão.'],
      fr: ['Événements de salle', 'Entrées, statistiques et cycle de la connexion.'],
      ja: ['ルームイベント', '入室、統計、接続のライフサイクル。'],
      zh: ['房间事件', '进入、统计和连接生命周期。'],
    },
});
