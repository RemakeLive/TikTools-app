import type { Locale } from '@/shared/i18n/supported-locales.ts';

export const desktopGoogleLifetime = 5 * 60_000;
export const desktopGoogleCopy = {
  en: {
    start: 'Continue with Google', title: 'Sign in to Studio desktop',
    browser: 'Choose your Google account in the browser. Paste the code here within 5 minutes.',
    purpose: 'Continue only if you started this sign-in from Studio on this computer.',
    code: 'One-time code', copy: 'Copy code', copied: 'Code copied', manual: 'Select the code and copy it manually.',
    returnToApp: 'Paste this code into Studio on this computer. Never share it. Finish within 5 minutes of starting.',
    invalid: 'This code is invalid or expired. Check the code or start again.',
    expired: 'Start sign-in again from Studio on your computer.',
  },
  es: {
    start: 'Continuar con Google', title: 'Iniciar sesión en Studio de escritorio',
    browser: 'Elige tu cuenta de Google en el navegador y pega el código aquí antes de 5 minutos.',
    purpose: 'Continúa solo si iniciaste el acceso desde Studio en este equipo.',
    code: 'Código de un solo uso', copy: 'Copiar código', copied: 'Código copiado', manual: 'Selecciona el código y cópialo manualmente.',
    returnToApp: 'Pega este código en Studio en este equipo. Nunca lo compartas. Tienes 5 minutos desde el inicio.',
    invalid: 'El código es incorrecto o ha vencido. Revísalo o vuelve a empezar.',
    expired: 'Vuelve a iniciar sesión desde Studio en tu equipo.',
  },
  pt: {
    start: 'Continuar com o Google', title: 'Entrar no Studio para desktop',
    browser: 'Escolha sua conta do Google no navegador e cole o código aqui em até 5 minutos.',
    purpose: 'Continue apenas se você iniciou o acesso pelo Studio neste computador.',
    code: 'Código de uso único', copy: 'Copiar código', copied: 'Código copiado', manual: 'Selecione o código e copie manualmente.',
    returnToApp: 'Cole o código no Studio neste computador. Nunca o compartilhe. Conclua em até 5 minutos após o início.',
    invalid: 'Código inválido ou expirado. Confira o código ou recomece.',
    expired: 'Reinicie o acesso pelo Studio no seu computador.',
  },
  fr: {
    start: 'Continuer avec Google', title: 'Connexion à Studio sur ordinateur',
    browser: 'Choisissez votre compte Google dans le navigateur et collez le code ici dans les 5 minutes.',
    purpose: 'Continuez uniquement si vous avez lancé la connexion depuis Studio sur cet ordinateur.',
    code: 'Code à usage unique', copy: 'Copier le code', copied: 'Code copié', manual: 'Sélectionnez et copiez le code manuellement.',
    returnToApp: 'Collez ce code dans Studio sur cet ordinateur. Ne le partagez jamais. Vous avez 5 minutes depuis le début.',
    invalid: 'Code incorrect ou expiré. Vérifiez le code ou recommencez.',
    expired: 'Relancez la connexion depuis Studio sur votre ordinateur.',
  },
  zh: {
    start: '使用 Google 继续', title: '登录 Studio 桌面版',
    browser: '在浏览器中选择 Google 帐号，5 分钟内将代码粘贴到这里。',
    purpose: '仅当你从这台电脑上的 Studio 发起登录时才继续。',
    code: '一次性代码', copy: '复制代码', copied: '代码已复制', manual: '请选中代码并手动复制。',
    returnToApp: '请将代码粘贴到这台电脑上的 Studio。切勿分享。请在发起登录后 5 分钟内完成。',
    invalid: '代码无效或已过期。请检查代码或重新开始。',
    expired: '请从电脑上的 Studio 重新登录。',
  },
  ja: {
    start: 'Google で続行', title: 'デスクトップ版 Studio にログイン',
    browser: 'ブラウザで Google アカウントを選択し、5 分以内にここにコードを貼り付けてください。',
    purpose: 'このパソコンの Studio からログインを開始した場合のみ続行してください。',
    code: 'ワンタイムコード', copy: 'コードをコピー', copied: 'コピーしました', manual: 'コードを選択して手動でコピーしてください。',
    returnToApp: 'このパソコンの Studio にコードを貼り付けてください。他人と共有せず、開始から 5 分以内に完了してください。',
    invalid: 'コードが無効か期限切れです。確認するか、最初からやり直してください。',
    expired: 'パソコンの Studio からログインをやり直してください。',
  },
} satisfies Record<Locale, Record<string, string>>;
