/** The parts of YouTube's player API that this app uses. */
export interface YouTubePlayer {
  playVideo(): void;
  unMute(): void;
  setVolume(volume: number): void;
  cueVideoById(options: { videoId: string; startSeconds: number }): void;
  loadVideoById(options: { videoId: string; startSeconds: number }): void;
  destroy(): void;
}

interface PlayerApi {
  Player: new (
    element: HTMLElement,
    options: {
      videoId: string;
      width: string;
      height: string;
      playerVars: Record<string, string | number>;
      events: {
        onReady: () => void;
        onStateChange: (event: { data: number }) => void;
        onError: (event: { data: number }) => void;
      };
    },
  ) => YouTubePlayer;
}

declare global {
  interface Window {
    YT?: PlayerApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export const PLAYING = 1;

let loading: Promise<PlayerApi> | null = null;

/** Loads YouTube's player script once. A failed load can be tried again. */
export function loadPlayerApi(): Promise<PlayerApi> {
  loading ??= new Promise<PlayerApi>((resolve, reject) => {
    if (window.YT?.Player) {
      resolve(window.YT);
      return;
    }
    window.onYouTubeIframeAPIReady = () => resolve(window.YT!);
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error('The YouTube player could not load.'));
    };
    document.head.append(script);
  });
  return loading;
}
