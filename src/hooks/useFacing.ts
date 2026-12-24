import { useEffect, useState } from 'react';

export type Facing = 'up' | 'down' | 'unknown';

const RADIANS = Math.PI / 180;

/** iPhones only share motion after asking, and only from inside a tap. */
export async function allowMotion(): Promise<void> {
  const sensor = globalThis.DeviceOrientationEvent as
    | (typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> })
    | undefined;
  await sensor?.requestPermission?.().catch(() => undefined);
}

/** Which way the screen points. It counts as "up" as soon as someone turning the phone could see it. */
export function useFacing(active: boolean): Facing {
  const [facing, setFacing] = useState<Facing>('unknown');
  useEffect(() => {
    if (!active) {
      setFacing('unknown');
      return;
    }
    const onOrientation = ({ beta, gamma }: DeviceOrientationEvent) => {
      if (beta === null || gamma === null) return;
      // 1 is flat on its back, 0 is on edge, -1 is flat on its face.
      const tilt = Math.cos(beta * RADIANS) * Math.cos(gamma * RADIANS);
      setFacing((current) => {
        if (tilt < -0.6) return 'down';
        if (tilt > -0.1) return 'up';
        return current;
      });
    };
    window.addEventListener('deviceorientation', onOrientation);
    return () => window.removeEventListener('deviceorientation', onOrientation);
  }, [active]);
  return facing;
}
