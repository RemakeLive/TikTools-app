export const firstProject = 'stage-alerts';
export const firstCaption = 'overlay-caption';
export const captionProject = /^overlay-caption(?:-[1-9][0-9]*)?$/;
export const webProject = /^stage-alerts(?:-[1-9][0-9]*)?$/;

export function alertTarget(document: string): string {
  return document === 'main' ? firstProject : document;
}
