/**
 * lint:tropes, rules 4 to 6 — each thing they hold, broken once.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { rmSync } from 'fs';
import { PackFixture } from './pack-fixture';
import { checkTropes } from '../check-tropes';

let content: string;
let packs: PackFixture;

/** A document of the roster, by its path under the pack's root; `/tropes/` in it says it is a trope. */
const kindAt = (path: string): string => (path.includes('tropes/') ? 'trope' : path.startsWith('texts/') ? 'text' : 'law');
const file = (path: string, data: object): string => packs.document('roster', `/roster/${path}`, kindAt(path), data);
const remove = (path: string): void => rmSync(packs.fileOf('roster', 'documents', `/roster/${path}`, kindAt(path)));
/** An ending the game can see. */
const seen = (key: string, extra: object = {}): object =>
  ({ name: `${key}.`, key, cast: { a: {}, b: {} }, plot: [{ beat: 'provide', roles: { provider: 'a', provided: 'b' } }], ...extra });
const PROMISE = {
  name: 'The Promise', happens: 'Somebody gives their word.', acts: ['keep or break', 'stand by or desert'],
  involved: ['somebody'], heard: ['Ruth'], choice: 'Do it anyway.',
  endings: [seen('kept'), { name: 'You keep it late.' }],
};
const AT = 'keep-or-break/tropes/the-promise';
const nod = (at: string, key = 'nod'): string => file(at, { name: 'Nod', manners: true, endings: [seen(key)] });
const page = (over: { title?: string; matter?: object; body?: string } = {}): void => {
  const body = over.body ?? '<trope of="the-promise">y</trope>\n<spoiler level="1">z <trope file="the-promise"/></spoiler>';
  packs.document('roster', '/wiki/main/the-promise', 'wiki', { title: over.title ?? 'The Promise', ...over.matter, body: `# x\n${body}\n` });
};
const said = (): string => checkTropes(content).problems.join('\n');

beforeEach(() => {
  packs = new PackFixture().pack('roster', '/roster');
  content = packs.contentDir;
  file(AT, PROMISE);
  nod('tropes/nod');
  file('texts/faith', { title: 'A Faith', tells: ['the-promise'], lines: ['x'] });
  page();
});
afterEach(() => rmSync(content, { recursive: true, force: true }));

describe('lint:tropes', () => {
  it('a sound roster passes', () => {
    expect(checkTropes(content)).toMatchObject({ problems: [], tropes: 2, endings: 2 });
  });

  it('⭐ one with no ending the game can see, alone under its act, passes', () => {
    file('harm-or-spare/tropes/the-promise', { ...PROMISE, acts: ['harm or spare', 'keep or break'], endings: [{ name: 'Nobody goes.' }] });
    remove(AT);
    expect(checkTropes(content)).toMatchObject({ problems: [], tropes: 2, endings: 1 });
  });

  it('no endings; an ending with a plot and no key; one that says what no ending says', () => {
    file(AT, { ...PROMISE, endings: [] });
    expect(said()).toMatch(/the-promise\.trope\.yaml: .*endings must list at least one/);
    file(AT, { ...PROMISE, endings: [seen('kept', { key: undefined, cast: undefined })] });
    expect(said()).toMatch(/ending 1: it has a plot and no key/);
    file(AT, { ...PROMISE, endings: [{ name: 'x', sees: 1 }] });
    expect(said()).toMatch(/unknown key 'sees'/);
  });

  it('two endings with one key, in one trope or in two', () => {
    file(AT, { ...PROMISE, endings: [seen('kept'), seen('kept')] });
    expect(said()).toMatch(/two endings have the key 'kept'/);
    file(AT, PROMISE);
    nod('tropes/nod', 'kept');
    expect(said()).toMatch(/nod\.trope\.yaml: has an ending with the key 'kept', which is roster\/documents\/keep-or-break\/tropes\/the-promise\.trope\.yaml's/);
  });

  it('one filed under an act it does not name, under none, or manners under one; and one with no page', () => {
    file('tell-or-hide/tropes/another', { ...PROMISE, name: 'Another', endings: [{ name: 'x' }] });
    expect(said()).toMatch(/another\.trope\.yaml: is filed at 'tell-or-hide\/tropes\/another': a trope is at <one of its acts>/);
    expect(said()).toMatch(/another\.trope\.yaml: has no wiki page: write roster\/elsewhere\/wiki\/documents\/main\/another\.wiki\.yaml/);
    remove('tell-or-hide/tropes/another');
    file('tropes/another', { ...PROMISE, endings: [{ name: 'x' }] });
    expect(said()).toMatch(/is filed at 'tropes\/another'/);
    remove('tropes/another');
    nod('keep-or-break/tropes/wave', 'wave');
    expect(said()).toMatch(/wave\.trope\.yaml: is filed at .* one that is manners is under no act/);
  });

  it('a page that calls it something else, does not read it, or folds it where nobody can open it', () => {
    page({ title: 'A Promise' });
    expect(said()).toMatch(/the-promise\.wiki\.yaml: is titled 'A Promise', and the trope is 'The Promise'/);
    page({ body: 'What happens is that somebody gives their word.' });
    expect(said()).toMatch(/put <trope of="the-promise"…> on it[\s\S]*put <trope file="the-promise"…> on it/);
    page({ body: '<trope of="the-promise"/><spoiler level="2"><trope file="the-promise"/></spoiler>' });
    expect(said()).toMatch(/folds something above level 1/);
    page({ matter: { spoilerLevel: 1 } });
    expect(said()).toMatch(/is folded whole/);
    page();
    expect(said()).toBe('');
  });

  it('a text that tells a trope nobody ships', () => {
    file('texts/faith', { title: 'A Faith', tells: ['the-promse'], lines: ['x'] });
    expect(said()).toMatch(/faith\.text\.yaml: tells 'the-promse', which is no shipped trope/);
  });

  it('⭐ a paid ending whose reading changed and the law has not adopted; a paid key no ending has', () => {
    const law = (version: string, key = 'kept'): void => void file('law/act', { articles: [{ trope: { key, roster: 'roster', version } }] });
    law('0');
    const digest = /but the ending reads (\w+)/.exec(said())![1]!;
    law(digest);
    expect(checkTropes(content)).toMatchObject({ problems: [], pinned: 1 });
    // What it says and what it is called are not its version, and neither is the trope around it.
    file(AT, { ...PROMISE, choice: 'Think it over.', endings: [{ name: 'New.' }, seen('kept', { title: 'Kept', telling: { text: 'x', keep: 'once' } })] });
    expect(said()).toBe('');
    file(AT, { ...PROMISE, endings: [seen('kept', { cast: { a: { is: 'person' }, b: {} } })] });
    expect(said()).toMatch(/adopt the edit in the law/);
    law(digest, 'kpet');
    expect(said()).toMatch(/schedules 'kpet', which roster does not ship/);
  });
});
