// The UI and desktop installer come from the same immutable release asset.
export const stageVersion = '0.2.0';
export const stageDigest = 'ded5389672a98e54d871e119f1077b8e9d085ae31a9d99347244d729ab39149e';
export const stageSize = 23610;
export const stageScriptHash = 'sha256-3yfJBrVVInaxThmKwsCjaS/ESB381CiA0uFXK3uMFAM=';
const repository = 'https://github.com/RemakeLive/plugins-example-tiktools/releases/';
const tag = 'stage-alerts-v' + stageVersion;
export const stageRelease = repository + 'tag/' + tag;
export const stageAsset = repository + 'download/' + tag + '/tiktools.stage-alerts-' + stageVersion + '.plugin';
