// The demo installs the same archive as Windows. The web renderer ships independently.
export const stageWebVersion = '0.7.3';
export const stageVersion = '0.7.2';
export const stageDigest = 'f93656247ca0e832ae1ba7840a09161c10477eae4571569d6316ece90a9acef3';
export const stageSize = 120673;
const repository = 'https://github.com/RemakeLive/remakelive-studio-plugins/releases/';
const tag = 'stage-alerts-v' + stageVersion;
export const stageRelease = repository + 'tag/' + tag;
export const stageAsset = repository + 'download/' + tag + '/tiktools.stage-alerts-' + stageVersion + '.plugin';
