import { describe, expect, it } from 'vitest';
import type { AnalyticsTopViewer } from '../../../../../../src/shared/messages.ts';
import { analyticsDelta } from '../../../../../../src/web/entities/analytics/lib/analytics-delta.ts';
import { buildLineGeometry, buildStackedBars } from '../../../../../../src/web/entities/analytics/lib/chart-geometry.ts';
import { filterContributors, rankContributors, sortContributors } from '../../../../../../src/web/entities/analytics/lib/contributors.ts';
import { defined } from '../../../../../shared/index.ts';
import { analyticsTopViewer } from '../../../../support/viewers.ts';

// Merged by entity: these lib tests share no state, and one isolated
// module setup beats three under `isolate:true`.


function viewer(uniqueId: string, chats: number): AnalyticsTopViewer {
  return analyticsTopViewer({ uniqueId, chats, interactions: chats });
}

const ranked = rankContributors([viewer('luna', 5), viewer('Mango', 9), viewer('zeta', 5)]);

describe('contributors', () => {
  it('ranks in host order', () => {
    expect(ranked.map((row) => [row.uniqueId, row.rank])).toEqual([
      ['luna', 1],
      ['Mango', 2],
      ['zeta', 3],
    ]);
  });

  it('filters case-insensitively and ignores a leading @', () => {
    expect(filterContributors(ranked, '@man').map((row) => row.uniqueId)).toEqual(['Mango']);
    expect(filterContributors(ranked, '  ')).toHaveLength(3);
  });

  it('sorts by numeric and text columns with rank as tie-breaker', () => {
    expect(sortContributors(ranked, 'chats', 'desc').map((row) => row.uniqueId)).toEqual(['Mango', 'luna', 'zeta']);
    expect(sortContributors(ranked, 'uniqueId', 'asc').map((row) => row.uniqueId)).toEqual(['luna', 'Mango', 'zeta']);
  });
});

const NEW = 'new';

describe('analyticsDelta', () => {
  it('shows nothing when there is no previous period to compare with', () => {
    expect(analyticsDelta(50, null, NEW)).toEqual({ text: '', tone: 'none' });
  });

  it('shows a flat dash when the metric is zero in both periods', () => {
    expect(analyticsDelta(0, 0, NEW)).toEqual({ text: '—', tone: 'flat' });
  });

  it('labels growth from zero as new instead of dividing by zero', () => {
    expect(analyticsDelta(7, 0, NEW)).toEqual({ text: '▲ new', tone: 'up' });
  });

  it('reports the rounded percentage of an increase and a decrease', () => {
    expect(analyticsDelta(150, 100, NEW)).toEqual({ text: '▲ 50%', tone: 'up' });
    expect(analyticsDelta(25, 100, NEW)).toEqual({ text: '▼ 75%', tone: 'down' });
  });

  it('reads a change under half a percent as unchanged', () => {
    expect(analyticsDelta(1002, 1000, NEW)).toEqual({ text: '=', tone: 'flat' });
    expect(analyticsDelta(1000, 1000, NEW)).toEqual({ text: '=', tone: 'flat' });
  });

  it('treats negative totals as zero on either side', () => {
    expect(analyticsDelta(-5, 0, NEW)).toEqual({ text: '—', tone: 'flat' });
    expect(analyticsDelta(10, -3, NEW)).toEqual({ text: '▲ new', tone: 'up' });
  });
});

const box = { width: 120, height: 60, pad: 10 };

describe('chart geometry', () => {
  it('scales a line against its maximum', () => {
    const geometry = buildLineGeometry([0, 5, 10], box);
    expect(geometry.max).toBe(10);
    expect(geometry.points.map((point) => [point.x, point.y])).toEqual([
      [10, 50],
      [60, 30],
      [110, 10],
    ]);
    expect(geometry.line).toBe('M10,50 L60,30 L110,10');
    expect(geometry.area).toBe('M10,50 L60,30 L110,10 L110,50 L10,50 Z');
  });

  it('keeps flat zero series on the baseline and handles empty input', () => {
    expect(buildLineGeometry([0, 0], box).points.every((point) => point.y === 50)).toBe(true);
    expect(buildLineGeometry([], box)).toEqual({ line: '', area: '', points: [], max: 0 });
  });

  it('stacks layers bottom-up against the tallest total', () => {
    const { bars, max } = buildStackedBars(
      [
        { key: 'a', values: [2, 0] },
        { key: 'b', values: [2, 1] },
      ],
      2,
      box,
    );
    expect(max).toBe(4);
    expect(defined(bars[0]).segments).toEqual([
      { key: 'a', y: 30, height: 20, value: 2 },
      { key: 'b', y: 10, height: 20, value: 2 },
    ]);
    expect(defined(bars[1]).segments).toEqual([{ key: 'b', y: 40, height: 10, value: 1 }]);
  });
});
