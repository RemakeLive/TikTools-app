import type { DemoLocale } from '../scenarios.ts';

export const guideCopy = {
  en: {
    example: 'Load example', data: 'Sample data', changed: 'Untested changes',
    title: 'Quick template', run: 'Run once', preview: 'Preview', running: 'Rendering…', trust: 'Use only scripts you trust.',
    replay: 'Replay alert', enable: 'Enable sound',
  },
  es: {
    example: 'Cargar ejemplo', data: 'Datos de prueba', changed: 'Cambios sin probar',
    title: 'Plantilla rápida', run: 'Probar una vez', preview: 'Vista previa', running: 'Renderizando…', trust: 'Usa solo scripts de confianza.',
    replay: 'Repetir alerta', enable: 'Activar sonido',
  },
  pt: {
    example: 'Carregar exemplo', data: 'Dados de teste', changed: 'Alterações não testadas',
    title: 'Modelo rápido', run: 'Testar uma vez', preview: 'Prévia', running: 'Renderizando…', trust: 'Use apenas scripts confiáveis.',
    replay: 'Repetir alerta', enable: 'Ativar som',
  },
  fr: {
    example: 'Charger l’exemple', data: 'Données de test', changed: 'Modifications à tester',
    title: 'Modèle rapide', run: 'Tester une fois', preview: 'Aperçu', running: 'Rendu…', trust: 'Utilisez uniquement des scripts fiables.',
    replay: 'Rejouer l’alerte', enable: 'Activer le son',
  },
  zh: {
    example: '加载示例', data: '测试数据', changed: '有改动尚未测试',
    title: '快速模板', run: '运行一次', preview: '预览', running: '渲染中…', trust: '请仅使用可信脚本。',
    replay: '重播提醒', enable: '开启声音',
  },
  ja: {
    example: 'サンプルを読み込む', data: 'テストデータ', changed: '未テストの変更',
    title: 'クイックテンプレート', run: '一度実行', preview: 'プレビュー', running: '描画中…', trust: '信頼できるスクリプトのみ使用してください。',
    replay: '通知を再生', enable: '音声を有効にする',
  },
} as const satisfies Record<DemoLocale, Record<string, string>>;
