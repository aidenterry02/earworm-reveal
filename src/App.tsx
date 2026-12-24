import { useCallback, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { DecoyStage } from './components/DecoyStage';
import { EmbedPlayer } from './components/EmbedPlayer';
import { PracticeScreen } from './components/PracticeScreen';
import { SettingsDrawer } from './components/SettingsDrawer';
import { StealthPanel } from './components/StealthPanel';
import { useFacing } from './hooks/useFacing';
import { useHandsFree } from './hooks/useHandsFree';
import { goBack, openRoute, returnToDecoy, useHashRoute } from './hooks/useHashRoute';
import { useReveal } from './hooks/useReveal';
import { useStoredState } from './hooks/useStoredState';
import { useWakeLock } from './hooks/useWakeLock';
import { readPresets, readSettings } from './services/defaults';
import { launch } from './services/youtubeLinks';
import { loadPlayerApi } from './services/youtubePlayer';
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

  const closeEmbedAndOpen = () => {
    if (queued) launch(queued.target, 'web', onRevealed);
    closeEmbed();
  };

  const onDecoy = route === 'decoy';

  const handsFree = useHandsFree({
    settings,
    onReady: returnToDecoy,
    onSong: (song) => {
      setQueued(song);
      setLastSong({ label: song.label, target: song.target });
    },
  });
  const listening = handsFree.state.status !== 'off';
  const [showPractice, setShowPractice] = useState(false);
  const { stop: stopListening } = handsFree;
  const closePractice = useCallback(() => {
    setShowPractice(false);
    stopListening();
  }, [stopListening]);
  // The phone's Back button leaves the panel, and practice with it.
  useEffect(() => {
    if (onDecoy && showPractice) closePractice();
  }, [onDecoy, showPractice, closePractice]);
  const lastText = handsFree.trace.find((event) => 'text' in event);
  const heardSong = queued?.handsFree ? queued : null;
  const facing = useFacing(listening || heardSong !== null);

  // With no touch allowed, the song has to play inside this page.
  const playsItself = heardSong !== null && settings.heardAction !== 'touch';
  const [turned, setTurned] = useState(false);
  const [embedFailed, setEmbedFailed] = useState(false);
  useEffect(() => {
    setTurned(false);
    setEmbedFailed(false);
  }, [queued]);
  useEffect(() => {
    if (playsItself && onDecoy && (facing === 'up' || settings.heardAction === 'now')) setTurned(true);
  }, [playsItself, onDecoy, facing, settings.heardAction]);

  const embedsHeard = playsItself && heardSong.target.kind === 'video' && !embedFailed;
  // Some songs refuse to play outside YouTube. Moving to YouTube's own page needs no touch either.
  useEffect(() => {
    if (playsItself && !embedsHeard && turned && facing !== 'down') launch(heardSong.target, 'web', onRevealed);
  }, [playsItself, embedsHeard, turned, facing, heardSong, onRevealed]);

  useWakeLock(listening || queued !== null);

  return (
    <>
      <DecoyStage
        style={settings.decoyStyle}
        signal={queued ? 'ready' : listening ? 'listening' : 'idle'}
        waiting={waiting}
        covered={!onDecoy || embed !== null || (embedsHeard && turned)}
        anyTap={heardSong !== null}
        onReveal={playsItself ? () => setTurned(true) : reveal}
        // Rendering inside the tap lets the search field take focus and raise the keyboard.
        onSecret={() => {
          handsFree.stop();
          flushSync(() => openRoute('control'));
        }}
      />
      {!onDecoy && (
        <StealthPanel
          settings={settings}
          queued={queued}
          lastSong={lastSong}
          presets={presets}
          covered={route === 'settings' || showPractice}
          onPresetsChange={setPresets}
          onQueue={(song) => {
            setQueued(song);
            setLastSong(song);
            returnToDecoy();
          }}
          onClearQueue={() => setQueued(null)}
          onOpenSettings={() => openRoute('settings')}
          onClose={returnToDecoy}
          handsFree={handsFree.state}
          lastHeard={lastText && 'text' in lastText ? lastText.text : null}
          onListen={() => {
            setQueued(null);
            void loadPlayerApi().catch(() => undefined);
            void handsFree.start(false);
          }}
          onPractice={() => {
            setQueued(null);
            setShowPractice(true);
            void handsFree.start(true);
          }}
        />
      )}
      {route === 'settings' && <SettingsDrawer settings={settings} onChange={setSettings} onClose={goBack} />}
      {showPractice && (
        <PracticeScreen
          state={handsFree.state}
          trace={handsFree.trace}
          getLevel={handsFree.getLevel}
          facing={facing}
          onOpen={(song) =>
            launch(song.target, settings.linkStrategy === 'embed' ? 'web' : settings.linkStrategy, () => undefined)
          }
          onRetry={() => void handsFree.start(true)}
          onClose={closePractice}
        />
      )}
      {embed && <EmbedPlayer {...embed} playing onClose={closeEmbed} onFail={closeEmbedAndOpen} />}
      {embedsHeard && heardSong.target.kind === 'video' && (
        <EmbedPlayer
          key={heardSong.target.videoId}
          videoId={heardSong.target.videoId}
          startSeconds={heardSong.target.startSeconds}
          alternates={heardSong.alternates}
          playing={turned}
          onClose={onRevealed}
          onFail={() => setEmbedFailed(true)}
        />
      )}
      {/* Dark while face down, so no light shows at the edges. It also ignores touches from the table. */}
      {facing === 'down' && <div className="fixed inset-0 z-40 touch-none bg-black" />}
    </>
  );
}
