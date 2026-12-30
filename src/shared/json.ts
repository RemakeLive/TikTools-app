/**
 * Canonical JSON value types shared by every domain.
 *
 * These lived under `src/automation/contracts/generated/`; they are plain
 * structural types with no automation semantics, so generic layers
 * (`src/plugin-ui/`, `src/shared/`, plugin packages) import them from
 * here instead of reaching into automation. The generated mirror
 * re-exports these definitions (see `generatedJsonValueSource`).
 */

export type JsonPrimitive = null | boolean | number | string;
export type JsonValue = JsonPrimitive | JsonObject | JsonArray;
export type JsonObject = { [key: string]: JsonValue | undefined };
export type JsonArray = JsonValue[];

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** A JSON object: like `isRecord`, but arrays are not records. */
export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return isRecord(value) && !Array.isArray(value);
}

export function isJsonValue(value: unknown): value is JsonValue {
  if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return true;
  if (Array.isArray(value)) return value.every(isJsonValue);
  return value !== null && typeof value === 'object' && Object.values(value).every((entry) => entry === undefined || isJsonValue(entry));
}

export function isJsonObject(value: unknown): value is JsonObject {
  return isPlainRecord(value) && isJsonValue(value);
}
