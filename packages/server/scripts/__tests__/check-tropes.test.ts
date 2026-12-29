/**
 * lint:tropes, rules 4 to 6 — each thing they hold, broken once.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import YAML from 'yaml';
import { checkTropes } from '../check-tropes';

let content: string;

function file(rel: string, data: unknown): string {
  const f = join(content, 'roster/content', /\.yaml$/.test(rel) ? rel : `${rel}.yaml`);
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, YAML.stringify(data));
  return f;
}
const trope = (at: string, extra: object = {}): string =>
  file(at, { cast: { a: {}, b: {} }, plot: [{ beat: 'provide', roles: { provider: 'a', provided: 'b' } }], ...extra });
const PROMISE = {
  name: 'The Promise', happens: 'Somebody gives their word.', acts: ['keep or break', 'stand by or desert'],
  involved: ['somebody'], heard: ['Ruth'], choice: 'Do it anyway.',
  endings: [{ name: 'You keep it.', trope: 'kept' }, { name: 'You keep it late.' }],
};
const situation = (at: string, data: object): string => file(at, data);
const page = (over: { title?: string; matter?: string; body?: string } = {}): void => {
  const f = join(content, 'roster/content/wiki/main/the-promise.md');
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, `---\ntitle: ${over.title ?? 'The Promise'}\n${over.matter ?? ''}---\n# x\n${over.body ?? '<situation of="the-promise">y</situation>\n<spoiler level="1">z <situation file="the-promise"/></spoiler>'}\n`);
};
const said = (): string => checkTropes(content).problems.join('\n');

beforeEach(() => {
  content = mkdtempSync(join(tmpdir(), 'check-tropes-'));
  file('../pack.yaml', { id: 'roster', root: '/roster' });
  for (const [kind, dir] of [['trope', 'tropes'], ['situation', 'situations'], ['beat', 'beats'], ['law', 'law']]) {
    file(`kinds/${kind}.yaml`, { title: kind, traits: { shipped: { dir } } });
  }
  file('kinds/text.yaml', { title: 'text', traits: { shipped: { 'in-tree': 'texts' } } });
  trope('keep-or-break/tropes/the-promise/kept');
  trope('tropes/nod', { manners: true });
  situation('keep-or-break/situations/the-promise', PROMISE);
  file('texts/faith', { title: 'A Faith', tells: ['the-promise'], lines: ['x'] });
  page();
});
afterEach(() => rmSync(content, { recursive: true, force: true }));

describe('lint:tropes', () => {
  it('a sound roster passes', () => {
    expect(checkTropes(content)).toMatchObject({ problems: [], tropes: 2, situations: 1 });
  });

  it('a situation that does not read, or is filed under an act it does not name', () => {
    situation('keep-or-break/situations/bad', { ...PROMISE, endings: [{ name: 'x', trope: 'kept', sees: 1 }] });
    expect(said()).toMatch(/bad\.yaml: .*unknown key 'sees'/);
    situation('keep-or-break/situations/bad', { ...PROMISE, acts: ['tell or hide', 'harm or spare'], endings: [{ name: 'x' }] });
    expect(said()).toMatch(/is filed at 'keep-or-break\/situations\/bad'/);
  });

  it('an ending that names no trope, and a trope filed away from its story', () => {
    situation('keep-or-break/situations/the-promise', { ...PROMISE, endings: [...PROMISE.endings, { name: 'x', trope: 'the-host' }] });
    expect(said()).toMatch(/names the trope 'the-host', which nothing ships/);
    mkdirSync(join(content, 'roster/content/tropes/x'));
    renameSync(join(content, 'roster/content/keep-or-break/tropes/the-promise/kept.yaml'), join(content, 'roster/content/tropes/x/kept.yaml'));
    expect(said()).toMatch(/kept\.yaml: is an ending of 'The Promise', so it is filed at keep-or-break\/tropes\/the-promise\/kept\.yaml/);
  });

  it('a trope no situation ends in, one two do, and one that is both a story and manners', () => {
    trope('tropes/stray');
    expect(said()).toMatch(/stray\.yaml: is the ending of no situation/);
    trope('tropes/stray', { manners: true });
    expect(said()).toBe('');
    situation('keep-or-break/situations/another', { ...PROMISE, name: 'Another' });
    expect(said()).toMatch(/kept\.yaml: is an ending of 2 situations/);
    expect(said()).toMatch(/another\.yaml: has no wiki page: write roster\/content\/wiki\/main\/another\.md/);
    rmSync(join(content, 'roster/content/keep-or-break/situations/another.yaml'));
    trope('keep-or-break/tropes/the-promise/kept', { manners: true });
    expect(said()).toMatch(/kept\.yaml: says it is manners/);
  });

  it('a page that calls it something else, does not read it, or folds it where nobody can open it', () => {
    page({ title: 'A Promise' });
    expect(said()).toMatch(/the-promise\.md: is titled 'A Promise', and the situation is 'The Promise'/);
    page({ body: 'What happens is that somebody gives their word.' });
    expect(said()).toMatch(/put <situation of="the-promise"…> on it[\s\S]*put <situation file="the-promise"…> on it/);
    page({ body: '<situation of="the-promise"/><spoiler level="2"><situation file="the-promise"/></spoiler>' });
    expect(said()).toMatch(/folds something above level 1/);
    page({ matter: 'spoilerLevel: 1\n' });
    expect(said()).toMatch(/is folded whole/);
    page();
    expect(said()).toBe('');
  });

  it('a text that tells a situation nobody ships', () => {
    file('texts/faith', { title: 'A Faith', tells: ['the-promse'], lines: ['x'] });
    expect(said()).toMatch(/faith\.yaml: tells 'the-promse', which is no shipped situation/);
  });

  it('⭐ a paid trope whose reading changed and the law has not adopted; saying it is manners changes nothing', () => {
    const law = (version: string): void => void file('law/act', { articles: [{ trope: { key: 'kept', roster: 'roster', version } }] });
    law('0');
    const digest = /but the trope reads (\w+)/.exec(said())![1]!;
    law(digest);
    expect(checkTropes(content)).toMatchObject({ problems: [], pinned: 1 });
    trope('keep-or-break/tropes/the-promise/kept', { title: 'Kept', telling: { text: 'x', keep: 'once' } });
    expect(said()).toBe('');
    trope('keep-or-break/tropes/the-promise/kept', { cast: { a: { is: 'person' }, b: {} } });
    expect(said()).toMatch(/adopt the edit in the law/);
  });
});
