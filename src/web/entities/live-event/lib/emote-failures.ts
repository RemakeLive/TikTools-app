/** Moved to src/shared/emotes — the widget runtime tracks failures with the
 * same bounded memory, so one LRU governs both surfaces. */
export {
  clearEmoteImageFailures,
  emoteImageFailureCount,
  hasEmoteImageFailed,
  markEmoteImageFailed,
} from '@source/shared/emotes/emote-failures.ts';
