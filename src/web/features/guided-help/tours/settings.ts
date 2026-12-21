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
      es: ['Elige una sección', 'General contiene preferencias de la aplicación. Cuenta contiene perfil Cloud, plan y copias de seguridad.'],
      en: ['Choose a settings section', 'General contains application preferences. Account contains the cloud profile, plan and backup tools.'],
      pt: ['Escolha uma seção de configurações', 'Geral contém preferências do aplicativo. Conta contém perfil Cloud, plano e ferramentas de backup.'],
      fr: ['Choisissez une section de paramètres', 'General contient les préférences de l’application. Account contient le profil Cloud, le plan et les outils de sauvegarde.'],
      ja: ['設定セクションを選択', 'Generalにはアプリ設定、AccountにはCloudプロフィール、プラン、バックアップツールがあります。'],
      zh: ['选择设置分区', 'General 包含应用偏好设置。Account 包含 Cloud 个人资料、套餐和备份工具。'],
    },
    language: {
      es: ['Cambia el idioma', 'El idioma se aplica inmediatamente a la interfaz. No cambia datos del LIVE ni el comportamiento de automatizaciones.'],
      en: ['Change the language', 'The language applies immediately to the interface. It does not change LIVE data or automation behavior.'],
      pt: ['Mude o idioma', 'O idioma é aplicado imediatamente à interface. Ele não altera dados da LIVE nem o comportamento das automações.'],
      fr: ['Changez la langue', 'La langue s’applique immédiatement à l’interface. Elle ne change ni les données du LIVE ni le comportement des automatisations.'],
      ja: ['言語を変更', '言語はインターフェースにすぐ適用されます。LIVEデータや自動化の動作は変わりません。'],
      zh: ['更改语言', '语言会立即应用到界面。它不会更改 LIVE 数据或自动化行为。'],
    },
    review: {
      es: ['Resuelve cambios simultáneos', 'Automático vuelve a aplicar los cambios del borrador sobre el registro guardado sin ejecutar de nuevo la acción. Manual muestra la comparación cuando quieres revisar las diferencias.'],
      en: ['Resolve concurrent changes', 'Automatic rebases the draft changes on the saved record without running the action again. Manual keeps the comparison dialog when you want to review the differences.'],
      pt: ['Resolva mudanças simultâneas', 'Automático reaplica as alterações do rascunho sobre o registro salvo sem executar novamente a ação. Manual mantém o diálogo de comparação quando quiser revisar as diferenças.'],
      fr: ['Résolvez les modifications simultanées', 'Automatique reporte les modifications du brouillon sur l’enregistrement sauvegardé sans réexécuter l’action. Manuel conserve le dialogue de comparaison pour examiner les différences.'],
      ja: ['同時変更を解決', '自動はアクションを再実行せず、保存済みレコードに下書きの変更を重ねます。手動は差分を確認するための比較ダイアログを表示します。'],
      zh: ['解决并发修改', '自动模式会在已保存记录上重放草稿更改，不会再次执行动作。手动模式保留比较对话框，供你检查差异。'],
    },
    updater: {
      es: ['Busca actualizaciones', 'Usa la tarjeta del actualizador para ver el canal y comprobar actualizaciones. Si no está disponible, usa la ruta de recuperación documentada.'],
      en: ['Check updates manually', 'Use the updater card to see the channel and check for updates. If updates are unavailable, download the release through the documented recovery path.'],
      pt: ['Verifique atualizações manualmente', 'Use o cartão do atualizador para ver o canal e procurar atualizações. Se as atualizações não estiverem disponíveis, baixe a versão pelo caminho de recuperação documentado.'],
      fr: ['Vérifiez les mises à jour manuellement', 'Utilisez la carte de mise à jour pour voir le canal et rechercher des mises à jour. Si elles sont indisponibles, téléchargez la version par le chemin de récupération documenté.'],
      ja: ['更新を手動で確認', 'アップデーターカードでチャンネル確認と更新チェックができます。更新を利用できない場合は、文書化された復旧手順でリリースをダウンロードします。'],
      zh: ['手动检查更新', '使用更新器卡片查看通道并检查更新。如果无法更新，请按照文档中的恢复路径下载版本。'],
    },
    appearance: {
      es: ['Ajusta la apariencia', 'Elige el tema claro u oscuro para esta aplicación. Los datos y los documentos guardados permanecen iguales.'],
      en: ['Adjust the appearance', 'Choose a light or dark theme for this app. Your data and saved documents stay the same.'],
      pt: ['Ajuste a aparência', 'Escolha o tema claro ou escuro para este aplicativo. Seus dados e documentos salvos permanecem iguais.'],
      fr: ['Ajustez l’apparence', 'Choisissez un thème clair ou sombre pour cette application. Vos données et documents enregistrés restent identiques.'],
      ja: ['外観を調整', 'このアプリのライトまたはダークテーマを選びます。データや保存済みドキュメントはそのままです。'],
      zh: ['调整外观', '为此应用选择浅色或深色主题。数据和已保存文档保持不变。'],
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
