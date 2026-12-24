import { Camera, Flashlight, Lock } from 'lucide-react';
import { useClock } from '../hooks/useClock';
import { HomeBar, type Signal } from './HomeBar';

function lockScreenTime(now: Date): string {
  // Lock screens show 9:41, never 9:41 AM.
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
    .formatToParts(now)
    .filter((part) => part.type !== 'dayPeriod')
    .map((part) => part.value)
    .join('')
    .trim();
}

export function LockScreen({ signal }: { signal: Signal }) {
  const now = useClock();
  const date = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(now);
  const shortcut = 'grid size-12 place-items-center rounded-full bg-white/10 text-white/90';

  return (
    <div className="wallpaper flex h-full flex-col items-center text-white">
      <Lock className="mt-[max(calc(env(safe-area-inset-top)+0.5rem),2.25rem)] size-5" strokeWidth={2.2} aria-hidden />
      <div data-hold className="mt-5 px-6 text-center">
        <p className="text-[1.3rem] font-medium text-white/85">{date}</p>
        <p className="mt-1 text-[clamp(5rem,25cqw,7rem)] leading-none font-medium tracking-tight text-white/95 tabular-nums">
          {lockScreenTime(now)}
        </p>
      </div>
      <div className="mt-auto flex w-full max-w-md justify-between px-11" aria-hidden>
        <div className={shortcut}>
          <Flashlight className="size-5.5" />
        </div>
        <div className={shortcut}>
          <Camera className="size-5.5" />
        </div>
      </div>
      <HomeBar signal={signal} />
    </div>
  );
}
