import { defineHostedTour } from '../model/define-tour.ts';
import { guideAction } from '../model/guide-vocabulary.ts';

const variables = [guideAction.automation.selectVariables];

export default defineHostedTour({
  id: 'webVariables',
  route: '/automations?view=variables',
  scope: 'automations',
  tags: ['variables'],
  icon: 'hash',
  shape: 'custom',
  layout: [
    { id: 'public', target: 'automation-tab-variables', policy: 'cancel', prepareAlways: true, prepareActions: variables },
    { id: 'key', target: 'variables-table', policy: 'cancel', prepareActions: variables },
    { id: 'save', target: 'variables-toolbar', policy: 'cancel', prepareActions: variables },
    { id: 'template', target: 'automation-tab-actions', policy: 'cancel' },
  ],
  card: {
    en: ['Reuse a greeting', 'Create a public text variable, save it to the cloud and insert it into a message.'],
    es: ['Reutilizar un saludo', 'Crea una variable pública de texto, guárdala en la nube e insértala en un mensaje.'],
    pt: ['Reutilizar uma saudação', 'Crie uma variável pública de texto, salve na nuvem e insira em uma mensagem.'],
    fr: ['Réutiliser une salutation', 'Créez une variable de texte publique, enregistrez-la dans le cloud et ajoutez-la à un message.'],
    ja: ['挨拶を再利用', '公開テキスト変数を作り、クラウドに保存してメッセージに挿入します。'],
    zh: ['重复使用问候语', '创建公开文本变量，保存到云端并插入消息。'],
  },
  steps: {
    public: {
      en: ['Choose public text', 'Use the plus button to add a global. Actions can display these values publicly, so keep passwords and tokens out of this table.'],
      es: ['Usa texto público', 'Pulsa el botón más para añadir una global. Las acciones pueden mostrar estos valores al público. Mantén contraseñas y tokens fuera de la tabla.'],
      pt: ['Use texto público', 'Clique em mais para adicionar uma variável global. As ações podem exibir esses valores em público. Mantenha senhas e tokens fora da tabela.'],
      fr: ['Utilisez un texte public', 'Utilisez le bouton plus pour ajouter une variable globale. Ces valeurs peuvent être diffusées en public. Gardez les mots de passe et les jetons hors du tableau.'],
      ja: ['公開できる文を使う', 'プラスでグローバル変数を追加します。値が配信に表示されることがあるため、パスワードやトークンは入力しません。'],
      zh: ['使用可公开的文本', '点击加号添加全局变量。操作可能公开显示这些值，请勿在这里填写密码或令牌。'],
    },
    key: {
      en: ['Create the greeting key', 'Enter greeting as the key, choose Text and type Hello as the value. If greeting already exists, check which actions use it before editing.'],
      es: ['Crea la clave greeting', 'Usa greeting como clave, elige Texto y escribe Hola como valor. Si greeting ya existe, comprueba qué acciones la usan antes de editarla.'],
      pt: ['Crie a chave greeting', 'Use greeting como chave, selecione Texto e digite Olá como valor. Se a chave já existir, confira quais ações a usam antes de editar.'],
      fr: ['Créez la clé greeting', 'Saisissez greeting comme clé, choisissez Texte et entrez Bonjour comme valeur. Si la clé existe déjà, vérifiez les actions qui en dépendent.'],
      ja: ['greeting キーを作る', 'キーに greeting、種類にテキスト、値に「こんにちは」を設定します。既存のキーは変更前に利用中のアクションを確認します。'],
      zh: ['创建 greeting 键', '键填写 greeting，类型选择文本，值填写“你好”。若键已存在，请先确认哪些操作在使用它。'],
    },
    save: {
      en: ['Save the globals', 'Choose the check mark to save. If a row shows an error, check for a duplicate key. Wait for saving to finish before leaving.'],
      es: ['Guarda las globales', 'Pulsa la marca de verificación para guardar. Si una fila da error, busca claves repetidas. Espera a que termine el guardado antes de salir.'],
      pt: ['Salve as variáveis', 'Clique no sinal de confirmação para salvar. Se uma linha indicar erro, procure chaves repetidas. Aguarde o fim do salvamento antes de sair.'],
      fr: ['Enregistrez les variables', 'Cliquez sur la coche pour enregistrer. En cas d’erreur, recherchez les clés en double. Attendez la fin de l’enregistrement avant de quitter.'],
      ja: ['変数を保存', 'チェックマークで保存します。行にエラーが出たらキーの重複を確認します。保存が終わるまで画面を閉じないでください。'],
      zh: ['保存全局变量', '点击对勾保存。若某行报错，请检查键名是否重复。等保存完成再离开。'],
    },
    template: {
      en: ['Use the value in an action', 'Create a log action with {{ globals.greeting }} {{ event.user.nickname }}. Test with a viewer named Ana and check that the result reads Hello Ana.'],
      es: ['Usa el valor en una acción', 'Crea una acción de registro con {{ globals.greeting }} {{ event.user.nickname }}. Prueba con una espectadora llamada Ana y verifica que el resultado sea Hola Ana.'],
      pt: ['Use o valor em uma ação', 'Crie uma ação de registro com {{ globals.greeting }} {{ event.user.nickname }}. Teste com uma espectadora chamada Ana e confira o resultado Olá Ana.'],
      fr: ['Utilisez la valeur', 'Créez une action de journal avec {{ globals.greeting }} {{ event.user.nickname }}. Testez avec une spectatrice nommée Ana et vérifiez le résultat Bonjour Ana.'],
      ja: ['アクションで利用', 'ログに {{ globals.greeting }} {{ event.user.nickname }} を入力します。Ana という視聴者で試し、「こんにちは Ana」と出ることを確認します。'],
      zh: ['在操作中使用', '创建日志操作，填写 {{ globals.greeting }} {{ event.user.nickname }}。用昵称 Ana 测试，确认结果为“你好 Ana”。'],
    },
  },
});
