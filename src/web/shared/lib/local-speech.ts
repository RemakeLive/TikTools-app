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
        try {
          synth.speak(utterance);
        } catch (error) {
          signal.removeEventListener('abort', cancel);
          reject(error);
        }
      });
    },
  };
}
