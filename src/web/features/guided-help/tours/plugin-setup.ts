import { defineTour } from '../model/define-tour.ts';
import { guideAction, guideScope } from '../model/guide-vocabulary.ts';

export default defineTour({
  id: 'pluginSetup',
  version: 2,
  route: '/plugins',
  scope: guideScope.plugins,
  tags: ['plugins'],
  icon: 'download',
  shape: 'custom',
  layout: [
    { id: 'catalog', target: 'plugin-tab-installed', policy: 'skip', prepareActions: [guideAction.plugins.showCatalog] },
    { id: 'details', target: 'plugin-details', policy: 'skip', prepare: ['[data-guide="plugin-tab-installed"]', '[data-plugin-key] .plugin-catalog__open'], prepareActions: [guideAction.plugins.openInstalled] },
    { id: 'settings', target: 'plugin-settings', policy: 'skip', prepare: ['[data-guide="plugin-tab-settings"]'], prepareActions: [guideAction.plugins.openInstalled, guideAction.plugins.showSettings] },
    { id: 'connection', target: 'plugin-connection', policy: 'skip', prepare: ['[data-guide="plugin-tab-connection"]'], prepareActions: [guideAction.plugins.openInstalled, guideAction.plugins.showConnection] },
  ],
  steps: {
    catalog: {
      es: ['Abre el plugin instalado', 'Empieza en Instalados al configurar un plugin existente. Selecciona su nombre para revisar los detalles sin cambiar su activación.'],
      en: ['Open the installed plugin', 'Start in Installed when configuring an existing plugin. Select its name to inspect details without changing its enabled state.'],
      pt: ['Abra o plugin instalado', 'Comece em Instalados ao configurar um plugin existente. Selecione o nome para verificar os detalhes sem alterar sua ativação.'],
      fr: ['Ouvrez le plugin installé', 'Commencez dans Installés pour configurer un plugin existant. Sélectionnez son nom pour consulter ses détails sans changer son activation.'],
      ja: ['インストール済みプラグインを開く', '既存のプラグインを設定する場合はインストール済みから始めます。名前を選ぶと有効状態を変更せずに詳細を確認できます。'],
      zh: ['打开已安装插件', '配置现有插件时从已安装开始。选择插件名称可查看详情而不改变启用状态。'],
    },
    details: {
      es: ['Revisa el estado y los permisos', 'La cabecera muestra versión, interruptor de activación y acciones de reinicio o retirada. General reúne información y permisos. Revisa antes de habilitar o reiniciar.'],
      en: ['Review state and permissions', 'The header shows the version, activation switch and restart or removal actions. General lists information and permissions. Review these before enabling or restarting.'],
      pt: ['Revise estado e permissões', 'O cabeçalho mostra versão, interruptor de ativação e ações para reiniciar ou remover. Geral reúne informações e permissões. Confira antes de ativar ou reiniciar.'],
      fr: ['Vérifiez état et permissions', 'L’en-tête indique version, interrupteur d’activation et actions de redémarrage ou retrait. Général présente informations et permissions. Vérifiez avant toute activation ou redémarrage.'],
      ja: ['状態と権限を確認', 'ヘッダーにはバージョン、有効化スイッチ、再起動や削除の操作があります。一般タブには情報と権限が表示されます。有効化や再起動前に確認します。'],
      zh: ['检查状态与权限', '头部显示版本、启用开关及重启或移除操作。常规页提供信息和权限。启用或重启前先检查。'],
    },
    settings: {
      es: ['Configura ajustes', 'La pestaña Ajustes contiene valores específicos del plugin. Guarda primero cuando el plugin lo pida antes de probar.'],
      en: ['Configure settings', 'The Settings tab contains plugin-specific values. Save first when the plugin asks before testing.'],
      pt: ['Configure os ajustes', 'A aba Configurações contém valores específicos do plugin. Salve primeiro quando o plugin pedir antes de testar.'],
      fr: ['Configurez les réglages', 'L’onglet Settings contient les valeurs propres au plugin. Enregistrez d’abord lorsque le plugin le demande avant de tester.'],
      ja: ['設定を構成', 'Settingsタブにはプラグイン固有の値があります。プラグインが求める場合はテスト前に保存します。'],
      zh: ['配置设置', 'Settings 标签页包含插件专属值。如果插件要求，测试前先保存。'],
    },
    connection: {
      es: ['Conecta y prueba', 'La pestaña Conexión gestiona credenciales externas y ofrece una acción de prueba cuando el plugin la proporciona.'],
      en: ['Connect and test', 'The Connection tab manages external service credentials and offers a test action when the plugin provides one.'],
      pt: ['Conecte e teste', 'A aba Conexão gerencia credenciais de serviços externos e oferece uma ação de teste quando o plugin a fornece.'],
      fr: ['Connectez et testez', 'L’onglet Connection gère les identifiants de services externes et propose une action de test lorsque le plugin en fournit une.'],
      ja: ['接続してテスト', 'Connectionタブは外部サービス認証情報を管理し、プラグインが提供する場合はテストアクションを表示します。'],
      zh: ['连接并测试', 'Connection 标签页管理外部服务凭据，并在插件提供时显示测试操作。'],
    },
  },
  card: {
      es: ['Configurar un plugin', 'Permisos, ajustes, conexión y acciones de prueba.'],
      en: ['Configure a plugin', 'Permissions, settings, connection and test actions.'],
      pt: ['Configurar um plugin', 'Permissões, ajustes, conexão e ações de teste.'],
      fr: ['Configurer un plugin', 'Autorisations, réglages, connexion et actions de test.'],
      ja: ['プラグインを設定', '権限、設定、接続、テストアクションを確認します。'],
      zh: ['配置插件', '权限、设置、连接和测试操作。'],
    },
});
