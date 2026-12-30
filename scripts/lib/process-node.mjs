import { spawnSync } from 'node:child_process';

/**
 * Node-only entry point for CI before dependency installation and Termux.
 * Preserve status, signal and spawn errors for callers that choose a fallback.
 * @param {string} command
 * @param {string[]} args
 * @param {import('node:child_process').SpawnSyncOptions} [options]
 */
export function runSync(command, args, options = {}) {
  return spawnSync(command, args, { ...options, encoding: 'utf8' });
}
