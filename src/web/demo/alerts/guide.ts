import type { DemoLocale } from '../scenarios.ts';

export const guideCopy = {
  en: {
    title: 'Quick template', run: 'Run once', studio: 'Full editor', preview: 'Preview', running: 'Rendering…', download: 'Download project', trust: 'Use only scripts you trust.',
    replay: 'Replay alert', enable: 'Enable sound',
  },
  es: {
    title: 'Plantilla rápida', run: 'Probar una vez', studio: 'Editor completo', preview: 'Vista previa', running: 'Renderizando…', download: 'Descargar proyecto', trust: 'Usa solo scripts de confianza.',
    replay: 'Repetir alerta', enable: 'Activar sonido',
  },
  pt: {
    title: 'Modelo rápido', run: 'Testar uma vez', studio: 'Editor completo', preview: 'Prévia', running: 'Renderizando…', download: 'Baixar projeto', trust: 'Use apenas scripts confiáveis.',
    replay: 'Repetir alerta', enable: 'Ativar som',
  },
  fr: {
    title: 'Modèle rapide', run: 'Tester une fois', studio: 'Éditeur complet', preview: 'Aperçu', running: 'Rendu…', download: 'Télécharger le projet', trust: 'Utilisez uniquement des scripts fiables.',
    replay: 'Rejouer l’alerte', enable: 'Activer le son',
  },
  zh: {
    title: '快速模板', run: '运行一次', studio: '完整编辑器', preview: '预览', running: '渲染中…', download: '下载项目', trust: '请仅使用可信脚本。',
    replay: '重播提醒', enable: '开启声音',
  },
  ja: {
    title: 'クイックテンプレート', run: '一度実行', studio: 'フルエディター', preview: 'プレビュー', running: '描画中…', download: 'プロジェクトを保存', trust: '信頼できるスクリプトのみ使用してください。',
    replay: '通知を再生', enable: '音声を有効にする',
  },
} as const satisfies Record<DemoLocale, Record<string, string>>;
