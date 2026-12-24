import { useCallback, useEffect, useRef, useState } from 'react';
import { chooseSong, type Choice } from '../speech/chooseSong';
import { afterQuestion, cleanAnswer, isQuestion, trustedSong } from '../speech/interpret';
import { openMicrophone, type Microphone } from '../speech/microphone';
import type { Heard } from '../speech/recognizer';
import type { FromWorker, ToWorker } from '../speech/worker';
import type { QueuedSong, Settings } from '../types';
import { allowMotion } from './useFacing';

/** How long to keep listening for a better answer before using the best guess. */
const ANSWER_MS = 25_000;
const GIVE_UP_MS = 15 * 60_000;

export type HandsFreeState =
  | { status: 'off'; problem: string | null }
  | { status: 'preparing'; fraction: number }
  | { status: 'waiting' }
  | { status: 'answering' };

type NewTraceEvent =
  | { kind: 'ignored' | 'question' | 'answer'; text: string; seconds: number }
  | { kind: 'song'; song: QueuedSong; sure: boolean }
  | { kind: 'missed' };
/** One line of the practice log. */
export type TraceEvent = NewTraceEvent & { id: number };

const MAX_TRACE = 30;

interface HandsFreeOptions {
  settings: Settings;
  onReady: () => void;
  onSong: (song: QueuedSong) => void;
}

/** Loudness from 0 to 1 on a scale where quiet speech is visible, falling back gently between words. */
function loudness(samples: Float32Array, previous: number): number {
  let energy = 0;
  for (const sample of samples) energy += sample * sample;
  const decibels = 10 * Math.log10(energy / samples.length + 1e-10);
  return Math.max(Math.min(1, Math.max(0, (decibels + 65) / 50)), previous * 0.85);
}

function describe(error: unknown): string {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError') return 'Microphone access is off. Allow it for this site in your browser settings.';
  if (name === 'NotFoundError' || name === 'NotReadableError') {
    return 'The microphone is busy or missing. Close other apps that use it, then try again.';
  }
  return 'Listening could not start. Check your connection, then try again.';
}

export function useHandsFree(options: HandsFreeOptions) {
  const [state, setState] = useState<HandsFreeState>({ status: 'off', problem: null });
  const latest = useRef(options);
  latest.current = options;
  const [trace, setTrace] = useState<TraceEvent[]>([]);
  const nextId = useRef(0);
  const level = useRef(0);
  const getLevel = useCallback(() => level.current, []);
  const session = useRef<{ end: () => void } | null>(null);

  const stop = useCallback((problem: string | null = null) => {
    session.current?.end();
    session.current = null;
    level.current = 0;
    setState({ status: 'off', problem });
  }, []);

  useEffect(() => () => session.current?.end(), []);

  /** Must run inside a tap, for the microphone and motion prompts and for sound later on. */
  const start = useCallback(async (practice: boolean) => {
    session.current?.end();
    setTrace([]);
    const note = (event: NewTraceEvent) => {
      nextId.current += 1;
      const entry: TraceEvent = { ...event, id: nextId.current };
      setTrace((entries) => [entry, ...entries].slice(0, MAX_TRACE));
    };
    const { settings } = latest.current;
    const lookup = new AbortController();
    const worker = new Worker(new URL('../speech/worker.ts', import.meta.url), { type: 'module' });
    const send = (message: ToWorker, transfer: Transferable[] = []) => worker.postMessage(message, transfer);
    let microphone: Microphone | null = null;
    let answerTimer: number | undefined;
    let answering = false;
    let bestGuess: Choice | null = null;
    let ended = false;

    const current = {
      end() {
        ended = true;
        window.clearTimeout(answerTimer);
        window.clearTimeout(giveUp);
        lookup.abort();
        worker.terminate();
        microphone?.stop();
      },
    };
    const giveUp = window.setTimeout(() => stop('Listening stopped after 15 minutes. Start it again when you need it.'), GIVE_UP_MS);
    session.current = current;
    setState({ status: 'preparing', fraction: 0 });

    const waitForQuestion = () => {
      window.clearTimeout(answerTimer);
      answering = false;
      send({ type: 'careful', on: false });
      setState({ status: 'waiting' });
    };
    const finish = (choice: Choice) => {
      note({ kind: 'song', song: choice.song, sure: choice.sure });
      if (practice) {
        waitForQuestion();
        return;
      }
      stop();
      latest.current.onSong(choice.song);
    };
    const consider = async (heard: Heard, answer: string) => {
      const choice = await chooseSong(heard, answer, settings, lookup.signal);
      if (!choice || ended || (practice && !answering)) return;
      if (choice.sure) finish(choice);
      else bestGuess ??= choice;
    };
    const beginAnswer = () => {
      answering = true;
      send({ type: 'careful', on: true });
      bestGuess = null;
      setState({ status: 'answering' });
      window.clearTimeout(answerTimer);
      answerTimer = window.setTimeout(() => {
        if (bestGuess) finish(bestGuess);
        else {
          note({ kind: 'missed' });
          waitForQuestion();
        }
      }, ANSWER_MS);
    };
    const onHeard = (heard: Heard, seconds: number) => {
      const { text } = heard;
      if (isQuestion(heard, settings.question)) {
        note({ kind: 'question', text, seconds });
        beginAnswer();
        const tail = afterQuestion(heard.text);
        if (tail) void consider(heard, tail);
        return;
      }
      // "I wrote down Billie Jean" is an answer even if the question was missed.
      const volunteered = /\bi (wrote|put|picked|chose)\b/i.test(heard.text) && trustedSong(heard) !== null;
      if (volunteered) answering = true;
      note({ kind: answering ? 'answer' : 'ignored', text, seconds });
      if (answering) void consider(heard, cleanAnswer(heard.text));
    };

    try {
      const ready = new Promise<void>((resolve, reject) => {
        worker.onerror = () => reject(new Error('The speech worker failed to start.'));
        worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
          if (ended) return;
          if (data.type === 'progress') setState({ status: 'preparing', fraction: data.fraction });
          else if (data.type === 'ready') resolve();
          else if (data.type === 'heard') onHeard(data.heard, data.seconds);
          else {
            reject(new Error(data.message));
            if (microphone) stop('Listening stopped because of a fault. Start it again.');
          }
        };
      });
      // Stops the browser reporting this twice when a permission prompt fails first.
      ready.catch(() => undefined);
      await allowMotion();
      let listening = false;
      microphone = await openMicrophone(
        (samples, sampleRate) => {
          level.current = loudness(samples, level.current);
          if (listening) send({ type: 'audio', samples, sampleRate }, [samples.buffer]);
        },
        () => stop('The phone switched the microphone off. Start listening again.'),
      );
      if (ended) {
        microphone.stop();
        return;
      }
      send({ type: 'load', modelUrl: new URL('./models/', document.baseURI).href, customQuestion: settings.question });
      await ready;
      if (ended) return;
      listening = true;
      setState({ status: 'waiting' });
      if (!practice) latest.current.onReady();
    } catch (error) {
      if (!ended) stop(describe(error));
    }
  }, [stop]);

  return { state, trace, getLevel, start, stop };
}
