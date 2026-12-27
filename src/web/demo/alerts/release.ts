// The UI and desktop installer come from the same immutable release asset.
export const stageVersion = '0.6.0';
export const stageDigest = '8d24e0eef3051bae289c738c430bfda3c4c384d3f9665bc636c6b07c6ddbaacb';
export const stageSize = 27824;
const repository = 'https://github.com/RemakeLive/plugins-example-tiktools/releases/';
const tag = 'stage-alerts-v' + stageVersion;
export const stageRelease = repository + 'tag/' + tag;
export const stageAsset = repository + 'download/' + tag + '/tiktools.stage-alerts-' + stageVersion + '.plugin';
