import type { Locale } from '@/shared/i18n/supported-locales.ts';
import type { WebAppCopy } from './copy.ts';

export const stageCopy = {
  en: {
    insert: 'Insert', missing: 'Enter a message to preview your alert.',
    connecting: 'Connecting to the relay…', idle: 'Waiting for an alert',
    testHint: 'Test sends the alert to OBS. Try it off air.',
    source: 'OBS browser source', newSource: 'Create and copy URL',
  },
  es: {
    insert: 'Insertar', missing: 'Escribe un mensaje para ver la alerta.',
    connecting: 'Conectando al servidor…', idle: 'Esperando una alerta',
    testHint: 'La prueba llega a OBS. Hazla fuera de emisión.',
    source: 'Fuente de navegador de OBS', newSource: 'Crear y copiar URL',
  },
  pt: {
    insert: 'Inserir', missing: 'Escreva uma mensagem para ver o alerta.',
    connecting: 'Conectando ao servidor…', idle: 'Aguardando um alerta',
    testHint: 'O teste chega ao OBS. Faça o teste fora do ar.',
    source: 'Fonte de navegador do OBS', newSource: 'Criar e copiar URL',
  },
  fr: {
    insert: 'Insérer', missing: 'Saisissez un message pour voir l’alerte.',
    connecting: 'Connexion au relais…', idle: 'En attente d’une alerte',
    testHint: 'Le test envoie l’alerte à OBS. Testez hors antenne.',
    source: 'Source navigateur OBS', newSource: 'Créer et copier l’URL',
  },
  zh: {
    insert: '插入', missing: '输入消息以预览提醒。',
    connecting: '正在连接服务器…', idle: '等待提醒',
    testHint: '测试会将提醒发送到 OBS。请在未开播时测试。',
    source: 'OBS 浏览器源', newSource: '创建并复制网址',
  },
  ja: {
    insert: '挿入', missing: 'メッセージを入力するとプレビューが表示されます。',
    connecting: 'サーバーに接続中…', idle: '通知を待っています',
    testHint: 'テストは OBS にも届きます。配信前にお試しください。',
    source: 'OBS ブラウザソース', newSource: 'URL を作成してコピー',
  },
} as const satisfies Record<Locale, Record<string, string>>;

export type StageCopy = WebAppCopy & (typeof stageCopy)[Locale];
