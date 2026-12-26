import type { StyledAlert } from './settings.ts';

// Playback runs first, then zero or more automation actions in the same tick.
// Only a delivered action for the active document replaces its playback cue.
export function stageOutput(deliver: (alert: StyledAlert) => boolean) {
  const pending = new Set<StyledAlert>();
  return {
    playback(alert: StyledAlert) {
      pending.add(alert);
      queueMicrotask(() => {
        if (pending.delete(alert)) deliver(alert);
      });
    },
    action(alert: StyledAlert, active: string) {
      if (alert.document !== active || !deliver(alert)) return;
      for (const sample of pending) {
        if (sample.eventId === alert.eventId && sample.document === active) pending.delete(sample);
      }
    },
  };
}
