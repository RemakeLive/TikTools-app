import { moderationId } from '@/web-app/browser-action-ids.ts';
import { defineHostedAction } from '../model/define-hosted-action.ts';

export default defineHostedAction({
  id: 'webModerate',
  typeId: moderationId,
  icon: 'shield',
  card: {
    en: ['Moderate chat', 'Filter this tab. TikTok chat stays unchanged.'],
    es: ['Moderar el chat', 'Filtra esta pestaña sin cambiar el chat de TikTok.'],
    pt: ['Moderar o chat', 'Filtre esta aba sem alterar o chat do TikTok.'],
    fr: ['Modérer le chat', 'Filtrez cet onglet sans modifier le chat TikTok.'],
    ja: ['チャットを管理', 'このタブだけを絞り込みます。TikTok のチャットには影響しません。'],
    zh: ['管理聊天', '仅筛选当前标签页，不影响 TikTok 聊天。'],
  },
  general: {
    en: ['Name the filter', 'Name this action “Quiet mode” in your chat profile.'],
    es: ['Nombra el filtro', 'Usa «Modo silencio» como nombre en tu perfil de chat.'],
    pt: ['Nomeie o filtro', 'Dê à ação o nome “Modo silencioso” no perfil do chat.'],
    fr: ['Nommer le filtre', 'Dans le profil de chat, nommez l’action « Mode silencieux ».'],
    ja: ['フィルターに名前を付ける', 'チャット用プロフィールで「静音モード」と入力します。'],
    zh: ['命名筛选器', '在聊天配置中将操作命名为“静音模式”。'],
  },
  settings: {
    en: ['Mute or hide', 'Muting keeps the message visible. Hiding also blocks points and actions.'],
    es: ['Silencia u oculta', 'Silenciar voz deja el mensaje visible. Ocultarlo bloquea también puntos y acciones.'],
    pt: ['Silencie ou oculte', 'Silenciar mantém a mensagem visível. Ocultar também bloqueia pontos e ações.'],
    fr: ['Couper ou masquer', 'Couper la voix laisse le message visible. Le masquer bloque aussi points et actions.'],
    ja: ['ミュートと非表示', 'ミュートは読み上げだけを止めます。非表示では得点もアクションも発生しません。'],
    zh: ['静音或隐藏', '静音后消息仍可见。隐藏还会阻止积分和其他操作。'],
  },
  verify: {
    en: ['Filter for !quiet', 'Save and link to comments containing !quiet. Turn off random selection and set cooldown to 0.'],
    es: ['Filtra por !quiet', 'Guarda y vincula a comentarios que contengan !quiet. Desactiva el azar y pon la espera en 0.'],
    pt: ['Filtre por !quiet', 'Salve e vincule a comentários que contenham !quiet. Desative a seleção aleatória e zere o intervalo.'],
    fr: ['Filtrer sur !quiet', 'Associez l’action aux commentaires contenant !quiet. Désactivez le choix aléatoire et fixez le délai à 0.'],
    ja: ['!quiet で絞り込む', '保存して !quiet を含むコメントに関連付けます。ランダム選択はオフ、待機時間は0にします。'],
    zh: ['筛选 !quiet', '保存后关联包含 !quiet 的评论。关闭随机选择，冷却时间设为 0。'],
  },
});
