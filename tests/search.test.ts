import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Instance } from '../src/services/instances';
import { SearchUnavailableError, searchSongs } from '../src/services/youtubeSearch';

const instances: Instance[] = [
  { kind: 'piped', url: 'https://one.test' },
  { kind: 'invidious', url: 'https://two.test' },
];
const pipedBody = { items: [{ url: '/watch?v=BSTsnWoslP4', title: 'Bohemian Rhapsody', uploaderName: 'Queen', duration: 355 }] };
const invidiousBody = [
  { type: 'channel', author: 'Queen' },
  { type: 'video', videoId: 'fJ9rUzIMcZQ', title: 'Bohemian Rhapsody', author: 'Queen Official', lengthSeconds: 360 },
];

function stubFetch(routes: Record<string, () => Response | Promise<Response>>) {
  const mock = vi.fn(async (url: string) => {
    const route = Object.keys(routes).find((prefix) => url.startsWith(prefix));
    if (!route) throw new TypeError('Failed to fetch');
    return routes[route]!();
  });
  vi.stubGlobal('fetch', mock);
  return mock;
}
const run = (key = '') => searchSongs('bohemian rhapsody', key, new AbortController().signal, instances);

beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('searchSongs', () => {
  it('uses the first public server', async () => {
    const mock = stubFetch({ 'https://one.test': () => Response.json(pipedBody) });
    const { results } = await run();
    expect(results[0]).toMatchObject({ videoId: 'BSTsnWoslP4', channel: 'Queen', durationSeconds: 355 });
    expect(mock).toHaveBeenCalledTimes(1);
  });
  it('moves on when a server fails', async () => {
    stubFetch({
      'https://one.test': () => new Response('down', { status: 502 }),
      'https://two.test': () => Response.json(invidiousBody),
    });
    expect((await run()).results.map((item) => item.videoId)).toEqual(['fJ9rUzIMcZQ']);
  });
  it('does not wait for a server that hangs', async () => {
    vi.useFakeTimers();
    stubFetch({
      'https://one.test': () => new Promise<Response>(() => undefined),
      'https://two.test': () => Response.json(invidiousBody),
    });
    const pending = run();
    await vi.advanceTimersByTimeAsync(1300);
    expect((await pending).results).toHaveLength(1);
  });
  it('reports when nothing answers', async () => {
    stubFetch({});
    await expect(run()).rejects.toBeInstanceOf(SearchUnavailableError);
  });
  it('returns an empty list when servers answer with nothing', async () => {
    stubFetch({ 'https://one.test': () => Response.json({ items: [] }) });
    expect((await run()).results).toEqual([]);
  });
  it('prefers the API key and decodes titles', async () => {
    const mock = stubFetch({
      'https://www.googleapis.com': () =>
        Response.json({ items: [{ id: { videoId: '1k8craCGpgs' }, snippet: { title: 'Don&#39;t Stop &amp; Go', channelTitle: 'journeyVEVO' } }] }),
    });
    expect((await run('key')).results[0]?.title).toBe("Don't Stop & Go");
    expect(mock).toHaveBeenCalledTimes(1);
  });
  it('falls back to public servers when the quota is gone', async () => {
    stubFetch({
      'https://www.googleapis.com': () => Response.json({ error: { errors: [{ reason: 'quotaExceeded' }] } }, { status: 403 }),
      'https://one.test': () => Response.json(pipedBody),
    });
    const outcome = await run('key');
    expect(outcome.results).toHaveLength(1);
    expect(outcome.keyProblem).toContain('used up');
  });
  it('stops when cancelled', async () => {
    stubFetch({ 'https://one.test': () => new Promise<Response>(() => undefined) });
    const controller = new AbortController();
    const pending = searchSongs('x', '', controller.signal, instances);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });
});
