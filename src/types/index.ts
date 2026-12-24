export type LinkStrategy = 'native' | 'web' | 'embed';
export type DecoyStyle = 'lock' | 'player';
export type RevealDelay = 0 | 2 | 4;

/** What happens once the app has heard the song. */
export type HeardAction = 'turn' | 'now' | 'touch';

export interface Settings {
  startSeconds: number;
  linkStrategy: LinkStrategy;
  decoyStyle: DecoyStyle;
  delaySeconds: RevealDelay;
  apiKey: string;
  heardAction: HeardAction;
  /** An extra question to listen for, on top of the built-in ones. */
  question: string;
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
  /** Heard aloud, so the hands-free reveal applies. */
  handsFree?: boolean;
  /** Other versions to try if this one refuses to play inside the app. */
  alternates?: string[];
}

export interface Preset {
  id: string;
  videoId: string;
  label: string;
  startSeconds: number;
}
