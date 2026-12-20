type ReviewItem = import('@remakelive/ui/advanced').ChangeReviewItem;

export type { ChangeReviewStatus } from '@remakelive/ui/advanced';

/** Profile membership is specific to TikTools. Record comparison belongs to the shared UI. */
export interface ChangeReviewItem extends ReviewItem {
  /** Leaves the active set when switching profiles. */
  leaving?: boolean;
}

/** Keep departing records in the review so filtering preserves totals and expanded cards. */
export function profileReviewItems(items: readonly ChangeReviewItem[], onlyNew: boolean): readonly ChangeReviewItem[] {
  if (!onlyNew) return items;
  return items.map(item => item.leaving ? { ...item, hidden: true } : item);
}
