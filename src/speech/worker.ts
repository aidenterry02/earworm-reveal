import { trustedSong } from './interpret';
import { buildPhraseTree } from './phrases';
import { Recognizer, SAMPLE_RATE, type Heard } from './recognizer';
import { Segmenter } from './segmenter';
import { Tokenizer } from './tokenizer';

export type ToWorker =
  | { type: 'load'; modelUrl: string; customQuestion: string }
  /** While an answer is due, unclear phrases get a second, slower look. */
  | { type: 'careful'; on: boolean }
  | { type: 'audio'; samples: Float32Array; sampleRate: number };
export type FromWorker =
  | { type: 'progress'; fraction: number }
  | { type: 'ready' }
  | { type: 'heard'; heard: Heard; seconds: number }
  | { type: 'failed'; message: string };

const CACHE = 'earworm-reveal-speech-1';
const FILES = { encoder: 'encoder_model.onnx', decoder: 'decoder_model_merged.onnx', tokens: 'tokens.txt' };
/** Used for the progress bar only. */
const TOTAL_BYTES = 28_600_000;
const MAX_WAITING = 3;

const scope = self as unknown as {
  postMessage(message: FromWorker): void;
  onmessage: ((event: MessageEvent<ToWorker>) => void) | null;
};

let recognizer: Recognizer | null = null;
let busy = false;
let careful = false;
let waiting: Float32Array[] = [];
const segmenter = new Segmenter();

/** Downloads a model file once and keeps it, so later shows need no signal for it. */
async function getFile(url: string, onBytes: (count: number) => void): Promise<Uint8Array> {
  const cache = await caches.open(CACHE).catch(() => null);
  const saved = await cache?.match(url);
  if (saved) {
    const bytes = new Uint8Array(await saved.arrayBuffer());
    onBytes(bytes.length);
    return bytes;
  }
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`${url} returned ${response.status}`);
  const chunks: Uint8Array[] = [];
  let length = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    length += value.length;
    onBytes(value.length);
  }
  const bytes = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.length;
  }
  await cache?.put(url, new Response(bytes)).catch(() => undefined);
  return bytes;
}

async function load(modelUrl: string, customQuestion: string): Promise<void> {
  let received = 0;
  const onBytes = (count: number) => {
    received += count;
    scope.postMessage({ type: 'progress', fraction: Math.min(1, received / TOTAL_BYTES) });
  };
  const [encoder, decoder, tokens] = await Promise.all([
    getFile(modelUrl + FILES.encoder, onBytes),
    getFile(modelUrl + FILES.decoder, onBytes),
    getFile(modelUrl + FILES.tokens, onBytes),
  ]);
  const tokenizer = new Tokenizer(new TextDecoder().decode(tokens).split('\n'));
  const ready = await Recognizer.create(encoder, decoder, tokenizer, buildPhraseTree(tokenizer, customQuestion));
  // The first run is slow. Spend it now, not on the spectator's answer.
  await ready.listen(new Float32Array(SAMPLE_RATE));
  recognizer = ready;
}

function resample(samples: Float32Array, from: number): Float32Array {
  if (from === SAMPLE_RATE) return samples;
  const ratio = from / SAMPLE_RATE;
  const out = new Float32Array(Math.floor(samples.length / ratio));
  for (let i = 0; i < out.length; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.max(start + 1, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j += 1) sum += samples[j]!;
    out[i] = sum / (end - start);
  }
  return out;
}

/**
 * The model is touchy: the same words a little quieter, or cut a little later, can come
 * out right the second time.
 */
async function listen(model: Recognizer, phrase: Float32Array): Promise<Heard> {
  const first = await model.listen(phrase);
  if (!careful || trustedSong(first)) return first;
  const again = await model.listen(phrase.slice(SAMPLE_RATE * 0.08).map((sample) => sample * 0.35));
  return trustedSong(again) ? again : first;
}

async function drain(): Promise<void> {
  if (busy || !recognizer) return;
  busy = true;
  for (let phrase = waiting.shift(); phrase; phrase = waiting.shift()) {
    const began = performance.now();
    const heard = await listen(recognizer, phrase);
    scope.postMessage({ type: 'heard', heard, seconds: (performance.now() - began) / 1000 });
  }
  busy = false;
}

const fail = (error: unknown) =>
  scope.postMessage({ type: 'failed', message: error instanceof Error ? error.message : String(error) });

scope.onmessage = ({ data }) => {
  if (data.type === 'load') {
    load(data.modelUrl, data.customQuestion).then(() => scope.postMessage({ type: 'ready' }), fail);
    return;
  }
  if (data.type === 'careful') {
    careful = data.on;
    return;
  }
  // If the phone falls behind, the newest words matter most.
  waiting = [...waiting, ...segmenter.push(resample(data.samples, data.sampleRate))].slice(-MAX_WAITING);
  drain().catch(fail);
};
