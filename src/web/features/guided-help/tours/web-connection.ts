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
    en: ['Connect a public TikTok LIVE', 'Find a creator by handle, check the connection and recover when a room is unavailable.'],
    es: ['Conectar un LIVE público de TikTok', 'Busca al creador por usuario, comprueba la conexión y resuelve los problemas de acceso a la sala.'],
    pt: ['Conectar uma LIVE pública do TikTok', 'Encontre o criador pelo usuário, confira a conexão e resolva problemas de acesso à sala.'],
    fr: ['Se connecter à un LIVE TikTok public', 'Trouvez le créateur par son identifiant, vérifiez la connexion et résolvez les problèmes d’accès.'],
    ja: ['公開中の TikTok LIVE に接続', 'ユーザー名で配信者を検索し、接続状態や入室できない場合の対処法を確認します。'],
    zh: ['连接公开的 TikTok 直播', '按用户名寻找主播，检查连接状态，了解无法进入直播间时的处理方法。'],
  },
  steps: {
    creator: {
      en: ['Use the creator’s handle', 'Copy the name after @ on a public LIVE profile. Enter just that name here. A display name or a full link will fail.'],
      es: ['Usa el nombre de usuario', 'Copia el nombre que sigue a la @ en el perfil de un LIVE público. Introduce solo ese usuario. El apodo o el enlace completo darán error.'],
      pt: ['Use o nome de usuário', 'Copie o nome após o @ no perfil de uma LIVE pública. Digite só esse nome. O apelido ou o link completo dará erro.'],
      fr: ['Utilisez l’identifiant', 'Copiez le nom qui suit le @ sur le profil du LIVE public. Saisissez uniquement ce nom. Le surnom ou le lien complet ne fonctionnera pas.'],
      ja: ['配信者のユーザー名を入力', '公開 LIVE のプロフィールで @ の後ろをコピーします。表示名や URL 全体では接続できません。'],
      zh: ['输入主播用户名', '从公开直播的个人资料中复制 @ 后面的用户名，只填写这个名字。昵称或完整链接无法连接。'],
    },
    explore: {
      en: ['Find an available room', 'Use Explore to look for a live room. Selecting a result can connect immediately. If the list is empty, try a known public handle above.'],
      es: ['Busca una sala disponible', 'Pulsa Explorar para buscar un directo. Elegir un resultado puede conectarte al instante. Si la lista está vacía, prueba con un usuario público conocido.'],
      pt: ['Procure uma sala disponível', 'Use Explorar para buscar uma LIVE. Escolher um resultado pode conectar na hora. Se a lista estiver vazia, tente um usuário público conhecido.'],
      fr: ['Cherchez un salon disponible', 'Explorez les LIVE en cours. Une sélection peut vous connecter immédiatement. Si la liste est vide, essayez un identifiant public connu.'],
      ja: ['配信中のルームを探す', '「探索」で LIVE を探します。結果を選ぶとすぐに接続する場合があります。空なら、配信中のユーザー名を直接入力します。'],
      zh: ['查找可用直播间', '用探索功能查找正在直播的房间。选择结果可能会立即连接。如果列表为空，请直接输入已知的公开用户名。'],
    },
    feed: {
      en: ['Choose where to land', 'Leave this on to see new activity as soon as the channel connects. Turn it off to stay here and inspect the connection status.'],
      es: ['Elige qué ver al conectar', 'Deja la opción activa para ver los eventos nuevos en cuanto conectes. Desactívala para quedarte aquí y comprobar el estado.'],
      pt: ['Escolha o que abrir ao conectar', 'Ative para ver os novos eventos assim que conectar. Desative para ficar aqui e acompanhar o estado da conexão.'],
      fr: ['Choisissez la vue de départ', 'Activez cette option pour voir les nouveaux événements dès la connexion. Désactivez-la pour rester ici et vérifier l’état.'],
      ja: ['接続後の画面を選ぶ', 'オンにすると接続直後から新しいイベントが表示されます。ここで接続状態を確認するにはオフにします。'],
      zh: ['选择连接后的页面', '开启后，连接成功即显示新事件。若要留在这里查看连接状态，请关闭此选项。'],
    },
    connect: {
      en: ['Connect and check the status', 'Press Connect and wait for Live. If offline, check that the creator is on air. If TikTok requires a session, use desktop. Disconnect before switching rooms.'],
      es: ['Conecta y comprueba el estado', 'Pulsa Conectar y espera a ver En directo. Si sigue desconectado, verifica que esté emitiendo. Si TikTok exige sesión, usa la app de escritorio. Desconecta antes de cambiar de sala.'],
      pt: ['Conecte e confira o estado', 'Clique em Conectar e aguarde a confirmação. Se estiver offline, confira se a LIVE começou. Se o TikTok exigir sessão, use o app de computador. Desconecte antes de trocar de sala.'],
      fr: ['Vérifiez la connexion', 'Connectez-vous puis attendez la confirmation. Si le créateur est hors ligne, vérifiez la diffusion. Si TikTok exige une session, utilisez l’appli de bureau. Déconnectez le salon avant d’en changer.'],
      ja: ['接続状態を確認', '「接続」を押し、配信中になるまで待ちます。オフラインなら配信の開始を確認します。TikTok のログインが必要な場合はデスクトップ版を使います。別のルームに移る前に切断します。'],
      zh: ['连接并检查状态', '点击连接，等待显示直播中。如果离线，请确认主播已开播。如果 TikTok 要求登录，请使用桌面版。换房间之前先断开连接。'],
    },
  },
});
