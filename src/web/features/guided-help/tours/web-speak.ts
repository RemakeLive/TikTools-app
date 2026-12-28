import { speechId } from '@/web-app/browser-action-ids.ts';
import { defineHostedAction } from '../model/define-hosted-action.ts';

export default defineHostedAction({
  id: 'webSpeak',
  typeId: speechId,
  icon: 'volume',
  card: {
    en: ['Read chat aloud with TTS', 'Personalize speech, limit chatter and troubleshoot local browser voices.'],
    es: ['Leer el chat en voz alta con TTS', 'Personaliza la voz, limita la frecuencia y comprueba las voces locales del navegador.'],
    pt: ['Ler o chat em voz alta com TTS', 'Personalize a fala, limite a frequência e verifique as vozes locais do navegador.'],
    fr: ['Lire le chat à voix haute avec TTS', 'Personnalisez la lecture, limitez sa fréquence et vérifiez les voix locales du navigateur.'],
    ja: ['TTS でチャットを読み上げる', '読み上げ文を設定し、頻度やブラウザのローカル音声を確認します。'],
    zh: ['用 TTS 朗读聊天', '自定义朗读文本，限制朗读频率，并排查浏览器本地语音问题。'],
  },
  general: {
    en: ['Name the speech action', 'Call this Speak aloud draft “Chat greeting”. Keep it enabled so a linked rule can run it. Only local voices on this device are used.'],
    es: ['Nombra la acción de voz', 'Llama «Saludo del chat» a este borrador de Leer en voz alta. Déjalo activo para que la regla pueda usarlo. Solo usa voces locales del dispositivo.'],
    pt: ['Nomeie a ação de voz', 'Chame este rascunho de “Saudação do chat”. Mantenha a ação ativa para uso na regra. A leitura usa apenas vozes locais do dispositivo.'],
    fr: ['Nommez la lecture', 'Nommez ce brouillon « Salutation du chat ». Gardez-le actif pour que la règle puisse l’utiliser. Seules les voix locales de l’appareil sont utilisées.'],
    ja: ['読み上げに名前を付ける', '下書きに「チャット挨拶」と名前を付け、ルールで使えるように有効のままにします。端末内の音声のみを使用します。'],
    zh: ['命名朗读操作', '将草稿命名为“聊天问候”并保持启用，便于关联规则调用。朗读只使用设备上的本地语音。'],
  },
  settings: {
    en: ['Keep it short', 'Try “Hello {{ event.user.nickname }}”. Include {{ event.data.comment }} only if you want viewer text spoken aloud. Speech stops at 240 characters.'],
    es: ['Escribe un texto breve', 'Prueba «Hola {{ event.user.nickname }}». Incluye {{ event.data.comment }} solo si quieres leer en voz alta lo que escriba el público. Se leen hasta 240 caracteres.'],
    pt: ['Use uma frase curta', 'Experimente “Olá {{ event.user.nickname }}”. Inclua {{ event.data.comment }} apenas se quiser ler o texto dos espectadores. A voz lê até 240 caracteres.'],
    fr: ['Restez bref', 'Essayez « Bonjour {{ event.user.nickname }} ». Ajoutez {{ event.data.comment }} uniquement pour lire les messages des spectateurs. La lecture s’arrête à 240 caractères.'],
    ja: ['短い文を設定', '「こんにちは {{ event.user.nickname }}」を試します。投稿本文を読み上げる場合のみ {{ event.data.comment }} を追加します。上限は240文字です。'],
    zh: ['保持简短', '试用“你好 {{ event.user.nickname }}”。仅在希望朗读观众原话时添加 {{ event.data.comment }}。最多朗读 240 个字符。'],
  },
  verify: {
    en: ['Check the text first', 'Test previews the text silently. Save and link the action to a filtered comment with a cooldown. If a live match is silent, allow tab audio and check for a local voice.'],
    es: ['Verifica primero el texto', 'La prueba muestra el texto en silencio. Guarda y vincula la acción a un comentario con filtro y espera. Si en directo no suena, permite el audio en la pestaña y comprueba las voces locales.'],
    pt: ['Confira o texto primeiro', 'O teste exibe o texto sem som. Salve e vincule a um comentário com filtro e intervalo. Se a LIVE ficar sem voz, permita áudio na aba e confira as vozes locais.'],
    fr: ['Vérifiez le texte', 'Le test affiche le texte en silence. Enregistrez et associez à un commentaire filtré avec délai. Si le son manque en direct, autorisez l’audio et vérifiez les voix locales.'],
    ja: ['テキストを確認', 'テストは音声なしで文を表示します。保存後、条件と待機時間のあるコメントに関連付けます。配信中に聞こえない場合はタブの音声と端末の音声を確認します。'],
    zh: ['先检查文本', '测试仅预览文本。保存后关联带筛选条件和冷却时间的评论事件。若直播命中时无声，请允许标签页播放音频并检查本地语音。'],
  },
});
