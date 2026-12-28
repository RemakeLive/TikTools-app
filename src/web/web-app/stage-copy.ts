import type { Locale } from '@/shared/i18n/supported-locales.ts';
import type { WebAppCopy } from './copy.ts';

export const stageCopy = {
  en: {
    insert: 'Insert', missing: 'Enter a message to preview your alert.',
    connecting: 'Connecting to the relay…', idle: 'Waiting for an alert',
    testHint: 'Test sends the alert to OBS. Try it off air.',
    source: 'OBS browser source', newSource: 'Create and copy URL',
    color: 'Accent', mint: 'Mint', gold: 'Gold', pink: 'Pink', duration: 'Duration',
    saveAppearance: 'Save the style to use it in OBS and test the alert.',
  },
  es: {
    insert: 'Insertar', missing: 'Escribe un mensaje para ver la alerta.',
    connecting: 'Conectando al servidor…', idle: 'Esperando una alerta',
    testHint: 'La prueba llega a OBS. Hazla fuera de emisión.',
    source: 'Fuente de navegador de OBS', newSource: 'Crear y copiar URL',
    color: 'Color', mint: 'Menta', gold: 'Dorado', pink: 'Rosa', duration: 'Duración',
    saveAppearance: 'Guarda el estilo para usarlo en OBS y probar la alerta.',
  },
  pt: {
    insert: 'Inserir', missing: 'Escreva uma mensagem para ver o alerta.',
    connecting: 'Conectando ao servidor…', idle: 'Aguardando um alerta',
    testHint: 'O teste chega ao OBS. Faça o teste fora do ar.',
    source: 'Fonte de navegador do OBS', newSource: 'Criar e copiar URL',
    color: 'Cor', mint: 'Menta', gold: 'Dourado', pink: 'Rosa', duration: 'Duração',
    saveAppearance: 'Salve o estilo para usar no OBS e testar o alerta.',
  },
  fr: {
    insert: 'Insérer', missing: 'Saisissez un message pour voir l’alerte.',
    connecting: 'Connexion au relais…', idle: 'En attente d’une alerte',
    testHint: 'Le test envoie l’alerte à OBS. Testez hors antenne.',
    source: 'Source navigateur OBS', newSource: 'Créer et copier l’URL',
    color: 'Couleur', mint: 'Menthe', gold: 'Or', pink: 'Rose', duration: 'Durée',
    saveAppearance: 'Enregistrez le style pour l’utiliser dans OBS et tester l’alerte.',
  },
  zh: {
    insert: '插入', missing: '输入消息以预览提醒。',
    connecting: '正在连接服务器…', idle: '等待提醒',
    testHint: '测试会将提醒发送到 OBS。请在未开播时测试。',
    source: 'OBS 浏览器源', newSource: '创建并复制网址',
    color: '强调色', mint: '薄荷绿', gold: '金色', pink: '粉色', duration: '时长',
    saveAppearance: '保存样式后即可在 OBS 中使用并测试提醒。',
  },
  ja: {
    insert: '挿入', missing: 'メッセージを入力するとプレビューが表示されます。',
    connecting: 'サーバーに接続中…', idle: '通知を待っています',
    testHint: 'テストは OBS にも届きます。配信前にお試しください。',
    source: 'OBS ブラウザソース', newSource: 'URL を作成してコピー',
    color: '色', mint: 'ミント', gold: 'ゴールド', pink: 'ピンク', duration: '表示時間',
    saveAppearance: 'スタイルを保存すると、OBS で使用して通知をテストできます。',
  },
} as const satisfies Record<Locale, Record<string, string>>;

export type StageCopy = WebAppCopy & (typeof stageCopy)[Locale];
