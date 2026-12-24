export type Signal = 'idle' | 'listening' | 'ready';

const LOOKS: Record<Signal, string> = {
  idle: 'w-34 bg-white/30',
  listening: 'w-16 bg-white/60',
  ready: 'w-34 bg-white/90',
};

/** The bar at the bottom edge. Only the performer knows that short means listening and bright means a song is ready. */
export function HomeBar({ signal }: { signal: Signal }) {
  return (
    <div data-hold className="flex w-full justify-center pt-7 pb-[max(env(safe-area-inset-bottom),0.6rem)]">
      <div className={`h-[5px] rounded-full ${LOOKS[signal]}`} />
    </div>
  );
}
