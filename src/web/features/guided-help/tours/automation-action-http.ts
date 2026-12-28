import { automationGuideCopy, defineTour } from '../model/define-tour.ts';
import { guideScope } from '../model/guide-vocabulary.ts';

export default defineTour({
  id: 'automationActionHttp',
  version: 1,
  route: '/automations',
  scope: guideScope.automations,
  tags: ['actions'],
  icon: 'globe',
  shape: 'action',
  requirements: { automationActionType: { typeId: 'core.fetch' } },
  steps: {
    actionsTab: {
      es: ['Busca acciones HTTP', 'Localiza core.fetch para llamar a un webhook.'],
      en: ['Find HTTP actions', 'Look for core.fetch to call a webhook.'],
      pt: ['Busque ações HTTP', 'Localize core.fetch para chamar um webhook.'],
      fr: ['Trouver les actions HTTP', 'Repérez core.fetch pour appeler un webhook.'],
      ja: ['HTTP アクションを探す', 'Webhook を呼ぶ core.fetch を探します。'],
      zh: ['查找 HTTP 操作', '找到用于调用 Webhook 的 core.fetch。'],
    },
    actions: {
      es: ['Reutiliza el webhook', 'Comparte la acción entre eventos con la misma URL y cabeceras.'],
      en: ['Reuse a webhook', 'Link the same action to events that share a URL and headers.'],
      pt: ['Reutilize o webhook', 'Compartilhe a ação entre eventos com a mesma URL e cabeçalhos.'],
      fr: ['Réutiliser le webhook', 'Liez la même action aux événements partageant URL et en-têtes.'],
      ja: ['Webhook を再利用', 'URL とヘッダーが同じイベントには同じアクションを使います。'],
      zh: ['复用 Webhook', '为网址和请求头相同的事件关联同一操作。'],
    },
    newRecord: automationGuideCopy.newAction,
    general: automationGuideCopy.generalAction,
    settings: {
      es: ['Configura la petición', 'Elige método y URL. Guarda los tokens solo en variables secretas.'],
      en: ['Set up the request', 'Set the method and URL. Keep tokens in secret variables only.'],
      pt: ['Configure a chamada', 'Defina método e URL. Guarde tokens só em variáveis secretas.'],
      fr: ['Régler la requête', 'Choisissez la méthode et l’URL. Stockez les jetons uniquement dans des variables secrètes.'],
      ja: ['リクエストを設定', 'メソッドと URL を設定します。トークンは必ず秘密変数に保存します。'],
      zh: ['配置请求', '设置方法和网址。令牌仅存入机密变量。'],
    },
    permissions: {
      es: ['Verifica los destinos', 'Comprueba cada destino antes de permitir el acceso a la red.'],
      en: ['Verify destinations', 'Check each destination before granting network access.'],
      pt: ['Confira os destinos', 'Verifique cada destino antes de permitir o acesso à rede.'],
      fr: ['Vérifier les destinations', 'Vérifiez chaque destination avant d’autoriser l’accès réseau.'],
      ja: ['宛先を確認', 'ネットワーク接続を許可する前に各宛先を確認します。'],
      zh: ['核对目标', '授予网络权限前核对每个目标地址。'],
    },
  },
  card: {
      es: ['Acciones webhook (HTTP)', 'Llama a un servicio sin exponer su token.'],
      en: ['Webhook actions (HTTP)', 'Call a service without exposing its token.'],
      pt: ['Ações de webhook (HTTP)', 'Chame um serviço sem expor o token.'],
      fr: ['Actions webhook (HTTP)', 'Appelez un service sans exposer son jeton.'],
      ja: ['Webhook アクション (HTTP)', 'トークンを公開せずにサービスを呼び出します。'],
      zh: ['Webhook 操作 (HTTP)', '调用服务并保护令牌。'],
    },
});
