import { ref } from 'vue';
import { createRequestScope } from '../lib/request-scope.ts';

/** Only the latest request can publish a result, report failure or finish loading. */
export function useAsyncAction() {
  const scope = createRequestScope();
  const loading = ref(false);

  async function run<T>(
    request: () => Promise<T>,
    accept: (result: T) => void,
    reject: (failure: unknown) => void,
  ): Promise<void> {
    const ticket = scope.begin();
    loading.value = true;
    try {
      const result = await request();
      if (ticket.isCurrent()) accept(result);
    } catch (failure) {
      if (ticket.isCurrent()) reject(failure);
    } finally {
      if (ticket.isCurrent()) loading.value = false;
    }
  }

  function reset(): void {
    scope.invalidate();
    loading.value = false;
  }

  return { loading, run, reset };
}
