import type { Locale } from '@/shared/i18n/supported-locales.ts';
import type { WebAppCopy } from './copy.ts';

export const stageCopy = {
  en: {
    insert: 'Insert', missing: 'Enter a message to preview your alert.',
    connecting: 'Connecting to the relay…', idle: 'Waiting for an alert',
    testHint: 'Test sends the alert to OBS. Try it off air.',
    source: 'OBS browser source', newSource: 'Create and copy URL',
    color: 'Accent', mint: 'Mint', gold: 'Gold', pink: 'Pink', duration: 'Duration',
    desktopFile: 'Desktop JSON', applyStyle: 'Apply style',
    studioHint: 'Apply accent and duration (2, 5 or 10 s) to the draft. Export the full design as JSON or HTML before closing.',
    saveAppearance: 'Save the style to use it in OBS and test the alert.',
  },
  es: {
    insert: 'Insertar', missing: 'Escribe un mensaje para ver la alerta.',
    connecting: 'Conectando al servidor…', idle: 'Esperando una alerta',
    testHint: 'La prueba llega a OBS. Hazla fuera de emisión.',
    source: 'Fuente de navegador de OBS', newSource: 'Crear y copiar URL',
    color: 'Color', mint: 'Menta', gold: 'Dorado', pink: 'Rosa', duration: 'Duración',
    desktopFile: 'JSON para escritorio', applyStyle: 'Aplicar estilo',
    studioHint: 'Aplica el color y la duración (2, 5 o 10 s) al borrador. Exporta el diseño completo como JSON o HTML antes de cerrar.',
    saveAppearance: 'Guarda el estilo para usarlo en OBS y probar la alerta.',
  },
  pt: {
    insert: 'Inserir', missing: 'Escreva uma mensagem para ver o alerta.',
    connecting: 'Conectando ao servidor…', idle: 'Aguardando um alerta',
    testHint: 'O teste chega ao OBS. Faça o teste fora do ar.',
    source: 'Fonte de navegador do OBS', newSource: 'Criar e copiar URL',
    color: 'Cor', mint: 'Menta', gold: 'Dourado', pink: 'Rosa', duration: 'Duração',
    desktopFile: 'JSON para desktop', applyStyle: 'Aplicar estilo',
    studioHint: 'Aplique a cor e a duração (2, 5 ou 10 s) ao rascunho. Exporte o design completo como JSON ou HTML antes de fechar.',
    saveAppearance: 'Salve o estilo para usar no OBS e testar o alerta.',
  },
  fr: {
    insert: 'Insérer', missing: 'Saisissez un message pour voir l’alerte.',
    connecting: 'Connexion au relais…', idle: 'En attente d’une alerte',
    testHint: 'Le test envoie l’alerte à OBS. Testez hors antenne.',
    source: 'Source navigateur OBS', newSource: 'Créer et copier l’URL',
    color: 'Couleur', mint: 'Menthe', gold: 'Or', pink: 'Rose', duration: 'Durée',
    desktopFile: 'JSON pour ordinateur', applyStyle: 'Appliquer le style',
    studioHint: 'Appliquez la couleur et la durée (2, 5 ou 10 s) au brouillon. Exportez le projet complet en JSON ou HTML avant de fermer.',
    saveAppearance: 'Enregistrez le style pour l’utiliser dans OBS et tester l’alerte.',
  },
  zh: {
    insert: '插入', missing: '输入消息以预览提醒。',
    connecting: '正在连接服务器…', idle: '等待提醒',
    testHint: '测试会将提醒发送到 OBS。请在未开播时测试。',
    source: 'OBS 浏览器源', newSource: '创建并复制网址',
    color: '强调色', mint: '薄荷绿', gold: '金色', pink: '粉色', duration: '时长',
    desktopFile: '桌面版 JSON', applyStyle: '应用样式',
    studioHint: '将颜色和时长（2、5 或 10 秒）应用到草稿。关闭前请将完整设计导出为 JSON 或 HTML。',
    saveAppearance: '保存样式后即可在 OBS 中使用并测试提醒。',
  },
  ja: {
    insert: '挿入', missing: 'メッセージを入力するとプレビューが表示されます。',
    connecting: 'サーバーに接続中…', idle: '通知を待っています',
    testHint: 'テストは OBS にも届きます。配信前にお試しください。',
    source: 'OBS ブラウザソース', newSource: 'URL を作成してコピー',
    color: '色', mint: 'ミント', gold: 'ゴールド', pink: 'ピンク', duration: '表示時間',
    desktopFile: 'デスクトップ用 JSON', applyStyle: 'スタイルを適用',
    studioHint: '色と表示時間（2、5、10 秒）を下書きに反映します。閉じる前にデザイン全体を JSON または HTML で書き出してください。',
    saveAppearance: 'スタイルを保存すると、OBS で使用して通知をテストできます。',
  },
} as const satisfies Record<Locale, Record<string, string>>;

export type StageCopy = WebAppCopy & (typeof stageCopy)[Locale];
