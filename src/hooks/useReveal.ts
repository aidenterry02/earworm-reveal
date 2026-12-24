import { useCallback, useEffect, useRef, useState } from 'react';
import { launch } from '../services/youtubeLinks';
import type { QueuedSong, RevealDelay, LinkStrategy } from '../types';

interface RevealOptions {
  song: QueuedSong | null;
  strategy: LinkStrategy;
  delaySeconds: RevealDelay;
  /** Runs once YouTube has taken over the screen. */
  onRevealed: () => void;
}

export function useReveal({ song, strategy, delaySeconds, onRevealed }: RevealOptions) {
  const [waiting, setWaiting] = useState(false);
  const [embed, setEmbed] = useState<{ videoId: string; startSeconds: number } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  /** A browser may block a launch that comes after a pause. The next tap then opens at once. */
  const alreadyTried = useRef(false);

  useEffect(() => {
    alreadyTried.current = false;
    return () => window.clearTimeout(timer.current);
  }, [song]);

  const fire = useCallback(() => {
    setWaiting(false);
    if (!song) return;
    if (strategy === 'embed' && song.target.kind === 'video') {
      setEmbed(song.target);
      return;
    }
    alreadyTried.current = true;
    launch(song.target, strategy === 'embed' ? 'web' : strategy, onRevealed);
  }, [song, strategy, onRevealed]);

  /** Must run inside the tap itself. With no pause set, the launch happens in this same call. */
  const reveal = useCallback(() => {
    if (!song || waiting) return;
    if (delaySeconds === 0 || alreadyTried.current) {
      fire();
      return;
    }
    setWaiting(true);
    timer.current = window.setTimeout(fire, delaySeconds * 1000);
  }, [song, waiting, delaySeconds, fire]);

  const closeEmbed = useCallback(() => {
    setEmbed(null);
    onRevealed();
  }, [onRevealed]);

  return { reveal, waiting, embed, closeEmbed };
}
