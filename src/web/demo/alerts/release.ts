// The UI and desktop installer come from the same immutable release asset.
export const stageVersion = '0.4.0';
export const stageDigest = '16b25d1077b58c44d6c814fd701ff163a558cecfad7ccc61ee6807d904164ffc';
export const stageSize = 25126;
export const stageScriptHash = 'sha256-G88YKkR7OTgUJcfdPWmr20/OXQAHI8xdlMMZRG7Fy4g=';
const repository = 'https://github.com/RemakeLive/plugins-example-tiktools/releases/';
const tag = 'stage-alerts-v' + stageVersion;
export const stageRelease = repository + 'tag/' + tag;
export const stageAsset = repository + 'download/' + tag + '/tiktools.stage-alerts-' + stageVersion + '.plugin';
