import type { DemoLocale } from './scenarios.ts';

export const loginCopy = {
  es: {
    title: "Prueba TikTools",
    detail: "Conecta un canal de ejemplo y prueba alertas con datos ficticios. Para guardar tus proyectos en la web, inicia sesión o crea una cuenta.",
    signIn: "Iniciar sesión o crear cuenta",
    tryDemo: "Probar la demo",
    skip: "No volver a mostrar",
    setting: "Mostrar la bienvenida al abrir la demo",
  },
  en: {
    title: "Try TikTools",
    detail: "Connect a sample channel and test alerts with fictional data. Sign in or create an account to save your projects on the web.",
    signIn: "Sign in or create an account",
    tryDemo: "Try the demo",
    skip: "Don’t show again",
    setting: "Show the welcome message when the demo opens",
  },
  pt: {
    title: "Experimente o TikTools",
    detail: "Conecte um canal de exemplo e teste alertas com dados fictícios. Entre ou crie uma conta para salvar seus projetos na web.",
    signIn: "Entrar ou criar conta",
    tryDemo: "Testar a demo",
    skip: "Não mostrar novamente",
    setting: "Mostrar as boas-vindas ao abrir a demo",
  },
  fr: {
    title: "Découvrir TikTools",
    detail: "Connectez une chaîne fictive et testez les alertes. Pour enregistrer vos projets en ligne, connectez-vous ou créez un compte.",
    signIn: "Se connecter ou créer un compte",
    tryDemo: "Essayer la démo",
    skip: "Ne plus afficher",
    setting: "Afficher le message de bienvenue dans la démo",
  },
  ja: {
    title: "TikTools を試す",
    detail: "架空のチャンネルでアラートを試せます。ウェブでプロジェクトを保存するにはログインするかアカウントを作成してください。",
    signIn: "ログインまたは新規登録",
    tryDemo: "デモを試す",
    skip: "次回から表示しない",
    setting: "デモ開始時に案内を表示",
  },
  zh: {
    title: "体验 TikTools",
    detail: "连接示例频道，用模拟数据测试提醒。登录或注册后即可在线保存项目。",
    signIn: "登录或注册",
    tryDemo: "试用演示",
    skip: "不再显示",
    setting: "打开演示时显示欢迎信息",
  },
} as const satisfies Record<DemoLocale, Record<string, string>>;
