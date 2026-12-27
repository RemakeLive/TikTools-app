// The UI and desktop installer come from the same immutable release asset.
export const stageVersion = '0.5.0';
export const stageDigest = '088947a50b893f6c2f67caccb77bbbe4ce1fd6eb5fd082b75115d754a1911a1e';
export const stageSize = 25123;
const repository = 'https://github.com/RemakeLive/plugins-example-tiktools/releases/';
const tag = 'stage-alerts-v' + stageVersion;
export const stageRelease = repository + 'tag/' + tag;
export const stageAsset = repository + 'download/' + tag + '/tiktools.stage-alerts-' + stageVersion + '.plugin';
