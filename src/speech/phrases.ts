import songList from '../data/songs.txt?raw';
import type { Tokenizer } from './tokenizer';

export interface Song {
  title: string;
  artist: string;
}

export const SONGS: Song[] = songList
  .trim()
  .split('\n')
  .map((line) => {
    const [title = '', artist = ''] = line.split('|');
    return { title, artist };
  });

/** Questions that tell the app the next thing it hears is the song. */
export const QUESTIONS = [
  "What's the song?",
  'What is the song?',
  'What song is it?',
  'What song did you write?',
  'What song did you write down?',
  'What did you write?',
  'What did you write down?',
  "What's your song?",
  'What song did you choose?',
  'What song did you pick?',
  'What song are you thinking of?',
  'Which song is it?',
  'Which song did you write down?',
  'What is it?',
  'Tell me the song.',
  'Name the song.',
];

export type Phrase = { kind: 'song'; song: Song } | { kind: 'question' };

/** A tree of word pieces. Shared beginnings are stored once, so hundreds of titles stay quick to check. */
export interface PhraseNode {
  next: Map<number, PhraseNode>;
  phrase?: Phrase;
}

const newNode = (): PhraseNode => ({ next: new Map() });

function add(root: PhraseNode, ids: number[], phrase: Phrase): void {
  let node = root;
  for (const id of ids) {
    let child = node.next.get(id);
    if (!child) {
      child = newNode();
      node.next.set(id, child);
    }
    node = child;
  }
  node.phrase ??= phrase;
}

const withoutEnd = (text: string) => text.replace(/[.?!]+$/, '');

export function buildPhraseTree(tokenizer: Tokenizer, customQuestion: string): PhraseNode {
  const root = newNode();
  for (const question of [...QUESTIONS, customQuestion.trim()]) {
    if (question) add(root, tokenizer.encode(withoutEnd(question)), { kind: 'question' });
  }
  for (const song of SONGS) {
    const title = song.title.replace(/[()!?]/g, '');
    // The model writes some titles as "Dancing Queen" and others as "Dancing queen".
    const spellings = new Set([title, title.charAt(0) + title.slice(1).toLowerCase()]);
    for (const spelling of spellings) {
      for (const text of [spelling, `${spelling} by ${song.artist}`]) {
        add(root, tokenizer.encode(text), { kind: 'song', song });
      }
    }
  }
  return root;
}
