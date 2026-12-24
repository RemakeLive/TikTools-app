import { describe, expect, test } from 'vitest';
import { builtinConditionTemplates, builtinConditionTemplatesFor } from '@automation/behavior/builtin-condition-templates.ts';
import { applyConditionTemplate, validConditionTemplateAnswers } from '@automation/behavior/condition-templates.ts';
import { fieldsForTrigger, operatorsFor } from '@automation/behavior/fields.ts';
import { matchesAllFilters } from '@automation/behavior/testing/filter-matcher.ts';
import { EVENT_KIND, defined } from '@tests/shared/index.ts';

const templates = builtinConditionTemplates();
const get = (id: string) => defined(templates.find(template => template.id === id));

describe('built-in condition templates', () => {
  test('uses trigger-specific fields and never advertises nonexistent processor paths', () => {
    expect(new Set(templates.map(template => template.id)).size).toBe(templates.length);
    expect(templates.length).toBeGreaterThanOrEqual(10);
    for (const template of templates) {
      for (const trigger of template.triggers ?? []) {
        const fields = fieldsForTrigger(trigger);
        for (const row of template.rows) {
          expect(row.path).not.toContain('event.intel');
          // The native like accumulator adds these optional paths after mapping;
          // it is not exposed as a scalar by the generated event field picker.
          if (template.id.startsWith('likes-goal-')) {
            expect(trigger).toBe(EVENT_KIND.tiktokLike);
            expect(row.path).toMatch(/^event\.data\.aggregation\.(global|user)\.(previous|total)$/);
          } else {
            const field = defined(fields.find(field => field.path === row.path));
            expect(operatorsFor(field.kind)).toContain(row.operator);
          }
        }
      }
    }
    expect(builtinConditionTemplatesFor(EVENT_KIND.tiktokGift).map(template => template.id)).not.toContain('chatCommand');
    expect(builtinConditionTemplatesFor(EVENT_KIND.liveChat).map(template => template.id)).toContain('chatCommand');
    expect(builtinConditionTemplatesFor('unsupported')).toEqual([]);
  });

  test('filters actual chat and gift events, without requiring enrichment', () => {
    expect(matchesAllFilters(applyConditionTemplate(get('chatCommand'), { command: '!help' }), { data: { comment: '!help me' } })).toBe(true);
    expect(matchesAllFilters(applyConditionTemplate(get('chatCommand'), { command: '!help' }), { data: { comment: 'say !help' } })).toBe(false);
    expect(matchesAllFilters(applyConditionTemplate(get('specificGift'), { gift: 'Rose' }), { data: { giftName: 'Rose' } })).toBe(true);
    expect(matchesAllFilters(applyConditionTemplate(get('specificGift'), { gift: 'Rose' }), { data: { giftName: 'Other' } })).toBe(false);
    expect(matchesAllFilters(applyConditionTemplate(get('subscribers'), {}), { user: { isSubscriber: true } })).toBe(true);
    expect(matchesAllFilters(applyConditionTemplate(get('subscribers'), {}), { user: {} })).toBe(false);
  });

  test('requires valid configurable values before applying', () => {
    expect(validConditionTemplateAnswers(get('specificViewer'), {})).toBe(false);
    expect(validConditionTemplateAnswers(get('specificViewer'), { viewer: 'Luna' })).toBe(true);
    for (const value of ['0', '-1', '0.5', 'Infinity', 'abc', '', '9007199254740993', '0x10', '0b10', '1e3', '20.0']) {
      expect(validConditionTemplateAnswers(get('likePacket'), { likes: value })).toBe(false);
    }
    expect(validConditionTemplateAnswers(get('likePacket'), { likes: '20' })).toBe(true);
    const boundary = '9007199254740991';
    expect(validConditionTemplateAnswers(get('likePacket'), { likes: boundary })).toBe(true);
    expect(applyConditionTemplate(get('likePacket'), { likes: boundary })[0]?.value).toBe(boundary);
  });
});
