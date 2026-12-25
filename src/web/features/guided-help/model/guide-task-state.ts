import { inject, onScopeDispose, provide, shallowReactive, type InjectionKey } from 'vue';
import type { TourTaskState } from './types.ts';

type ReadTasks = () => TourTaskState;
const guideTasksKey: InjectionKey<Set<ReadTasks>> = Symbol('guide-task-state');

/** Collect task evidence from the mounted surfaces, not from launch buttons. */
export function provideGuideTaskState(): ReadTasks {
  const sources = shallowReactive(new Set<ReadTasks>());
  provide(guideTasksKey, sources);
  return () => {
    const result: Record<string, boolean | undefined> = {};
    for (const read of sources) {
      for (const [task, complete] of Object.entries(read())) {
        result[task] = result[task] === true || complete === true;
      }
    }
    return result;
  };
}

export function useGuideTaskState(read: ReadTasks): void {
  const sources = inject(guideTasksKey, null);
  if (!sources) return;
  sources.add(read);
  onScopeDispose(() => { sources.delete(read); });
}
