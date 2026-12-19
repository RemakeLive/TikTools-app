import type { JsonObject, JsonValue } from '../../../../../automation/types.ts';
import { portableField, portableHint, portableHints, schemaUi } from './remake-schema.ts';

export {
  applies,
  fieldHints,
  objectProperties,
  textValue,
  stringList,
  stringRecord,
  mediaPath,
} from '@remakelive/ui/advanced';

type PortableField = import('@remakelive/ui/advanced').SchemaFieldDescriptor;
type PortableSection = import('@remakelive/ui/advanced').SchemaSection;
export type SchemaControlKind = Exclude<import('@remakelive/ui/advanced').SchemaControlKind, 'custom-search'> | 'gift';

export interface SchemaOption {
  value: string;
  label: string;
  disabled?: boolean;
  meta?: { giftId?: string; diamondCount?: number; iconUrl?: string };
}

export interface SchemaFieldDescriptor extends Omit<PortableField, 'kind' | 'options'> {
  kind: SchemaControlKind;
  options: SchemaOption[];
}

export interface SchemaSection {
  /** Null for the ungrouped remainder that renders first without a header. */
  id: string | null;
  label: string;
  hint: string;
  fields: SchemaFieldDescriptor[];
}

type Localize = (value: unknown) => string;

/** Plugin settings can store any JSON, but the host's apply_settings_defaults
 * fills missing keys only from strings, numbers and booleans. Keep explicit
 * nested values intact and hide unsupported defaults from field controls too. */
export function scalarDefaultSchema(schema: JsonObject): JsonObject {
  const fields = schema.properties;
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) return schema;
  let changes: JsonObject | undefined;
  for (const [key, field] of Object.entries(fields)) {
    if (!field || typeof field !== 'object' || Array.isArray(field) || typeof field.default !== 'object') continue;
    changes ??= { ...fields };
    const copy = { ...field };
    delete copy.default;
    changes[key] = copy;
  }
  return changes ? { ...schema, properties: changes } : schema;
}

export function withSchemaDefaults(values: JsonObject, schema: JsonObject | undefined, uiHints?: JsonObject): JsonObject {
  return schemaUi.withSchemaDefaults(values, schema && scalarDefaultSchema(schema), uiHints);
}

function legacyField(field: PortableField): SchemaFieldDescriptor {
  return { ...field, kind: field.kind === 'custom-search' ? 'gift' : field.kind };
}

export function describeField(
  key: string,
  schema: JsonObject,
  hint: JsonObject | undefined,
  dynamicOptions: readonly SchemaOption[] | undefined,
  localize: Localize,
): SchemaFieldDescriptor {
  return legacyField(schemaUi.describeField(key, schema, hint ? portableHint(hint) : undefined, dynamicOptions, localize));
}

export function describeForm(
  schema: JsonObject,
  uiHints: JsonObject | undefined,
  values: JsonObject,
  fieldOptions: Readonly<Record<string, readonly SchemaOption[]>>,
  localize: Localize,
): {
  basic: SchemaFieldDescriptor[];
  advanced: SchemaFieldDescriptor[];
  basicSections: SchemaSection[];
  advancedSections: SchemaSection[];
} {
  const form = schemaUi.describeForm(schema, portableHints(uiHints), values, fieldOptions, localize);
  const sections = (items: PortableSection[]): SchemaSection[] =>
    items.map(section => ({ ...section, fields: section.fields.map(legacyField) }));
  const basicSections = sections(form.basicSections);
  const advancedSections = sections(form.advancedSections);
  return {
    basic: basicSections.flatMap(section => section.fields),
    advanced: advancedSections.flatMap(section => section.fields),
    basicSections,
    advancedSections,
  };
}

export function acceptsValue(field: SchemaFieldDescriptor, value: unknown): value is JsonValue {
  return schemaUi.acceptsValue(portableField(field), value);
}

export function numericValue(value: JsonValue | undefined, field: SchemaFieldDescriptor): number {
  return schemaUi.numericValue(value, portableField(field));
}

export function parseJsonField(text: string, field: SchemaFieldDescriptor): JsonValue {
  return schemaUi.parseJsonField(text, portableField(field));
}
