import { SAMPLE_RATE } from './recognizer';

const FRAME = 512;
const seconds = (value: number) => Math.round((value * SAMPLE_RATE) / FRAME);
const START_FRAMES = 3;
const END_SILENCE = seconds(0.65);
// The model mishears clips with long silences around the words, so only a little is kept.
const LEAD = seconds(0.22);
const TAIL = seconds(0.25);
const SHORTEST = seconds(0.3);
const LONGEST = seconds(8);
const OVERLAP = seconds(2);
const LEVEL = 0.3;
const QUIETEST_SPEECH = 0.0035;

/**
 * Cuts a stream of sound into spoken phrases. It tracks the room's own noise level,
 * so it works on a quiet table and beside a fridge.
 */
export class Segmenter {
  private rest = new Float32Array(0);
  private recent: Float32Array[] = [];
  private phrase: Float32Array[] | null = null;
  private noise = 0.002;
  private loudRun = 0;
  private quietRun = 0;
  private loudTotal = 0;

  /** Adds sound and returns any phrases that just ended. */
  push(samples: Float32Array): Float32Array[] {
    const joined = new Float32Array(this.rest.length + samples.length);
    joined.set(this.rest);
    joined.set(samples, this.rest.length);
    const done: Float32Array[] = [];
    let at = 0;
    for (; at + FRAME <= joined.length; at += FRAME) {
      const phrase = this.addFrame(joined.slice(at, at + FRAME));
      if (phrase) done.push(phrase);
    }
    this.rest = joined.slice(at);
    return done;
  }

  private addFrame(frame: Float32Array): Float32Array | null {
    let energy = 0;
    for (const sample of frame) energy += sample * sample;
    const level = Math.sqrt(energy / FRAME);
    const loud = level > Math.max(QUIETEST_SPEECH, this.noise * (this.phrase ? 2 : 2.8));

    // Follow a drop in noise quickly and a rise slowly, so speech doesn't count as noise.
    const rate = level < this.noise ? 0.2 : this.phrase ? 0.002 : 0.02;
    this.noise += (level - this.noise) * rate;

    if (!this.phrase) {
      this.recent.push(frame);
      if (this.recent.length > LEAD) this.recent.shift();
      this.loudRun = loud ? this.loudRun + 1 : 0;
      if (this.loudRun >= START_FRAMES) {
        this.phrase = this.recent;
        this.recent = [];
        this.loudTotal = this.loudRun;
        this.quietRun = 0;
      }
      return null;
    }

    this.phrase.push(frame);
    this.quietRun = loud ? 0 : this.quietRun + 1;
    if (loud) this.loudTotal += 1;
    const full = this.phrase.length >= LONGEST;
    if (this.quietRun < END_SILENCE && !full) return null;

    const phrase = this.phrase;
    const spoken = phrase.slice(0, phrase.length - Math.max(0, this.quietRun - TAIL));
    const speech = this.loudTotal;
    this.loudRun = 0;
    this.loudTotal = 0;
    // Someone still talking: carry the end over, in case the question spans the cut.
    this.phrase = full && this.quietRun === 0 ? phrase.slice(-OVERLAP) : null;
    return speech >= SHORTEST ? joinAndLevel(spoken) : null;
  }
}

/** A phone lying on its microphone hears everything quietly, so bring speech up to a normal level. */
function joinAndLevel(frames: Float32Array[]): Float32Array {
  const audio = new Float32Array(frames.length * FRAME);
  frames.forEach((frame, i) => audio.set(frame, i * FRAME));
  let peak = 0;
  for (const sample of audio) peak = Math.max(peak, Math.abs(sample));
  const gain = Math.min(40, LEVEL / Math.max(peak, 1e-4));
  return audio.map((sample) => sample * gain);
}
