import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/services/defaults';
import { chooseSong } from '../src/speech/chooseSong';
import { afterQuestion, cleanAnswer, isChatter, isQuestion, overlap, titleCouldFollow, trustedSong } from '../src/speech/interpret';
import { SONGS } from '../src/speech/phrases';
import { SAMPLE_RATE, type Heard } from '../src/speech/recognizer';
import { Segmenter } from '../src/speech/segmenter';
import { Tokenizer } from '../src/speech/tokenizer';

const heard = (text: string, extra: Partial<Heard> = {}): Heard => ({
  text,
  song: null,
  songScore: -Infinity,
  songLead: 0,
  questionScore: -Infinity,
  ...extra,
});
const queen = SONGS.find((song) => song.title === 'Bohemian Rhapsody')!;

describe('understanding speech', () => {
  it.each(["So what's the song?", 'What did you write down?', 'Which song is it?', 'And what is it?', 'Tell me the song.'])(
    'hears "%s" as the question',
    (text) => expect(isQuestion(heard(text), '')).toBe(true),
  );
  it.each(['Billie Jean', 'I wrote down Hey Jude.', "Write it down and don't show me.", 'What I want you to do is write down a song.', "Tell me when you've written it."])('does not hear "%s" as the question', (text) =>
    expect(isQuestion(heard(text), '')).toBe(false),
  );
  it('accepts a custom question', () => {
    expect(isQuestion(heard('Read it out for everyone.'), 'Read it out for everyone')).toBe(true);
    expect(isQuestion(heard('Read it out for everyone.'), '')).toBe(false);
  });
  it('removes the run-up to a title', () => {
    expect(cleanAnswer('Um, I wrote down Billie Jean.')).toBe('Billie Jean');
    expect(cleanAnswer('The song is called "Mr. Brightside".')).toBe('Mr. Brightside');
    expect(afterQuestion("What's the song? Hey Jude.")).toBe('Hey Jude');
    expect(afterQuestion('What did you write?')).toBe('');
  });
  it('knows where a title can start', () => {
    expect(titleCouldFollow('The song is called')).toBe(true);
    expect(titleCouldFollow('Um,')).toBe(true);
    expect(titleCouldFollow('The song')).toBe(false);
    expect(titleCouldFollow('Dancing')).toBe(false);
  });
  it('ignores small talk', () => {
    expect(isChatter('Okay')).toBe(true);
    expect(isChatter('')).toBe(true);
    expect(isChatter('Halo')).toBe(false);
  });
  it('trusts a known song only when it stands out', () => {
    expect(trustedSong(heard('Walking in rap city', { song: queen, songScore: -1.7, songLead: 1.1 }))).toBe(queen);
    expect(trustedSong(heard('On my rote-gown bohemian rhapsody by Queen.'))).toBe(queen);
    expect(trustedSong(heard('', { song: queen, songScore: -1.7, songLead: 1.1 }))).toBeNull();
    expect(trustedSong(heard('Mumbling', { song: queen, songScore: -2.3, songLead: 0.1 }))).toBeNull();
  });
  it('measures how well a result matches', () => {
    expect(overlap('billie jean', { title: 'Billie Jean', channel: 'Michael Jackson' })).toBe(1);
    expect(overlap('purple monkey', { title: 'Purple Rain', channel: 'Prince' })).toBe(0.5);
  });
});

describe('choosing a song', () => {
  afterEach(() => vi.unstubAllGlobals());
  const stub = (items: { v: string; title: string; by: string }[] | null) => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
    const mock = vi.fn(async (_url: string) => {
      if (!items) throw new TypeError('offline');
      return Response.json({ items: items.map(({ v, title, by }) => ({ url: `/watch?v=${v}`, title, uploaderName: by, duration: 300 })) });
    });
    vi.stubGlobal('fetch', mock);
    return mock;
  };
  const choose = (input: Heard, answer: string) => chooseSong(input, answer, DEFAULT_SETTINGS, new AbortController().signal);

  it('searches for the known title, not the misheard words', async () => {
    const mock = stub([{ v: 'BSTsnWoslP4', title: 'Bohemian Rhapsody', by: 'Queen' }]);
    const choice = await choose(heard('Walking in rap city', { song: queen, songScore: -1.2, songLead: 0.5 }), 'Walking in rap city');
    expect(mock.mock.calls[0]![0]).toContain('Bohemian%20Rhapsody%20Queen');
    expect(choice).toMatchObject({ sure: true, song: { handsFree: true, target: { videoId: 'BSTsnWoslP4', startSeconds: 60 } } });
  });
  it('finds a song that is not on the list', async () => {
    stub([
      { v: 'aaaaaaaaaaa', title: 'Something Else', by: 'X' },
      { v: 'bbbbbbbbbbb', title: 'Obscure Little Tune', by: 'Y' },
    ]);
    const choice = await choose(heard('obscure little tune'), 'obscure little tune');
    expect(choice).toMatchObject({ sure: true, song: { target: { videoId: 'bbbbbbbbbbb' }, alternates: ['aaaaaaaaaaa'] } });
  });
  it('only guesses when nothing matches', async () => {
    stub([{ v: 'aaaaaaaaaaa', title: 'Something Else', by: 'X' }]);
    expect((await choose(heard('mumble grumble'), 'mumble grumble'))?.sure).toBe(false);
  });
  it('queues the search page when offline', async () => {
    stub(null);
    const choice = await choose(heard('', { song: queen, songScore: -0.3, songLead: 2 }), '');
    expect(choice).toMatchObject({ sure: true, song: { target: { kind: 'results', query: 'Bohemian Rhapsody Queen' } } });
  });
  it('skips small talk', async () => {
    const mock = stub([]);
    expect(await choose(heard('Okay.'), 'Okay')).toBeNull();
    expect(mock).not.toHaveBeenCalled();
  });
});

describe('sound', () => {
  const tone = (seconds: number, level: number) =>
    Float32Array.from({ length: seconds * SAMPLE_RATE }, (_, i) => level * Math.sin(i / 5));
  it('cuts out one phrase between silences and brings it up to level', () => {
    const segmenter = new Segmenter();
    const phrases = [tone(1, 0.0005), tone(1.2, 0.05), tone(1.5, 0.0005)].flatMap((part) => segmenter.push(part));
    expect(phrases).toHaveLength(1);
    expect(phrases[0]!.length / SAMPLE_RATE).toBeGreaterThan(1.2);
    expect(Math.max(...phrases[0]!)).toBeCloseTo(0.3, 2);
  });
  it('ignores a click', () => {
    const segmenter = new Segmenter();
    expect([tone(1, 0.0005), tone(0.1, 0.3), tone(2, 0.0005)].flatMap((part) => segmenter.push(part))).toEqual([]);
  });
});

describe('tokenizer', () => {
  it('joins pieces in vocabulary order', () => {
    const tokenizer = new Tokenizer(['▁', 'h', 'e', 'y', 'he', '▁he', '▁hey']);
    expect(tokenizer.encode('hey')).toEqual([6]);
    expect(tokenizer.decode([6])).toBe('hey');
  });
});
