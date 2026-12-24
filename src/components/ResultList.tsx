import { Star } from 'lucide-react';
import { formatTime } from '../services/format';
import type { SongResult } from '../types';
import { IconButton } from './IconButton';
import { Thumbnail } from './Thumbnail';

interface ResultListProps {
  results: SongResult[];
  savedIds: Set<string>;
  canSave: boolean;
  onPick: (song: SongResult) => void;
  onToggleSaved: (song: SongResult) => void;
}

export function ResultList({ results, savedIds, canSave, onPick, onToggleSaved }: ResultListProps) {
  return (
    <ul aria-label="Search results">
      {results.map((song) => {
        const saved = savedIds.has(song.videoId);
        return (
          <li key={song.videoId} className="flex items-center border-t border-line first:border-t-0">
            <button
              type="button"
              onClick={() => onPick(song)}
              className="flex min-h-16 min-w-0 flex-1 items-center gap-3 rounded-lg px-1 text-left active:bg-raised"
            >
              <Thumbnail src={song.thumbnail} className="h-11 w-19" />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{song.title}</span>
                <span className="block truncate text-sm text-dim">{song.channel}</span>
              </span>
              {song.durationSeconds !== null && (
                <span className="text-sm text-dim tabular-nums">{formatTime(song.durationSeconds)}</span>
              )}
            </button>
            <IconButton
              icon={Star}
              label={saved ? `Remove ${song.title} from outs` : `Save ${song.title} to outs`}
              pressed={saved}
              disabled={!saved && !canSave}
              onClick={() => onToggleSaved(song)}
            />
          </li>
        );
      })}
    </ul>
  );
}
