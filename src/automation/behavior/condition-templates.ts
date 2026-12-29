import type { ConditionMatchMode, EventFilter, FilterOperator, Localized } from './types.ts';
import { CHAT_COMMAND_PREFIXES, parseChatCommand } from './chat-command.ts';

/**
 * Generic condition templates for the event editor's "Only if…" section.
 *
 * Hand-writing filters is expert work (paths, operators, numeric edges), so
 * templates bundle ready-made rows behind a name: "Chat command" fills
 * the section in one click. Templates are data in a trigger-specific built-in catalog. The editor
 * shows the Templates button only when the current trigger has presets.
 *
 * Two shapes:
 *
 * - Simple: fixed rows, applied as-is.
 * - Configurable: rows reference `params` (`{ param: 'threshold' }`); the
 *   editor opens a config modal with one typed field per param, then builds
 *   the filters from the answers. Params keep templates reusable instead of
 *   hardcoding one author's magic numbers.
 *
 * Engine contract (do not break it): the host matcher (`filters.rs`) treats
 * filter values as literal strings, so a `{{path}}` value would compare
 * literally and never match; the shared filter corpus pins this. Template
 * rows therefore store plain dotted paths and literal values; cross-field
 * references need a host matcher change first. Applying a template
 * replaces the section's rows; every row stays editable inline afterwards.
 *
 * UI-agnostic on purpose: `src/automation` never imports from `src/web`.
 * Labels are `Localized` so editors resolve them with `i18nText`.
 */
export type ConditionTemplateParamKind = 'text' | 'digits' | 'number' | 'gift' | 'user' | 'command' | 'prefix';

export interface ConditionTemplateParam {
  /** Stable within its template; rows reference it as `{ param: key }`. */
  key: string;
  label: Localized;
  hint?: Localized;
  kind: ConditionTemplateParamKind;
  /** Default answer, in exactly the string form the filter stores. */
  default: string;
  /** Number-only editor bounds; ignored for text params. */
  min?: number;
  max?: number;
  step?: number;
}

/** A literal filter value, or a reference to the template's config answer. */
export type ConditionTemplateValue = string | { param: string; commandPart?: 'prefix' | 'command' };

export interface ConditionTemplateRow {
  /** Plain dotted path, exactly what the filter stores (never `{{}}`). */
  path: string;
  operator: FilterOperator;
  value: ConditionTemplateValue;
  /** Value list for every operator that takes one; `in` included. */
  values?: string[];
  /** `any` (default) or `all`; `neq` lists normalize to `all`. */
  quantifier?: 'any' | 'all';
  /** Optional `match.<alias>` capture name. */
  as?: string;
}

export interface ConditionTemplate {
  /** Stable across triggers; unique within the built-in catalog. */
  id: string;
  title: Localized;
  description?: Localized;
  /** Event types this template applies to. */
  triggers: string[];
  params?: ConditionTemplateParam[];
  rows: ConditionTemplateRow[];
  matchMode?: ConditionMatchMode;
}

function parseTemplateNumber(param: ConditionTemplateParam, raw: string): number | undefined {
  // Counts only accept decimal integers. Reject JavaScript radix/exponent
  // syntax and unsafe integers rather than silently rounding the threshold.
  if (param.step === 1 ? !/^[+-]?\d+$/.test(raw) : !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)) return undefined;
  const value = Number(raw);
  if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER) return undefined;
  if (param.step === 1 && !Number.isSafeInteger(value)) return undefined;
  if ((param.min !== undefined && value < param.min) || (param.max !== undefined && value > param.max)) return undefined;
  return value;
}

function resolveParamValue(
  param: ConditionTemplateParam | undefined,
  answer: string | undefined,
  commandPart?: 'prefix' | 'command',
): string {
  const candidate = (answer ?? param?.default ?? '').trim();
  if (commandPart) return parseChatCommand(candidate)?.[commandPart] ?? '';
  if (!param || param.kind !== 'number') return candidate;
  // Numbers normalize (`0.70` → `0.7`); garbage falls back to a valid
  // default, else empty — the table flags it as missing instead of
  // storing a value that can never match.
  const parsed = parseTemplateNumber(param, candidate);
  if (parsed !== undefined) return String(parsed);
  const fallback = parseTemplateNumber(param, param.default.trim());
  return fallback === undefined ? '' : String(fallback);
}

/**
 * Build the section's filters from a template and its config answers.
 * Missing answers fall back to param defaults; unknown param keys resolve
 * leniently so one bad row never breaks the whole apply.
 */
export function applyConditionTemplate(
  template: ConditionTemplate,
  answers: Record<string, string>,
): EventFilter[] {
  const params = new Map((template.params ?? []).map((param) => [param.key, param]));
  return template.rows.map((row) => {
    const filter: EventFilter = {
      path: row.path,
      operator: row.operator,
      value: typeof row.value === 'string'
        ? row.value
        : resolveParamValue(params.get(row.value.param), answers[row.value.param], row.value.commandPart),
    };
    if (row.values) filter.values = [...row.values];
    if (row.quantifier) filter.quantifier = row.quantifier;
    if (row.as) filter.as = row.as;
    return filter;
  });
}

/** Validate configuration before applying it. In particular, do not silently
 * accept an empty viewer or an out-of-range count and change the rule's meaning. */
export function validConditionTemplateAnswers(template: ConditionTemplate, answers: Record<string, string>): boolean {
  return (template.params ?? []).every(param => {
    const raw = (answers[param.key] ?? param.default).trim();
    if (!raw) return false;
    // Kick sends up to 20 digits. Keep the amount as text even beyond Number.MAX_SAFE_INTEGER.
    if (param.kind === 'digits') return /^[1-9]\d{0,19}$/.test(raw);
    if (param.kind === 'prefix') return CHAT_COMMAND_PREFIXES.includes(raw);
    if (param.kind === 'command') return parseChatCommand(raw)?.args === '';
    if (param.kind !== 'number') return true;
    return parseTemplateNumber(param, raw) !== undefined;
  });
}
