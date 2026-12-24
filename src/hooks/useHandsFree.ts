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

interface HandsFreeOptions {
  settings: Settings;
  onReady: () => void;
  onSong: (song: QueuedSong) => void;
  /** Reports each phrase, so the performer can rehearse and see what was understood. */
  onHeard: (text: string) => void;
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
  const session = useRef<{ end: () => void } | null>(null);

  const stop = useCallback((problem: string | null = null) => {
    session.current?.end();
    session.current = null;
    setState({ status: 'off', problem });
  }, []);

  useEffect(() => () => session.current?.end(), []);

  /** Must run inside a tap, for the microphone and motion prompts and for sound later on. */
  const start = useCallback(async () => {
    session.current?.end();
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

    const finish = (choice: Choice) => {
      stop();
      latest.current.onSong(choice.song);
    };
    const consider = async (heard: Heard, answer: string) => {
      const choice = await chooseSong(heard, answer, settings, lookup.signal);
      if (!choice || ended) return;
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
          answering = false;
          send({ type: 'careful', on: false });
          setState({ status: 'waiting' });
        }
      }, ANSWER_MS);
    };
    const onHeard = (heard: Heard) => {
      latest.current.onHeard(heard.text);
      if (isQuestion(heard, settings.question)) {
        beginAnswer();
        const tail = afterQuestion(heard.text);
        if (tail) void consider(heard, tail);
        return;
      }
      // "I wrote down Billie Jean" is an answer even if the question was missed.
      const volunteered = /\bi (wrote|put|picked|chose)\b/i.test(heard.text) && trustedSong(heard) !== null;
      if (answering || volunteered) void consider(heard, cleanAnswer(heard.text));
    };

    try {
      const ready = new Promise<void>((resolve, reject) => {
        worker.onerror = () => reject(new Error('The speech worker failed to start.'));
        worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
          if (ended) return;
          if (data.type === 'progress') setState({ status: 'preparing', fraction: data.fraction });
          else if (data.type === 'ready') resolve();
          else if (data.type === 'heard') onHeard(data.heard);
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
      latest.current.onReady();
    } catch (error) {
      if (!ended) stop(describe(error));
    }
  }, [stop]);

  return { state, start, stop };
}
