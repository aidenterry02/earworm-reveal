import { LoaderCircle, Music, Play, SkipBack, SkipForward, Volume1, Volume2 } from 'lucide-react';
import { HomeBar, type Signal } from './HomeBar';

interface BlankPlayerProps {
  signal: Signal;
  waiting: boolean;
  onPlay: () => void;
}

export function BlankPlayer({ signal, waiting, onPlay }: BlankPlayerProps) {
  return (
    <div className="mx-auto flex h-full max-w-md flex-col px-8 pt-[max(calc(env(safe-area-inset-top)+1rem),2.5rem)] text-white">
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <div className="grid aspect-square w-[min(100%,42cqh)] place-items-center rounded-xl bg-[#17191f]">
          <Music className="size-[30%] text-white/15" strokeWidth={1.4} aria-hidden />
        </div>
      </div>

      <p className="mt-8 text-[1.35rem] font-semibold text-white/80">No Media Playing</p>
      <div className="mt-6 h-1.5 rounded-full bg-white/12" />
      <div className="mt-2 flex justify-between text-xs text-white/50 tabular-nums">
        <span>--:--</span>
        <span>--:--</span>
      </div>

      <div className="mt-5 flex items-center justify-center gap-10">
        <SkipBack className="size-8 fill-current text-white/35" aria-hidden />
        <button
          type="button"
          aria-label="Play"
          onClick={onPlay}
          className="grid size-20 place-items-center rounded-full text-white transition active:scale-90 active:bg-white/10"
        >
          {waiting ? (
            <LoaderCircle className="size-10 animate-spin" aria-hidden />
          ) : (
            <Play className="size-12 fill-current" aria-hidden />
          )}
        </button>
        <SkipForward className="size-8 fill-current text-white/35" aria-hidden />
      </div>

      <div className="mt-5 flex items-center gap-3 text-white/45" aria-hidden>
        <Volume1 className="size-4.5" />
        <div className="h-1.5 flex-1 rounded-full bg-white/12">
          <div className="h-full w-3/5 rounded-full bg-white/45" />
        </div>
        <Volume2 className="size-4.5" />
      </div>
      <HomeBar signal={signal} />
    </div>
  );
}
