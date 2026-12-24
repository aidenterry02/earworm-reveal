import { ArrowLeft, Check, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Facing } from '../hooks/useFacing';
import type { HandsFreeState, TraceEvent } from '../hooks/useHandsFree';
import type { QueuedSong } from '../types';
import { IconButton } from './IconButton';

const BARS = 24;
const SLOW_SECONDS = 6;

interface PracticeScreenProps {
  state: HandsFreeState;
  trace: TraceEvent[];
  /** Reads the current loudness, from 0 to 1. */
  getLevel: () => number;
  facing: Facing;
  onOpen: (song: QueuedSong) => void;
  onRetry: () => void;
  onClose: () => void;
}

/** Shows everything the hands-free mode hears and decides, so the performer can trust it before a show. */
export function PracticeScreen({ state, trace, getLevel, facing, onOpen, onRetry, onClose }: PracticeScreenProps) {
  const { title, detail } = describe(state);
  const live = state.status === 'waiting' || state.status === 'answering';
  return (
    <div role="dialog" aria-label="Practice" className="fixed inset-0 z-20 flex flex-col bg-night pt-safe">
      <div className="mx-auto flex w-full max-w-lg items-center gap-1 px-2">
        <IconButton icon={ArrowLeft} label="Stop practicing" onClick={onClose} />
        <h2 className="text-lg font-semibold">Practice</h2>
      </div>

      <div className="mx-auto w-full max-w-lg px-5 pt-4" aria-live="polite">
        <p className={`text-2xl font-semibold ${state.status === 'answering' ? 'text-moon' : ''}`}>{title}</p>
        <p className="mt-1 text-dim">{detail}</p>
        {live && <LevelMeter getLevel={getLevel} />}
        {live && (
          <p className="mt-3 text-sm text-dim">
            {facing === 'unknown'
              ? 'No turn-over sensor found. In a show, tap the screen to start the song.'
              : 'The turn-over sensor is working.'}
          </p>
        )}
        {state.status === 'off' && (
          <button type="button" onClick={onRetry} className="mt-5 h-12 w-full rounded-xl bg-raised text-moon active:bg-line">
            Start again
          </button>
        )}
      </div>

      <ol className="mx-auto mt-5 min-h-0 w-full max-w-lg flex-1 touch-pan-y overflow-y-auto overscroll-contain px-5 pb-safe">
        {trace.map((event) => (
          <li key={event.id} className="border-t border-line py-3">
            <TraceRow event={event} onOpen={onOpen} />
          </li>
        ))}
      </ol>
    </div>
  );
}

function describe(state: HandsFreeState): { title: string; detail: string } {
  switch (state.status) {
    case 'preparing': {
      const percent = Math.round(state.fraction * 100);
      return {
        title: 'Getting ready',
        detail: percent < 100 ? `Loading, ${percent}%` : 'Starting up. Allow the microphone if your phone asks.',
      };
    }
    case 'waiting':
      return { title: 'Listening for your question', detail: 'Ask “What’s the song?”' };
    case 'answering':
      return { title: 'Now say a song', detail: 'It heard your question. Say a title and artist.' };
    case 'off':
      return { title: 'Not listening', detail: state.problem ?? 'Tap below to begin.' };
  }
}

function LevelMeter({ getLevel }: { getLevel: () => number }) {
  const [level, setLevel] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setLevel(getLevel()), 80);
    return () => window.clearInterval(timer);
  }, [getLevel]);
  const lit = Math.round(level * BARS);
  return (
    <div role="img" aria-label="Microphone level" className="mt-5 flex h-8 items-stretch gap-1">
      {Array.from({ length: BARS }, (_, i) => (
        <span key={i} className={`flex-1 rounded-sm ${i < lit ? 'bg-moon' : 'bg-raised'}`} />
      ))}
    </div>
  );
}

function TraceRow({ event, onOpen }: { event: TraceEvent; onOpen: (song: QueuedSong) => void }) {
  if (event.kind === 'song') {
    return (
      <button type="button" onClick={() => onOpen(event.song)} className="flex w-full items-center gap-3 text-left">
        <Check className="size-5 shrink-0 text-moon" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-moon">{event.song.label}</span>
          <span className="block text-sm text-dim">
            {event.sure ? 'Found. Tap to open it.' : 'Best guess. Tap to open it.'}
          </span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-dim" aria-hidden />
      </button>
    );
  }
  if (event.kind === 'missed') return <p className="text-warn">No song caught. Ask the question again.</p>;
  const notes = {
    ignored: 'Not the question, so ignored',
    question: 'Heard as your question',
    answer: 'Looking for this song',
  };
  return (
    <>
      <p>{event.text ? `“${event.text}”` : 'Speech it couldn’t make out'}</p>
      <p className="text-sm text-dim">
        {notes[event.kind]}
        {event.seconds >= SLOW_SECONDS && `. Took ${Math.round(event.seconds)} seconds`}
      </p>
    </>
  );
}
