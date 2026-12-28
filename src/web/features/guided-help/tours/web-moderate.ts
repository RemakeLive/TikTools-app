import { moderationId } from '@/web-app/browser-action-ids.ts';
import { defineHostedAction } from '../model/define-hosted-action.ts';

export default defineHostedAction({
  id: 'webModerate',
  typeId: moderationId,
  icon: 'shield',
  card: {
    en: ['Moderate chat in this tab', 'Hide filtered comments or mute their speech without changing the original TikTok chat.'],
    es: ['Moderar el chat en esta pestaña', 'Oculta comentarios filtrados o silencia su lectura sin modificar el chat original de TikTok.'],
    pt: ['Moderar o chat nesta aba', 'Oculte comentários filtrados ou silencie sua leitura sem alterar o chat do TikTok.'],
    fr: ['Modérer le chat dans cet onglet', 'Masquez les commentaires filtrés ou coupez leur lecture sans modifier le chat TikTok.'],
    ja: ['このタブでチャットを管理', 'TikTok のチャットを変更せずに、条件に合う投稿を非表示にするか読み上げを止めます。'],
    zh: ['在本标签页管理聊天', '隐藏匹配的评论或静音其朗读，不改变原始 TikTok 聊天。'],
  },
  general: {
    en: ['Start with one phrase', 'Name this action “Filter promotions”. Save it in the profile that runs your chat rules. It affects TikTools in this tab only.'],
    es: ['Empieza con una frase', 'Llama a la acción «Filtrar promociones». Guárdala en el perfil de tus reglas de chat. Solo afecta a TikTools en esta pestaña.'],
    pt: ['Comece com uma frase', 'Dê à ação o nome “Filtrar promoções”. Salve no perfil das regras de chat. Só afeta o TikTools nesta aba.'],
    fr: ['Commencez par une phrase', 'Nommez l’action « Filtrer les promotions ». Enregistrez-la dans le profil de vos règles de chat. Elle agit uniquement dans cet onglet TikTools.'],
    ja: ['対象を決める', '「宣伝をフィルター」と名前を付けます。チャットルールと同じプロフィールに保存します。このタブの TikTools だけに適用されます。'],
    zh: ['从一个短语开始', '命名为“过滤广告”，并保存在聊天规则所在的配置中。此操作只影响当前标签页中的 TikTools。'],
  },
  settings: {
    en: ['Choose the effect', 'Mute speech keeps the comment visible. Hide message drops it from the feed and prevents points and other actions for that comment.'],
    es: ['Elige el efecto', 'Silenciar voz mantiene el comentario visible. Ocultar mensaje lo retira del feed e impide que conceda puntos o active otras acciones.'],
    pt: ['Escolha o efeito', 'Silenciar voz mantém o comentário visível. Ocultar mensagem remove do feed e impede pontos e outras ações para o comentário.'],
    fr: ['Choisissez l’effet', 'Couper la voix garde le commentaire visible. Masquer le message l’écarte du flux et empêche tout gain de points ou autre action pour ce commentaire.'],
    ja: ['処理を選択', '読み上げのみ止める場合は投稿が残ります。非表示にするとフィードに出ず、その投稿への加点や他のアクションも止まります。'],
    zh: ['选择效果', '静音朗读会保留评论。隐藏消息会从动态中移除该评论，并阻止它带来积分或触发其他操作。'],
  },
  verify: {
    en: ['Attach a narrow filter', 'Save, then link to Someone comments. Set Message contains text to “promo link”, disable random selection and leave cooldown at zero. Dry-run both a matching and a harmless message.'],
    es: ['Usa un filtro preciso', 'Guarda y vincula a Alguien comenta. En Mensaje contiene texto, pon «enlace promo», desactiva el azar y deja la espera a cero. Simula un mensaje que coincida y otro que deba pasar.'],
    pt: ['Use um filtro preciso', 'Salve e vincule a um comentário. Em Mensagem contém texto, use “link promocional”. Desative a seleção aleatória e zere o intervalo. Simule uma promoção e uma mensagem comum.'],
    fr: ['Ciblez le filtre', 'Enregistrez et associez à un commentaire. Filtrez sur « lien promo », désactivez le tirage aléatoire et laissez le délai à zéro. Simulez une promotion et un message ordinaire.'],
    ja: ['条件を絞る', '保存後にコメントに関連付けます。「宣伝リンク」を含む条件を設定し、ランダム選択をオフ、待機を0にします。一致する文と普通の文でシミュレーションします。'],
    zh: ['限制匹配范围', '保存并关联评论事件。将“消息包含文本”设为“推广链接”，关闭随机选择，冷却设为零。分别模拟一条命中和一条正常消息。'],
  },
});
