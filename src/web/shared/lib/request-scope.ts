/**
 * Generations for asynchronous work whose answer must still be wanted when it arrives.
 * `begin()` starts a generation and returns its ticket; `invalidate()` makes every earlier
 * ticket stale. Lists, details and operations that deliver secrets each keep their own
 * scope, so closing a detail never discards a list and a reset never lets a late secret in.
 * A stale ticket only means the UI no longer wants the answer: it cancels nothing remote.
 */
export interface RequestTicket {
  /** Whether no newer `begin()` and no `invalidate()` happened since this ticket was issued. */
  isCurrent(): boolean;
}
export interface RequestScope {
  /** Starts a new generation: every earlier ticket becomes stale. */
  begin(): RequestTicket;
  /** A ticket for the generation in force, without starting one; concurrent callers share it. */
  current(): RequestTicket;
  invalidate(): void;
}

export function createRequestScope(): RequestScope {
  let generation = 0;
  return {
    begin() {
      const issued = ++generation;
      return { isCurrent: () => issued === generation };
    },
    current() {
      const issued = generation;
      return { isCurrent: () => issued === generation };
    },
    invalidate() {
      generation += 1;
    },
  };
}
