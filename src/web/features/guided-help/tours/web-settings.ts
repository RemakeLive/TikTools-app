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
    en: ['Customize the workspace', 'Choose language, theme and motion.'],
    es: ['Personalizar la interfaz', 'Ajusta idioma, tema y movimiento.'],
    pt: ['Personalizar a interface', 'Escolha idioma, tema e movimento.'],
    fr: ['Personnaliser l’interface', 'Réglez la langue, le thème et les animations.'],
    ja: ['画面をカスタマイズ', '言語、テーマ、動きを設定します。'],
    zh: ['自定义界面', '设置语言、主题和动效。'],
  },
  steps: {
    language: {
      en: ['Choose a language', 'Menus switch immediately. Chat stays in its original language.'],
      es: ['Elige idioma', 'Los menús cambian al instante. El chat conserva su idioma.'],
      pt: ['Escolha o idioma', 'Os menus mudam na hora. O chat mantém o idioma original.'],
      fr: ['Choisir la langue', 'Les menus changent aussitôt. Le chat garde sa langue d’origine.'],
      ja: ['言語を選択', 'メニューがすぐに切り替わります。チャットは元の言語のままです。'],
      zh: ['选择语言', '菜单立即切换，聊天内容保留原文。'],
    },
    theme: {
      en: ['Follow the device', 'Select System to switch automatically between light and dark.'],
      es: ['Usa el tema del sistema', 'Elige Sistema para alternar entre claro y oscuro con tu dispositivo.'],
      pt: ['Use o tema do sistema', 'Escolha Sistema para acompanhar o modo claro ou escuro do dispositivo.'],
      fr: ['Suivre le système', 'Sélectionnez Système pour suivre le mode clair ou sombre de l’appareil.'],
      ja: ['端末に合わせる', '「システム」で端末に合わせて明暗が切り替わります。'],
      zh: ['跟随系统', '选择“系统”，随设备自动切换浅色和深色。'],
    },
    motion: {
      en: ['Reduce motion', 'Turn this on for fewer transitions. Events keep coming in.'],
      es: ['Reduce el movimiento', 'Activa esta opción para reducir las transiciones. Seguirás recibiendo eventos.'],
      pt: ['Reduza o movimento', 'Ative para reduzir as transições. Os eventos continuam chegando.'],
      fr: ['Réduire les animations', 'Activez cette option pour réduire les transitions. Le flux reste actif.'],
      ja: ['動きを減らす', 'オンにすると画面の動きが減ります。イベントの受信は続きます。'],
      zh: ['减少动效', '开启后减少过渡动画，仍会接收新事件。'],
    },
    save: {
      en: ['Save and verify', 'Save, then look for preferences under Account & Cloud.'],
      es: ['Guarda y comprueba', 'Guarda y busca preferences en Cuenta y Cloud.'],
      pt: ['Salve e confira', 'Salve e procure preferences em Conta e Cloud.'],
      fr: ['Enregistrer et vérifier', 'Enregistrez, puis cherchez preferences dans Compte et Cloud.'],
      ja: ['保存を確認', '保存後、アカウントとクラウドで preferences を探します。'],
      zh: ['确认保存', '保存后在账号与云端查找 preferences。'],
    },
  },
});
