import { reactive } from 'vue';
import type { Speech, Verdict } from '@tiktools/browser-inference';
import type { Engine, WorkerResult, WorkerRequest } from './inference-plugins.ts';

type Result = Speech | Verdict;
const loadTimeout = 10 * 60_000;
const inferenceTimeout = 45_000;

export function inferenceEngine(engine: Engine) {
  let worker: Worker | undefined;
  let context: AudioContext | undefined;
  let playback: AbortController | undefined;
  let timer: number | undefined;
  let pending: ((result?: Result) => void) | undefined;
  const initial = { language: '', synthesis: 0, ready: false, loading: false, busy: false, failed: false, progress: 0 };
  const state = reactive({ ...initial });

  function unload() {
    window.clearTimeout(timer);
    worker?.terminate();
    worker = undefined;
    playback?.abort();
    playback = undefined;
    void context?.close();
    context = undefined;
    pending?.();
    pending = undefined;
    Object.assign(state, initial);
  }
  function fail() {
    unload();
    state.failed = true;
  }
  function load(files?: File[]) {
    unload();
    state.loading = true;
    try {
      if (engine === 'speech') {
        context = new AudioContext();
        const current = context;
        void current.resume().catch(() => { if (current === context) fail(); });
      }
      const next = new Worker(new URL('./inference-worker.ts', import.meta.url), { type: 'module' });
      worker = next;
      next.onerror = next.onmessageerror = () => { if (worker === next) fail(); };
      next.onmessage = ({ data }: MessageEvent<WorkerResult>) => {
        if (worker !== next) return;
        if (data === 'error') return fail();
        if (data === 'ready') {
          window.clearTimeout(timer);
          state.ready = true;
          state.loading = false;
        } else if (data !== 'skipped' && 'synthesis' in data) {
          if (!pending) return;
          state.synthesis = data.synthesis;
          // Long utterances may span multiple phrases. Detect stalls between steps.
          window.clearTimeout(timer);
          timer = window.setTimeout(fail, inferenceTimeout);
        } else if (data !== 'skipped' && 'progress' in data) {
          state.progress = data.progress;
        } else {
          window.clearTimeout(timer);
          state.busy = false;
          pending?.(data === 'skipped' ? undefined : data);
          pending = undefined;
        }
      };
      timer = window.setTimeout(fail, loadTimeout);
      next.postMessage({ engine, files } satisfies WorkerRequest);
    } catch {
      fail();
    }
  }

  // One request per model. Busy moderation retains the user's explicit filter.
  function run(text: string, lang: string) {
    const active = worker;
    if (!active || !state.ready || pending) throw Error('Model unavailable');
    state.synthesis = 0;
    state.busy = true;
    return new Promise<Result>((resolve, reject) => {
      pending = result => result ? resolve(result) : reject(Error('Inference stopped'));
      timer = window.setTimeout(fail, inferenceTimeout);
      active.postMessage({ text, lang } satisfies WorkerRequest);
    });
  }

  async function classify(text: string): Promise<Verdict> {
    const result = await run(text, '');
    if (!('severity' in result)) throw Error('Expected verdict');
    return result;
  }

  async function play(text: string, lang: string, signal: AbortSignal) {
    const audio = context;
    if (playback || !audio || signal.aborted) throw Error('Audio unavailable');
    if (audio.state === 'suspended') await audio.resume();
    if (audio !== context || signal.aborted) return;
    const request = run(text, state.language || lang);
    const active = worker;
    const cancel = () => active?.postMessage({ cancel: true } satisfies WorkerRequest);
    signal.addEventListener('abort', cancel, { once: true });
    const speech = await request.finally(() => signal.removeEventListener('abort', cancel));
    if (signal.aborted || audio !== context) return;
    if (!('samples' in speech)) throw Error('Expected audio');
    const buffer = audio.createBuffer(1, speech.samples.length, speech.sampleRate);
    buffer.copyToChannel(speech.samples, 0);
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(audio.destination);
    const current = new AbortController();
    playback = current;
    const lifetime = AbortSignal.any([signal, current.signal]);
    const stop = () => { source.stop(); ended(); };
    let ended: () => void;
    lifetime.addEventListener('abort', stop, { once: true });
    try {
      await new Promise<void>(resolve => {
        ended = resolve;
        source.onended = ended;
        source.start();
      });
    } finally {
      lifetime.removeEventListener('abort', stop);
      if (playback === current) playback = undefined;
      source.onended = null;
      source.disconnect();
    }
  }

  return { state, unload, load, classify, play };
}

export type InferenceEngine = ReturnType<typeof inferenceEngine>;
