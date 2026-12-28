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
      es: ['Abre un plugin', 'En Instalados, pulsa el nombre para ver los detalles sin cambiar su estado.'],
      en: ['Open a plugin', 'In Installed, select a name to view details without toggling the plugin.'],
      pt: ['Abra um plugin', 'Em Instalados, selecione o nome para ver os detalhes sem alterar o estado.'],
      fr: ['Ouvrir un plugin', 'Dans Installés, cliquez sur son nom pour voir les détails sans changer son état.'],
      ja: ['プラグインを開く', 'インストール済みで名前を選ぶと、有効状態を変えずに詳細を確認できます。'],
      zh: ['打开插件', '在已安装列表中点按名称即可查看详情，启用状态不变。'],
    },
    details: {
      es: ['Revisa los permisos', 'En General, revisa los permisos antes de activar o reiniciar el plugin.'],
      en: ['Review permissions', 'In General, check permissions before enabling or restarting the plugin.'],
      pt: ['Confira as permissões', 'Em Geral, verifique as permissões antes de ativar ou reiniciar o plugin.'],
      fr: ['Vérifier les droits', 'Dans Général, vérifiez les droits avant d’activer ou de redémarrer le plugin.'],
      ja: ['権限の確認', '有効化や再起動の前に「一般」で権限を確認します。'],
      zh: ['检查权限', '启用或重启插件前，在常规中检查权限。'],
    },
    settings: {
      es: ['Guarda los ajustes', 'En Ajustes, guarda los valores obligatorios antes de probar.'],
      en: ['Save settings', 'In Settings, save any required values before testing.'],
      pt: ['Salve os ajustes', 'Nas configurações, salve os campos obrigatórios antes de testar.'],
      fr: ['Enregistrer les réglages', 'Dans les paramètres, enregistrez les valeurs requises avant le test.'],
      ja: ['設定を保存', 'テスト前に設定タブで必須項目を保存します。'],
      zh: ['保存设置', '测试前，先在设置中填写并保存必填项。'],
    },
    connection: {
      es: ['Prueba la conexión', 'En Conexión, ejecuta la prueba del servicio si está disponible.'],
      en: ['Test the connection', 'In Connection, run the service test if the plugin offers one.'],
      pt: ['Teste a conexão', 'Em Conexão, execute o teste do serviço se ele estiver disponível.'],
      fr: ['Tester la connexion', 'Dans Connexion, lancez le test du service si le plugin le propose.'],
      ja: ['接続をテスト', '「接続」にテストがあればサービスへの接続を確認します。'],
      zh: ['测试连接', '如果插件支持测试，请在连接中测试服务。'],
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
