const SPACE = '▁';

/** The speech model's vocabulary: turns text into its word pieces and back. */
export class Tokenizer {
  private readonly ids = new Map<string, number>();

  constructor(private readonly pieces: string[]) {
    pieces.forEach((piece, id) => this.ids.set(piece, id));
  }

  id(piece: string): number {
    return this.ids.get(piece) ?? 0;
  }

  startsWord(id: number): boolean {
    return this.pieces[id]?.startsWith(SPACE) ?? false;
  }

  decode(ids: number[]): string {
    return ids
      .map((id) => this.pieces[id] ?? '')
      .filter((piece) => !/^<.*>$/.test(piece))
      .join('')
      .replaceAll(SPACE, ' ')
      .trim();
  }

  /** Joins the pair with the lowest ID until none is left, which is how the model's own text was split. */
  encode(text: string): number[] {
    const parts = [...(SPACE + text.replaceAll(' ', SPACE))];
    for (;;) {
      let best = Infinity;
      let at = -1;
      for (let i = 0; i < parts.length - 1; i += 1) {
        const id = this.ids.get(parts[i]! + parts[i + 1]!);
        if (id !== undefined && id < best) {
          best = id;
          at = i;
        }
      }
      if (at < 0) break;
      parts.splice(at, 2, parts[at]! + parts[at + 1]!);
    }
    return parts.flatMap((part) => this.ids.get(part) ?? []);
  }
}
