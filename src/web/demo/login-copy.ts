import type { DemoLocale } from './scenarios.ts';

export const loginCopy = {
  es: {
    title: "Acceso a TikTools",
    detail: "Prueba TikTools con la cuenta de demostración o entra como invitado. No necesitas correo ni contraseña.",
    signIn: "Usar cuenta demo",
    guest: "Entrar como invitado",
    skip: "No volver a mostrar",
    setting: "Mostrar el acceso al abrir la demo",
  },
  en: {
    title: "Sign in to TikTools",
    detail: "Try TikTools with the demo account or continue as a guest. No email or password needed.",
    signIn: "Use demo account",
    guest: "Continue as guest",
    skip: "Don’t show again",
    setting: "Show sign-in when the demo opens",
  },
  pt: {
    title: "Entrar no TikTools",
    detail: "Teste o TikTools com a conta de demonstração ou entre como visitante. Você não precisa de e-mail nem senha.",
    signIn: "Usar conta demo",
    guest: "Entrar como visitante",
    skip: "Não mostrar novamente",
    setting: "Mostrar o acesso ao abrir a demo",
  },
  fr: {
    title: "Connexion à TikTools",
    detail: "Essayez TikTools avec le compte de démo ou en tant qu’invité. Aucun e-mail ni mot de passe requis.",
    signIn: "Utiliser le compte démo",
    guest: "Continuer en invité",
    skip: "Ne plus afficher",
    setting: "Afficher la connexion au lancement de la démo",
  },
  ja: {
    title: "TikTools にログイン",
    detail: "デモアカウントまたはゲストとしてお試しください。メールアドレスやパスワードは不要です。",
    signIn: "デモアカウントを使う",
    guest: "ゲストとして続行",
    skip: "次回から表示しない",
    setting: "デモ起動時にログイン画面を表示",
  },
  zh: {
    title: "登录 TikTools",
    detail: "使用演示账号体验 TikTools，或以访客身份继续。无需邮箱或密码。",
    signIn: "使用演示账号",
    guest: "以访客身份继续",
    skip: "不再显示",
    setting: "打开演示时显示登录窗口",
  },
} as const satisfies Record<DemoLocale, Record<string, string>>;
