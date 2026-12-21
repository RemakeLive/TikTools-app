import { designFields } from '@/shared/composables/design-props.ts';
import { selectionApi } from './selection-api.ts';

export { createStylePreview, type DesignTarget, type FinderRow } from '@remakelive/ui/devtools';

export function designTargets(element: HTMLElement) {
  return selectionApi.designTargets(element, designFields);
}

export function findComponents(app: HTMLElement) {
  return selectionApi.findComponents(app, designFields);
}
