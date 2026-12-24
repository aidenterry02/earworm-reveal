export interface Instance {
  kind: 'piped' | 'invidious';
  url: string;
}

/** Public servers, best first. They come and go, so the live lists below add to these. */
const BUILT_IN: Instance[] = [
  { kind: 'piped', url: 'https://api.piped.private.coffee' },
  { kind: 'piped', url: 'https://pipedapi.ducks.party' },
  { kind: 'invidious', url: 'https://invidious.ducks.party' },
  { kind: 'invidious', url: 'https://invidious.darkness.services' },
  { kind: 'invidious', url: 'https://y.com.sb' },
  { kind: 'piped', url: 'https://pipedapi.kavin.rocks' },
];

const PIPED_LIST = 'https://raw.githubusercontent.com/jayxdcode/piped-instances/main/public/minimal.json';
const INVIDIOUS_LIST = 'https://raw.githubusercontent.com/train233kei/invidious-watch/main/instances.json';
const CACHE_KEY = 'earworm-reveal.instances';
const LAST_GOOD_KEY = 'earworm-reveal.lastInstance';
const MAX_AGE_MS = 6 * 60 * 60 * 1000;

interface CachedList {
  savedAt: number;
  instances: Instance[];
}

function readJson(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function save(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private browsing can refuse storage. The built-in list still works.
  }
}

function isInstance(value: unknown): value is Instance {
  const item = value as Partial<Instance> | null;
  return (
    (item?.kind === 'piped' || item?.kind === 'invidious') &&
    typeof item.url === 'string' &&
    item.url.startsWith('https://')
  );
}

function readCache(): CachedList | null {
  const cached = readJson(CACHE_KEY) as Partial<CachedList> | null;
  if (typeof cached?.savedAt !== 'number' || !Array.isArray(cached.instances)) return null;
  return { savedAt: cached.savedAt, instances: cached.instances.filter(isInstance) };
}

/** The server that answered last, then servers known to be up, then the built-in list. */
export function getInstances(): Instance[] {
  const lastGood = readJson(LAST_GOOD_KEY);
  const ordered = [...(isInstance(lastGood) ? [lastGood] : []), ...(readCache()?.instances ?? []), ...BUILT_IN];
  const seen = new Set<string>();
  return ordered.filter(({ url }) => !seen.has(url) && seen.add(url)).slice(0, 8);
}

export function rememberInstance(instance: Instance): void {
  save(LAST_GOOD_KEY, instance);
}

async function fetchList(url: string): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
  if (!response.ok) throw new Error(`List returned ${response.status}`);
  return response.json();
}

/** Refreshes the list of working servers in the background. A failure keeps the old list. */
export async function refreshInstances(): Promise<void> {
  const cached = readCache();
  if (cached && Date.now() - cached.savedAt < MAX_AGE_MS) return;

  const [piped, invidious] = await Promise.allSettled([fetchList(PIPED_LIST), fetchList(INVIDIOUS_LIST)]);
  const found: unknown[] = [];
  if (piped.status === 'fulfilled') {
    const list = (piped.value as { instances?: { api_url?: string }[] } | null)?.instances;
    if (Array.isArray(list)) found.push(...list.map((item) => ({ kind: 'piped', url: item?.api_url })));
  }
  if (invidious.status === 'fulfilled') {
    const list = (invidious.value as { instances?: { url?: string }[] } | null)?.instances;
    if (Array.isArray(list)) found.push(...list.map((item) => ({ kind: 'invidious', url: item?.url })));
  }
  const instances = found.filter(isInstance);
  if (instances.length > 0) save(CACHE_KEY, { savedAt: Date.now(), instances } satisfies CachedList);
}
