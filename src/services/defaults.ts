import type { Preset, Settings } from '../types';

export const MAX_START_SECONDS = 180;
export const MAX_PRESETS = 10;

export const DEFAULT_SETTINGS: Settings = {
  startSeconds: 60,
  linkStrategy: 'native',
  decoyStyle: 'lock',
  delaySeconds: 0,
  apiKey: '',
  heardAction: 'turn',
  question: '',
};

const starter = (videoId: string, label: string): Preset => ({ id: videoId, videoId, label, startSeconds: 60 });

export const DEFAULT_PRESETS: Preset[] = [
  starter('BSTsnWoslP4', 'Bohemian Rhapsody, Queen'),
  starter('Zi_XLOBDo_Y', 'Billie Jean, Michael Jackson'),
  starter('1k8craCGpgs', "Don't Stop Believin', Journey"),
  starter('YkgkThdzX-8', 'Imagine, John Lennon'),
  starter('FTQbiNvZqaY', 'Africa, Toto'),
  starter('bx1Bh8ZvH84', 'Wonderwall, Oasis'),
];

export function clampStart(value: number): number {
  return Math.min(MAX_START_SECONDS, Math.max(0, Math.round(value) || 0));
}

/** Fills gaps and drops bad values, so an old or damaged save can't break a performance. */
export function readSettings(saved: unknown): Settings {
  const value = (saved && typeof saved === 'object' ? saved : {}) as Partial<Settings>;
  const pick = <T,>(options: readonly T[], candidate: T | undefined, fallback: T) =>
    candidate !== undefined && options.includes(candidate) ? candidate : fallback;
  return {
    startSeconds:
      typeof value.startSeconds === 'number' ? clampStart(value.startSeconds) : DEFAULT_SETTINGS.startSeconds,
    linkStrategy: pick(['native', 'web', 'embed'] as const, value.linkStrategy, DEFAULT_SETTINGS.linkStrategy),
    decoyStyle: pick(['lock', 'player'] as const, value.decoyStyle, DEFAULT_SETTINGS.decoyStyle),
    delaySeconds: pick([0, 2, 4] as const, value.delaySeconds, DEFAULT_SETTINGS.delaySeconds),
    apiKey: typeof value.apiKey === 'string' ? value.apiKey : '',
    heardAction: pick(['turn', 'now', 'touch'] as const, value.heardAction, DEFAULT_SETTINGS.heardAction),
    question: typeof value.question === 'string' ? value.question : '',
  };
}

export function readPresets(saved: unknown): Preset[] {
  if (!Array.isArray(saved)) return DEFAULT_PRESETS;
  return saved.filter(
    (item: Partial<Preset> | null): item is Preset =>
      typeof item?.id === 'string' &&
      typeof item.videoId === 'string' &&
      typeof item.label === 'string' &&
      typeof item.startSeconds === 'number',
  );
}
