import { describe, expect, test } from 'vitest';

import {
  applyConditionTemplate,
  type ConditionTemplate,
} from '@automation/behavior/condition-templates.ts';
import { EVENT_KIND } from '../../../shared/index.ts';

function template(overrides: Partial<ConditionTemplate> = {}): ConditionTemplate {
  return {
    id: 'demo.basic',
    triggers: [EVENT_KIND.tiktokChat],
    title: { default: 'Demo', i18key: '' },
    rows: [{ path: 'event.data.comment', operator: 'contains', value: 'hi' }],
    ...overrides,
  };
}

describe('applyConditionTemplate', () => {
  test('literals pass through with values carried over', () => {
    const filters = applyConditionTemplate(
      template({ rows: [{ path: 'event.data.comment', operator: 'in', value: '', values: ['a', 'b'] }] }),
      {},
    );
    expect(filters).toEqual([{ path: 'event.data.comment', operator: 'in', value: '', values: ['a', 'b'] }]);
  });

  test('params substitute answers, normalize numbers, and fall back to defaults', () => {
    const tpl = template({
      params: [
        { key: 'threshold', label: { default: 'Threshold', i18key: '' }, kind: 'number', default: '0.7' },
        { key: 'word', label: { default: 'Word', i18key: '' }, kind: 'text', default: 'spam' },
      ],
      rows: [
        { path: 'event.intel.comment.spam.score', operator: 'gte', value: { param: 'threshold' } },
        { path: 'event.data.comment', operator: 'contains', value: { param: 'word' } },
      ],
    });
    expect(applyConditionTemplate(tpl, { threshold: '0.90', word: ' free ' }).map((filter) => filter.value))
      .toEqual(['0.9', 'free']);
    // Missing answers use defaults; garbage numbers fall back too.
    expect(applyConditionTemplate(tpl, {}).map((filter) => filter.value)).toEqual(['0.7', 'spam']);
    expect(applyConditionTemplate(tpl, { threshold: 'lots' })[0]?.value).toBe('0.7');
  });

  test('unknown param keys resolve leniently instead of throwing', () => {
    const filters = applyConditionTemplate(
      template({ rows: [{ path: 'event.data.comment', operator: 'eq', value: { param: 'ghost' } }] }),
      {},
    );
    expect(filters).toEqual([{ path: 'event.data.comment', operator: 'eq', value: '' }]);
  });
});
