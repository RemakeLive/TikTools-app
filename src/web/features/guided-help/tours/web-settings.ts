import { defineHostedTour } from '../model/define-tour.ts';

export default defineHostedTour({
  id: 'webSettings',
  route: '/settings?section=general',
  scope: 'settings',
  tags: ['settings'],
  icon: 'gear',
  shape: 'custom',
  layout: [
    { id: 'language', target: 'settings-language', policy: 'cancel' },
    { id: 'theme', target: 'settings-appearance', policy: 'cancel' },
    { id: 'motion', target: 'settings-motion', policy: 'skip' },
    { id: 'save', target: 'settings-save', policy: 'skip' },
  ],
  card: {
    en: ['Set up your workspace', 'Choose a language, follow the device theme and save reduced motion to the cloud.'],
    es: ['Personalizar el espacio de trabajo', 'Elige el idioma, usa el tema del sistema y guarda la preferencia de movimiento reducido en la nube.'],
    pt: ['Personalizar o espaço de trabalho', 'Escolha o idioma, siga o tema do sistema e salve a preferência de movimento reduzido na nuvem.'],
    fr: ['Personnaliser votre espace', 'Choisissez la langue, suivez le thème du système et enregistrez la réduction des animations dans le cloud.'],
    ja: ['ワークスペースを設定', '言語やテーマを選び、動きを抑える設定をクラウドに保存します。'],
    zh: ['设置工作区', '选择界面语言，跟随系统主题，将减少动态效果的偏好保存到云端。'],
  },
  steps: {
    language: {
      en: ['Pick a language', 'Choose the interface language here. Menus change immediately. Viewer messages keep their original wording.'],
      es: ['Elige un idioma', 'Elige el idioma de la interfaz. Los menús cambian al instante. Los mensajes del público conservan su idioma original.'],
      pt: ['Escolha um idioma', 'Escolha o idioma da interface. Os menus mudam na hora. As mensagens dos espectadores ficam no idioma original.'],
      fr: ['Choisissez une langue', 'Les menus adoptent aussitôt la langue choisie ici. Les messages des spectateurs restent dans leur langue d’origine.'],
      ja: ['言語の選択', 'メニューの言語はすぐに変わります。視聴者のメッセージは元の言語で表示されます。'],
      zh: ['选择语言', '在这里选择界面语言，菜单立即切换，观众的消息仍保留原文。'],
    },
    theme: {
      en: ['Follow the device theme', 'Choose System to follow the device’s day and night settings, or select Light or Dark to keep a consistent background.'],
      es: ['Usa el tema del sistema', 'Elige Sistema para seguir los cambios de día y noche del dispositivo o Claro u Oscuro para mantener un fondo fijo.'],
      pt: ['Use o tema do sistema', 'Escolha Sistema para seguir o modo diurno ou noturno do dispositivo ou Claro ou Escuro para manter o fundo fixo.'],
      fr: ['Suivez le thème du système', 'Choisissez Système pour suivre le mode jour ou nuit de l’appareil. Clair et Sombre gardent un fond fixe.'],
      ja: ['端末のテーマに合わせる', '「システム」で端末の昼夜設定に合わせます。背景を固定するにはライトかダークを選びます。'],
      zh: ['跟随设备主题', '选择跟随系统，界面会按设备的日夜模式切换。若想固定背景，请选择浅色或深色。'],
    },
    motion: {
      en: ['Reduce visual motion', 'Enable reduced motion if transitions distract you. The LIVE feed continues to receive new events.'],
      es: ['Reduce el movimiento', 'Activa el movimiento reducido si las transiciones te distraen. El feed seguirá recibiendo eventos.'],
      pt: ['Reduza o movimento', 'Ative o movimento reduzido se as transições distraírem você. O feed continuará a receber eventos.'],
      fr: ['Réduisez les animations', 'Activez cette option si les transitions vous distraient. Le flux continue de recevoir les nouveaux événements.'],
      ja: ['動きを抑える', '画面の切り替えが気になる場合は動きを抑えます。新しいイベントは引き続き届きます。'],
      zh: ['减少动态效果', '若过渡动画让你分心，可开启此项。实时动态仍会继续接收新事件。'],
    },
    save: {
      en: ['Save the web preferences', 'Save the theme and motion settings. Open Account and Cloud and check for a preferences revision. If saving fails, reload before editing again.'],
      es: ['Guarda las preferencias web', 'Guarda el tema y el movimiento. En Cuenta y Cloud, busca una revisión de preferences. Si falla el guardado, recarga antes de volver a editar.'],
      pt: ['Salve as preferências web', 'Salve o tema e o movimento. Em Conta e Nuvem, procure uma revisão de preferences. Se falhar, recarregue antes de editar de novo.'],
      fr: ['Enregistrez les préférences', 'Enregistrez le thème et les animations. Vérifiez la révision de preferences dans Compte et Cloud. En cas d’échec, rechargez la page avant de recommencer.'],
      ja: ['ウェブ設定を保存', 'テーマと動きの設定を保存し、アカウントとクラウドで preferences の版を確認します。保存できないときは再読み込みしてから編集します。'],
      zh: ['保存网页偏好设置', '保存主题和动态效果设置。在账号与云端查看 preferences 版本。如果保存失败，请刷新页面后重试。'],
    },
  },
});
