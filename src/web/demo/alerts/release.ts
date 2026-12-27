// The UI and desktop installer come from the same immutable release asset.
export const stageVersion = '0.7.1';
export const stageDigest = 'ce1070f0a2dc930586d1e9cd687d1729da4bd2bf716c986bd6551f15d430a2d9';
export const stageSize = 120510;
const repository = 'https://github.com/RemakeLive/plugins-example-tiktools/releases/';
const tag = 'stage-alerts-v' + stageVersion;
export const stageRelease = repository + 'tag/' + tag;
export const stageAsset = repository + 'download/' + tag + '/tiktools.stage-alerts-' + stageVersion + '.plugin';
