import { ControlCallError } from '@/shared/api/control-contracts.ts';
import { diagnosticLog } from '@/shared/diagnostics/log.ts';

type ProfileAction = 'create' | 'delete' | 'rename' | 'duplicate' | 'apply' | 'switch';

// The store already presents profile errors. Keep names, documents and raw failures out of diagnostics.
export function quietCall(action: ProfileAction, work: () => Promise<void>): void {
  void work().catch((failure: unknown) => {
    // intentionally ignored: discarding a profile review is a normal user choice.
    if (failure instanceof ControlCallError && failure.code === 'cancelled') return;
    diagnosticLog.record({
      source: 'catalog', level: 'error', code: `profile.${action}`,
      message: `Could not ${action} automation profile.`,
    });
  });
}
