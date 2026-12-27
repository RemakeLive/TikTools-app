// The UI and desktop installer come from the same immutable release asset.
export const stageVersion = '0.7.0';
export const stageDigest = 'af7539da267bfe287d23392084d9bb8384b9c2ec531e3f83310ed9e63d52d097';
export const stageSize = 120394;
const repository = 'https://github.com/RemakeLive/plugins-example-tiktools/releases/';
const tag = 'stage-alerts-v' + stageVersion;
export const stageRelease = repository + 'tag/' + tag;
export const stageAsset = repository + 'download/' + tag + '/tiktools.stage-alerts-' + stageVersion + '.plugin';
