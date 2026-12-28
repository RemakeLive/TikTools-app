import { defineHostedTour } from '../model/define-tour.ts';
import { guideAction } from '../model/guide-vocabulary.ts';

const events = [guideAction.automation.selectEvents];
const chat = [guideAction.automation.createChatEvent];

export default defineHostedTour({
  id: 'webEvents',
  route: '/automations',
  scope: 'automations',
  tags: ['events'],
  icon: 'zap',
  shape: 'custom',
  layout: [
    { id: 'profile', target: 'automation-profiles', policy: 'cancel', prepareAlways: true, prepareActions: events },
    { id: 'new', target: 'automation-new-record', policy: 'cancel', prepareAlways: true, prepareActions: events },
    { id: 'trigger', target: 'event-editor-trigger', policy: 'cancel', prepareAlways: true, prepareActions: chat },
    { id: 'filter', target: 'event-editor-conditions', policy: 'cancel', prepareAlways: true, prepareActions: chat },
    { id: 'action', target: 'event-editor-run', policy: 'cancel', prepareAlways: true, prepareActions: chat },
    { id: 'delay', target: 'event-editor-cooldown', policy: 'cancel', prepareAlways: true, prepareActions: chat },
    { id: 'verify', target: 'event-editor-controls', policy: 'cancel', prepareAlways: true, prepareActions: chat },
  ],
  card: {
    en: ['Create a !hello command', 'Reward a chat message once per viewer every 30 seconds.'],
    es: ['Crear el comando !hello', 'Premia un saludo por espectador cada 30 segundos.'],
    pt: ['Criar o comando !hello', 'Premie uma saudação por espectador a cada 30 segundos.'],
    fr: ['Créer la commande !hello', 'Accordez un bonus par spectateur toutes les 30 secondes.'],
    ja: ['!hello コマンドを作成', '視聴者ごとに30秒に1回、挨拶にボーナスを付けます。'],
    zh: ['创建 !hello 指令', '每位观众每 30 秒可领取一次问候奖励。'],
  },
  steps: {
    profile: {
      en: ['Check the profile', 'Use the profile where you saved the bonus action.'],
      es: ['Elige el perfil', 'Usa el perfil donde guardaste la acción de puntos extra.'],
      pt: ['Escolha o perfil', 'Use o perfil em que salvou a ação de pontos extras.'],
      fr: ['Choisir le profil', 'Utilisez le profil où vous avez enregistré l’action de bonus.'],
      ja: ['プロフィールを選択', 'ボーナスのアクションを保存したプロフィールを使います。'],
      zh: ['选择配置', '选择之前保存了额外积分操作的那份配置。'],
    },
    new: {
      en: ['New event', 'Next opens a disabled draft. Nothing runs or saves automatically.'],
      es: ['Nuevo evento', 'Siguiente abre un borrador desactivado. Tú decides cuándo guardarlo.'],
      pt: ['Novo evento', 'Avançar abre um rascunho desativado. Você decide quando salvar.'],
      fr: ['Nouvel événement', 'Suivant ouvre un brouillon désactivé. Vous décidez quand l’enregistrer.'],
      ja: ['新規イベント', '「次へ」で無効の下書きが開きます。自動保存はされません。'],
      zh: ['新建事件', '下一步会打开停用的草稿。由你决定何时保存。'],
    },
    trigger: {
      en: ['Someone comments', 'Name the rule “Hello bonus” and keep it disabled for testing.'],
      es: ['Alguien comenta', 'Llama a la regla «Premio al saludo» y déjala desactivada para probarla.'],
      pt: ['Alguém comenta', 'Dê à regra o nome “Bônus de saudação” e mantenha-a desativada para o teste.'],
      fr: ['Quand quelqu’un commente', 'Nommez la règle « Bonus de bienvenue ». Laissez-la désactivée pour le test.'],
      ja: ['コメントを受信', 'ルール名を「挨拶ボーナス」にし、テスト中は無効のままにします。'],
      zh: ['有人评论', '将规则命名为“问候奖励”，测试时保持停用。'],
    },
    filter: {
      en: ['Filter for !hello', 'Under Templates, choose Specific command and apply !hello.'],
      es: ['Filtra por !hello', 'En Plantillas, elige «Comando específico» y aplica !hello.'],
      pt: ['Filtre por !hello', 'Em Modelos, escolha “Comando específico” e aplique !hello.'],
      fr: ['Filtrer sur !hello', 'Dans les modèles, choisissez « Commande précise » et appliquez !hello.'],
      ja: ['!hello で絞り込む', 'テンプレートの「特定のコマンド」に !hello を指定します。'],
      zh: ['筛选 !hello', '在模板中选择“指定命令”并应用 !hello。'],
    },
    action: {
      en: ['Link the bonus', 'Check your saved bonus action. Clear the search if it’s missing.'],
      es: ['Vincula el premio', 'Marca la acción de puntos extra. Si falta, borra la búsqueda.'],
      pt: ['Vincule o bônus', 'Marque a ação de pontos extras. Se ela não aparecer, limpe a busca.'],
      fr: ['Associer le bonus', 'Cochez l’action de bonus. Si elle manque, effacez la recherche.'],
      ja: ['報酬を選択', 'ボーナスのアクションにチェックします。見つからない場合は検索欄を空にします。'],
      zh: ['关联奖励', '勾选额外积分操作。找不到时请清空搜索框。'],
    },
    delay: {
      en: ['Limit repeats', 'Set a 30-second cooldown per viewer so others can still earn points.'],
      es: ['Limita repeticiones', 'Elige 30 segundos de espera por espectador. Los demás podrán seguir ganando puntos.'],
      pt: ['Limite repetições', 'Defina um intervalo de 30 segundos por espectador. Os outros ainda podem pontuar.'],
      fr: ['Limiter les répétitions', 'Fixez le délai à 30 secondes par spectateur pour que les autres puissent jouer.'],
      ja: ['連続付与を制限', '待機時間を視聴者ごとに30秒に設定します。他の視聴者は参加できます。'],
      zh: ['限制重复领取', '将冷却时间设为每位观众 30 秒，其他人仍可得分。'],
    },
    verify: {
      en: ['Test before enabling', 'Try !hello Ana and !helloworld in data.comment. Only the first should match.'],
      es: ['Prueba antes de activar', 'Prueba !hello Ana y !helloworld en data.comment. Solo el primero debe coincidir.'],
      pt: ['Teste antes de ativar', 'Teste !hello Ana e !helloworld em data.comment. Só o primeiro deve corresponder.'],
      fr: ['Tester avant d’activer', 'Essayez !hello Ana puis !helloworld dans data.comment. Seul le premier doit correspondre.'],
      ja: ['有効にする前にテスト', 'data.comment に !hello Ana と !helloworld を順に入れ、最初の例だけが一致するか確認します。'],
      zh: ['启用前测试', '在 data.comment 中分别测试 !hello Ana 和 !helloworld。只有第一个应匹配。'],
    },
  },
});
