import { defineHostedTour } from '../model/define-tour.ts';

export default defineHostedTour({
  id: 'webConnection',
  route: '/connections',
  scope: 'connections',
  tags: ['connection'],
  icon: 'link',
  shape: 'custom',
  layout: [
    { id: 'creator', target: 'connection-handle', policy: 'cancel' },
    { id: 'explore', target: 'connection-explorer', policy: 'skip' },
    { id: 'feed', target: 'connection-open-feed', policy: 'skip' },
    { id: 'connect', target: 'connection-form', policy: 'cancel' },
  ],
  card: {
    en: ['Connect to TikTok LIVE', 'Find a public stream and open its feed.'],
    es: ['Conectar TikTok LIVE', 'Busca un directo público y abre su feed.'],
    pt: ['Conectar ao TikTok LIVE', 'Encontre uma live pública e abra o feed.'],
    fr: ['Rejoindre un LIVE TikTok', 'Trouvez un LIVE public et ouvrez son flux.'],
    ja: ['TikTok LIVE に接続', '公開配信を探してフィードを開きます。'],
    zh: ['连接 TikTok 直播', '查找公开直播并打开动态。'],
  },
  steps: {
    creator: {
      en: ['Enter a handle', 'Copy just the part after @ on the creator’s profile.'],
      es: ['Indica el usuario', 'Copia solo lo que sigue a la @ en el perfil del creador.'],
      pt: ['Digite o usuário', 'Copie apenas o que vem depois de @ no perfil do criador.'],
      fr: ['Saisir l’identifiant', 'Copiez uniquement le texte après le @ du profil.'],
      ja: ['ユーザー名を入力', '配信者のプロフィールで @ の後ろだけをコピーします。'],
      zh: ['输入用户名', '只复制主播个人主页上 @ 后的内容。'],
    },
    explore: {
      en: ['Find a room', 'Search in Explore. Pressing Connect in a row joins that room immediately.'],
      es: ['Busca una sala', 'En Explorar, el botón Conectar de cada fila abre esa sala al instante.'],
      pt: ['Procure uma sala', 'Em Explorar, o botão Conectar de cada linha abre a sala na hora.'],
      fr: ['Trouver un salon', 'Dans Explorer, le bouton de connexion de chaque ligne ouvre directement ce salon.'],
      ja: ['ルームを探す', '検索結果の「接続」を押すと、そのルームにすぐ接続します。'],
      zh: ['查找直播间', '在搜索结果中点击“连接”会立即进入该直播间。'],
    },
    feed: {
      en: ['Open the feed', 'Turn this on to see new events as soon as you connect.'],
      es: ['Abre el feed', 'Activa esta opción para ver los eventos al conectar.'],
      pt: ['Abra o feed', 'Ative esta opção para ver os eventos assim que se conectar.'],
      fr: ['Ouvrir le flux', 'Activez cette option pour voir les événements dès la connexion.'],
      ja: ['フィードを開く', 'オンにすると接続直後からイベントが表示されます。'],
      zh: ['打开动态', '开启此选项，连接成功后即可看到新事件。'],
    },
    connect: {
      en: ['Connect', 'Wait for Live. If TikTok requires a login, use the desktop app.'],
      es: ['Conecta', 'Espera a ver «En directo». Si TikTok pide iniciar sesión, usa la app de escritorio.'],
      pt: ['Conecte', 'Aguarde o status ao vivo. Se o TikTok pedir login, use o app para computador.'],
      fr: ['Se connecter', 'Attendez le statut en direct. Si TikTok exige un compte, utilisez l’appli de bureau.'],
      ja: ['接続を確認', '配信中の表示を待ちます。TikTok のログインが必要な場合はデスクトップ版を使います。'],
      zh: ['确认连接', '等待显示直播中。若 TikTok 要求登录，请使用桌面版。'],
    },
  },
});
