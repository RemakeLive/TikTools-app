/**
 * Event registry emission.
 *
 * Field metadata is emitted once per owner (the user envelope, each data
 * contract, each intel scope) and each event composes the tables it needs.
 * Sample events reuse the same `USER_SAMPLE` and intel samples, so the
 * generated file has no repeated field objects and no ordinal shared-constant
 * names that renumber whenever one field is added.
 */

import type { EventScope, V1EventProfile } from './catalog.ts';
import { sampleForField, sampleForSchema } from './sampling.ts';
import {
  isRecord,
  kindForSchema,
  resolveSchema,
  schemaObject,
  typeNameFromSchema,
  type JsonRecord,
  type Schema,
} from './schema.ts';

type RegistryText = { default: string; i18key: string };

type RegistryFieldJson = {
  path: string;
  tsType: string;
  kind: string;
  optional: boolean;
  label: RegistryText;
  hint: RegistryText;
  sourceField?: string;
  sourceMethod?: string;
  sourcePath?: string;
  sourceJsonPath?: string;
  sourceProtoType?: string;
  sourceCardinality?: string;
  sourceTransform?: string;
};

type NativeSource = {
  method: string;
  path: string;
  transform: string;
  jsonPath?: string;
  protoType?: string;
  cardinality?: string;
};

function humanize(value: string): string {
  return value
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/^./, (character) => character.toUpperCase());
}

/**
 * Registry copy is one English default plus the stable lookup key. There are
 * no generated translations: every locale resolves the key through the host
 * catalog and falls back to `default` when that locale has no entry yet.
 */
function registryText(path: string, suffix: 'label' | 'hint', value: string): RegistryText {
  return { default: value, i18key: `automation.event.field.${path}.${suffix}` };
}

function constantName(prefix: string, value: string): string {
  const suffix = value
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase();
  return `${prefix}_${suffix}`;
}

/**
 * A named table reference inside the emitted literal. `toJSON` turns it into a
 * token that `emit` swaps back for the expression, so the body stays plain
 * JSON-shaped text while sharing tables by name.
 */
class RegistryReference {
  constructor(readonly expression: string) {}
  toJSON(): string {
    return `@@TIKTOOLS_REF:${this.expression}@@`;
  }
}

const ref = (expression: string): RegistryReference => new RegistryReference(expression);
const REFERENCE = /"@@TIKTOOLS_REF:(.*?)@@"/g;

function emit(value: unknown): string {
  return JSON.stringify(value, null, 2).replace(REFERENCE, (_match, expression: string) => expression);
}

/**
 * Protobuf provenance stamped by `tiktools_contracts::tiktok` as
 * `x-native-source`. Absent for RemakeLive Studio-only fields (`method`, `msgId`,
 * `isHistory`, `streakable`, `giftIconUrl`), which must never claim a source.
 */
function nativeSourceFor(
  contract: string | undefined,
  field: string,
  schema: JsonRecord,
): NativeSource | undefined {
  if (!contract) return undefined;
  const defs = isRecord(schema.$defs) ? schema.$defs : {};
  const properties = schemaObject(defs[contract]).properties ?? {};
  const property = properties[field];
  if (!isRecord(property)) return undefined;
  const source = property['x-native-source'];
  if (!isRecord(source)) return undefined;
  const { method, path, transform, jsonPath, protobufType, cardinality } = source;
  if (typeof method !== 'string' || typeof path !== 'string' || typeof transform !== 'string') {
    return undefined;
  }
  return {
    method,
    path,
    transform,
    ...(typeof jsonPath === 'string' ? { jsonPath } : {}),
    ...(typeof protobufType === 'string' ? { protoType: protobufType } : {}),
    ...(typeof cardinality === 'string' ? { cardinality } : {}),
  };
}

function unwrapOptionalVariant(schema: Schema, root: JsonRecord): Schema | undefined {
  const resolved = resolveSchema(schema, root);
  if (typeof resolved === 'boolean') return undefined;
  const variants = resolved.anyOf ?? resolved.oneOf;
  if (Array.isArray(variants)) {
    return variants.find((variant) => kindForSchema(variant, root) !== 'null');
  }
  if (Array.isArray(resolved.type)) {
    const nonNull = resolved.type.find((type) => type !== 'null');
    return nonNull === undefined ? undefined : { ...resolved, type: nonNull };
  }
  return undefined;
}

/**
 * Flattens stable optional object schemas into dotted
 * filter/template paths. Object nodes recurse; arrays and scalars become
 * leaves. The free-form provider namespace is skipped: only stable
 * host-defined fields belong in the picker.
 */
function flattenOptionalPaths(
  schema: Schema,
  root: JsonRecord,
  prefix: string,
  hintPrefix: string,
  out: RegistryFieldJson[],
  depth = 0,
): void {
  if (depth > 8) return;
  const optional = unwrapOptionalVariant(schema, root);
  const resolved = resolveSchema(optional ?? schema, root);
  if (typeof resolved === 'boolean') return;
  if (resolved.$ref) return;
  if (resolved.type === 'object' && resolved.properties) {
    for (const [key, value] of Object.entries(resolved.properties)) {
      if (prefix === 'event.intel' && key === 'providers') continue;
      flattenOptionalPaths(value, root, `${prefix}.${key}`, `${hintPrefix}.${key}`, out, depth + 1);
    }
    return;
  }
  const leaf = prefix.split('.').pop() ?? prefix;
  out.push({
    path: prefix,
    tsType: typeNameFromSchema(schema, root),
    kind: kindForSchema(schema, root),
    optional: true,
    label: registryText(prefix, 'label', humanize(leaf)),
    hint: registryText(prefix, 'hint', hintPrefix),
  });
}

function intelFieldsFor(schema: JsonRecord, scope: EventScope): RegistryFieldJson[] {
  const defs = isRecord(schema.$defs) ? schema.$defs : {};
  const out: RegistryFieldJson[] = [];
  if (scope === 'chat') {
    flattenOptionalPaths(schemaObject(defs.EventIntel), schema, 'event.intel', 'EventIntel', out);
    return out;
  }
  if (scope === 'user') {
    flattenOptionalPaths(schemaObject(defs.IntelNickname), schema, 'event.intel.user.nickname', 'EventIntel.user.nickname', out);
  }
  flattenOptionalPaths(schemaObject(defs.IntelProcessing), schema, 'event.intel.processing', 'EventIntel.processing', out);
  return out;
}

const INTEL_SAMPLE_EVENT = {
  comment: {
    normalized: 'hello there',
    language: { top: 'en', confidence: 0.9 },
    composition: { emojiOnly: false, allCaps: false, elongated: false },
    spam: { score: 0.04, detected: false },
    tts: { text: 'hello there', language: 'en', confidence: 0.9 },
  },
  user: {
    nickname: {
      normalized: 'Viewer Demo',
      tts: { text: 'Viewer Demo' },
    },
  },
};

function deepMergeSample(base: unknown, overlay: unknown): unknown {
  if (Array.isArray(base) || Array.isArray(overlay)) return overlay ?? base;
  if (isRecord(base) && isRecord(overlay)) {
    const merged: JsonRecord = { ...base };
    for (const [key, value] of Object.entries(overlay)) {
      merged[key] = key in merged ? deepMergeSample(merged[key], value) : value;
    }
    return merged;
  }
  return overlay ?? base;
}

/**
 * Complete `intel` sample generated from the schema so every registry path
 * resolves against its sample event (drift guard). Chat overlays curated
 * representative values on top.
 */
function intelSampleFor(schema: JsonRecord, curated: boolean): unknown {
  const defs = isRecord(schema.$defs) ? schema.$defs : {};
  const generated = sampleForSchema(schemaObject(defs.EventIntel), schema);
  return curated ? deepMergeSample(generated, INTEL_SAMPLE_EVENT) : generated;
}

const EVENT_REGISTRY_VERSION = 12;

export function registrySources(schema: JsonRecord, profiles: readonly V1EventProfile[]) {
  const defs = isRecord(schema.$defs) ? schema.$defs : {};
  const user = schemaObject(defs.AutomationUser);

  const envelopeFields: RegistryFieldJson[] = Object.entries(user.properties ?? {}).map(([key, value]) => ({
    path: `event.user.${key}`,
    tsType: typeNameFromSchema(value, schema),
    kind: kindForSchema(value, schema),
    optional: !(user.required ?? []).includes(key),
    label: registryText(`event.user.${key}`, 'label', humanize(key)),
    hint: registryText(`event.user.${key}`, 'hint', `AutomationUser.${key}`),
  }));
  // Sample user generated from the schema so every `event.user.*` registry
  // path resolves against it; curated identity values overlay on top for the
  // demos/tests that rely on them.
  const sampleUser: JsonRecord = {};
  for (const [key, value] of Object.entries(user.properties ?? {})) {
    sampleUser[key] = sampleForField(key, value, schema);
  }
  Object.assign(sampleUser, { uniqueId: 'usuario_demo', nickname: 'Viewer Demo', secUid: '', userId: '1' });

  const dataFields = new Map<string, RegistryFieldJson[]>();
  const intelFields = {
    chat: intelFieldsFor(schema, 'chat'),
    user: intelFieldsFor(schema, 'user'),
    processing: intelFieldsFor(schema, 'processing'),
  };
  const intelSampleChat = intelSampleFor(schema, true);
  const intelSampleDefault = intelSampleFor(schema, false);

  const events: JsonRecord = {};
  const legacyInputs: JsonRecord = {};
  const publicTables = new Set<string>();
  const historicalTables = new Set<string>();
  for (const profile of profiles) {
    const { id: eventType, dataInterface: contractName, scope: intelScope, legacy } = profile;
    const definition = schemaObject(defs[contractName]);
    const properties = definition.properties ?? {};
    const nativeMethod = legacy && typeof definition['x-native-method'] === 'string'
      ? definition['x-native-method']
      : undefined;
    const hasNativeFields = Object.values(properties).some((property) => isRecord(property) && isRecord(property['x-native-source']));
    // A neutral event may reuse a legacy DTO for V1 payload compatibility.
    // Give it its own field table when sharing would attach native metadata.
    const dataTable = constantName(!legacy && hasNativeFields ? 'NEUTRAL_DATA_FIELDS' : 'DATA_FIELDS', contractName);
    const required = new Set(definition.required ?? []);
    if (!dataFields.has(dataTable)) {
      const fields: RegistryFieldJson[] = Object.entries(properties).map(([key, value]) => {
        const native = legacy ? nativeSourceFor(contractName, key, schema) : undefined;
        return {
          path: `event.data.${key}`,
          tsType: typeNameFromSchema(value, schema),
          kind: kindForSchema(value, schema),
          optional: !required.has(key),
          label: registryText(`event.data.${key}`, 'label', humanize(key)),
          hint: registryText(`event.data.${key}`, 'hint', `${contractName}.${key}`),
          sourceField: key,
          ...(native
            ? {
              sourceMethod: native.method,
              sourcePath: native.path,
              sourceTransform: native.transform,
              ...(native.jsonPath !== undefined ? { sourceJsonPath: native.jsonPath } : {}),
              ...(native.protoType !== undefined ? { sourceProtoType: native.protoType } : {}),
              ...(native.cardinality !== undefined ? { sourceCardinality: native.cardinality } : {}),
            }
            : {}),
        };
      });
      // The observed like counters have a stable nested contract. Keep the
      // object for existing autocomplete callers and publish its scalar leaves
      // from the same schema so the condition editor cannot drift.
      if (contractName === 'LikeAutomationData' && properties.aggregation) {
        const counters: RegistryFieldJson[] = [];
        flattenOptionalPaths(properties.aggregation, schema, 'event.data.aggregation', 'LikeAutomationData.aggregation', counters);
        const labels: Record<string, string> = {
          'event.data.aggregation.global.previous': 'Previous observed room likes',
          'event.data.aggregation.global.total': 'Observed room likes',
          'event.data.aggregation.user.previous': 'Previous observed viewer likes',
          'event.data.aggregation.user.total': 'Observed viewer likes',
        };
        for (const counter of counters) {
          const label = labels[counter.path];
          if (!label || counter.kind !== 'number') continue;
          fields.push({
            ...counter,
            label: registryText(counter.path, 'label', label),
            hint: {
              default: 'Optional observed counter; events without this counter do not match numeric comparisons.',
              i18key: 'automations.conditionPresets.observedCounterHint',
            },
          });
        }
      }
      dataFields.set(dataTable, fields);
    }
    const hasUser = intelScope !== 'processing';
    const sampleData: JsonRecord = {};
    for (const [key, value] of Object.entries(properties)) {
      sampleData[key] = sampleForField(key, value, schema, profile);
    }
    const tables = legacy ? historicalTables : publicTables;
    function table(name: string): string {
      tables.add(name);
      return name;
    }
    const fieldReferences = [
      ...(hasUser ? [`...${table(legacy ? 'ENVELOPE_FIELDS' : 'OPTIONAL_USER_FIELDS')}`] : []),
      `...${table(dataTable)}`,
      `...${table(constantName('INTEL_FIELDS', intelScope))}`,
    ];
    const destination = legacy ? legacyInputs : events;
    destination[eventType] = {
      dataInterface: contractName,
      sourceInterface: nativeMethod ?? contractName,
      sampleEvent: {
        id: 'sample-event',
        type: eventType,
        timestamp: 0,
        ...(hasUser ? { user: ref(table('USER_SAMPLE')) } : {}),
        data: sampleData,
        intel: ref(table(intelScope === 'chat' ? 'INTEL_SAMPLE_CHAT' : 'INTEL_SAMPLE_DEFAULT')),
      },
      fields: ref(`[${fieldReferences.join(', ')}]`),
    };
  }

  const constants: string[] = [
    `const USER_SAMPLE = ${emit(sampleUser)} as const;`,
    `const ENVELOPE_FIELDS = ${emit(envelopeFields)} as const;`,
    'const OPTIONAL_USER_FIELDS = ENVELOPE_FIELDS.map((field) => ({ ...field, optional: true } as const));',
  ];
  const historicalFields: string[] = [];
  for (const [tableName, fields] of dataFields) {
    const definition = `const ${tableName} = ${emit(fields)} as const;`;
    if (publicTables.has(tableName)) {
      constants.push(definition);
    } else {
      historicalFields.push(definition);
      historicalTables.delete(tableName);
    }
  }
  for (const [scope, fields] of Object.entries(intelFields)) {
    constants.push(`const ${constantName('INTEL_FIELDS', scope)} = ${emit(fields)} as const;`);
  }
  constants.push(`const INTEL_SAMPLE_CHAT = ${emit(intelSampleChat)} as const;`);
  constants.push(`const INTEL_SAMPLE_DEFAULT = ${emit(intelSampleDefault)} as const;`);

  const registry = emit({
    version: EVENT_REGISTRY_VERSION,
    generatedBy: 'tiktools-core automation contracts',
    generatedFrom: [
      'crates/tiktools-contracts/src',
      'src/automation/contracts/generated/automation-events.schema.json',
    ],
    events,
  });
  const header = '// THIS FILE IS GENERATED. Run bun scripts/task.ts contracts.\n\n';
  return {
    fields: header + constants.map(constant => 'export ' + constant + '\n').join('\n'),
    registry: header
      + `import {\n  ${[...publicTables].join(',\n  ')},\n} from './event-fields.generated.ts';\n\n`
      + `export const EVENT_REGISTRY_VERSION = ${EVENT_REGISTRY_VERSION} as const;\n\n`
      + `export const GENERATED_EVENT_REGISTRY = ${registry} as const satisfies Record<string, unknown>;\n`,
    historical: header
      + `import {\n  ${[...historicalTables].join(',\n  ')},\n} from '../../generated/event-fields.generated.ts';\n\n`
      + historicalFields.map(field => field + '\n\n').join('')
      + `export const V1_INPUT_REGISTRY = ${emit(legacyInputs)} as const satisfies Record<string, unknown>;\n`,
  };
}
