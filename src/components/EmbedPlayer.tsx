import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { loadPlayerApi, PLAYING, type YouTubePlayer } from '../services/youtubePlayer';

/** After this long without playing, the browser or the video has refused. */
const PLAY_TIMEOUT_MS = 7000;

interface EmbedPlayerProps {
  videoId: string;
  startSeconds: number;
  alternates?: string[];
  /** False keeps the video loaded but hidden and silent until the phone is turned over. */
  playing: boolean;
  onClose: () => void;
  /** Runs when no version of the song will play here. */
  onFail: () => void;
}

export function EmbedPlayer({ videoId, startSeconds, alternates = [], playing, onClose, onFail }: EmbedPlayerProps) {
  const holder = useRef<HTMLDivElement>(null);
  const player = useRef<YouTubePlayer | null>(null);
  const [ready, setReady] = useState(false);
  const started = useRef(false);
  const wantsPlay = useRef(playing);
  wantsPlay.current = playing;
  const fail = useRef(onFail);
  fail.current = onFail;

  useEffect(() => {
    let closed = false;
    const remaining = [...alternates];
    void loadPlayerApi().then(
      ({ Player }) => {
        if (closed || !holder.current) return;
        // YouTube replaces this element, so React must not own it.
        const target = document.createElement('div');
        holder.current.replaceChildren(target);
        const created = new Player(target, {
          videoId,
          width: '100%',
          height: '100%',
          playerVars: { start: startSeconds, playsinline: 1, rel: 0, origin: window.location.origin },
          events: {
            onReady: () => {
              if (!closed) setReady(true);
            },
            onStateChange: ({ data }) => {
              if (data === PLAYING) started.current = true;
            },
            onError: () => {
              if (closed) return;
              const next = remaining.shift();
              if (!next) fail.current();
              else if (wantsPlay.current) created.loadVideoById({ videoId: next, startSeconds });
              else created.cueVideoById({ videoId: next, startSeconds });
            },
          },
        });
        player.current = created;
      },
      () => {
        if (!closed) fail.current();
      },
    );
    return () => {
      closed = true;
      player.current?.destroy();
      player.current = null;
    };
    // One song per mount: App gives each song its own key.
  }, []);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      if (!started.current) fail.current();
    }, PLAY_TIMEOUT_MS);
    if (ready) {
      player.current?.unMute();
      player.current?.setVolume(100);
      player.current?.playVideo();
    }
    return () => window.clearTimeout(timer);
  }, [playing, ready]);

  return (
    <div className={`fixed inset-0 z-30 flex items-center bg-black ${playing ? '' : 'pointer-events-none opacity-0'}`}>
      <div ref={holder} className="aspect-video max-h-full w-full" />
      <button
        type="button"
        aria-label="Close video"
        onClick={onClose}
        className="absolute top-[max(env(safe-area-inset-top),0.75rem)] right-3 grid size-11 place-items-center rounded-full text-white/50"
      >
        <X className="size-5" aria-hidden />
      </button>
    </div>
  );
}
