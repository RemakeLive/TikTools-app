/** Connection-example help strings per locale. Extracted from the docs experience copy when the docs moved to RemakeLive/remakelive-studio-site; keep in sync with the site copy. */
import type { DemoLocale } from './scenarios.ts';

export interface ConnectionStatesCopy { label: string; normal: string; offline: string; auth: string; offlineHelp: string; authHelp: string }

export const connectionCopy: Record<DemoLocale, ConnectionStatesCopy> = {
  "en": {
    "label": "Connection example",
    "normal": "Successful connection",
    "offline": "Creator offline",
    "auth": "Session required",
    "offlineHelp": "The creator is not live. Confirm their broadcast has started before trying again.",
    "authHelp": "This room requires an authorized TikTok session. In the desktop app, use a fresh session cookie in the masked field. Never paste credentials into this demo."
  },
  "es": {
    "label": "Situación de práctica",
    "normal": "Conexión correcta",
    "offline": "Creador sin LIVE",
    "auth": "Sesión no válida",
    "offlineHelp": "Comprueba que el creador esté transmitiendo y que el identificador sea correcto antes de volver a conectar.",
    "authHelp": "Si la sala requiere autenticación, utiliza una sesión autorizada reciente en el campo de cookie. No compartas su valor."
  },
  "pt": {
    "label": "Estado da conexão",
    "normal": "Conexão normal",
    "offline": "Criador offline",
    "auth": "Sessão necessária",
    "offlineHelp": "O criador não está transmitindo. Confira se a LIVE começou antes de tentar novamente ou use o monitoramento na aplicação.",
    "authHelp": "A sala exige uma sessão autorizada. Na aplicação, use o campo mascarado de cookie e confira os diagnósticos. A demonstração não precisa de uma credencial real."
  },
  "fr": {
    "label": "Exemple de connexion",
    "normal": "Connexion réussie",
    "offline": "Créateur hors ligne",
    "auth": "Session requise",
    "offlineHelp": "Le créateur n’est pas en direct. Vérifiez que sa diffusion a commencé avant de réessayer.",
    "authHelp": "Cette salle exige une session TikTok autorisée. Dans l’application de bureau, saisissez un cookie de session récent dans le champ masqué. Ne collez jamais de véritables identifiants dans cette démo."
  },
  "zh": {
    "label": "连接示例",
    "normal": "连接成功",
    "offline": "主播未开播",
    "auth": "需要会话",
    "offlineHelp": "主播尚未开播。请确认直播已经开始，再重试连接。",
    "authHelp": "此直播间需要授权的 TikTok 会话。在桌面应用中，将新的会话 Cookie 填入遮蔽内容的字段。请勿将凭据粘贴到本演示中。"
  },
  "ja": {
    "label": "接続のサンプル",
    "normal": "接続に成功",
    "offline": "配信者がオフライン",
    "auth": "セッションが必要",
    "offlineHelp": "配信者は現在 LIVE を行っていません。配信が始まったことを確認してから再試行してください。",
    "authHelp": "このルームには、許可された TikTok セッションが必要です。デスクトップアプリのマスクされた入力欄で、新しいセッション Cookie を使ってください。このデモに実際の認証情報を貼り付けないでください。"
  }
};
