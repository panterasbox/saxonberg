/**
 * ⭐⭐ The Book of Jeruel is what the owner approved, verse for verse.
 *
 * Two holds on the same words. While the slate they were approved in still has
 * them, every written chapter is compared with it, verse by verse, zero
 * difference. The digests stand whatever becomes of the slate: a verse changed
 * here is red until somebody changes its digest on purpose.
 */
import { describe, expect, it } from 'vitest';
import { createHash } from 'crypto';
import { existsSync, readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import YAML from 'yaml';
import { PartWords, Text, type TextLayout } from '@saxonberg/server/mud/lib/document/Text';

const PACK = join(__dirname, '..');
const SLATE = join(PACK, '..', '..', '..', 'docs', 'slates', 'society', 'scripture-slate.md');
const HEAD = '/religion/jeruelism/texts/jeruel';
const read = (...at: string[]): Record<string, unknown> =>
  YAML.parse(readFileSync(join(PACK, 'content', 'texts', ...at), 'utf8')) as Record<string, unknown>;

const book = new Text(read('jeruel.yaml'), HEAD);
/** Each written chapter's verses, by its place. */
const written = new Map(
  book.ownDocuments().map((p) => [p.at, new PartWords(read('jeruel', `${p.at}.yaml`), p.path).lines]),
);
const laid: TextLayout = book.layoutOver(written);
const versesOf = (at: string): Array<string | null> => written.get(at)!.map((l) => l.text);

/** sha256 of what a chapter is called over its first verse, if anything, and its verses; the first sixteen. */
const DIGESTS: Record<string, string> = {
  'the-crossing/1': 'f731d0922ae0b7f6',
  'the-crossing/2': '13827a55e9fb0710',
  'the-crossing/3': 'b738e608fd24fe55',
  'the-wandering/5': 'cebad8ed7eb29113',
  'the-wandering/11': '5015692423c1b1ea',
  'the-wandering/14': 'e536a95644e9b66f',
  'the-judges/2': '453125310af8b96d',
  'the-judges/4': '1059eb896d9cbaa2',
  'the-judges/7': 'd2b35b264631a390',
  'the-judges/9': '79fd487177f82de7',
  'the-kings/2': 'c2150a16286ec518',
  'the-kings/3': '053445e3ca7c54bc',
  'the-kings/4': '89acdd108c5845fb',
  'the-kings/5': 'f931db1104f28929',
  'the-kings/6': '71c4986bc989f204',
  'the-kings/8': '8394579bd22ab558',
  'the-kings/9': '929c8f211c9cbc8a',
  'the-kings/11': '5e14e520405f9676',
  'the-kings/12': '6a8a0b030b43383e',
  'the-kings/14': 'f2045f6a8edaf569',
  'the-kings/16': '5c706d52481f01a9',
  'the-prophets/2': '8aa3c52ed6619611',
  'the-prophets/3': '07f824194458034b',
  'the-prophets/4': 'cd8c68819a904c0e',
  'the-signing/7': 'ec3a9aa4bc5bb821',
  'the-psalms/14': '335f70ef6fb94ba6',
};
const digestOf = (at: string): string => createHash('sha256').update(JSON.stringify([book.partAt(at)!.title, ...versesOf(at)])).digest('hex').slice(0, 16);

/**
 * The approved chapters as the slate sets them: a block quote with `**n**` at the
 * head of each verse. A line of it is wrapped wherever the page ended, so it is
 * joined by a space; but each law of *Signing 7* is set on a line of its own, and
 * a psalm's lines are parted by ` / `, and those are line breaks. What it sets
 * in italic is `leant`, by verse: the words are compared without it, then it.
 */
function approved(): Map<string, { called: string | null; verses: string[]; leant: string[] }> {
  const out = new Map<string, { called: string | null; verses: string[]; leant: string[] }>();
  if (!existsSync(SLATE)) return out;
  for (const section of readFileSync(SLATE, 'utf8').split(/^(?=#{2,3} )/m)) {
    const heading = section.slice(0, section.indexOf('\n'));
    if (!heading.includes('[APPROVED')) continue;
    const chapter = /The scripture: .*, called (The \w+), chapter (\d+)/.exec(heading);
    const psalm = /Psalm (\d+)/.exec(heading);
    if (chapter === null && psalm === null) continue;
    const at = chapter !== null ? `${chapter[1]!.toLowerCase().replace(' ', '-')}/${chapter[2]}` : `the-psalms/${psalm![1]}`;
    let called: string | null = null;
    const verses: string[] = [];
    for (const line of section.split('\n').filter((l) => l.startsWith('>')).map((l) => l.slice(1).trim()).filter((l) => l !== '')) {
      const verse = /^\*\*(\d+)\*\* (.*)$/.exec(line);
      if (verse !== null) {
        expect(Number(verse[1]), `${at}: its verses are numbered in order`).toBe(verses.length + 1);
        verses.push(verse[2]!);
      } else if (verses.length === 0) called = line.replace(/\*/g, '');
      else verses.push(`${verses.pop()!}${/^\*.*\*$/.test(line) ? '\n' : ' '}${line}`);
    }
    const leant = verses.flatMap((v, i) => [...v.matchAll(/\*([^*]+)\*/g)].map((m) => `${i + 1} ${m[1]!}`));
    out.set(at, { called, leant, verses: verses.map((v) => v.replace(/ \/ /g, '\n').replace(/\*/g, '')) });
  }
  return out;
}

describe('⭐⭐ the approved words', () => {
  const slate = approved();

  it.runIf(slate.size > 0)('every chapter still in the slate ships, verse for verse', () => {
    for (const [at, { called, verses }] of slate) {
      expect(written.has(at), `${at} ships`).toBe(true);
      expect(versesOf(at), at).toEqual(verses);
      expect(book.partAt(at)!.title, at).toBe(called);
    }
  });

  it('⭐ the laws they kept are set apart as they were approved, and nothing else is', () => {
    const leant = [...written].flatMap(([at, lines]) => lines.flatMap((l) => (l.runs ?? []).filter((r) => r.em).map((r) => `${at} ${l.id} ${r.text}`)));
    expect(leant).toHaveLength(10);
    // The five, where each was learned, and together where they were signed.
    const laws = leant.filter((l) => !l.startsWith('the-signing/7')).map((l) => l.replace(/^\S+ \d+ /, ''));
    expect(leant.filter((l) => l.startsWith('the-signing/7 5')).map((l) => l.replace(/^\S+ \d+ /, ''))).toEqual(laws);
    if (slate.size > 0) expect(leant.sort()).toEqual([...slate].flatMap(([at, c]) => c.leant.map((l) => `${at} ${l}`)).sort());
  });

  it('⭐ every written chapter is the one that was approved, and none was slipped in', () => {
    expect(Object.fromEntries([...written.keys()].map((at) => [at, digestOf(at)]))).toEqual(DIGESTS);
  });

  it('no mark of the slate is left in a verse', () => {
    for (const at of written.keys()) for (const v of versesOf(at)) expect(v, at).not.toMatch(/[*_]| \/ |\s$|\s{2}/);
  });
});

describe('the whole book', () => {
  const chapters = laid.contents().filter((c) => c.depth === 2);

  it('seven books and the Psalms, every chapter written, described or missing, and no number skipped', () => {
    expect(book.root.parts.map((p) => p.title)).toEqual([
      'The Crossing', 'The Wandering', 'The Judges', 'The Kings', 'The Prophets', 'The Signing', 'The Psalms', 'The Names',
    ]);
    const numbers = new Map<string, string[]>();
    for (const c of chapters) {
      const of = c.at.split('/')[0]!;
      numbers.set(of, [...(numbers.get(of) ?? []), c.id]);
    }
    const sizes = [...numbers].map(([of, ids]) => {
      expect(ids, of).toEqual(ids.map((_, i) => String(i + 1)));
      return [of, ids.length];
    });
    expect(Object.fromEntries(sizes)).toEqual({
      'the-crossing': 12, 'the-wandering': 18, 'the-judges': 12, 'the-kings': 22, 'the-prophets': 10, 'the-signing': 10, 'the-psalms': 40,
    });
    expect(chapters.filter((c) => c.state === 'written')).toHaveLength(26);
  });

  it('⭐ one chapter is missing, and was eaten; the open book is last, and says so', () => {
    expect(chapters.filter((c) => c.state === 'missing').map((c) => c.label)).toEqual(['The Wandering, chapter 6']);
    expect(book.partAt('the-wandering/6')!.note).toBe('The account of the mage. This chapter was eaten.');
    expect(laid.turns.at(-1)).toMatchObject({ label: 'The Names', about: 'This book is not finished.', page: laid.total });
  });

  it('⭐ every page number agrees with the contents, and each part starts where the one before it ends', () => {
    let next = 1;
    for (const t of laid.turns) {
      expect(t.page, t.label).toBe(next);
      next += t.span;
    }
    expect(laid.total).toBe(next - 1);
    for (const c of laid.contents()) expect(laid.turns[c.turn]!.page, c.label).toBe(c.page);
  });

  it('⭐ a chapter that tells a situation says which, and seven tell none', () => {
    const silent = [...written.keys()].filter((at) => book.partAt(at)!.tells.length === 0);
    expect(silent.sort()).toEqual(['the-crossing/1', 'the-crossing/2', 'the-judges/2', 'the-kings/2', 'the-kings/4', 'the-psalms/14', 'the-signing/7']);
    expect(book.tellsAt().find((t) => t.situation === 'the-promise')).toEqual({ situation: 'the-promise', at: 'the-judges/7', line: null });
  });

  it('it answers to what people type', () => {
    const at = (words: string): string => {
      const place = laid.placeNamed(words);
      return place.ok ? `${place.at}${place.line === null ? '' : `:${place.line}`}` : JSON.stringify(place);
    };
    expect(['kings 14', 'the kings 14:3', 'crossing 2', 'psalm 14', 'psalms 14', 'names', 'wandering 6', 'kings 18'].map(at)).toEqual([
      'the-kings/14', 'the-kings/14:3', 'the-crossing/2', 'the-psalms/14', 'the-psalms/14', 'the-names', 'the-wandering/6', 'the-kings/17',
    ]);
  });
});

it('content alone: the pack ships no code', () => {
  expect(readdirSync(PACK)).not.toContain('src');
});
