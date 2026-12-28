import { defineHostedTour } from '../model/define-tour.ts';

export default defineHostedTour({
  id: 'webAccount',
  route: '/settings?section=account',
  scope: 'account',
  tags: ['account'],
  icon: 'cloud',
  shape: 'custom',
  layout: [
    { id: 'account', target: 'account-summary', policy: 'cancel' },
    { id: 'documents', target: 'account-documents', policy: 'cancel' },
    { id: 'conflict', target: 'account-documents', policy: 'cancel' },
  ],
  card: {
    en: ['Check a cloud save', 'Verify the active account, read document revisions and handle edits from another tab.'],
    es: ['Comprobar un guardado en la nube', 'Verifica la cuenta activa y las revisiones de documentos. Aprende a resolver cambios de otra pestaña.'],
    pt: ['Verificar o salvamento na nuvem', 'Confira a conta ativa e as revisões dos documentos. Saiba como lidar com alterações de outra aba.'],
    fr: ['Vérifier un enregistrement cloud', 'Vérifiez le compte et les révisions des documents. Gérez les modifications depuis un autre onglet.'],
    ja: ['クラウド保存の確認', 'ログイン中のアカウントと文書の版を確認し、他のタブで編集された場合の対応を学びます。'],
    zh: ['检查云端保存', '确认当前账号，查看文档版本，并了解如何处理其他标签页的修改。'],
  },
  steps: {
    account: {
      en: ['Verify the account', 'Check the email before editing shared settings. On a shared computer, sign out from the top bar when you finish.'],
      es: ['Comprueba tu cuenta', 'Revisa el correo antes de editar preferencias compartidas. Si compartes equipo, cierra sesión desde la barra superior al terminar.'],
      pt: ['Confira sua conta', 'Verifique o e-mail antes de editar as preferências. Em computador compartilhado, saia pela barra superior ao terminar.'],
      fr: ['Vérifiez le compte', 'Vérifiez l’adresse avant de modifier les préférences partagées. Sur un ordinateur partagé, déconnectez-vous depuis la barre du haut en fin de session.'],
      ja: ['アカウントの確認', '共有設定を編集する前にメールアドレスを確認します。共用端末では作業後に上部のバーからログアウトします。'],
      zh: ['确认账号', '修改共享偏好前请核对邮箱。若使用共用电脑，完成后请从顶部栏退出登录。'],
    },
    documents: {
      en: ['Read a revision', 'Each row shows an ID and a revision. For example, preferences · r2 means the second saved version. Save a web theme to create this entry.'],
      es: ['Lee una revisión', 'Cada fila muestra un identificador y una revisión. Por ejemplo, preferences · r2 indica la segunda versión guardada. Guarda un tema web para crear la entrada.'],
      pt: ['Leia uma revisão', 'Cada linha mostra um ID e uma revisão. Por exemplo, preferences · r2 é a segunda versão salva. Salve um tema web para criar a entrada.'],
      fr: ['Lisez une révision', 'Chaque ligne affiche un identifiant et une révision. Par exemple, preferences · r2 désigne la deuxième version enregistrée. Enregistrez un thème pour créer la ligne.'],
      ja: ['版番号の読み方', '行には ID と版が表示されます。例えば preferences · r2 は2回目の保存です。ウェブテーマを保存すると項目が作られます。'],
      zh: ['读懂版本号', '每行显示 ID 和版本号，例如 preferences · r2 表示第二次保存。保存网页主题即可创建这一项。'],
    },
    conflict: {
      en: ['Recover a conflicting edit', 'If another tab saved first, note your unsaved edits privately. Reload, check the latest revision and apply only the changes you still need.'],
      es: ['Resuelve un conflicto', 'Si otra pestaña guardó antes, anota tus cambios pendientes en privado. Recarga, revisa la última versión y aplica solo los cambios que aún necesites.'],
      pt: ['Resolva um conflito', 'Se outra aba salvou primeiro, anote em particular suas mudanças pendentes. Recarregue, confira a última revisão e aplique só o que ainda precisa.'],
      fr: ['Résolvez un conflit', 'Si un autre onglet a enregistré avant vous, notez vos modifications en privé. Rechargez, vérifiez la dernière révision et réappliquez les changements utiles.'],
      ja: ['変更が競合したとき', '別のタブで先に保存された場合、未保存の変更を手元に控えます。再読み込みして最新版を確認し、必要な変更だけを反映します。'],
      zh: ['处理编辑冲突', '若其他标签页先保存了修改，请私下记录未保存的内容。刷新后核对最新版，只重新应用仍需要的改动。'],
    },
  },
});
