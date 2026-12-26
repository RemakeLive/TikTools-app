import { afterEach, expect, it, vi } from 'vitest';
import { pcmSpeech } from '@demo/speech-preview.ts';

afterEach(() => vi.unstubAllGlobals());

it('skips local inference when the user already stopped the preview', async () => {
  const synthesize = vi.fn(async () => ({ samples: new Float32Array(1), sampleRate: 24000 }));
  const controller = new AbortController();
  controller.abort();
  await expect(pcmSpeech(synthesize).play('Hi', controller.signal)).rejects.toThrow();
  expect(synthesize).not.toHaveBeenCalled();
});

it('rejects invalid model output and closes the audio device', async () => {
  const close = vi.fn();
  vi.stubGlobal('AudioContext', class {
    resume() {}
    close = close;
  });
  const preview = pcmSpeech(async () => ({ samples: Float32Array.of(NaN), sampleRate: 24000 }));
  await expect(preview.play('Hi', new AbortController().signal)).rejects.toThrow('Invalid speech preview');
  expect(close).toHaveBeenCalledOnce();
});
