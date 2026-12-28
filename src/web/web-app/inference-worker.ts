import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm';
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { ModerationInputError, createModeration, createSpeech, type LoadOptions, type Speech, type Verdict } from '@tiktools/browser-inference';
import type { WorkerRequest, WorkerResult } from './inference-plugins.ts';

env.wasm.numThreads = 1;
env.wasm.wasmPaths = { wasm: new URL(wasm, self.location.href).href };
const ort = { InferenceSession, Tensor };
const reply = (value: WorkerResult) => self.postMessage(value);
let infer: ((text: string, lang: string) => Promise<Speech | Verdict>) | undefined;

self.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  try {
    if ('engine' in data) {
      let last = -1;
      const options: LoadOptions = {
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
    reply(error instanceof ModerationInputError ? 'skipped' : 'error');
  }
};
