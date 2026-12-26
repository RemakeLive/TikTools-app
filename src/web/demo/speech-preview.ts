import type { InjectionKey } from 'vue';

export const speechPreviewKey: InjectionKey<SpeechPreview> = Symbol('local-speech-preview');
/** Providers own local synthesis and release their playback on cancellation. */
export interface SpeechPreview {
  play(text: string, signal: AbortSignal): Promise<void>;
}

export function localSpeech(synth: SpeechSynthesis, locale: string): SpeechPreview | undefined {
  const voices = synth.getVoices().filter(voice => voice.localService);
  const voice = voices.find(item => item.lang.toLowerCase().split(/[-_]/)[0] === locale) ?? voices[0];
  if (!voice) return;
  return {
    play(text, signal) {
      return new Promise<void>((resolve, reject) => {
        signal.throwIfAborted();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.voice = voice;
        utterance.lang = voice.lang;
        const cancel = () => {
          synth.cancel();
          resolve();
        };
        utterance.onend = () => {
          signal.removeEventListener('abort', cancel);
          resolve();
        };
        utterance.onerror = () => {
          signal.removeEventListener('abort', cancel);
          reject(new Error('Speech unavailable'));
        };
        signal.addEventListener('abort', cancel, { once: true });
        synth.speak(utterance);
      });
    },
  };
}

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
