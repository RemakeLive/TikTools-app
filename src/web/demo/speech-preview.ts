import type { SpeechPreview } from '@/shared/lib/local-speech.ts';
import type { InjectionKey } from 'vue';

export const speechPreviewKey: InjectionKey<SpeechPreview> = Symbol('local-speech-preview');

/** A bundled model adapter supplies mono PCM after tokenization and local inference.
 * Keep model loading inside synthesize so opening plugin details costs no download. */
export type Synthesize = (text: string, signal: AbortSignal) => Promise<{
  samples: Float32Array;
  sampleRate: number;
}>;

export function pcmSpeech(synthesize: Synthesize): SpeechPreview {
  return {
    async play(text, signal) {
      signal.throwIfAborted();
      const context = new AudioContext();
      try {
        await context.resume();
        signal.throwIfAborted();
        const { samples, sampleRate } = await synthesize(text, signal);
        signal.throwIfAborted();
        if (!Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 96000 ||
            !samples.length || samples.length > 30 * sampleRate || !samples.every(Number.isFinite)) {
          throw new Error('Invalid speech preview');
        }
        const source = context.createBufferSource();
        const buffer = context.createBuffer(1, samples.length, sampleRate);
        buffer.getChannelData(0).set(samples);
        source.buffer = buffer;
        source.connect(context.destination);
        await new Promise<void>(resolve => {
          const stop = () => source.stop();
          source.onended = () => {
            signal.removeEventListener('abort', stop);
            resolve();
          };
          source.start();
          signal.addEventListener('abort', stop, { once: true });
        });
      } finally {
        await context.close();
      }
    },
  };
}
