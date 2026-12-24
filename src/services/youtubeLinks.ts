import type { LinkStrategy, RevealTarget } from '../types';

export type Platform = 'ios' | 'android' | 'other';

const VIDEO_ID = /^[\w-]{11}$/;
const YOUTUBE_HOST = /(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be)$/;
/** Only trust "still on screen" as a failed launch once the app has had time to open. */
const IOS_FALLBACK_MS = 2500;
/** After this long, leaving the page no longer means the launch worked. */
const LAUNCH_WINDOW_MS = 15_000;

export interface ParsedLink {
  videoId: string;
  startSeconds: number | null;
}

/** Reads `90`, `90s` and `1m30s`. */
export function parseTimestamp(value: string | null): number | null {
  if (!value) return null;
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(value);
  if (!match) return null;
  const [, hours = '0', minutes = '0', seconds = '0'] = match;
  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
}

/** Finds the video in any common YouTube link, or returns null for ordinary text. */
export function parseYouTubeLink(input: string): ParsedLink | null {
  const text = input.trim();
  if (!/^(https?:\/\/)?([\w-]+\.)*(youtube|youtu|youtube-nocookie)\.(com|be)\//i.test(text)) return null;

  let url: URL;
  try {
    url = new URL(/^https?:/i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  if (!YOUTUBE_HOST.test(url.hostname)) return null;

  const segments = url.pathname.split('/').filter(Boolean);
  const candidate = url.hostname.endsWith('youtu.be')
    ? segments[0]
    : (url.searchParams.get('v') ??
      (/^(shorts|embed|live|v)$/.test(segments[0] ?? '') ? segments[1] : undefined));
  if (!candidate || !VIDEO_ID.test(candidate)) return null;

  return {
    videoId: candidate,
    startSeconds: parseTimestamp(url.searchParams.get('t') ?? url.searchParams.get('start')),
  };
}

/**
 * A bare 11-character ID can also be a word, such as "Thunderbird", so this only
 * accepts mixed text that nobody would type as a song name.
 */
export function looksLikeVideoId(input: string): boolean {
  const text = input.trim();
  return VIDEO_ID.test(text) && /[a-z]/.test(text) && /[A-Z\d_-]/.test(text.slice(1)) && /[A-Z\d_]/.test(text);
}

/** Keeps the start inside the song when the song is shorter than the configured time. */
export function fitStart(startSeconds: number, durationSeconds: number | null): number {
  if (durationSeconds === null || startSeconds < durationSeconds - 10) return startSeconds;
  return Math.floor(durationSeconds / 2);
}

export function thumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;
}

export function webUrl(target: RevealTarget): string {
  return target.kind === 'video'
    ? `https://www.youtube.com/watch?v=${target.videoId}&t=${target.startSeconds}s`
    : `https://www.youtube.com/results?search_query=${encodeURIComponent(target.query)}`;
}

export function embedUrl(videoId: string, startSeconds: number): string {
  return `https://www.youtube.com/embed/${videoId}?start=${startSeconds}&autoplay=1&playsinline=1&rel=0`;
}

export function nativeUrl(target: RevealTarget, platform: Platform): string {
  const web = webUrl(target);
  if (platform === 'android') {
    // Names the YouTube app directly, so there is no app chooser, and Chrome itself
    // opens the fallback if the app is missing. The app gets the same watch link that
    // YouTube shares, which is the form that carries the start time.
    const fallback = encodeURIComponent(web);
    return `${web.replace('https://', 'intent://')}#Intent;scheme=https;package=com.google.android.youtube;S.browser_fallback_url=${fallback};end`;
  }
  if (platform === 'ios') {
    return target.kind === 'video'
      ? `youtube://watch?v=${target.videoId}&t=${target.startSeconds}s`
      : web.replace('https://', 'youtube://');
  }
  return web;
}

export function detectPlatform(): Platform {
  const agent = navigator.userAgent;
  if (/Android/i.test(agent)) return 'android';
  // With "Desktop site" on, an Android phone claims to be a Linux computer.
  if (/X11; Linux/.test(agent) && window.matchMedia('(pointer: coarse)').matches) return 'android';
  // iPadOS reports itself as a Mac, but no Mac has a touch screen.
  if (/iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1)) return 'ios';
  return 'other';
}

/**
 * Opens YouTube. Call it synchronously from a tap handler: phones refuse to leave
 * the browser for an app without a recent tap. `onLeave` runs once this page is hidden.
 */
export function launch(
  target: RevealTarget,
  strategy: Exclude<LinkStrategy, 'embed'>,
  onLeave: () => void,
): void {
  const platform = detectPlatform();
  const url = strategy === 'native' ? nativeUrl(target, platform) : webUrl(target);
  let fallbackTimer: number | undefined;

  const stop = () => {
    window.clearTimeout(fallbackTimer);
    window.clearTimeout(expiry);
    window.removeEventListener('blur', cancelFallback);
    window.removeEventListener('pagehide', left);
    document.removeEventListener('visibilitychange', onVisibility);
  };
  const left = () => {
    stop();
    onLeave();
  };
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') left();
  };
  // Safari's "Open in YouTube?" prompt takes focus. Leave it alone while it is up.
  const cancelFallback = () => window.clearTimeout(fallbackTimer);
  const expiry = window.setTimeout(stop, LAUNCH_WINDOW_MS);

  window.addEventListener('blur', cancelFallback);
  window.addEventListener('pagehide', left);
  document.addEventListener('visibilitychange', onVisibility);

  if (strategy === 'native' && platform === 'ios') {
    fallbackTimer = window.setTimeout(() => {
      if (document.visibilityState === 'visible') window.location.href = webUrl(target);
    }, IOS_FALLBACK_MS);
  }
  window.location.href = url;
}
