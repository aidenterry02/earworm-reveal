import { ArrowLeft, AudioLines, Ear, Link2, ListVideo, LoaderCircle, Mic, Settings2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { HandsFreeState } from '../hooks/useHandsFree';
import { useSongSearch } from '../hooks/useSongSearch';
import { useSpeech } from '../hooks/useSpeech';
import { MAX_PRESETS } from '../services/defaults';
import { formatTime } from '../services/format';
import { refreshInstances } from '../services/instances';
import { fitStart, looksLikeVideoId, parseYouTubeLink } from '../services/youtubeLinks';
import type { Preset, QueuedSong, Settings, SongResult } from '../types';
import { IconButton } from './IconButton';
import { PresetList } from './PresetList';
import { ResultList } from './ResultList';

const TYPING_PAUSE_MS = 600;

interface StealthPanelProps {
  settings: Settings;
  queued: QueuedSong | null;
  lastSong: QueuedSong | null;
  presets: Preset[];
  covered: boolean;
  onPresetsChange: (presets: Preset[]) => void;
  onQueue: (song: QueuedSong) => void;
  onClearQueue: () => void;
  onOpenSettings: () => void;
  onClose: () => void;
  handsFree: HandsFreeState;
  lastHeard: string | null;
  onListen: () => void;
  onPractice: () => void;
}

export function StealthPanel(props: StealthPanelProps) {
  const { settings, queued, lastSong, presets, onPresetsChange, onQueue } = props;
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const { state, search, clear } = useSongSearch(settings.apiKey);
  const speech = useSpeech({ onText: setText, onFinal: useCallback((heard: string) => void search(heard), [search]) });

  const link = parseYouTubeLink(text);
  const bareId = !link && looksLikeVideoId(text) ? text.trim() : null;

  useEffect(() => {
    void refreshInstances();
    input.current?.focus();
    // After a long-press the finger is still down, and iPhones only raise the keyboard
    // for a focus call made during a touch. Lifting the finger gives that second chance.
    const focusOnRelease = () => input.current?.focus();
    window.addEventListener('pointerup', focusOnRelease, { once: true });
    const timer = window.setTimeout(() => window.removeEventListener('pointerup', focusOnRelease), 700);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerup', focusOnRelease);
    };
  }, []);

  // Search while typing. With an API key every search uses quota, so wait for Enter instead.
  useEffect(() => {
    if (!text.trim() || link) {
      clear();
      return;
    }
    if (settings.apiKey || speech.listening || text.trim().length < 3) return;
    const timer = window.setTimeout(() => void search(text), TYPING_PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [text, link !== null, settings.apiKey, speech.listening, search, clear]);

  const queueVideo = (videoId: string, label: string, startSeconds: number) =>
    onQueue({ label, target: { kind: 'video', videoId, startSeconds } });

  const toggleSaved = (song: SongResult) => {
    if (presets.some((preset) => preset.videoId === song.videoId)) {
      onPresetsChange(presets.filter((preset) => preset.videoId !== song.videoId));
      return;
    }
    const label = song.channel ? `${song.title}, ${song.channel}` : song.title;
    const startSeconds = fitStart(settings.startSeconds, song.durationSeconds);
    onPresetsChange([...presets, { id: song.videoId, videoId: song.videoId, label, startSeconds }]);
  };

  const keyProblem = state.status === 'done' || state.status === 'unavailable' ? state.keyProblem : null;

  return (
    <div
      role="dialog"
      aria-label="Choose a song"
      inert={props.covered}
      className="fixed inset-0 z-10 flex flex-col bg-night pt-safe"
    >
      <form
        className="mx-auto flex w-full max-w-lg items-center gap-1 px-2 pb-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (link) queueVideo(link.videoId, 'Pasted video', link.startSeconds ?? settings.startSeconds);
          else void search(text);
          input.current?.blur();
        }}
      >
        <IconButton icon={ArrowLeft} label="Back to the decoy screen" onClick={props.onClose} />
        <div className="flex h-12 min-w-0 flex-1 items-center rounded-full bg-raised pr-0.5 pl-4 focus-within:ring-1 focus-within:ring-moon/50">
          <input
            ref={input}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={speech.listening ? 'Listening' : 'Song or YouTube link'}
            aria-label="Song or YouTube link"
            type="text"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            className="h-full min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-dim"
          />
          {text && !speech.listening && (
            <IconButton
              icon={X}
              label="Clear"
              onClick={() => {
                setText('');
                input.current?.focus();
              }}
            />
          )}
          {speech.supported && (!text || speech.listening) && (
            <IconButton
              icon={Mic}
              label={speech.listening ? 'Stop dictation' : 'Dictate the song'}
              pressed={speech.listening}
              onClick={speech.toggle}
            />
          )}
        </div>
        <IconButton icon={Settings2} label="Settings" onClick={props.onOpenSettings} />
      </form>

      <div className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain">
        <div className="mx-auto max-w-lg px-4 pb-safe" aria-live="polite">
          {queued && (
            <div className="mb-3 flex items-center gap-2 rounded-xl bg-sheet py-1 pr-1 pl-4">
              <div className="min-w-0 flex-1 py-1.5">
                <p className="truncate text-moon">{queued.label}</p>
                <p className="text-sm text-dim">
                  {queued.target.kind === 'video'
                    ? `Ready, starts at ${formatTime(queued.target.startSeconds)}`
                    : 'Ready, opens YouTube search results'}
                </p>
              </div>
              <IconButton icon={X} label="Remove the queued song" onClick={props.onClearQueue} />
            </div>
          )}

          {speech.problem && <Notice>{speech.problem}</Notice>}
          {keyProblem && <Notice>{keyProblem}</Notice>}

          {(link || bareId) && (
            <ActionRow
              icon={<Link2 className="size-5" aria-hidden />}
              label="Queue this video"
              detail={`Starts at ${formatTime(link?.startSeconds ?? settings.startSeconds)}`}
              onClick={() =>
                queueVideo(link?.videoId ?? bareId ?? '', 'Pasted video', link?.startSeconds ?? settings.startSeconds)
              }
            />
          )}

          {state.status === 'loading' && (
            <p className="flex items-center gap-2 px-1 py-4 text-dim">
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
              Searching
            </p>
          )}
          {state.status === 'done' && (
            <ResultList
              results={state.results}
              savedIds={new Set(presets.map((preset) => preset.videoId))}
              canSave={presets.length < MAX_PRESETS}
              onPick={(song) =>
                queueVideo(song.videoId, song.title, fitStart(settings.startSeconds, song.durationSeconds))
              }
              onToggleSaved={toggleSaved}
            />
          )}
          {state.status === 'done' && state.results.length === 0 && (
            <Notice>No songs match “{state.query}”. Try adding the artist.</Notice>
          )}
          {state.status === 'unavailable' && (
            <Notice>
              Song search isn't answering. Paste a YouTube link above, or queue the search page and tap the first result.
            </Notice>
          )}
          {(state.status === 'done' || state.status === 'unavailable') && (
            <ActionRow
              icon={<ListVideo className="size-5" aria-hidden />}
              label="Queue the YouTube search page"
              detail={state.query}
              onClick={() => onQueue({ label: state.query, target: { kind: 'results', query: state.query } })}
            />
          )}

          {state.status === 'idle' && !link && (
            <>
              {props.handsFree.status === 'off' && props.handsFree.problem && <Notice>{props.handsFree.problem}</Notice>}
              <ActionRow
                icon={
                  props.handsFree.status === 'preparing' ? (
                    <LoaderCircle className="size-5 animate-spin" aria-hidden />
                  ) : (
                    <Ear className="size-5" aria-hidden />
                  )
                }
                label={props.handsFree.status === 'preparing' ? 'Getting ready to listen' : 'Listen for the song'}
                detail={listenDetail(props.handsFree, props.lastHeard)}
                disabled={props.handsFree.status === 'preparing'}
                onClick={props.onListen}
              />
              <ActionRow
                icon={<AudioLines className="size-5" aria-hidden />}
                label="Practice"
                detail="See what it hears as you talk"
                disabled={props.handsFree.status === 'preparing'}
                onClick={props.onPractice}
              />
              {!queued && lastSong && (
                <ActionRow
                  icon={<ListVideo className="size-5" aria-hidden />}
                  label="Queue the last song again"
                  detail={lastSong.label}
                  onClick={() => onQueue(lastSong)}
                />
              )}
              <PresetList
                presets={presets}
                onChange={onPresetsChange}
                onPick={(preset) => queueVideo(preset.videoId, preset.label, preset.startSeconds)}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function listenDetail(handsFree: HandsFreeState, lastHeard: string | null): string {
  if (handsFree.status === 'preparing') {
    const percent = Math.round(handsFree.fraction * 100);
    return percent < 100 ? `Loading, ${percent}%` : 'Almost there';
  }
  return lastHeard ? `Last heard “${lastHeard}”` : 'Lay the phone face down, then ask';
}

function Notice({ children }: { children: ReactNode }) {
  return <p className="px-1 py-3 text-sm text-warn">{children}</p>;
}

interface ActionRowProps {
  icon: ReactNode;
  label: string;
  detail: string;
  disabled?: boolean;
  onClick: () => void;
}

function ActionRow({ icon, label, detail, disabled, onClick }: ActionRowProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="my-1 flex min-h-14 w-full items-center gap-3 rounded-lg px-1 text-left active:bg-raised"
    >
      <span className="grid size-10 shrink-0 place-items-center text-moon">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block">{label}</span>
        <span className="block truncate text-sm text-dim">{detail}</span>
      </span>
    </button>
  );
}
