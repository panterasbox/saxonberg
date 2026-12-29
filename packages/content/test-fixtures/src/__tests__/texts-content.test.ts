/**
 * The testbed's texts, one of every shape (religion W1): what each is laid out
 * as, and that a place in it can be named. `lint:texts` holds what every
 * shipped text owes; this holds what these are FOR.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import YAML from 'yaml';
import { PartWords, Text, type TextLayout } from '@saxonberg/server/mud/lib/document/Text';

const PACKS = join(__dirname, '..', '..', '..');
const read = (file: string): Record<string, unknown> => YAML.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;

/** A testbed text laid into pages from its shipped files. */
function laid(name: string): TextLayout {
  const at = join(PACKS, 'test-fixtures', 'content', 'world', 'terminus', 'texts', name);
  const text = new Text(read(`${at}.yaml`), `/world/terminus/texts/${name}`);
  return text.layoutOver(
    new Map(text.ownDocuments().map((p) => [p.at, new PartWords(read(join(at, `${p.at}.yaml`)), p.path).lines])),
  );
}

const placeIn = (l: TextLayout, words: string): string => {
  const place = l.placeNamed(words);
  return place.ok ? `${place.at}${place.line === null ? '' : `:${place.line}`} p${l.turns[place.turn]!.page}` : place.reason;
};

describe('a text of every shape', () => {
  it('a pamphlet: two pages, nothing to list', () => {
    const l = laid('boiling-water');
    expect([l.total, l.contents()]).toEqual([2, []]);
    expect(l.turns.every((t) => t.numbered === false)).toBe(true);
  });

  it('⭐ a novel: twenty-four chapters of three pages or more, chapters alone', () => {
    const l = laid('low-water');
    const contents = l.contents();
    expect(contents.map((c) => c.label)).toEqual(Array.from({ length: 24 }, (_, i) => `chapter ${i + 1}`));
    for (const c of contents) expect(l.turns.filter((t) => t.at === c.at).length, c.label).toBeGreaterThanOrEqual(3);
    expect(placeIn(l, '12')).toBe(`12 p${contents[11]!.page}`);
    expect(l.placeNamed('25')).toMatchObject({ reason: 'part-past-end', facts: { part: 'Low Water', count: 24, noun: 'chapters' } });
  });

  it('a directory: an entry is opened by the name a person would look for', () => {
    const l = laid('terminus-directory');
    expect(placeIn(l, 'harrow')).toMatch(/^harrow /);
    expect(placeIn(l, 'miren')).toMatch(/^cassady /);
    expect(placeIn(l, 'harbor office')).toMatch(/^harbor-office /);
    expect(placeIn(l, 'vex')).toBe('not-in-text');
  });

  it('a damaged manuscript: what is lost keeps its number and takes no page', () => {
    const l = laid('drowned-daybook');
    expect(l.text.complete).toBe(false);
    expect(l.contents().map((c) => c.state)).toEqual([
      'written', 'written', 'missing', 'missing', 'written', 'described', 'written', 'missing',
    ]);
    expect(l.total).toBe(6);
    expect(placeIn(l, '4')).toMatch(/^4 /);
  });

  it('⭐ the Count and its translation: the same line in both, whatever page it is on', () => {
    const [count, trade] = [laid('count-of-the-fourth-hall'), laid('count-in-trade')];
    expect(count.text.language).toBe('/culture/ninefold-hold/languages/hold-tongue');
    expect(trade.text.language).toBeNull();
    expect(trade.text.translates).toBe(count.text.path);
    expect(count.total).toBeGreaterThan(1);
    for (let n = 1; n <= 40; n++) {
      expect(count.placeNamed(String(n))).toMatchObject({ ok: true, line: String(n) });
      expect(trade.placeNamed(String(n))).toMatchObject({ ok: true, line: String(n) });
    }
    expect(trade.placeNamed('41')).toMatchObject({ reason: 'part-past-end' });
  });
});

describe('⭐ what the reading page is given to open', () => {
  // A row's command is its ids with spaces between, and a search's is what it cites.
  it.each(['low-water', 'terminus-directory', 'drowned-daybook', 'book-of-the-bridge'])('%s: every part in the contents opens', (name) => {
    const l = laid(name);
    for (const c of l.contents()) {
      expect(l.placeNamed(c.typed), c.label).toMatchObject({ ok: true, turn: c.turn });
    }
  });

  it('every place a search lists opens at the line it cites', () => {
    for (const [name, words] of [['low-water', 'river'], ['count-in-trade', 'lamp']] as const) {
      const l = laid(name);
      const { places } = l.placesOf(words);
      expect(places.length).toBeGreaterThan(3);
      for (const { cite } of places) {
        const found = l.placeNamed(cite);
        expect(found, cite).toMatchObject({ ok: true });
        if (found.ok) expect(l.turns[found.turn]!.lines!.some((x) => (x.text ?? '').toLowerCase().includes(words)), cite).toBe(true);
      }
    }
  });
});

describe('⭐ the shipped Constitution, presented', () => {
  const file = join(PACKS, 'compact-law', 'content', 'law', 'constitution.yaml');
  it.runIf(existsSync(file))('every provision opens by its own number, and no word is copied into the head', () => {
    const law = read(file) as { articles: Array<{ id: string; provisions: Array<{ id: string; text: string }> }> };
    const head = new Text(
      {
        title: 'The Constitution of the Compact', divisions: ['article', 'provision'],
        presents: { path: '/compact/law/constitution', parts: 'articles', id: 'id', title: 'title', lines: 'provisions', lineId: 'id', lineText: 'text' },
      },
      '/world/terminus/texts/constitution',
    );
    const l = head.presenting(law).layoutOver(new Map());
    expect(l.placeNamed('II.3')).toMatchObject({ ok: true, at: 'II', line: 'II.3' });
    for (const article of law.articles) for (const p of article.provisions) {
      const place = l.placeNamed(p.id);
      expect(place, p.id).toMatchObject({ ok: true, at: article.id, line: p.id });
      if (place.ok) expect(l.turns[place.turn]!.lines!.find((x) => x.id === p.id)!.text).toBe(p.text.trim());
    }
  });
});
