import { defineTour } from '../model/define-tour.ts';
import { guideAction } from '../model/guide-vocabulary.ts';

export default defineTour({
  id: 'settings',
  version: 2,
  route: '/settings',
  scope: 'settings',
  tags: ['settings'],
  icon: 'gear',
  shape: 'custom',
  layout: [
    { id: 'sections', target: 'settings-sections', policy: 'cancel' },
    { id: 'language', target: 'settings-language', policy: 'skip', prepareActions: [guideAction.settings.selectGeneral] },
    { id: 'appearance', target: 'settings-appearance', policy: 'skip', demo: false, prepareActions: [guideAction.settings.selectGeneral] },
    { id: 'review', target: 'settings-review', policy: 'skip', prepareActions: [guideAction.settings.selectGeneral] },
    { id: 'updater', target: 'settings-updater', policy: 'skip', prepareActions: [guideAction.settings.selectGeneral] },
  ],
  steps: {
    sections: {
      es: ['Elige una sección', 'Abre General para preferencias o Cuenta para copias de seguridad.'],
      en: ['Choose a section', 'Use General for preferences or Account for backups.'],
      pt: ['Escolha a seção', 'Abra Geral para preferências ou Conta para backups.'],
      fr: ['Choisir une section', 'Ouvrez Général pour les préférences ou Compte pour les sauvegardes.'],
      ja: ['項目を選択', '環境設定は一般、バックアップはアカウントにあります。'],
      zh: ['选择分类', '常规可调整偏好，账号可管理备份。'],
    },
    language: {
      es: ['Elige el idioma', 'Los menús cambian al instante. Los datos del directo conservan su idioma.'],
      en: ['Choose a language', 'Menus change immediately. LIVE data stays in its original language.'],
      pt: ['Escolha o idioma', 'Os menus mudam na hora. Os dados da live mantêm o idioma original.'],
      fr: ['Choisir la langue', 'Les menus changent aussitôt. Les données LIVE gardent leur langue.'],
      ja: ['言語を選択', 'メニューがすぐに切り替わります。配信データは元の言語のままです。'],
      zh: ['选择语言', '菜单立即切换，直播数据保留原文。'],
    },
    review: {
      es: ['Revisa conflictos', 'Usa Manual para comparar o Automático para reaplicar el borrador sin repetir acciones.'],
      en: ['Review conflicts', 'Choose Manual to compare edits or Automatic to reapply drafts without repeating actions.'],
      pt: ['Revise conflitos', 'Use Manual para comparar ou Automático para reaplicar o rascunho sem repetir ações.'],
      fr: ['Gérer les conflits', 'Manuel permet de comparer. Automatique réapplique le brouillon sans répéter l’action.'],
      ja: ['競合を確認', '手動で変更を比較できます。自動ではアクションを再実行せず下書きを反映します。'],
      zh: ['处理冲突', '手动模式可比较改动。自动模式会重新应用草稿，不会重复执行操作。'],
    },
    updater: {
      es: ['Busca actualizaciones', 'Confirma el canal de versiones y busca actualizaciones.'],
      en: ['Check for updates', 'Confirm the release channel, then check for updates.'],
      pt: ['Procure atualizações', 'Confirme o canal de versões e procure atualizações.'],
      fr: ['Vérifier les mises à jour', 'Confirmez le canal de diffusion puis lancez la recherche.'],
      ja: ['更新を確認', '配信チャンネルを確認してから更新を検索します。'],
      zh: ['检查更新', '确认当前发布渠道，然后手动检查更新。'],
    },
    appearance: {
      es: ['Elige el tema', 'Alterna entre claro y oscuro para comparar el contraste.'],
      en: ['Choose a theme', 'Switch between light and dark to compare contrast.'],
      pt: ['Escolha o tema', 'Alterne entre claro e escuro para comparar o contraste.'],
      fr: ['Choisir le thème', 'Alternez les modes clair et sombre pour comparer le contraste.'],
      ja: ['テーマを選択', 'ライトとダークを切り替え、コントラストを比較します。'],
      zh: ['选择主题', '切换浅色和深色模式，对比显示效果。'],
    },
  },
  card: {
      es: ['Configuración', 'Idioma, modo de revisión y actualizaciones de la aplicación.'],
      en: ['Settings', 'Language, review mode and application updates.'],
      pt: ['Configurações', 'Idioma, modo de revisão e atualizações do aplicativo.'],
      fr: ['Paramètres', 'Langue, mode de révision et mises à jour de l’application.'],
      ja: ['設定', '言語、レビューモード、アプリの更新を管理します。'],
      zh: ['设置', '语言、审核模式和应用更新。'],
    },
});
