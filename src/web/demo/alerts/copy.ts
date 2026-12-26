import type { DemoLocale } from '../scenarios.ts';

export const alertCopy = {
  en: {
    title: 'Configure alerts', gift: 'Gift', follow: 'Follow', message: 'Message', duration: 'Duration',
    color: 'Accent', mint: 'Mint', gold: 'Gold', pink: 'Pink', active: 'Show during demo playback',
    trigger: 'Save and trigger', save: 'Save alerts', saved: 'Saved for this demo', test: 'Play test alert', preview: 'Preview',
    giftText: '{name} sent {gift}!', followText: 'Welcome, {name}!', waiting: 'Waiting for an event',
    invalid: 'Enter a message for each alert.', failed: 'Could not load or save alerts. Reopen the editor.',
    reset: 'Restore defaults', draft: 'Unsaved changes',
  },
  es: {
    title: 'Configurar alertas', gift: 'Regalo', follow: 'Seguidor', message: 'Mensaje', duration: 'Duración',
    color: 'Color', mint: 'Menta', gold: 'Dorado', pink: 'Rosa', active: 'Mostrar durante la demo',
    trigger: 'Guardar y lanzar', save: 'Guardar alertas', saved: 'Guardado para esta demo', test: 'Probar alerta', preview: 'Vista previa',
    giftText: '¡{name} envió {gift}!', followText: '¡Bienvenido, {name}!', waiting: 'Esperando un evento',
    invalid: 'Escribe un mensaje para cada alerta.', failed: 'No se pudieron cargar o guardar las alertas. Vuelve a abrir el editor.',
    reset: 'Restablecer', draft: 'Cambios sin guardar',
  },
  pt: {
    title: 'Configurar alertas', gift: 'Presente', follow: 'Seguidor', message: 'Mensagem', duration: 'Duração',
    color: 'Cor', mint: 'Menta', gold: 'Dourado', pink: 'Rosa', active: 'Mostrar durante a demo',
    trigger: 'Salvar e disparar', save: 'Salvar alertas', saved: 'Salvo para esta demo', test: 'Testar alerta', preview: 'Prévia',
    giftText: '{name} enviou {gift}!', followText: 'Boas-vindas, {name}!', waiting: 'Aguardando um evento',
    invalid: 'Digite uma mensagem para cada alerta.', failed: 'Erro ao carregar ou salvar. Abra o editor novamente.',
    reset: 'Restaurar padrões', draft: 'Alterações não salvas',
  },
  fr: {
    title: 'Configurer les alertes', gift: 'Cadeau', follow: 'Abonnement', message: 'Message', duration: 'Durée',
    color: 'Couleur', mint: 'Menthe', gold: 'Or', pink: 'Rose', active: 'Afficher pendant la démo',
    trigger: 'Enregistrer et lancer', save: 'Enregistrer', saved: 'Enregistré pour cette démo', test: 'Tester l’alerte', preview: 'Aperçu',
    giftText: '{name} a envoyé {gift} !', followText: 'Bienvenue, {name} !', waiting: 'En attente d’un événement',
    invalid: 'Saisissez un message pour chaque alerte.', failed: 'Échec de lecture ou de sauvegarde. Rouvrez l’éditeur.',
    reset: 'Réinitialiser', draft: 'Modifications non enregistrées',
  },
  zh: {
    title: '配置提醒', gift: '礼物', follow: '关注', message: '消息', duration: '持续时间',
    color: '颜色', mint: '薄荷绿', gold: '金色', pink: '粉色', active: '演示播放时显示',
    trigger: '保存并触发', save: '保存提醒', saved: '已保存至本次演示', test: '测试提醒', preview: '预览',
    giftText: '{name} 送出了 {gift}！', followText: '欢迎 {name}！', waiting: '等待事件',
    invalid: '请为每个提醒输入消息。', failed: '无法加载或保存提醒，请重新打开编辑器。',
    reset: '恢复默认设置', draft: '更改尚未保存',
  },
  ja: {
    title: 'アラート設定', gift: 'ギフト', follow: 'フォロー', message: 'メッセージ', duration: '表示時間',
    color: '色', mint: 'ミント', gold: 'ゴールド', pink: 'ピンク', active: 'デモ再生中に表示',
    trigger: '保存して表示', save: '保存', saved: 'このデモに保存しました', test: 'テスト再生', preview: 'プレビュー',
    giftText: '{name} が {gift} を送りました！', followText: 'ようこそ、{name}！', waiting: 'イベント待機中',
    invalid: '各アラートのメッセージを入力してください。', failed: '読み込みまたは保存に失敗しました。もう一度開いてください。',
    reset: '初期設定に戻す', draft: '未保存の変更',
  },
} as const satisfies Record<DemoLocale, Record<string, string>>;
