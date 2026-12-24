export type LinkStrategy = 'native' | 'web' | 'embed';
export type DecoyStyle = 'lock' | 'player';
export type RevealDelay = 0 | 2 | 4;

export interface Settings {
  startSeconds: number;
  linkStrategy: LinkStrategy;
  decoyStyle: DecoyStyle;
  delaySeconds: RevealDelay;
  apiKey: string;
}

export interface SongResult {
  videoId: string;
  title: string;
  channel: string;
  thumbnail: string;
  durationSeconds: number | null;
}

/** What the reveal opens: one video, or YouTube's own results page when no search service answered. */
export type RevealTarget =
  | { kind: 'video'; videoId: string; startSeconds: number }
  | { kind: 'results'; query: string };

export interface QueuedSong {
  target: RevealTarget;
  label: string;
}

export interface Preset {
  id: string;
  videoId: string;
  label: string;
  startSeconds: number;
}
