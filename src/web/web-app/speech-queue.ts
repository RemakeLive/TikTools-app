import type { Extensions } from './inference-plugins.ts';
import { localSpeech } from '@/shared/lib/local-speech.ts';
import { actionMessages } from './browser-actions.ts';

const maxPending = 3;
const playbackLimitMs = 30_000;
const voiceDiscoveryMs = 1_500;

// Some engines return an empty list until their first voiceschanged event.
async function findVoice(synth: SpeechSynthesis, locale: string, signal: AbortSignal) {
  const initial = localSpeech(synth, locale);
  if (initial || synth.getVoices().length) return initial;
  await new Promise<void>(resolve => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      synth.removeEventListener('voiceschanged', finish);
      resolve();
    };
    const timer = setTimeout(finish, voiceDiscoveryMs);
    synth.addEventListener('voiceschanged', finish);
    signal.addEventListener('abort', finish, { once: true });
  });
  return localSpeech(synth, locale);
}

/** Keep a single utterance in the browser. Never let it choose a network
 * fallback voice or queue an unbounded backlog of old chat messages. */
export function speechQueue(extensions?: Extensions) {
  let tail = Promise.resolve();
  let pending = 0;
  return async (text: string, signal: AbortSignal, locale: string): Promise<string | undefined> => {
    const copy = actionMessages(locale);
    if (!text.trim()) return copy.invalidText;
    if (pending >= maxPending) return copy.busy;
    pending++;
    const play = tail.then(async () => {
      if (signal.aborted) return;
      const neural = extensions?.play?.(text, locale, signal);
      if (neural) { await neural; return; }
      const voice = window.speechSynthesis && await findVoice(window.speechSynthesis, locale, signal);
      if (!voice) return copy.noVoice;
      const timeout = AbortSignal.timeout(playbackLimitMs);
      await voice.play(text, AbortSignal.any([signal, timeout]));
      if (timeout.aborted) return copy.failed;
    }).catch(() => copy.failed).finally(() => { pending--; });
    tail = play.then(() => undefined);
    return play;
  };
}
