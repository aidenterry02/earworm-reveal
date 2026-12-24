import { useCallback } from 'react';
import { flushSync } from 'react-dom';
import { DecoyStage } from './components/DecoyStage';
import { EmbedPlayer } from './components/EmbedPlayer';
import { SettingsDrawer } from './components/SettingsDrawer';
import { StealthPanel } from './components/StealthPanel';
import { goBack, openRoute, returnToDecoy, useHashRoute } from './hooks/useHashRoute';
import { useReveal } from './hooks/useReveal';
import { useStoredState } from './hooks/useStoredState';
import { useWakeLock } from './hooks/useWakeLock';
import { readPresets, readSettings } from './services/defaults';
import type { QueuedSong } from './types';

function readSong(saved: unknown): QueuedSong | null {
  const song = saved as Partial<QueuedSong> | null;
  const kind = song?.target?.kind;
  return typeof song?.label === 'string' && (kind === 'video' || kind === 'results') ? (song as QueuedSong) : null;
}

export function App() {
  const route = useHashRoute();
  const [settings, setSettings] = useStoredState('settings', readSettings);
  const [presets, setPresets] = useStoredState('presets', readPresets);
  // Saved, so a queued song survives the browser reloading the page in someone's pocket.
  const [queued, setQueued] = useStoredState('queued', readSong);
  const [lastSong, setLastSong] = useStoredState('lastSong', readSong);

  // An empty queue makes a stray tap harmless once the spectator has their phone back.
  const onRevealed = useCallback(() => setQueued(null), [setQueued]);
  const { reveal, waiting, embed, closeEmbed } = useReveal({
    song: queued,
    strategy: settings.linkStrategy,
    delaySeconds: settings.delaySeconds,
    onRevealed,
  });

  const onDecoy = route === 'decoy';
  useWakeLock(onDecoy && queued !== null);

  return (
    <>
      <DecoyStage
        style={settings.decoyStyle}
        armed={queued !== null}
        waiting={waiting}
        covered={!onDecoy || embed !== null}
        onReveal={reveal}
        // Rendering inside the tap lets the search field take focus and raise the keyboard.
        onSecret={() => flushSync(() => openRoute('control'))}
      />
      {!onDecoy && (
        <StealthPanel
          settings={settings}
          queued={queued}
          lastSong={lastSong}
          presets={presets}
          covered={route === 'settings'}
          onPresetsChange={setPresets}
          onQueue={(song) => {
            setQueued(song);
            setLastSong(song);
            returnToDecoy();
          }}
          onClearQueue={() => setQueued(null)}
          onOpenSettings={() => openRoute('settings')}
          onClose={returnToDecoy}
        />
      )}
      {route === 'settings' && <SettingsDrawer settings={settings} onChange={setSettings} onClose={goBack} />}
      {embed && <EmbedPlayer {...embed} onClose={closeEmbed} />}
    </>
  );
}
