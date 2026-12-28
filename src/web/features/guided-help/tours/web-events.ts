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
    en: ['Build a !hello chat command', 'Open a disabled draft, filter comments, link an action and test before enabling the event.'],
    es: ['Crear un comando de chat !hello', 'Abre un borrador desactivado, filtra comentarios, vincula una acción y prueba antes de activar el evento.'],
    pt: ['Criar um comando de chat !hello', 'Abra um rascunho desativado, filtre comentários, vincule uma ação e teste antes de ativar o evento.'],
    fr: ['Créer la commande !hello', 'Ouvrez un brouillon désactivé, filtrez les messages, associez une action et testez avant activation.'],
    ja: ['!hello コマンドを作成', '無効状態の下書きでコメントを絞り込み、アクションを関連付けて有効化の前にテストします。'],
    zh: ['创建 !hello 聊天指令', '打开停用的草稿，筛选评论并关联操作，在启用事件之前测试。'],
  },
  steps: {
    profile: {
      en: ['Start with a saved action', 'Check the active profile. Save an action in this profile first, such as Award bonus points. Only actions from the same profile can be linked.'],
      es: ['Prepara una acción guardada', 'Revisa el perfil activo. Guarda antes una acción en este perfil, por ejemplo Dar puntos extra. Solo puedes vincular acciones del mismo perfil.'],
      pt: ['Prepare uma ação salva', 'Confira o perfil ativo. Primeiro salve uma ação nele, como Dar pontos extras. Só é possível vincular ações do mesmo perfil.'],
      fr: ['Préparez une action', 'Vérifiez le profil actif. Enregistrez d’abord une action dans ce profil, par exemple des points bonus. Les actions à associer doivent appartenir au même profil.'],
      ja: ['保存済みのアクションを用意', '使用中のプロフィールを確認し、先にボーナス付与などを保存します。同じプロフィールのアクションだけを関連付けられます。'],
      zh: ['准备已保存的操作', '确认当前配置，先在这里保存一个操作，例如发放额外积分。只能关联同一配置中的操作。'],
    },
    new: {
      en: ['Find New event', 'This button starts a rule. Next opens an unsaved comment draft for you. The guide will never save it, enable it or fire a real event.'],
      es: ['Localiza Nuevo evento', 'Aquí se crea una regla. Al pulsar Siguiente se abre un borrador de comentario. La guía nunca lo guarda, lo activa ni ejecuta un evento real.'],
      pt: ['Encontre Novo evento', 'Aqui começa uma regra. Avançar abre um rascunho de comentário. O guia nunca salva, ativa ou dispara um evento real.'],
      fr: ['Repérez Nouvel événement', 'Ce bouton crée une règle. Suivant ouvre un brouillon de commentaire. Le guide ne l’enregistre pas, ne l’active pas et ne déclenche aucun événement.'],
      ja: ['新規イベントの場所', 'ここからルールを作成します。「次へ」でコメントの下書きを開きます。ガイドは保存、有効化、実行を行いません。'],
      zh: ['找到新建事件', '从这里创建规则。点击下一步会打开评论草稿。教程不会保存、启用草稿或触发真实事件。'],
    },
    trigger: {
      en: ['Choose Someone comments', 'Leave the rule disabled and name it Hello bonus. The comment trigger makes the message text available to conditions.'],
      es: ['Elige Alguien comenta', 'Deja la regla desactivada y llámala Premio al saludo. El disparador de comentario permite filtrar por el texto del mensaje.'],
      pt: ['Escolha um comentário', 'Deixe a regra desativada e dê o nome Bônus de saudação. O gatilho de comentário permite filtrar pelo texto da mensagem.'],
      fr: ['Choisissez un commentaire', 'Laissez la règle désactivée et nommez-la Bonus de bienvenue. Ce déclencheur permet de filtrer le texte du message.'],
      ja: ['コメントを選択', 'ルールは無効のまま「挨拶ボーナス」と命名します。コメントのトリガーではメッセージ本文を条件に指定できます。'],
      zh: ['选择有人评论', '保持停用，将规则命名为“问候奖励”。评论触发器允许按消息文本筛选。'],
    },
    filter: {
      en: ['Match the command', 'In Conditions, open Templates and choose Message contains text. Apply !hello. This also matches “!hello everyone”. Use equality to require the entire message.'],
      es: ['Filtra el comando', 'En Condiciones, abre Plantillas y elige Mensaje contiene texto. Aplica !hello. También coincidirá «!hello a todos». Usa igualdad para exigir el mensaje exacto.'],
      pt: ['Filtre o comando', 'Em Condições, abra Modelos e escolha Mensagem contém texto. Aplique !hello. Também corresponde a “!hello pessoal”. Use igualdade para exigir a mensagem exata.'],
      fr: ['Filtrez la commande', 'Dans Conditions, ouvrez les modèles et choisissez Message contenant du texte. Appliquez !hello. « !hello à tous » passera aussi. Utilisez l’égalité pour une correspondance exacte.'],
      ja: ['コマンドの絞り込み', '条件のテンプレートで「メッセージにテキストが含まれる」を選び、!hello を適用します。「!hello みんな」も対象です。完全一致には等号を使います。'],
      zh: ['匹配指令', '在条件中打开模板，选择“消息包含文本”，应用 !hello。“!hello 大家好”也会匹配。如需整条消息一致，请改为等于。'],
    },
    action: {
      en: ['Link the reward', 'Check the saved bonus action. If it is missing, check the profile and clear the action search. Leave random selection off to run every selected action.'],
      es: ['Vincula el premio', 'Marca la acción de puntos extra. Si falta, comprueba el perfil y borra la búsqueda de acciones. Deja desactivada la selección aleatoria para ejecutar todas las acciones elegidas.'],
      pt: ['Vincule a recompensa', 'Marque a ação de pontos extras. Se faltar, confira o perfil e limpe a busca. Desative a seleção aleatória para executar todas as ações escolhidas.'],
      fr: ['Associez la récompense', 'Cochez l’action bonus. Si elle manque, vérifiez le profil et effacez la recherche. Laissez le tirage aléatoire désactivé pour exécuter toutes les actions cochées.'],
      ja: ['報酬を関連付ける', 'ボーナスのアクションにチェックします。ない場合はプロフィールを確認して検索を消します。すべて実行するにはランダム選択をオフにします。'],
      zh: ['关联奖励', '勾选已保存的额外积分操作。找不到时请检查配置并清除操作搜索。关闭随机选择以运行所有选中操作。'],
    },
    delay: {
      en: ['Limit repeated rewards', 'Try a 30-second cooldown per viewer. A second !hello from the same viewer within that window earns no extra bonus. Other viewers can still participate.'],
      es: ['Limita los premios repetidos', 'Prueba una espera de 30 segundos por espectador. Otro !hello de esa persona dentro del plazo no recibe bonificación. Los demás pueden participar.'],
      pt: ['Limite bônus repetidos', 'Tente um intervalo de 30 segundos por espectador. Outro !hello da mesma pessoa nesse prazo não recebe bônus. Os outros ainda podem participar.'],
      fr: ['Limitez les répétitions', 'Essayez un délai de 30 secondes par spectateur. Pendant ce délai, un second !hello de la même personne ne rapporte aucun bonus. Les autres peuvent participer.'],
      ja: ['繰り返しの付与を制限', '視聴者ごとに30秒の待機時間を設定します。同じ人が30秒以内に再び !hello と送っても追加点はつきません。他の視聴者は参加できます。'],
      zh: ['限制重复奖励', '尝试每位观众冷却 30 秒。同一人期间再次发送 !hello 不会获得额外奖励。其他人仍可参与。'],
    },
    verify: {
      en: ['Verify before enabling', 'In custom test data set data.comment to !hello and dry-run. Compare with bye. Save, close the editor, enable the event and confirm. Check Recent runs after a live match.'],
      es: ['Prueba antes de activar', 'En datos de prueba personalizados, pon !hello en data.comment y prueba sin ejecutar. Compara con adiós. Guarda, cierra el editor, activa y confirma. Consulta Ejecuciones recientes tras un acierto real.'],
      pt: ['Teste antes de ativar', 'Nos dados de teste, defina data.comment como !hello e simule. Compare com tchau. Salve, feche o editor, ative e confirme. Confira as execuções recentes após uma ocorrência real.'],
      fr: ['Vérifiez avant activation', 'Dans les données de test, mettez !hello dans data.comment et simulez. Comparez avec au revoir. Enregistrez, fermez, activez et confirmez. Vérifiez les exécutions après un vrai message.'],
      ja: ['有効にする前に確認', 'カスタムテストの data.comment に !hello を入れてシミュレーションし、「またね」と比べます。保存後に閉じ、有効化して確認します。配信中の結果は最近の実行で確認します。'],
      zh: ['启用前测试', '在自定义测试中，将 data.comment 设为 !hello 进行模拟，与“再见”对比。保存后关闭编辑器，启用并确认。收到真实指令后查看最近运行。'],
    },
  },
});
