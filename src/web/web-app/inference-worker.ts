import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm';
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { SpeechInputError, ModerationInputError, createModeration, createSpeech, type LoadOptions, type Speech, type Verdict } from '@tiktools/browser-inference';
import type { WorkerRequest, WorkerResult } from './inference-plugins.ts';

env.wasm.numThreads = 1;
env.wasm.wasmPaths = { wasm: new URL(wasm, self.location.href).href };
const ort = { InferenceSession, Tensor };
const reply = (value: WorkerResult) => self.postMessage(value);
let cancelled = false;
let infer: ((text: string, lang: string) => Promise<Speech | Verdict>) | undefined;

self.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  if ('cancel' in data) {
    cancelled = true;
    return;
  }
  cancelled = false;
  try {
    if ('engine' in data) {
      let last = -1;
      const options: LoadOptions = {
        async speechProgress(completed, total) {
          // Yield to the worker message queue even when single-threaded WASM runs synchronously.
          await new Promise(resolve => setTimeout(resolve, 0));
          if (cancelled) throw new SpeechInputError();
          reply({ synthesis: Math.round(completed * 100 / total) });
        },
        progress(loaded, total) {
          const progress = Math.floor(loaded * 100 / total);
          if (progress !== last) reply({ progress });
          last = progress;
        },
      };
      if (data.files) {
        const files = new Map(data.files.map(file => [file.name, file]));
        options.load = async spec => {
          const file = files.get(spec.name);
          if (!file || file.size !== spec.size) throw Error('Invalid file');
          return new Uint8Array(await file.arrayBuffer());
        };
      }
      infer = data.engine === 'speech'
        ? (await createSpeech(ort, options)).synthesize
        : (await createModeration(ort, options)).classify;
      reply('ready');
    } else if (infer) {
      reply(await infer(data.text, data.lang));
    }
  } catch (error) {
    reply(error instanceof ModerationInputError || error instanceof SpeechInputError ? 'skipped' : 'error');
  }
};
