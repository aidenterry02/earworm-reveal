import { useStageGestures } from '../hooks/useStageGestures';
import type { DecoyStyle } from '../types';
import { BlankPlayer } from './BlankPlayer';
import type { Signal } from './HomeBar';
import { LockScreen } from './LockScreen';

interface DecoyStageProps {
  style: DecoyStyle;
  signal: Signal;
  waiting: boolean;
  covered: boolean;
  anyTap: boolean;
  onReveal: () => void;
  onSecret: () => void;
}

/** What the spectator sees. It stays in place under the panel, so closing the panel is instant. */
export function DecoyStage({ style, signal, waiting, covered, anyTap, onReveal, onSecret }: DecoyStageProps) {
  const gestures = useStageGestures({ anyTap, onReveal, onSecret });
  return (
    <main data-stage inert={covered} className="h-full touch-none bg-night" {...gestures}>
      {style === 'lock' ? (
        <LockScreen signal={signal} />
      ) : (
        <BlankPlayer signal={signal} waiting={waiting} onPlay={onReveal} />
      )}
    </main>
  );
}
