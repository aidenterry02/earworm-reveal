import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react';

const HOLD_MS = 1500;
const HOLD_SLOP_PX = 14;
const SWIPE_PX = 80;
const SWIPE_MS = 900;
const TAP_GAP_MS = 450;
const CORNER = { width: 110, height: 130 };

interface StageGestures {
  /** Makes a single tap anywhere reveal the song, for a spectator who picks the phone up. */
  anyTap: boolean;
  /** Double-tap in the middle, or swipe up. */
  onReveal: () => void;
  /** Triple-tap top left, or hold anything marked `data-hold`. */
  onSecret: () => void;
}

/**
 * Reads the hidden gestures on the decoy screen. Taps are counted on `click`, the last
 * event of a tap, so nothing lands on the panel that opens underneath the finger.
 */
export function useStageGestures({ anyTap, onReveal, onSecret }: StageGestures) {
  const press = useRef<{ x: number; y: number; at: number } | null>(null);
  const holdTimer = useRef<number | undefined>(undefined);
  const ignoreClick = useRef(false);
  const taps = useRef({ zone: '', count: 0, at: 0 });

  const cancelHold = () => window.clearTimeout(holdTimer.current);
  useEffect(() => () => window.clearTimeout(holdTimer.current), []);

  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (!event.isPrimary) {
        cancelHold();
        press.current = null;
        return;
      }
      press.current = { x: event.clientX, y: event.clientY, at: event.timeStamp };
      ignoreClick.current = false;
      cancelHold();
      if ((event.target as Element).closest('[data-hold]')) {
        holdTimer.current = window.setTimeout(() => {
          press.current = null;
          ignoreClick.current = true;
          onSecret();
        }, HOLD_MS);
      }
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      const start = press.current;
      if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > HOLD_SLOP_PX) cancelHold();
    },
    onPointerUp(event: PointerEvent<HTMLElement>) {
      cancelHold();
      const start = press.current;
      press.current = null;
      if (!start) return;
      const up = start.y - event.clientY;
      const across = Math.abs(event.clientX - start.x);
      if (up > SWIPE_PX && up > across * 1.5 && event.timeStamp - start.at < SWIPE_MS) {
        ignoreClick.current = true;
        onReveal();
      }
    },
    onPointerCancel() {
      cancelHold();
      press.current = null;
    },
    onClick(event: MouseEvent<HTMLElement>) {
      if (ignoreClick.current) {
        ignoreClick.current = false;
        return;
      }
      if ((event.target as Element).closest('button')) return;

      // Measured from the stage, which may be scaled to fit the screen.
      const stage = event.currentTarget.getBoundingClientRect();
      const scale = stage.width / event.currentTarget.offsetWidth;
      const x = (event.clientX - stage.left) / scale;
      const y = (event.clientY - stage.top) / scale;
      const zone = x < CORNER.width && y < CORNER.height ? 'corner' : 'center';
      const last = taps.current;
      const continues = last.zone === zone && event.timeStamp - last.at < TAP_GAP_MS;
      const count = continues ? last.count + 1 : 1;
      taps.current = { zone, count, at: event.timeStamp };

      if (zone === 'corner' && count === 3) {
        taps.current.count = 0;
        onSecret();
      } else if (zone === 'center' && (anyTap || count === 2)) {
        taps.current.count = 0;
        onReveal();
      }
    },
  };
}
