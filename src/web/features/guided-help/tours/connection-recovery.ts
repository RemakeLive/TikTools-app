import { defineTour } from '../model/define-tour.ts';

export default defineTour({
  id: 'connectionRecovery',
  version: 2,
  route: '/connections',
  scope: 'connections',
  tags: ['connection'],
  icon: 'refresh',
  shape: 'custom',
  layout: [
    { id: 'platforms', target: 'connection-platforms', policy: 'skip', version: 2 },
    { id: 'form', target: 'connection-form', policy: 'cancel' },
    { id: 'explorer', target: 'connection-explorer', policy: 'skip' },
    { id: 'plugins', target: 'connection-plugins', policy: 'skip' },
  ],
  steps: {
    platforms: {
      es: ['Revisa el proveedor', 'Comprueba que el proveedor de esa plataforma esté instalado y activo.'],
      en: ['Check the provider', 'Confirm that the platform’s provider is installed and enabled.'],
      pt: ['Confira o provedor', 'Verifique se o provedor da plataforma está instalado e ativo.'],
      fr: ['Vérifier le fournisseur', 'Vérifiez que le fournisseur de la plateforme est installé et actif.'],
      ja: ['プロバイダーを確認', '対象プロバイダーがインストール済みで有効か確認します。'],
      zh: ['检查提供方', '确认该平台的提供方已安装并启用。'],
    },
    form: {
      es: ['Consulta el estado', 'Verifica el usuario y busca avisos de desconexión o inicio de sesión.'],
      en: ['Check the status', 'Verify the handle, then check for an offline or sign-in notice.'],
      pt: ['Confira o status', 'Confirme o usuário e procure avisos de canal offline ou login.'],
      fr: ['Consulter l’état', 'Vérifiez l’identifiant, puis cherchez un avis de déconnexion ou d’authentification.'],
      ja: ['状態を確認', 'ユーザー名を確かめ、配信停止やログインの案内を確認します。'],
      zh: ['查看状态', '核对用户名，再查看离线或登录提示。'],
    },
    explorer: {
      es: ['Actualiza la lista', 'Confirma que la sala esté en directo y admita invitados.'],
      en: ['Refresh the list', 'Check that the room is live and accepts guests.'],
      pt: ['Atualize a lista', 'Confira se a sala está ao vivo e aceita visitantes.'],
      fr: ['Actualiser la liste', 'Vérifiez que le salon est en direct et accepte les invités.'],
      ja: ['一覧を更新', '配信中でゲストが参加できるか確認します。'],
      zh: ['刷新列表', '确认直播正在进行且允许访客进入。'],
    },
    plugins: {
      es: ['Revisa los servicios', 'Tras reconectar, espera a que los plugins estén listos antes de probar.'],
      en: ['Check each service', 'After reconnecting, wait for plugin services to recover before testing.'],
      pt: ['Confira os serviços', 'Após reconectar, espere os plugins ficarem prontos antes de testar.'],
      fr: ['Vérifier les services', 'Après reconnexion, attendez que les plugins soient prêts avant de tester.'],
      ja: ['サービスを確認', '再接続後、各プラグインの準備が整ってからテストします。'],
      zh: ['检查服务', '重新连接后，等插件服务就绪再测试效果。'],
    },
  },
  card: {
      es: ['Recuperación de conexión', 'Diagnostica salas offline, autenticación e integraciones.'],
      en: ['Connection recovery', 'Diagnose offline rooms, authentication and integration recovery.'],
      pt: ['Recuperação de conexão', 'Diagnostique salas offline, autenticação e recuperação de integrações.'],
      fr: ['Récupération de connexion', 'Diagnostiquez les salles hors ligne, l’authentification et la reprise des intégrations.'],
      ja: ['接続の復旧', 'オフラインの部屋、認証、統合の復旧を診断します。'],
      zh: ['连接恢复', '诊断离线房间、身份验证和集成恢复。'],
    },
});
