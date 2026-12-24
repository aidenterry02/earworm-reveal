import { fitStart } from '../services/youtubeLinks';
import { searchSongs } from '../services/youtubeSearch';
import type { QueuedSong, Settings, SongResult } from '../types';
import { isChatter, overlap, trustedSong } from './interpret';
import type { Heard } from './recognizer';

/** A result that shares this much with what was said is taken as the song. */
const GOOD_OVERLAP = 0.6;

export interface Choice {
  song: QueuedSong;
  sure: boolean;
}

function toQueued(results: SongResult[], startSeconds: number): QueuedSong | null {
  const [best, ...others] = results;
  if (!best) return null;
  return {
    label: best.channel ? `${best.title}, ${best.channel}` : best.title,
    target: { kind: 'video', videoId: best.videoId, startSeconds: fitStart(startSeconds, best.durationSeconds) },
    handsFree: true,
    alternates: others.slice(0, 3).map((result) => result.videoId),
  };
}

const searchPage = (query: string): QueuedSong => ({
  label: query,
  target: { kind: 'results', query },
  handsFree: true,
});

/** Turns something said aloud into a song, or null when it wasn't one. */
export async function chooseSong(
  heard: Heard,
  answer: string,
  settings: Settings,
  signal: AbortSignal,
): Promise<Choice | null> {
  const known = trustedSong(heard);
  const query = known ? `${known.title} ${known.artist}` : answer;
  if (!known && isChatter(answer)) return null;

  let results: SongResult[];
  try {
    results = (await searchSongs(query, settings.apiKey, signal)).results;
  } catch {
    if (signal.aborted) return null;
    return { song: searchPage(query), sure: known !== null };
  }

  if (known) {
    const titled = results.filter((result) => overlap(known.title, result) >= GOOD_OVERLAP);
    const song = toQueued(titled.length > 0 ? titled : results, settings.startSeconds) ?? searchPage(query);
    return { song, sure: true };
  }
  const ranked = results
    .map((result, order) => ({ result, order, score: overlap(answer, result) }))
    .sort((a, b) => b.score - a.score || a.order - b.order);
  const song = toQueued(ranked.map(({ result }) => result), settings.startSeconds);
  return song && { song, sure: (ranked[0]?.score ?? 0) >= GOOD_OVERLAP };
}

