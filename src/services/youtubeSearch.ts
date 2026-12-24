import type { SongResult } from '../types';
import { getInstances, rememberInstance, type Instance } from './instances';
import { thumbnailUrl } from './youtubeLinks';

const MAX_RESULTS = 8;
const REQUEST_TIMEOUT_MS = 6000;
/** How long one public server gets before the next is asked as well. */
const STAGGER_MS = 1200;

export interface SearchOutcome {
  results: SongResult[];
  /** Set when the API key failed and public servers were used instead. */
  keyProblem: string | null;
}

export class SearchUnavailableError extends Error {
  constructor(readonly keyProblem: string | null) {
    super('No search service answered.');
  }
}

class ApiKeyError extends Error {}
class NoResultsError extends Error {}

function decodeEntities(text: string): string {
  const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  return text.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (whole, dec?: string, hex?: string, name?: string) => {
    if (dec) return String.fromCodePoint(Number(dec));
    if (hex) return String.fromCodePoint(parseInt(hex, 16));
    return named[name ?? ''] ?? whole;
  });
}

function toResult(
  videoId: string | undefined,
  title: string | undefined,
  channel: string | undefined,
  duration?: number,
): SongResult[] {
  if (!videoId || !/^[\w-]{11}$/.test(videoId) || !title) return [];
  return [
    {
      videoId,
      title,
      channel: (channel ?? '').replace(/ - Topic$/, ''),
      thumbnail: thumbnailUrl(videoId),
      durationSeconds: duration && duration > 0 ? duration : null,
    },
  ];
}

/**
 * Fetches and reads JSON with a time limit that covers the whole reply.
 * Avoids AbortSignal.any, which iPhones only have from iOS 17.4.
 */
async function getJson(url: string, signal: AbortSignal): Promise<{ response: Response; body: unknown }> {
  const request = new AbortController();
  const cancel = () => request.abort(signal.reason);
  if (signal.aborted) cancel();
  signal.addEventListener('abort', cancel);
  const timer = setTimeout(() => request.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: request.signal });
    const body: unknown = await response.json().catch(() => null);
    return { response, body };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}

interface ApiResponse {
  items?: { id?: { videoId?: string }; snippet?: { title?: string; channelTitle?: string } }[];
  error?: { message?: string; errors?: { reason?: string }[] };
}

async function searchWithKey(query: string, apiKey: string, signal: AbortSignal): Promise<SongResult[]> {
  const params = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    videoCategoryId: '10',
    maxResults: String(MAX_RESULTS),
    fields: 'items(id/videoId,snippet(title,channelTitle))',
    q: query,
    key: apiKey,
  });
  const reply = await getJson(`https://www.googleapis.com/youtube/v3/search?${params}`, signal);
  const response = reply.response;
  const body = (reply.body ?? {}) as ApiResponse;
  if (!response.ok) {
    const reason = body.error?.errors?.[0]?.reason ?? '';
    throw new ApiKeyError(
      /quota|rateLimit/i.test(reason)
        ? 'Your API key has used up its searches for today.'
        : 'YouTube refused your API key. Check it in Settings.',
    );
  }
  return (body.items ?? []).flatMap((item) =>
    toResult(
      item.id?.videoId,
      item.snippet?.title && decodeEntities(item.snippet.title),
      item.snippet?.channelTitle && decodeEntities(item.snippet.channelTitle),
    ),
  );
}

interface PipedResponse {
  items?: { url?: string; title?: string; uploaderName?: string; duration?: number }[];
}
interface InvidiousItem {
  type?: string;
  videoId?: string;
  title?: string;
  author?: string;
  lengthSeconds?: number;
}

async function searchInstance(instance: Instance, query: string, signal: AbortSignal): Promise<SongResult[]> {
  const q = encodeURIComponent(query);
  const { response, body } = await getJson(
    instance.kind === 'piped'
      ? `${instance.url}/search?q=${q}&filter=music_songs`
      : `${instance.url}/api/v1/search?q=${q}&type=video`,
    signal,
  );
  if (!response.ok || !body) throw new Error(`${instance.url} returned ${response.status}`);

  const results =
    instance.kind === 'piped'
      ? ((body as PipedResponse).items ?? []).flatMap((item) =>
          toResult(/[?&]v=([\w-]{11})/.exec(item.url ?? '')?.[1], item.title, item.uploaderName, item.duration),
        )
      : (body as InvidiousItem[])
          .filter((item) => item.type === 'video')
          .flatMap((item) => toResult(item.videoId, item.title, item.author, item.lengthSeconds));
  if (results.length === 0) throw new NoResultsError();
  return results.slice(0, MAX_RESULTS);
}

/**
 * Asks servers one at a time, but starts the next as soon as one fails or takes too
 * long. The first good answer wins and the rest are cancelled.
 */
function searchPublic(query: string, instances: Instance[], signal: AbortSignal): Promise<SongResult[]> {
  return new Promise((resolve, reject) => {
    const race = new AbortController();
    let next = 0;
    let running = 0;
    let settled = false;
    let sawEmpty = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const settle = (finish: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      finish();
      race.abort();
    };
    const onAbort = () => settle(() => reject(signal.reason));

    const startNext = () => {
      clearTimeout(timer);
      const instance = instances[next];
      if (settled) return;
      if (!instance) {
        if (running === 0) settle(() => (sawEmpty ? resolve([]) : reject(new SearchUnavailableError(null))));
        return;
      }
      next += 1;
      running += 1;
      timer = setTimeout(startNext, STAGGER_MS);
      searchInstance(instance, query, race.signal).then(
        (results) =>
          settle(() => {
            rememberInstance(instance);
            resolve(results);
          }),
        (error: unknown) => {
          running -= 1;
          if (error instanceof NoResultsError) sawEmpty = true;
          startNext();
        },
      );
    };

    if (signal.aborted) return onAbort();
    signal.addEventListener('abort', onAbort);
    startNext();
  });
}

/** Uses the API key when there is one, and public Piped and Invidious servers otherwise. */
export async function searchSongs(
  query: string,
  apiKey: string,
  signal: AbortSignal,
  instances: Instance[] = getInstances(),
): Promise<SearchOutcome> {
  let keyProblem: string | null = null;
  if (apiKey) {
    try {
      const results = await searchWithKey(query, apiKey, signal);
      if (results.length > 0) return { results, keyProblem: null };
    } catch (error) {
      if (signal.aborted) throw error;
      keyProblem = error instanceof ApiKeyError ? error.message : null;
    }
  }
  try {
    return { results: await searchPublic(query, instances, signal), keyProblem };
  } catch (error) {
    throw error instanceof SearchUnavailableError ? new SearchUnavailableError(keyProblem) : error;
  }
}
