import { isGlobalKey } from '@/entities/runtime-global/lib/global-key.ts';
import type { RuntimeVariable } from '@/entities/runtime-global/lib/runtime-variable.ts';

export const HOSTED_VARIABLE_LIMIT = 32;

/** The portable document excludes object prototype names, including in variable maps. */
export function isHostedVariableKey(key: string): boolean {
  return isGlobalKey(key) && !['constructor', '__proto__', 'prototype'].includes(key);
}

function validText(value: string, limit: number): boolean {
  return !value.includes('\0') && [...value].length <= limit;
}

/** RemakeBackend counts Unicode scalar values, not UTF-16 code units. */
export function isHostedVariableValue(variable: RuntimeVariable): boolean {
  switch (variable.type) {
    case 'text': return validText(variable.value, 512);
    case 'list': return variable.value.length <= 32 && variable.value.every(item => validText(item, 128));
    case 'boolean': return true;
    case 'number': return variable.numberText === undefined && Math.abs(variable.value) <= Number.MAX_SAFE_INTEGER;
    case 'secret': return false;
  }
}
