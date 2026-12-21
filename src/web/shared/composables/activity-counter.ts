import { computed, ref, type ComputedRef } from 'vue';

/**
 * Counts overlapping operations so a nested or concurrent one never clears the busy state
 * of the one that is still running. `reset()` starts a new epoch: operations that were
 * running when the view was reset leave without touching the new view's state.
 */
export interface ActivityCounter {
  readonly active: ComputedRef<boolean>;
  /** Marks one operation as running and returns its (idempotent) exit. */
  enter(): () => void;
  reset(): void;
}

export function createActivityCounter(): ActivityCounter {
  const count = ref(0);
  let epoch = 0;
  return {
    active: computed(() => count.value > 0),
    enter() {
      const entered = epoch;
      count.value += 1;
      let left = false;
      return () => {
        if (left) return;
        left = true;
        if (entered === epoch) count.value -= 1;
      };
    },
    reset() {
      epoch += 1;
      count.value = 0;
    },
  };
}
