import { Check, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { formatTime } from '../services/format';
import { thumbnailUrl } from '../services/youtubeLinks';
import type { Preset } from '../types';
import { IconButton } from './IconButton';
import { StartTimeInput } from './StartTimeInput';
import { Thumbnail } from './Thumbnail';

interface PresetListProps {
  presets: Preset[];
  onChange: (presets: Preset[]) => void;
  onPick: (preset: Preset) => void;
}

export function PresetList({ presets, onChange, onPick }: PresetListProps) {
  const [editing, setEditing] = useState(false);
  const update = (id: string, change: Partial<Preset>) =>
    onChange(presets.map((preset) => (preset.id === id ? { ...preset, ...change } : preset)));

  return (
    <section aria-label="Outs">
      <div className="flex items-center justify-between pl-1">
        <h2 className="text-sm font-medium text-dim">Outs</h2>
        {presets.length > 0 && (
          <IconButton
            icon={editing ? Check : Pencil}
            label={editing ? 'Finish editing' : 'Edit outs'}
            onClick={() => setEditing(!editing)}
          />
        )}
      </div>
      {presets.length === 0 && (
        <p className="px-1 text-sm text-dim">Search for a song and tap its star to keep it here.</p>
      )}
      <ul>
        {presets.map((preset) => (
          <li key={preset.id} className="flex items-center gap-3 border-t border-line first:border-t-0">
            {editing ? (
              <>
                <input
                  aria-label={`Name of ${preset.label}`}
                  value={preset.label}
                  onChange={(event) => update(preset.id, { label: event.target.value })}
                  className="my-2 h-10 min-w-0 flex-1 rounded-lg bg-raised px-3 text-base text-ink"
                />
                <StartTimeInput
                  label={`Start time of ${preset.label}`}
                  value={preset.startSeconds}
                  onChange={(startSeconds) => update(preset.id, { startSeconds })}
                />
                <IconButton
                  icon={Trash2}
                  label={`Delete ${preset.label}`}
                  onClick={() => onChange(presets.filter((item) => item.id !== preset.id))}
                />
              </>
            ) : (
              <button
                type="button"
                onClick={() => onPick(preset)}
                className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-lg px-1 text-left active:bg-raised"
              >
                <Thumbnail src={thumbnailUrl(preset.videoId)} className="h-9 w-16" />
                <span className="min-w-0 flex-1 truncate">{preset.label || 'Untitled'}</span>
                <span className="text-sm text-dim tabular-nums">{formatTime(preset.startSeconds)}</span>
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
