import { bonusId } from '@/web-app/browser-action-ids.ts';
import { defineHostedAction } from '../model/define-hosted-action.ts';

export default defineHostedAction({
  id: 'webBonus',
  typeId: bonusId,
  icon: 'coins',
  card: {
    en: ['Reward a chat command', 'Add a fixed bonus, limit repeated claims and check the viewer’s new score.'],
    es: ['Premiar un comando de chat', 'Añade una bonificación fija, limita repeticiones y verifica la puntuación del espectador.'],
    pt: ['Premiar um comando de chat', 'Adicione um bônus fixo, limite repetições e confira a pontuação do espectador.'],
    fr: ['Récompenser une commande', 'Ajoutez un bonus fixe, limitez les répétitions et vérifiez le score du spectateur.'],
    ja: ['コマンドにボーナスを付与', '固定ボーナスを追加し、繰り返しを制限して視聴者の得点を確認します。'],
    zh: ['奖励聊天指令', '添加固定奖励，限制重复领取，并查看观众的新分数。'],
  },
  general: {
    en: ['Name the reward', 'Name this draft “Hello bonus”. Keep it enabled so you can check it in the action list when editing a chat event.'],
    es: ['Nombra el premio', 'Llama al borrador «Premio al saludo». Déjalo activo para seleccionarlo en la lista de acciones al editar un evento de chat.'],
    pt: ['Nomeie a recompensa', 'Dê ao rascunho o nome “Bônus de saudação”. Mantenha ativo para selecionar na lista de ações ao editar um evento de chat.'],
    fr: ['Nommez la récompense', 'Nommez le brouillon « Bonus de bienvenue ». Gardez-le actif pour pouvoir le sélectionner dans les actions d’un événement de chat.'],
    ja: ['報酬に名前を付ける', '下書きに「挨拶ボーナス」と名前を付けます。有効のままにして、チャットイベントのアクション一覧から選択します。'],
    zh: ['命名奖励', '将草稿命名为“问候奖励”并保持启用。编辑聊天事件时可以在操作列表中勾选它。'],
  },
  settings: {
    en: ['Select 10 extra points', 'A match adds the chosen amount once to the triggering viewer. If each chat earns one base point, a matching comment adds 11 in total.'],
    es: ['Elige 10 puntos extra', 'Cada coincidencia suma el valor elegido una vez al espectador. Si cada mensaje da un punto base, un comentario que cumpla la regla sumará 11 en total.'],
    pt: ['Escolha 10 pontos extras', 'Cada ocorrência soma o valor escolhido uma vez ao espectador. Se o chat vale um ponto básico, um comentário correspondente soma 11 ao todo.'],
    fr: ['Choisissez 10 points bonus', 'Le spectateur reçoit une fois le montant choisi à chaque correspondance. Si un message vaut un point de base, un commentaire accepté en rapporte 11 au total.'],
    ja: ['追加点に10を選択', '一致するたびに投稿者に指定した点を1回加算します。チャットの基本点が1点なら、条件に合う投稿で合計11点になります。'],
    zh: ['选择额外 10 分', '每次匹配给触发事件的观众加一次指定分数。如果评论的基础分是 1 分，命中时共加 11 分。'],
  },
  verify: {
    en: ['Verify on the leaderboard', 'Test leaves balances unchanged. Save, then follow the !hello guide to link a filtered event with a per-viewer cooldown. Check Points after a live match, before disconnecting.'],
    es: ['Verifica la clasificación', 'La prueba conserva los saldos. Guarda y sigue la guía !hello para vincular un evento filtrado con espera por espectador. Tras un acierto real, revisa Puntos antes de desconectar.'],
    pt: ['Confira a classificação', 'O teste preserva o saldo. Salve e siga o guia !hello para vincular um evento filtrado com intervalo por espectador. Confira Pontos após uma ocorrência real e antes de desconectar.'],
    fr: ['Vérifiez le classement', 'Le test préserve les soldes. Enregistrez, puis suivez le guide !hello pour associer un événement filtré avec délai par spectateur. Vérifiez les points avant de vous déconnecter.'],
    ja: ['ランキングで確認', 'テストでは得点は変わりません。保存後に !hello ガイドで視聴者ごとの待機時間を設定し、配信中に一致したら切断前にポイントを確認します。'],
    zh: ['核对排行榜', '测试不会改动余额。保存后按 !hello 教程关联带有每人冷却时间的筛选事件。直播中命中后，请在断开前查看积分。'],
  },
});
