import { defineTour } from '../model/define-tour.ts';

export default defineTour({
  id: 'diagnostics',
  version: 2,
  route: '/debug',
  scope: 'diagnostics',
  task: 'diagnostics.inspected',
  tags: ['diagnostics'],
  icon: 'shield',
  shape: 'custom',
  layout: [
    { id: 'log', target: 'diagnostics-log', policy: 'cancel' },
    { id: 'filters', target: 'diagnostics-filters', policy: 'skip', version: 2 },
    { id: 'back', target: 'diagnostics-actions', policy: 'skip' },
  ],
  steps: {
    filters: {
      es: ['Filtra el registro', 'Elige el origen o el nivel para aislar el error.'],
      en: ['Filter the log', 'Choose a source or severity to isolate the error.'],
      pt: ['Filtre o registro', 'Escolha a origem ou o nível para isolar o erro.'],
      fr: ['Filtrer le journal', 'Choisissez une source ou un niveau pour isoler l’erreur.'],
      ja: ['ログを絞り込む', '発生元やレベルを選びエラーを探します。'],
      zh: ['筛选日志', '按日志来源或严重级别筛选，定位错误。'],
    },
    log: {
      es: ['Busca errores repetidos', 'Revisa el registro de esta sesión antes de cerrar la app.'],
      en: ['Find repeated errors', 'Look for the same error in this session’s log before closing the app.'],
      pt: ['Busque erros repetidos', 'Confira o registro da sessão antes de fechar o app.'],
      fr: ['Repérer les répétitions', 'Consultez le journal de la session avant de fermer l’appli.'],
      ja: ['繰り返すエラーを探す', 'アプリを閉じる前に今回のログを確認します。'],
      zh: ['查找重复错误', '关闭应用前，在本次会话日志中查找重复错误。'],
    },
    back: {
      es: ['Comparte con cuidado', 'Revisa si hay datos privados antes de compartir. Vuelve a la herramienta para corregir el error.'],
      en: ['Share safely', 'Check the export for private data before sharing it. Return to the affected tool to fix the issue.'],
      pt: ['Compartilhe com cuidado', 'Verifique se há dados privados antes de compartilhar. Volte à ferramenta para corrigir o erro.'],
      fr: ['Partager avec prudence', 'Vérifiez l’absence de données privées avant le partage. Revenez à l’outil pour corriger l’erreur.'],
      ja: ['安全に共有', '共有前に個人情報がないか確認します。エラーは元の画面で修正します。'],
      zh: ['安全分享', '分享前检查导出内容是否含隐私信息。请返回原工具解决问题。'],
    },
  },
  card: {
      es: ['Diagnóstico', 'Inspecciona el registro de la sesión y exporta evidencia.'],
      en: ['Diagnostics', 'Inspect the session log and export evidence.'],
      pt: ['Diagnóstico', 'Inspecione o registro da sessão e exporte evidências.'],
      fr: ['Diagnostic', 'Inspectez le journal de session et exportez des preuves.'],
      ja: ['診断', 'セッションログを検査し、証拠をエクスポートします。'],
      zh: ['诊断', '检查会话日志并导出证据。'],
    },
});
