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
    en: ['Check cloud saves', 'Find the latest saved version of a document.'],
    es: ['Verificar guardados', 'Consulta la última versión de un documento en la nube.'],
    pt: ['Verificar a nuvem', 'Encontre a última versão salva de um documento.'],
    fr: ['Vérifier la sauvegarde', 'Retrouvez la dernière version en ligne d’un document.'],
    ja: ['クラウド保存を確認', '保存済みのドキュメントの最新版を探します。'],
    zh: ['检查云端保存', '查看文档的最新保存版本。'],
  },
  steps: {
    account: {
      en: ['Check your account', 'Confirm the email. Sign out after using a shared device.'],
      es: ['Comprueba la cuenta', 'Revisa tu correo. En equipos compartidos, cierra sesión al terminar.'],
      pt: ['Confira a conta', 'Confirme o e-mail. Saia ao terminar em um dispositivo compartilhado.'],
      fr: ['Vérifier le compte', 'Vérifiez l’adresse e-mail. Sur un appareil partagé, déconnectez-vous en partant.'],
      ja: ['アカウントを確認', 'メールアドレスを確認します。共有端末では使用後にログアウトしてください。'],
      zh: ['确认账号', '核对邮箱。在共用设备上用完请退出。'],
    },
    documents: {
      en: ['Read the revision', 'Look for the number after r. “preferences · r2” is the second save.'],
      es: ['Lee la revisión', 'Busca la cifra tras la r. «preferences · r2» es el segundo guardado.'],
      pt: ['Leia a revisão', 'Confira o número após o r. “preferences · r2” é a segunda versão salva.'],
      fr: ['Lire la révision', 'Lisez le numéro après le r. « preferences · r2 » indique la deuxième version.'],
      ja: ['リビジョンを確認', 'r の後ろが保存回数です。「preferences · r2」は2回目の保存です。'],
      zh: ['查看版本', '查看 r 后的数字。“preferences · r2”表示第二次保存。'],
    },
    conflict: {
      en: ['Resolve a conflict', 'If another tab saved first, note your edits privately before reloading.'],
      es: ['Resuelve un conflicto', 'Si otra pestaña guardó antes, anota tus cambios en privado antes de recargar.'],
      pt: ['Resolva um conflito', 'Se outra aba salvou primeiro, anote suas alterações em privado antes de recarregar.'],
      fr: ['Résoudre un conflit', 'Si un autre onglet a enregistré avant vous, notez vos modifications en privé avant de recharger.'],
      ja: ['競合を解決', '他のタブで先に保存された場合は、変更点を手元に控えてから再読み込みします。'],
      zh: ['解决冲突', '若其他标签页已先保存，请私下记好改动再刷新。'],
    },
  },
});
