import { describe, expect, it } from 'vitest';
import { profileReviewItems, type ChangeReviewItem } from '../../../../../../src/web/features/review-shared/model/change-review.ts';
import { defined } from '../../../../../shared/index.ts';

describe('profileReviewItems', () => {
  const entering: ChangeReviewItem = { id: 'incoming', title: 'Active', status: 'added', after: { enabled: true } };
  const leaving: ChangeReviewItem = {
    id: 'leaving',
    title: 'Former member',
    status: 'deleted',
    leaving: true,
    before: { enabled: true },
    after: { enabled: false },
    count: 2,
  };
  const items = [entering, leaving];

  it('hides departing members without removing their data or changing their profile status', () => {
    const filtered = profileReviewItems(items, true);
    expect(filtered).toHaveLength(2);
    expect(defined(filtered[0])).toBe(entering);
    expect(defined(filtered[1])).toEqual({ ...leaving, hidden: true });
    expect(leaving.hidden).toBeUndefined();
  });

  it('returns the original review when showing both directions or reviewing another operation', () => {
    expect(profileReviewItems(items, false)).toBe(items);
  });
});
