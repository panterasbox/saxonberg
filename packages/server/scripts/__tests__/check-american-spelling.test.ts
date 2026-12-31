import { describe, expect, it } from 'vitest';
import { Spelling } from '../check-american-spelling';

const PAIRS = Spelling.pairsIn('# a note\n[mold]\nmould mold\ngrey gray\ntyre tire\n');
const words = (line: string): string[] => Spelling.britishIn(line, PAIRS).map((f) => f.word);

describe('check-american-spelling', () => {
  it('reads the pairs and skips the headings', () => {
    expect([...PAIRS.keys()]).toEqual(['mould', 'grey', 'tyre']);
  });

  it('catches a word inside an identifier, a path and a sentence, in any case', () => {
    expect(words('const mouldKind = MOULD_KIND;')).toEqual(['mould', 'MOULD']);
    expect(words('thing/mould/tile-mould.yaml')).toEqual(['mould', 'mould']);
    expect(words('A Grey sky.')).toEqual(['Grey']);
  });

  it('leaves a longer word, the American form and a proper noun alone', () => {
    expect(words('the Greywater, gray molds, the king of Tyre')).toEqual([]);
    expect(words('a flat tyre')).toEqual(['tyre']);
  });

  it("leaves the title of somebody else's work, and only the title", () => {
    const list = 'mould mold\n"The Mould Book"\n';
    const say = (line: string) =>
      Spelling.britishIn(line, Spelling.pairsIn(list), Spelling.titlesIn(list)).map((f) => f.word);
    expect(say('see *The Mould Book* for a mould')).toEqual(['mould']);
  });

  it('does not read the files that hold the list, a lockfile or a license', () => {
    expect(['tools/american-spelling/words.txt', 'pnpm-lock.yaml', 'LICENSE'].filter((p) => Spelling.ours(p))).toEqual([]);
    expect(Spelling.ours('packages/server/src/mud/lib/mold/Mold.ts')).toBe(true);
  });
});
