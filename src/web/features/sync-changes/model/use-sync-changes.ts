import { useAsyncAction } from '@/shared/composables/use-async-action.ts';
import { computed, onScopeDispose, shallowRef, watch, type Ref } from 'vue';
import { errorMessage } from '@/shared/api/control-client.ts';
import type { SyncAdapter, SyncChange } from '@/entities/cloud-sync/api/sync-adapter.ts';

/** The pending elements of one section. Shared by the toolbar button (its count) and the panel. */
export function useSyncChanges(adapter: SyncAdapter, enabled: Ref<boolean> | undefined = undefined) {
  const changes = shallowRef<SyncChange[]>([]);
  const { loading, run, reset } = useAsyncAction();
  const error = shallowRef<string | null>(null);

  async function refresh(): Promise<void> {
    if (enabled && !enabled.value) {
      reset();
      changes.value = [];
      error.value = null;
      return;
    }
    await run(
      () => adapter.list(),
      (next) => {
        changes.value = next;
        error.value = null;
      },
      (failure) => { error.value = errorMessage(failure); },
    );
  }

  const stop = watch(() => [adapter.watchSource?.(), enabled?.value], () => { void refresh(); }, { immediate: true });
  onScopeDispose(() => { stop(); reset(); });

  return { changes, loading, error, refresh, count: computed(() => changes.value.length) };
}

export type SyncChanges = ReturnType<typeof useSyncChanges>;
