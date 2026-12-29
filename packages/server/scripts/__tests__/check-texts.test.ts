/**
 * lint:texts — each thing it holds, broken once: a gate that cannot go red is
 * not one.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import YAML from 'yaml';
import { checkTexts } from '../check-texts';

let content: string;

function file(rel: string, data: unknown): string {
  const f = join(content, 'books', rel);
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, YAML.stringify(data));
  return f;
}
const text = (name: string, data: unknown): string => file(`content/books/texts/${name}.yaml`, data);

/** Chapters 1 (its own document), 2–4 (a run) and 5 (missing); a law presented; a translation. */
beforeEach(() => {
  content = mkdtempSync(join(tmpdir(), 'check-texts-'));
  file('pack.yaml', { id: 'books', root: '/books' });
  file('content/kinds/text.yaml', { title: 'Text', traits: { shipped: { 'in-tree': 'texts' } } });
  file('content/kinds/language.yaml', { title: 'Language', traits: { shipped: { dir: 'languages' } } });
  file('content/kinds/law.yaml', { title: 'Law', traits: { shipped: { dir: 'law' } } });
  file('content/languages/hold.yaml', { name: 'the hold tongue' });
  file('content/law/charter.yaml', { title: 'Charter', articles: [{ id: 'I', provisions: [{ id: 'I.1', text: 'a' }] }] });
  text('novel', NOVEL);
  text('novel/1', { lines: ['one', 'two'] });
  text('in-hold', { ...NOVEL, title: 'Nid', language: '/books/languages/hold', translates: '/books/texts/novel', parts: [{ id: 1, lines: ['in', 'dor'] }, ...NOVEL.parts.slice(1)] });
  text('charter', {
    title: 'The Charter', divisions: ['article', 'provision'],
    presents: { path: '/books/law/charter', parts: 'articles', id: 'id', title: 'title', lines: 'provisions', lineId: 'id', lineText: 'text' },
  });
});
afterEach(() => rmSync(content, { recursive: true, force: true }));

const NOVEL = {
  title: 'Novel',
  divisions: ['chapter'],
  parts: [{ id: 1 }, { id: 2, described: { pages: 9, through: 4, text: 'x' } }, { id: 5, missing: { note: 'lost' } }],
};

describe('lint:texts', () => {
  it('a sound shelf passes', () => expect(checkTexts(content)).toEqual([]));

  it('a document that does not read', () => {
    text('bad', { title: 'Bad', chapters: [] });
    expect(checkTexts(content)).toEqual([expect.stringMatching(/texts\/bad\.yaml: .*unknown key 'chapters'/)]);
  });

  it('a written part with no words, and words no text names', () => {
    text('novel', { ...NOVEL, parts: [{ id: 1 }, ...NOVEL.parts.slice(1), { id: 6 }] });
    text('novel/7', { lines: ['stray'] });
    const found = checkTexts(content);
    expect(found).toContainEqual(expect.stringMatching(/part '6' has no words/));
    expect(found).toContainEqual(expect.stringMatching(/novel\/7\.yaml: no text names this part/));
  });

  it('a language or a presented document nobody ships, or one the mapping cannot read', () => {
    text('a', { title: 'A', language: '/books/languages/elvish', lines: ['x'] });
    expect(checkTexts(content)).toContainEqual(expect.stringMatching(/'\/books\/languages\/elvish' is no shipped language/));
    file('content/law/charter.yaml', { title: 'Charter', chapters: [] });
    expect(checkTexts(content)).toContainEqual(expect.stringMatching(/charter\.yaml: .*lists no 'articles'/));
    rmSync(join(content, 'books/content/law/charter.yaml'));
    expect(checkTexts(content)).toContainEqual(expect.stringMatching(/presents '\/books\/law\/charter', which nothing ships/));
  });

  it('⭐ a translation whose numbers are not its original\'s', () => {
    text('novel/1', { lines: ['one', 'two', 'three'] });
    expect(checkTexts(content)).toEqual([expect.stringMatching(/in-hold\.yaml: part '1' has 2 lines, and its original 3/)]);
    text('novel/1', { lines: ['one', 'two'] });
    text('novel', { ...NOVEL, parts: [...NOVEL.parts, { id: 6, lines: ['x'] }] });
    expect(checkTexts(content)).toEqual([expect.stringMatching(/in-hold\.yaml: lacks part '6'/)]);
  });

  it('⭐ a number that moved since it was shipped', () => {
    const novel = join(content, 'books/content/books/texts/novel.yaml');
    const one = join(content, 'books/content/books/texts/novel/1.yaml');
    const was = (then: Record<string, Record<string, unknown>>) => checkTexts(content, (f) => then[f] ?? null);
    // Writing a chapter out of a run moves nothing.
    expect(was({ [novel]: { ...NOVEL, parts: [{ id: 1 }, { id: 2, described: { pages: 1, through: 5, text: 'x' } }] } })).toEqual([]);
    expect(was({ [novel]: { ...NOVEL, parts: [...NOVEL.parts, { id: 6 }] } })).toEqual([expect.stringMatching(/part '6' was shipped and is gone/)]);
    expect(was({ [novel]: { ...NOVEL, parts: [{ id: 1 }, { id: 2, described: { pages: 1, through: 7, text: 'x' } }] } })).toEqual([
      expect.stringMatching(/part '6' was shipped/), expect.stringMatching(/part '7' was shipped/),
    ]);
    expect(was({ [one]: { lines: ['one', 'two', 'three'] } })).toEqual([expect.stringMatching(/novel\/1\.yaml: had 3 lines and has 2/)]);
    expect(was({ [one]: { lines: ['one', null] } })).toEqual([]);
  });
});
