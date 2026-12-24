import { Eye, EyeOff, X } from 'lucide-react';
import { useState } from 'react';
import { MAX_START_SECONDS } from '../services/defaults';
import { launch } from '../services/youtubeLinks';
import type { HeardAction, LinkStrategy, Settings } from '../types';
import { ChoiceGroup } from './ChoiceGroup';
import { IconButton } from './IconButton';
import { StartTimeInput } from './StartTimeInput';

const LINK_HINTS: Record<LinkStrategy, string> = {
  native: 'Opens the YouTube app, or the website if the app is missing. iPhones may ask “Open in YouTube?” first.',
  web: 'Opens a normal YouTube link. Most phones hand it to the app without asking.',
  embed: 'Plays inside this page. Some music videos only play on YouTube itself.',
};

const HEARD_HINTS: Record<HeardAction, string> = {
  turn: 'The video starts inside this page as the phone is turned face up. Nobody touches the screen.',
  now: 'The song starts while the phone is still face down.',
  touch: 'One tap anywhere opens it the way you chose under “Open songs in”. Phones only open the YouTube app after a touch.',
};

const TEST_VIDEO_ID = 'FTQbiNvZqaY';

interface SettingsDrawerProps {
  settings: Settings;
  onChange: (settings: Settings) => void;
  onClose: () => void;
}

export function SettingsDrawer({ settings, onChange, onClose }: SettingsDrawerProps) {
  const [showKey, setShowKey] = useState(false);
  const { linkStrategy } = settings;
  const change = (patch: Partial<Settings>) => onChange({ ...settings, ...patch });

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-end">
      <button type="button" aria-label="Close settings" tabIndex={-1} onClick={onClose} className="absolute inset-0 bg-black/60" />
      <div
        role="dialog"
        aria-modal
        aria-label="Settings"
        className="drawer relative mx-auto flex max-h-[90cqh] w-full max-w-lg flex-col rounded-t-3xl bg-sheet"
      >
        <div className="flex items-center justify-between py-2 pr-2 pl-5">
          <h2 className="text-lg font-semibold">Settings</h2>
          <IconButton icon={X} label="Close settings" onClick={onClose} />
        </div>
        <div className="min-h-0 touch-pan-y space-y-7 overflow-y-auto overscroll-contain px-5 pt-1 pb-safe">
          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="start-time">Start songs at</label>
              <StartTimeInput
                label="Start time in seconds"
                value={settings.startSeconds}
                onChange={(startSeconds) => change({ startSeconds })}
              />
            </div>
            <input
              id="start-time"
              type="range"
              min={0}
              max={MAX_START_SECONDS}
              value={settings.startSeconds}
              onChange={(event) => change({ startSeconds: Number(event.target.value) })}
              className="mt-3 h-8 w-full accent-moon"
            />
          </div>

          <ChoiceGroup
            name="decoy"
            legend="Decoy screen"
            value={settings.decoyStyle}
            onChange={(decoyStyle) => change({ decoyStyle })}
            choices={[
              { value: 'lock', label: 'Lock screen' },
              { value: 'player', label: 'Blank player' },
            ]}
          />

          <ChoiceGroup
            name="link"
            legend="Open songs in"
            value={linkStrategy}
            onChange={(next) => change({ linkStrategy: next })}
            hint={LINK_HINTS[linkStrategy]}
            choices={[
              { value: 'native', label: 'YouTube app' },
              { value: 'web', label: 'Web link' },
              { value: 'embed', label: 'This page' },
            ]}
          />

          <ChoiceGroup
            name="delay"
            legend="Pause before opening"
            value={settings.delaySeconds}
            onChange={(delaySeconds) => change({ delaySeconds })}
            hint={
              settings.delaySeconds > 0
                ? 'Some browsers block an app that opens after a pause. If nothing happens, tap again and it opens at once.'
                : undefined
            }
            choices={[
              { value: 0, label: 'None' },
              { value: 2, label: '2 seconds' },
              { value: 4, label: '4 seconds' },
            ]}
          />

          {linkStrategy !== 'embed' && (
            <button
              type="button"
              onClick={() =>
                launch(
                  { kind: 'video', videoId: TEST_VIDEO_ID, startSeconds: settings.startSeconds },
                  linkStrategy,
                  () => undefined,
                )
              }
              className="h-12 w-full rounded-xl bg-raised text-moon active:bg-line"
            >
              Open a test song
            </button>
          )}

          <ChoiceGroup
            name="heard"
            legend="When it hears the song"
            value={settings.heardAction}
            onChange={(heardAction) => change({ heardAction })}
            hint={HEARD_HINTS[settings.heardAction]}
            choices={[
              { value: 'turn', label: 'Play when turned over' },
              { value: 'now', label: 'Play right away' },
              { value: 'touch', label: 'Wait for a touch' },
            ]}
          />

          <div>
            <label htmlFor="question">Your own question (optional)</label>
            <input
              id="question"
              value={settings.question}
              onChange={(event) => change({ question: event.target.value })}
              autoComplete="off"
              className="mt-2 h-12 w-full rounded-xl bg-raised px-4 text-base outline-none"
            />
            <p className="mt-2 text-sm text-dim">
              The answer to this question is taken as the song. “What's the song?”, “What did you write down?” and “What
              is it?” already work.
            </p>
          </div>

          <div>
            <label htmlFor="api-key">YouTube API key (optional)</label>
            <div className="mt-2 flex items-center rounded-xl bg-raised pr-0.5 pl-4">
              <input
                id="api-key"
                type={showKey ? 'text' : 'password'}
                value={settings.apiKey}
                onChange={(event) => change({ apiKey: event.target.value.trim() })}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none"
              />
              <IconButton
                icon={showKey ? EyeOff : Eye}
                label={showKey ? 'Hide key' : 'Show key'}
                onClick={() => setShowKey(!showKey)}
              />
            </div>
            <p className="mt-2 text-sm text-dim">
              Makes search steadier. The key is saved on this phone and sent only to YouTube. With a key, press Enter to
              search.
            </p>
          </div>

          <div className="pb-2 text-sm text-dim">
            <h3 className="mb-1 text-base text-ink">Gestures</h3>
            <p>Triple-tap the top left corner, or hold the clock or bottom bar, to choose a song.</p>
            <p className="mt-1">Double-tap the middle, swipe up, or tap Play to reveal it.</p>
            <p className="mt-1">The bottom bar is short while it listens and bright when a song is ready.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
