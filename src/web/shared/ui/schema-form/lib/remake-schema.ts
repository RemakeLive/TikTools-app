import {
  acceptsValue, describeField, describeForm, numericValue, parseJsonField, useSchemaFieldInput, withSchemaDefaults,
} from '@remakelive/ui/advanced';
import { useI18n } from 'vue-i18n';
import type { JsonObject, JsonValue } from '@automation/types.ts';
import type { SchemaFieldDescriptor, SchemaOption } from './schema-fields.ts';

type PortableField = import('@remakelive/ui/advanced').SchemaFieldDescriptor;
type PortableOption = import('@remakelive/ui/advanced').SchemaOption;

export const schemaUi = {
  acceptsValue, describeField, describeForm, numericValue, parseJsonField, useSchemaFieldInput, withSchemaDefaults,
};

function isObject(value: JsonValue | undefined): value is JsonObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function portableHint(value: JsonObject): JsonObject {
  return {
    ...value,
    ...(value.kind === 'gift' ? { kind: 'custom-search' } : {}),
    ...(value.picker === 'gift' ? { picker: 'custom-search' } : {}),
  };
}

export function portableHints(hints: JsonObject | undefined): JsonObject | undefined {
  if (!hints || !isObject(hints.fields)) return hints;
  const fields = Object.fromEntries(Object.entries(hints.fields).map(([key, value]) => {
    if (!isObject(value)) return [key, value];
    return [key, portableHint(value)];
  }));
  return { ...hints, fields };
}

export function portableField(field: SchemaFieldDescriptor): PortableField {
  return { ...field, kind: field.kind === 'gift' ? 'custom-search' : field.kind };
}

export function usePortableSchema() {
  const { t, n, locale } = useI18n();
  function options(values: readonly SchemaOption[]): PortableOption[] {
    void locale.value;
    return values.map(option => ({
      value: option.value,
      label: option.label,
      disabled: option.disabled,
      meta: {
        iconUrl: option.meta?.iconUrl,
        detail: typeof option.meta?.diamondCount === 'number'
          ? t(option.meta.diamondCount === 1 ? 'schemaForm.diamond' : 'schemaForm.diamonds', { count: n(option.meta.diamondCount) })
          : undefined,
      },
    }));
  }
  function field(value: SchemaFieldDescriptor): PortableField {
    return {
      ...portableField(value),
      options: options(value.options),
    };
  }
  function fieldOptions(values: Readonly<Record<string, readonly SchemaOption[]>>) {
    return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, options(value)]));
  }
  return { field, fieldOptions };
}
