import type { ActionTypeDefinition, PluginStatus } from '@automation/behavior/types.ts';
import type { SyncAdapter } from '@/entities/cloud-sync/api/sync-adapter.ts';
import type { SearchEntry, UpdateInfo } from '@/entities/plugin-package/api/package-types.ts';

/** A host-managed entry has no package, local process, or registry version. */
export interface ManagedPlugin {
  id: string;
  title: string;
  summary: string;
  group?: { id: string; label: string };
  installed: boolean;
  unavailable?: string;
}

export type CatalogRow =
  | { key: string; kind: 'managed'; entry: ManagedPlugin }
  | { key: string; kind: 'local'; plugin: PluginStatus; update?: UpdateInfo }
  | { key: string; kind: 'remote'; entry: SearchEntry }
  | { key: string; kind: 'update'; update: UpdateInfo; plugin: PluginStatus | undefined };


export interface PluginCatalogProps {
  /** A supplied list replaces registry discovery and native package operations. */
  managed?: readonly ManagedPlugin[];
  plugins: readonly PluginStatus[];
  actionTypes: readonly ActionTypeDefinition[];
  remote: readonly SearchEntry[];
  updates: readonly UpdateInfo[];
  searching?: boolean;
  searchError?: string;
  searchResultQuery?: string | null;
  checkingUpdates?: boolean;
  /** False when no enabled registry exists (official one unpublished). Only the registry-based Explore reads it. */
  marketplaceAvailable?: boolean;
  /**
   * Explore lists the Cloud catalog (`catalog.items`) instead of the registry search. Hosts
   * that do not announce it keep the registry-based list.
   */
  exploreCatalog?: boolean;
  /** The package review is open: a second .plugin cannot be chosen yet. */
  installDisabled?: boolean;
  rescanning?: boolean;
  syncAdapter?: SyncAdapter;
}
