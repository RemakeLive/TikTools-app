import { computed, shallowReactive } from 'vue';
import type { JsonValue } from '../../../../../automation/types.ts';
import type { SchemaFieldControlProps } from './schema-control-props.ts';
import { portableField, schemaUi } from './remake-schema.ts';

export function useSchemaFieldInput(props: Readonly<SchemaFieldControlProps>, update: (value: JsonValue) => void) {
  const field = computed(() => portableField(props.field));
  const portable: import('@remakelive/ui/advanced').SchemaFieldControlProps = shallowReactive({
    get field() { return field.value; },
    get value() { return props.value; },
    get controlId() { return props.controlId; },
    get invalid() { return props.invalid; },
    get disabled() { return props.disabled; },
    get switches() { return props.switches; },
    get suggestions() { return props.suggestions; },
    get openMediaPicker() { return props.openMediaPicker; },
    get compact() { return props.compact; },
    get bare() { return props.bare; },
    get icon() { return props.icon; },
  });
  return schemaUi.useSchemaFieldInput(portable, update);
}
