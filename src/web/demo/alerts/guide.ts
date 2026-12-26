import type { DemoLocale } from '../scenarios.ts';

export const guideCopy = {
  en: {
    title: 'Alert setup', steps: ['Connect demo', 'Review package', 'Edit and test', 'Alert received'],
    intro: 'Connect a fictional channel. Everything stays in this browser session.',
    review: 'Check the publisher and permissions, then confirm installation. The editor opens automatically.',
    test: 'Choose an event, edit the message and press Play preview. Save document applies it to playback.',
    replay: 'Replay alert', enable: 'Enable sound', retry: 'Connection failed. Try again.',
  },
  es: {
    title: 'Asistente de alertas', steps: ['Conectar demo', 'Revisar paquete', 'Editar y probar', 'Alerta recibida'],
    intro: 'Conecta un canal ficticio. Todo queda en esta sesión del navegador.',
    review: 'Revisa el autor y los permisos. Al confirmar la instalación se abrirá el editor.',
    test: 'Elige un evento, edita el mensaje y pulsa Play preview. Usa Save document para aplicarlo a la reproducción.',
    replay: 'Repetir alerta', enable: 'Activar sonido', retry: 'Falló la conexión. Vuelve a intentarlo.',
  },
  pt: {
    title: 'Guia de alertas', steps: ['Conectar demo', 'Revisar pacote', 'Editar e testar', 'Alerta recebido'],
    intro: 'Conecte um canal fictício. Tudo fica nesta sessão do navegador.',
    review: 'Revise o autor e as permissões. O editor abre após a confirmação da instalação.',
    test: 'Escolha um evento, edite a mensagem e use Play preview. Use Save document para aplicar na reprodução.',
    replay: 'Repetir alerta', enable: 'Ativar som', retry: 'Falha ao conectar. Tente novamente.',
  },
  fr: {
    title: 'Assistant des alertes', steps: ['Connecter la démo', 'Vérifier le paquet', 'Modifier et tester', 'Alerte reçue'],
    intro: 'Connectez une chaîne fictive. Tout reste dans cette session du navigateur.',
    review: 'Vérifiez l’auteur et les autorisations. L’éditeur s’ouvre après confirmation de l’installation.',
    test: 'Choisissez un événement, modifiez le message et cliquez sur Play preview. Save document applique les changements.',
    replay: 'Rejouer l’alerte', enable: 'Activer le son', retry: 'Échec de la connexion. Réessayez.',
  },
  zh: {
    title: '提醒向导', steps: ['连接演示', '检查插件包', '编辑并测试', '已收到提醒'],
    intro: '连接虚构频道。所有内容仅保留在当前浏览器会话中。',
    review: '检查发布者和权限。确认安装后会自动打开编辑器。',
    test: '选择事件，编辑消息，点击 Play preview。使用 Save document 保存并应用到播放。',
    replay: '重播提醒', enable: '开启声音', retry: '连接失败，请重试。',
  },
  ja: {
    title: '通知ガイド', steps: ['デモに接続', 'パッケージを確認', '編集してテスト', '通知を受信'],
    intro: '架空のチャンネルに接続します。データはこのブラウザセッション内でのみ保持されます。',
    review: '配布元と権限を確認してください。インストールを承認するとエディターが開きます。',
    test: 'イベントを選び、メッセージを編集して Play preview を押します。Save document で再生に反映します。',
    replay: '通知を再生', enable: '音声を有効にする', retry: '接続できません。もう一度お試しください。',
  },
} as const satisfies Record<DemoLocale, Record<string, string | readonly string[]>>;
