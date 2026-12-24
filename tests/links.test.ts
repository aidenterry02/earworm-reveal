import { describe, expect, it } from 'vitest';
import { readPresets, readSettings } from '../src/services/defaults';
import {
  fitStart,
  looksLikeVideoId,
  nativeUrl,
  parseTimestamp,
  parseYouTubeLink,
  webUrl,
} from '../src/services/youtubeLinks';

const video = { kind: 'video', videoId: 'Zi_XLOBDo_Y', startSeconds: 60 } as const;

describe('links', () => {
  it('builds the web link with the start time', () => {
    expect(webUrl(video)).toBe('https://www.youtube.com/watch?v=Zi_XLOBDo_Y&t=60s');
  });
  it('builds an iPhone app link', () => {
    expect(nativeUrl(video, 'ios')).toBe('youtube://watch?v=Zi_XLOBDo_Y&t=60s');
  });
  it('builds an Android app link with a web fallback', () => {
    const url = nativeUrl(video, 'android');
    expect(url).toMatch(/^intent:\/\/www\.youtube\.com\/watch\?v=Zi_XLOBDo_Y&t=60s#Intent;scheme=https;/);
    expect(url).toContain('package=com.google.android.youtube;');
    expect(url).toContain(`S.browser_fallback_url=${encodeURIComponent(webUrl(video))};end`);
  });
  it('encodes a results page query', () => {
    expect(webUrl({ kind: 'results', query: 'rock & roll' })).toBe(
      'https://www.youtube.com/results?search_query=rock%20%26%20roll',
    );
  });
});

describe('parsing', () => {
  it.each([
    ['https://www.youtube.com/watch?v=Zi_XLOBDo_Y&t=1m4s', 64],
    ['https://youtu.be/Zi_XLOBDo_Y?si=abc&t=58', 58],
    ['youtube.com/shorts/Zi_XLOBDo_Y', null],
    ['https://m.youtube.com/watch?list=x&v=Zi_XLOBDo_Y', null],
    ['https://music.youtube.com/watch?v=Zi_XLOBDo_Y', null],
  ])('reads %s', (link, startSeconds) => {
    expect(parseYouTubeLink(link)).toEqual({ videoId: 'Zi_XLOBDo_Y', startSeconds });
  });
  it.each(['Billie Jean', 'https://example.com/watch?v=Zi_XLOBDo_Y', 'https://youtube.com/watch?v=bad'])(
    'ignores %s',
    (text) => expect(parseYouTubeLink(text)).toBeNull(),
  );
  it('tells IDs from song names', () => {
    expect(looksLikeVideoId('Zi_XLOBDo_Y')).toBe(true);
    expect(looksLikeVideoId('fJ9rUzIMcZQ')).toBe(true);
    for (const name of ['Thunderbird', 'hello-world', 'wonderwalls', 'WONDERWALLS']) {
      expect(looksLikeVideoId(name)).toBe(false);
    }
  });
  it('reads timestamps', () => {
    expect(parseTimestamp('1h2m3s')).toBe(3723);
    expect(parseTimestamp('soon')).toBeNull();
  });
  it('keeps the start inside a short song', () => {
    expect(fitStart(60, 200)).toBe(60);
    expect(fitStart(180, 150)).toBe(75);
    expect(fitStart(180, null)).toBe(180);
  });
});

describe('saved data', () => {
  it('repairs settings', () => {
    expect(readSettings({ startSeconds: 999, linkStrategy: 'x', delaySeconds: 4 })).toMatchObject({
      startSeconds: 180,
      linkStrategy: 'native',
      delaySeconds: 4,
    });
    expect(readSettings(null).startSeconds).toBe(60);
  });
  it('keeps an emptied preset list empty', () => {
    expect(readPresets([])).toEqual([]);
    expect(readPresets(null).length).toBeGreaterThanOrEqual(5);
  });
});
