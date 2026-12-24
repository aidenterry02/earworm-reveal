import type { SongResult } from '../types';
import type { Heard } from './recognizer';
import { SONGS, type Song } from './phrases';

const LEAD_IN_WORDS = new Set(
  (
    "um uh er erm hmm oh ah so well okay ok yeah yes and but like just i i'm i'll i'd i've it it's its that that's this " +
    "is was the a my song songs track called wrote rote rode road row rowed them write written down put picked pick chose choose said say saying went go " +
    'on with thinking think thought of about have has what which did you your are tell me name title'
  ).split(' '),
);

const words = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’`]/g, "'")
    .replace(/[^a-z0-9' ]+/g, ' ')
    .split(/\s+/)
    .map((word) => word.replace(/^'+|'+$/g, ''))
    .filter(Boolean);

/** True when everything so far is only a run-up to the title, such as "um, I wrote down". */
export function isLeadIn(text: string): boolean {
  const list = words(text);
  return list.length > 0 && list.length <= 8 && list.every((word) => LEAD_IN_WORDS.has(word));
}

const BEFORE_TITLE = new Set(
  "um uh er erm hmm oh ah so well okay ok yeah yes i'm i'll it's its that's is was called wrote rote rode road row down them put on picked chose said with of".split(' '),
);

/** Whether a title could start here: "The song is called" yes, "The song" no. */
export function titleCouldFollow(text: string): boolean {
  return isLeadIn(text) && BEFORE_TITLE.has(words(text).at(-1) ?? '');
}

// Strict on purpose: "What I want you to do is write down a song" is patter, not the question.
const QUESTION = new RegExp(
  [
    /\bwhat(?:'?s| is| was) (?:it|your song|the s\w+)\b/,
    /\bwhat (?:\w+ )?(?:did|have|are|were) you (?:\w+ )?(?:writ|wrote|pick|choos|chose|think|put)/,
    /\bwhat did you (?:write|put)\b/,
    /\bwhich (?:song|one) (?:is|was|did)\b/,
    /\btell (?:me|us|everyone|everybody) (?:the song|your song|what you wrote)\b/,
    /\bname (?:the|your) song\b/,
  ]
    .map((pattern) => pattern.source)
    .join('|'),
  'i',
);

function matchesCustom(text: string, custom: string): boolean {
  const wanted = words(custom);
  if (wanted.length === 0) return false;
  const heard = new Set(words(text));
  return wanted.filter((word) => heard.has(word)).length / wanted.length >= 0.7;
}

export function isQuestion(heard: Heard, custom: string): boolean {
  if (QUESTION.test(heard.text) || matchesCustom(heard.text, custom)) return true;
  // The sound fits a question better than it fits any song.
  return heard.questionScore > -1.3 && heard.questionScore > heard.songScore;
}

/** Text after the question, for when the answer comes with no gap: "What's the song? Hey Jude." */
export function afterQuestion(text: string): string {
  const [, tail = ''] = /^[^?]*\?\s*(.+)$/.exec(text) ?? [];
  return QUESTION.test(tail) ? '' : cleanAnswer(tail);
}

/** "Um, I wrote down Billie Jean." becomes "Billie Jean". */
export function cleanAnswer(text: string): string {
  const parts = text.replace(/["“”]/g, '').split(/\s+/).filter(Boolean);
  let start = 0;
  while (start < parts.length && isLeadIn(parts[start]!)) start += 1;
  return parts
    .slice(start)
    .join(' ')
    .replace(/[.,!?;:]+$/, '')
    .trim();
}

const CHATTER = /^(okay|ok|right|great|perfect|good|yes|yeah|no|sure|alright|all right|thank you|thanks|go ahead|out loud|nice|cool|really|bye|you)?$/i;

export function isChatter(answer: string): boolean {
  return CHATTER.test(answer) || answer.replace(/[^a-z0-9]/gi, '').length < 2;
}

/**
 * Finds a known title written out in full inside what was heard, such as
 * "on my rote-gown bohemian rhapsody". The longest one wins. Single short words are too common to count.
 */
export function titleInText(text: string): Song | null {
  const said = ` ${words(text).join(' ')} `;
  let found: Song | null = null;
  let length = 0;
  for (const song of SONGS) {
    const title = words(song.title).join(' ');
    const named = said.includes(` by ${words(song.artist).join(' ')} `);
    const distinctive = title.includes(' ') ? title.length >= 8 : title.length >= 7 && said.trim() === title;
    if ((distinctive || named) && title.length > length && said.includes(` ${title} `)) {
      found = song;
      length = title.length;
    }
  }
  return found;
}

/** A known title is trusted when it is written out, or when it fits the sound well and nothing else comes close. */
export function trustedSong(heard: Heard): Song | null {
  const written = titleInText(heard.text);
  if (written) return written;
  const { song, songScore, songLead } = heard;
  if (!song) return null;
  // With no words made out, common phrases like "Let's Get It On" score well on any noise.
  if (!heard.text && songScore < -1.6) return null;
  const clear = songScore > -1 || (songScore > -1.8 && songLead > 0.35) || (songScore > -2.4 && songLead > 0.55);
  return clear ? song : null;
}

const SMALL_WORDS = new Set(['the', 'a', 'an', 'of', 'to', 'and', 'by', 'in', 'on', 'my', 'me', 'i', 'it']);

/** How much of what was said shows up in a search result, from 0 to 1. */
export function overlap(answer: string, result: Pick<SongResult, 'title' | 'channel'>): number {
  const all = words(answer);
  const important = all.filter((word) => !SMALL_WORDS.has(word));
  const wanted = important.length > 0 ? important : all;
  if (wanted.length === 0) return 0;
  const found = new Set(words(`${result.title} ${result.channel}`));
  return wanted.filter((word) => found.has(word)).length / wanted.length;
}
