import { X } from 'lucide-react';
import { embedUrl } from '../services/youtubeLinks';

interface EmbedPlayerProps {
  videoId: string;
  startSeconds: number;
  onClose: () => void;
}

export function EmbedPlayer({ videoId, startSeconds, onClose }: EmbedPlayerProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center bg-black">
      <iframe
        title="YouTube video"
        src={embedUrl(videoId, startSeconds)}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        referrerPolicy="strict-origin-when-cross-origin"
        className="aspect-video max-h-full w-full border-0"
      />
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
