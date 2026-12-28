import { automationGuideCopy, defineTour } from '../model/define-tour.ts';
import { guideScope } from '../model/guide-vocabulary.ts';

export default defineTour({
  id: 'automationActionVars',
  version: 1,
  route: '/automations',
  scope: guideScope.automations,
  tags: ['actions', 'variables'],
  icon: 'code',
  shape: 'action',
  steps: {
    actionsTab: {
      es: ['Personaliza un mensaje', 'Elige una acción con un campo de texto que admita variables.'],
      en: ['Personalize a message', 'Choose an action with a text field that accepts variables.'],
      pt: ['Personalize a mensagem', 'Escolha uma ação com um campo de texto que aceite variáveis.'],
      fr: ['Personnaliser un message', 'Choisissez une action dont le texte accepte les variables.'],
      ja: ['メッセージを編集', '変数を使えるテキスト欄のあるアクションを選びます。'],
      zh: ['自定义消息', '选择一个支持在文本字段中插入变量的操作。'],
    },
    actions: {
      es: ['Revisa las referencias', 'Antes de renombrar una variable, comprueba qué acciones la usan.'],
      en: ['Check references', 'Check which actions use a variable before renaming it.'],
      pt: ['Confira as referências', 'Antes de renomear uma variável, veja quais ações a usam.'],
      fr: ['Vérifier les références', 'Avant de renommer une variable, vérifiez quelles actions l’utilisent.'],
      ja: ['参照先を確認', '変数名を変更する前に利用中のアクションを確認します。'],
      zh: ['检查引用', '重命名变量前，核对使用它的操作。'],
    },
    newRecord: automationGuideCopy.newAction,
    general: automationGuideCopy.generalAction,
    settings: {
      es: ['Inserta un nombre', 'Prueba «Hola {{ event.user.nickname }}» en el mensaje.'],
      en: ['Insert a name', 'Try “Hello {{ event.user.nickname }}” in the message.'],
      pt: ['Insira o nome', 'Teste “Olá {{ event.user.nickname }}” na mensagem.'],
      fr: ['Insérer un nom', 'Essayez « Bonjour {{ event.user.nickname }} » dans le message.'],
      ja: ['名前を挿入', 'メッセージに「こんにちは {{ event.user.nickname }}」を入れて試します。'],
      zh: ['插入昵称', '在消息中尝试“你好 {{ event.user.nickname }}”。'],
    },
    permissions: {
      es: ['Protege los secretos', 'Evita secretos en textos públicos. Las acciones pueden leerlos al ejecutarse.'],
      en: ['Protect secrets', 'Keep secrets out of public text. Actions can read them at runtime.'],
      pt: ['Proteja os segredos', 'Evite segredos em textos públicos. Ações podem lê-los na execução.'],
      fr: ['Protéger les secrets', 'Gardez les secrets hors des textes publics. Les actions y accèdent à l’exécution.'],
      ja: ['秘密を保護', '秘密変数は実行時に読み出せるため、公開文に含めないでください。'],
      zh: ['保护机密', '操作运行时能读取机密，请勿在公开文本中引用。'],
    },
  },
  card: {
      es: ['Variables en acciones', 'Añade el nombre del espectador a un saludo.'],
      en: ['Variables in actions', 'Add the viewer’s name to a greeting.'],
      pt: ['Variáveis nas ações', 'Inclua o nome do espectador na saudação.'],
      fr: ['Variables des actions', 'Insérez le nom du spectateur dans un message.'],
      ja: ['アクションの変数', '挨拶に視聴者名を入れます。'],
      zh: ['操作中的变量', '在问候语中加入观众昵称。'],
    },
});
