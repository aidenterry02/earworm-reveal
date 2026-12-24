import * as ort from 'onnxruntime-web/wasm';
import { titleCouldFollow } from './interpret';
import type { Phrase, PhraseNode, Song } from './phrases';
import type { Tokenizer } from './tokenizer';

export const SAMPLE_RATE = 16_000;

// Shape of the Moonshine tiny model.
const LAYERS = 6;
const HEADS = 8;
const HEAD_SIZE = 36;
const VOCABULARY = 32_768;
const START = 1;
const END = 2;

const MAX_STEPS = 26;
const TOKENS_PER_SECOND = 6.5;
/** Titles kept in play at each step, first for the start of the clip and then after an "um" or "it's". */
const BEAMS_AT_START = 24;
const BEAMS_AFTER_LEAD_IN = 10;
const MAX_LEAD_INS = 3;

export interface Heard {
  /** What the model wrote with no hints. */
  text: string;
  /** The known song that fits the sound best. Scores are average log probabilities: 0 is certain, -3 is a guess. */
  song: Song | null;
  songScore: number;
  /** How far ahead of the next-best song it is. */
  songLead: number;
  questionScore: number;
}

interface Beam {
  node: PhraseNode;
  sum: number;
  count: number;
  group: number;
}
interface Candidate extends Beam {
  row: number;
  token: number;
}
type Cache = Record<string, ort.Tensor>;

function logSoftmax(row: Float32Array): Float32Array {
  let max = -Infinity;
  for (const value of row) if (value > max) max = value;
  let total = 0;
  for (const value of row) total += Math.exp(value - max);
  const shift = max + Math.log(total);
  return row.map((value) => value - shift);
}

/** Builds a tensor whose rows are the given rows of another. */
function takeRows(tensor: ort.Tensor, rows: number[]): ort.Tensor {
  const data = tensor.data as Float32Array;
  const size = data.length / tensor.dims[0]!;
  const out = new Float32Array(size * rows.length);
  rows.forEach((row, i) => out.set(data.subarray(row * size, (row + 1) * size), i * size));
  return new ort.Tensor('float32', out, [rows.length, ...tensor.dims.slice(1)]);
}

/**
 * Moonshine speech recognition that also checks the sound against a list of phrases.
 * Free recognition of a muffled title often comes out as nonsense ("walking in rap city").
 * Asking "which of these titles would sound like this?" with the same model recovers it.
 */
export class Recognizer {
  private readonly endings: number[];
  private readonly comma: number;

  private constructor(
    private readonly encoder: ort.InferenceSession,
    private readonly decoder: ort.InferenceSession,
    private readonly tokenizer: Tokenizer,
    private readonly phrases: PhraseNode,
  ) {
    this.endings = [END, ...['.', '?', '!'].map((mark) => tokenizer.id(mark))];
    this.comma = tokenizer.id(',');
  }

  static async create(
    encoder: Uint8Array,
    decoder: Uint8Array,
    tokenizer: Tokenizer,
    phrases: PhraseNode,
  ): Promise<Recognizer> {
    // More threads need headers that GitHub Pages can't send.
    ort.env.wasm.numThreads = 1;
    const options: ort.InferenceSession.SessionOptions = { executionProviders: ['wasm'] };
    return new Recognizer(
      await ort.InferenceSession.create(encoder, options),
      await ort.InferenceSession.create(decoder, options),
      tokenizer,
      phrases,
    );
  }

  async listen(audio: Float32Array): Promise<Heard> {
    const encoded = await this.encoder.run({ input_values: new ort.Tensor('float32', audio, [1, audio.length]) });
    const hidden = encoded.last_hidden_state!;
    const steps = Math.min(MAX_STEPS, Math.ceil((audio.length / SAMPLE_RATE) * TOKENS_PER_SECOND) + 3);

    const free: number[] = [];
    let freeDone = false;
    let beams: Beam[] = [];
    let groups = 0;
    const finished: { phrase: Phrase; score: number }[] = [];

    let tokens = [START];
    let ownCache: Cache = {};
    let soundCache: Cache = {};
    const empty = () => new ort.Tensor('float32', new Float32Array(0), [0, HEADS, 1, HEAD_SIZE]);
    for (let layer = 0; layer < LAYERS; layer += 1) {
      for (const part of ['key', 'value']) {
        ownCache[`${layer}.decoder.${part}`] = empty();
        soundCache[`${layer}.encoder.${part}`] = empty();
      }
    }

    for (let step = 0; step < steps; step += 1) {
      const count = tokens.length;
      const everyRow = new Array<number>(count).fill(0);
      const feeds: Record<string, ort.Tensor> = {
        input_ids: new ort.Tensor('int64', BigInt64Array.from(tokens, BigInt), [count, 1]),
        encoder_hidden_states: count === 1 ? hidden : takeRows(hidden, everyRow),
        use_cache_branch: new ort.Tensor('bool', [step > 0]),
      };
      for (const [name, tensor] of Object.entries(ownCache)) feeds[`past_key_values.${name}`] = tensor;
      for (const [name, tensor] of Object.entries(soundCache)) {
        // Every row hears the same clip, so its part of the cache is one row repeated.
        feeds[`past_key_values.${name}`] = step === 0 || count === 1 ? tensor : takeRows(tensor, everyRow);
      }
      const output = await this.decoder.run(feeds);
      const logits = output.logits!.data as Float32Array;
      const scores = (row: number) => logSoftmax(logits.subarray(row * VOCABULARY, (row + 1) * VOCABULARY));

      const candidates: Candidate[] = [];
      const extend = (beam: Beam, row: number, logProbs: Float32Array) => {
        if (beam.node.phrase && beam.count > 0) {
          const { phrase } = beam.node;
          // "Livin' on a Prayer, Bon Jovi" is an answer, but "Yeah, it's..." is not the song "Yeah!".
          const mayPause = phrase.kind === 'song' && phrase.song.title.includes(' ');
          const endings = mayPause ? [...this.endings, this.comma] : this.endings;
          const ending = Math.max(...endings.map((id) => logProbs[id]!));
          finished.push({ phrase, score: (beam.sum + ending) / (beam.count + 1) });
        }
        for (const [token, node] of beam.node.next) {
          candidates.push({ node, sum: beam.sum + logProbs[token]!, count: beam.count + 1, group: beam.group, row, token });
        }
      };

      const freeRows = freeDone ? 0 : 1;
      let freeNext = END;
      if (!freeDone) {
        const logProbs = scores(0);
        logProbs.forEach((value, id) => {
          if (value > logProbs[freeNext]!) freeNext = id;
        });
        const soFar = this.tokenizer.decode(free);
        const atWord = step === 0 || (this.tokenizer.startsWord(freeNext) && titleCouldFollow(soFar));
        if (atWord && groups <= MAX_LEAD_INS) {
          extend({ node: this.phrases, sum: 0, count: 0, group: groups }, 0, logProbs);
          groups += 1;
        }
      }
      beams.forEach((beam, i) => extend(beam, i + freeRows, scores(i + freeRows)));

      candidates.sort((a, b) => b.sum - a.sum);
      const kept = new Map<number, number>();
      const survivors = candidates.filter(({ group }) => {
        const used = kept.get(group) ?? 0;
        kept.set(group, used + 1);
        return used < (group === 0 ? BEAMS_AT_START : BEAMS_AFTER_LEAD_IN);
      });

      freeDone ||= freeNext === END;
      if (!freeDone) free.push(freeNext);
      const parents = [...(freeDone ? [] : [0]), ...survivors.map((beam) => beam.row)];
      tokens = [...(freeDone ? [] : [freeNext]), ...survivors.map((beam) => beam.token)];
      beams = survivors;
      if (tokens.length === 0) break;

      ownCache = Object.fromEntries(
        Object.keys(ownCache).map((name) => [name, takeRows(output[`present.${name}`]!, parents)]),
      );
      if (step === 0) {
        soundCache = Object.fromEntries(
          Object.keys(soundCache).map((name) => [name, output[`present.${name}`]!]),
        );
      }
    }

    return { text: this.tokenizer.decode(free), ...summarize(finished) };
  }
}

function summarize(finished: { phrase: Phrase; score: number }[]): Omit<Heard, 'text'> {
  let questionScore = -Infinity;
  const songs = new Map<Song, number>();
  for (const { phrase, score } of finished) {
    if (phrase.kind === 'question') questionScore = Math.max(questionScore, score);
    else songs.set(phrase.song, Math.max(songs.get(phrase.song) ?? -Infinity, score));
  }
  const [first, second] = [...songs].sort((a, b) => b[1] - a[1]);
  return {
    song: first?.[0] ?? null,
    songScore: first?.[1] ?? -Infinity,
    songLead: first ? first[1] - (second?.[1] ?? -10) : 0,
    questionScore,
  };
}
