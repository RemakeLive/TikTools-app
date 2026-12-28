import { speechId } from '@/web-app/browser-action-ids.ts';
import { defineHostedAction } from '../model/define-hosted-action.ts';

export default defineHostedAction({
  id: 'webSpeak',
  typeId: speechId,
  icon: 'volume',
  card: {
    en: ['Read chat aloud (TTS)', 'Greet viewers with a local voice.'],
    es: ['Leer el chat en voz alta (TTS)', 'Saluda al público con una voz local.'],
    pt: ['Ler o chat em voz alta (TTS)', 'Cumprimente o público com uma voz local.'],
    fr: ['Lire le chat à voix haute (TTS)', 'Saluez les spectateurs avec une voix locale.'],
    ja: ['チャットを読み上げる（TTS）', '端末内の音声で視聴者に挨拶します。'],
    zh: ['朗读聊天（TTS）', '用本地语音向观众问好。'],
  },
  general: {
    en: ['Name the greeting', 'Enter “Chat greeting” and keep the action enabled.'],
    es: ['Nombra el saludo', 'Escribe «Saludo del chat» y deja activa la acción.'],
    pt: ['Nomeie a saudação', 'Digite “Saudação do chat” e mantenha a ação ativa.'],
    fr: ['Nommer le message', 'Saisissez « Accueil du chat » et gardez l’action active.'],
    ja: ['挨拶に名前を付ける', '「チャット挨拶」と入力し、アクションを有効にしておきます。'],
    zh: ['命名问候语', '输入“聊天问候”并保持操作启用。'],
  },
  settings: {
    en: ['Use the viewer’s name', 'Try “Hello {{ event.user.nickname }}”. Speech stops at 240 characters.'],
    es: ['Usa el nombre', 'Prueba «Hola {{ event.user.nickname }}». La voz lee hasta 240 caracteres.'],
    pt: ['Use o nome', 'Experimente “Olá {{ event.user.nickname }}”. A voz lê até 240 caracteres.'],
    fr: ['Insérer le nom', 'Essayez « Bonjour {{ event.user.nickname }} ». La voix lit jusqu’à 240 caractères.'],
    ja: ['視聴者名を挿入', '「こんにちは {{ event.user.nickname }}」を試します。読み上げは240文字までです。'],
    zh: ['插入昵称', '试试“你好 {{ event.user.nickname }}”。最多朗读 240 个字符。'],
  },
  verify: {
    en: ['Preview the text', 'Test is silent. Save, then link to a filtered chat event with a cooldown.'],
    es: ['Revisa el texto', 'La prueba es silenciosa. Guarda y vincula a un evento de chat con filtro y espera.'],
    pt: ['Confira o texto', 'O teste é silencioso. Salve e vincule a um evento de chat com filtro e intervalo.'],
    fr: ['Vérifier le texte', 'Le test est silencieux. Enregistrez puis liez au chat avec un filtre et un délai.'],
    ja: ['文章を確認', 'テストは無音です。保存後、条件と待機時間を設定したコメントに関連付けます。'],
    zh: ['预览文字', '测试时不发声。保存后关联已设置筛选条件和冷却时间的聊天事件。'],
  },
});
