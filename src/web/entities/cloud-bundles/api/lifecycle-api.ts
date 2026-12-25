import type { ControlClient } from '@/shared/api/control-client.ts';
import { InvalidBundleResponse, parseAsset, type AssetRecord } from './bundles-api.ts';

/** Largest page the Cloud serves for assets. */
export const CLOUD_PAGE_SIZE = 50;

export interface Page<T> {
  readonly items: readonly T[];
  readonly nextCursor: string | null;
}

type Json = Record<string, unknown>;

function record(value: unknown): Json {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new InvalidBundleResponse();
  return value as Json;
}
function text(value: unknown): string {
  if (typeof value !== 'string') throw new InvalidBundleResponse();
  return value;
}
function cursor(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return text(value);
}
function items(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new InvalidBundleResponse();
  return value;
}

export function parseAssetPage(value: unknown): Page<AssetRecord> {
  const page = record(value);
  return { items: items(page.items).map(parseAsset), nextCursor: cursor(page.nextCursor) };
}

function parseDeleted(value: unknown, id: string): void {
  const reply = record(value);
  if (reply.id !== id || reply.deleted !== true) throw new InvalidBundleResponse();
}

const paging = (after: string | null, limit: number): Record<string, unknown> => ({
  limit,
  ...(after ? { cursor: after } : {}),
});

export async function listAssets(client: ControlClient, after: string | null, limit = CLOUD_PAGE_SIZE): Promise<Page<AssetRecord>> {
  return parseAssetPage(await client.call<unknown>('bundles.assets.list', paging(after, limit)));
}

/** `null` clears the label. */
export async function setAssetLabel(client: ControlClient, id: string, label: string | null): Promise<AssetRecord> {
  return parseAsset(await client.call<unknown>('bundles.assets.setLabel', { id, label }));
}

export async function deleteAsset(client: ControlClient, id: string): Promise<void> {
  parseDeleted(await client.call<unknown>('bundles.assets.delete', { id }), id);
}

export async function deletePackage(client: ControlClient, id: string): Promise<void> {
  parseDeleted(await client.call<unknown>('bundles.packages.delete', { id }), id);
}
