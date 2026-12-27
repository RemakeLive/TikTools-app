import { startLocalLive } from '../../scripts/dev/local-live.ts';

const server = startLocalLive(['http://localhost:4174', 'http://127.0.0.1:4174'], 'sample_creator');
console.log(server.url.origin);
