/** Waits (ms) for expectations that depend on a frame, a lazy route or a fixture round trip. */
export const WAIT_MS = {
  short: 5_000,
  frame: 10_000,
  long: 20_000,
} as const;

/** Deliberate real-time pauses: each one waits for something that has no observable signal. */
export const PAUSE_MS = {
  /** Disposed RPC chains need a browser turn before a heap snapshot. */
  heapSettle: 250,
} as const;

/** Whole-test budgets (ms) for the heap and lifecycle specs that repeat 100 cycles. */
export const TEST_BUDGET_MS = { lifecycle: 120_000 } as const;
