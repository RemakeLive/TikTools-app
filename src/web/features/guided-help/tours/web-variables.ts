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
    en: ['Reuse a greeting', 'Insert a saved variable into a message.'],
    es: ['Reutilizar un saludo', 'Inserta una variable guardada en un mensaje.'],
    pt: ['Reutilizar uma saudação', 'Insira uma variável salva na mensagem.'],
    fr: ['Réutiliser un message', 'Insérez une variable enregistrée dans un message.'],
    ja: ['挨拶を再利用', '保存済みの変数をメッセージに挿入します。'],
    zh: ['复用问候语', '在消息中插入已保存的变量。'],
  },
  steps: {
    public: {
      en: ['Add a global', 'Press +. Actions can show this value publicly. Keep secrets out.'],
      es: ['Añade una global', 'Pulsa +. Las acciones pueden mostrar el valor al público. Evita datos privados.'],
      pt: ['Adicione uma global', 'Clique em +. Ações podem exibir o valor ao público. Evite dados privados.'],
      fr: ['Ajouter une variable', 'Cliquez sur +. Les actions peuvent afficher cette valeur en public. Évitez les secrets.'],
      ja: ['グローバル変数を追加', '＋を押します。値が配信に出る場合があるため、機密情報は入力しないでください。'],
      zh: ['添加全局变量', '点击 +。操作可能会公开显示此值，请勿填写机密信息。'],
    },
    key: {
      en: ['Set greeting', 'Choose Text and enter Hello for the key greeting.'],
      es: ['Define greeting', 'Elige Texto y escribe Hola como valor de la clave greeting.'],
      pt: ['Defina greeting', 'Selecione Texto e digite Olá como valor da chave greeting.'],
      fr: ['Définir greeting', 'Choisissez Texte et saisissez Bonjour pour la clé greeting.'],
      ja: ['greeting を設定', '種類はテキスト、キーは greeting、値は「こんにちは」にします。'],
      zh: ['设置 greeting', '选择文本，键为 greeting，值为“你好”。'],
    },
    save: {
      en: ['Save globals', 'Click the check mark. If a row fails, look for duplicate keys.'],
      es: ['Guarda las globales', 'Pulsa la marca de verificación. Si falla una fila, revisa si hay claves repetidas.'],
      pt: ['Salve as globais', 'Clique na marca de seleção. Se uma linha falhar, verifique se há chaves repetidas.'],
      fr: ['Enregistrer les variables', 'Cliquez sur la coche. En cas d’erreur, vérifiez les clés en double.'],
      ja: ['変数を保存', 'チェックマークを押します。エラー時はキーの重複を確認します。'],
      zh: ['保存变量', '点击对勾。若某行报错，请检查键是否重复。'],
    },
    template: {
      en: ['Test with Ana', 'Log {{ globals.greeting }} {{ event.user.nickname }}. With nickname Ana, expect Hello Ana.'],
      es: ['Prueba con Ana', 'Usa {{ globals.greeting }} {{ event.user.nickname }} en el registro. Con el apodo Ana verás Hola Ana.'],
      pt: ['Teste com Ana', 'Use {{ globals.greeting }} {{ event.user.nickname }} no registro. Com o apelido Ana, veja Olá Ana.'],
      fr: ['Tester avec Ana', 'Insérez {{ globals.greeting }} {{ event.user.nickname }} dans le journal. Avec le pseudo Ana, vous lirez Bonjour Ana.'],
      ja: ['Ana でテスト', 'ログに {{ globals.greeting }} {{ event.user.nickname }} を指定。ニックネームが Ana なら「こんにちは Ana」と表示されます。'],
      zh: ['用 Ana 测试', '在日志中填入 {{ globals.greeting }} {{ event.user.nickname }}。昵称为 Ana 时应显示“你好 Ana”。'],
    },
  },
});
