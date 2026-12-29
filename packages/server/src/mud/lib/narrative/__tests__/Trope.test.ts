/**
 * A trope (tropes D13, religion D15): it reads, with every ending the game can
 * see and every one it cannot; it refuses what an author got wrong by name; and
 * the ones a pack ships are found by their word — while one in somebody's home
 * answers for nobody and is matched by nothing.
 */
import '../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Trope } from '../Trope';
import { DetectedEnding } from '../Ending';
import TropeCatalogue from '../../../platform/idea/catalogue/TropeCatalogue';
import { DocumentApi } from '../../../api/document';
import { PersistApi } from '../../../api/persist';
import { StuffApi } from '../../../api/stuff';

const KEPT = {
  name: 'You keep it.', key: 'the-word-kept', title: 'The Word Kept', mark: 'owes',
  cast: { promiser: { is: 'person' }, promisee: {} },
  plot: [{ beat: 'keep', roles: { promiser: 'promiser', promisee: 'promisee' } }],
};
const PROMISE = {
  name: 'The Promise', happens: 'Somebody gives their word.', acts: ['keep or break', 'stand by or desert'],
  involved: ['somebody who gave their word'], heard: ['Ruth'], choice: 'Do it anyway.',
  endings: [KEPT, { name: 'You keep it late.' }],
};
const read = (over: object = {}): Trope => new Trope({ ...PROMISE, ...over }, '/x/keep-or-break/tropes/the-promise');
const { name: _name, title: _title, mark: _mark, ...NOD } = { ...KEPT, key: 'the-nod' };

describe('a trope', () => {
  it('reads: its two acts, who is in it, and every ending, seen or not', () => {
    const t = read();
    expect(t.acts).toEqual(['keep or break', 'stand by or desert']);
    expect(t.endings.map((e) => [e.name, e.mark, e instanceof DetectedEnding])).toEqual([
      ['You keep it.', 'owes', true],
      ['You keep it late.', null, false],
    ]);
    const [kept] = t.detected();
    expect([kept!.key, kept!.title, kept!.trope]).toEqual(['the-word-kept', 'The Word Kept', t]);
    expect(kept!.closingStep().beat).toBe('keep');
  });

  it('⭐ with no ending the game can see, it is whole', () => {
    expect(read({ endings: [{ name: 'Nobody goes.' }] }).detected()).toEqual([]);
  });

  it('one that is manners is a name and what the game sees: nothing else to say, and one way out', () => {
    const nod = new Trope({ name: 'The Nod', manners: true, endings: [NOD] }, '/x/tropes/the-nod');
    expect([nod.acts, nod.happens, nod.detected().map((e) => [e.name, e.title, e.key])]).toEqual([[], '', [['The Nod', 'The Nod', 'the-nod']]]);
    const refused = (over: object): (() => Trope) => () => new Trope({ name: 'The Nod', manners: true, endings: [NOD], ...over }, '/x');
    expect(refused({ choice: 'Nod.' })).toThrow(/it is manners, with no choice in it, and says 'choice'/);
    expect(refused({ endings: [NOD, { name: 'You do not.' }] })).toThrow(/it has one ending/);
    expect(refused({ endings: [{ name: 'You nod.' }] })).toThrow(/and the game sees it/);
  });

  it.each([
    [{ name: ' ' }, /name must be words/],
    [{ happens: undefined }, /happens must be words/],
    [{ acts: ['keep or break'] }, /the two it pulls between/],
    [{ acts: ['a', 'a'] }, /the two it pulls between/],
    [{ involved: [] }, /involved must list at least one/],
    [{ heard: 'Ruth' }, /heard must list/],
    [{ endings: [] }, /endings must list/],
    [{ endings: undefined }, /endings must list/],
    [{ endings: [{ name: 'x', sees: 'y' }] }, /ending 1: unknown key 'sees'/],
    [{ endings: [{ mark: 'owes' }] }, /ending 1: name must be words/],
    [{ endings: [{ name: 'x', mark: 'good' }] }, /mark 'good' is not one of owes, leans to the rule, leans to the person/],
    [{ endings: [{ name: 'x' }, { ...KEPT, key: undefined }] }, /ending 2: it has a \w+ and no key/],
    [{ endings: [{ name: 'x', plot: KEPT.plot }] }, /ending 1: it has a plot and no key/],
    [{ endings: [{ name: 'x', key: 'a', cast: {} }] }, /ending 1: plot must list at least one step/],
    [{ endings: [KEPT, { ...KEPT, name: 'y' }] }, /two endings have the key 'the-word-kept'/],
    [{ moral: 'Keep your word.' }, /unknown key 'moral'/],
    [{ manners: 'yes' }, /manners must be true or false/],
  ])('refuses %j by name', (over, why) => expect(() => read(over)).toThrow(why));
});

describe('what is served', () => {
  const SHIPPED = '/morality/keep-or-break/tropes/the-promise';
  let docs: Array<{ path: string; data: Record<string, unknown> }>;
  let catalogue: TropeCatalogue;
  beforeEach(() => {
    docs = [];
    const served = (d: { path: string; data: Record<string, unknown> }): object => ({ getPath: () => d.path, getKind: () => 'trope', getData: () => d.data });
    vi.spyOn(DocumentApi, 'findByKey').mockImplementation((async (_kind: string, _key: string, q: { eq: string }) => docs.filter((d) => d.path.endsWith(`/${q.eq}`)).map(served)) as never);
    vi.spyOn(DocumentApi, 'listOfKind').mockImplementation((async () => docs.map(served)) as never);
    vi.spyOn(DocumentApi, 'read').mockImplementation((async (path: string) => docs.filter((d) => d.path === path).map(served)[0] ?? null) as never);
    vi.spyOn(PersistApi, 'isConnected').mockReturnValue(true);
    catalogue = StuffApi.singletonSync('/platform/idea/catalogue/TropeCatalogue', () => new TropeCatalogue());
    catalogue.forget();
  });
  afterEach(() => {
    catalogue.forget();
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });
  const named = async (word: string): Promise<string[]> => (await catalogue.byWord(word)).map((t) => t.path);
  const matched = async (): Promise<string[]> => (await catalogue.closingOn('keep')).map((e) => e.trope.path);

  it('the one a pack ships, once from the store; a word nobody tells is nothing', async () => {
    docs = [{ path: SHIPPED, data: PROMISE }];
    expect(await named('the-promise')).toEqual([SHIPPED]);
    expect(await named('the-promise')).toHaveLength(1);
    expect(DocumentApi.findByKey).toHaveBeenCalledTimes(1);
    expect(await named('the-word')).toEqual([]);
  });

  it('⛔ one in a home or a studio never answers, is on no page, and is never matched, whichever was read first', async () => {
    docs = [
      { path: '/home/ben/tropes/the-promise', data: PROMISE },
      { path: '/studio/x/tropes/the-promise', data: PROMISE },
      { path: SHIPPED, data: PROMISE },
    ];
    // Its writer reads their own by its path, and it is not kept for anybody.
    expect((await catalogue.ensure('/home/ben/tropes/the-promise')).name).toBe('The Promise');
    expect(await named('the-promise')).toEqual([SHIPPED]);
    expect((await catalogue.roster()).map((t) => t.path)).toEqual([SHIPPED]);
    expect(await matched()).toEqual([SHIPPED]);
    docs.pop();
    catalogue.forget();
    expect([await named('the-promise'), await catalogue.roster(), await matched()]).toEqual([[], [], []]);
  });

  it('an edit is matched as it now stands', async () => {
    docs = [{ path: SHIPPED, data: PROMISE }];
    expect(await matched()).toEqual([SHIPPED]);
    docs = [{ path: SHIPPED, data: { ...PROMISE, endings: [{ name: 'You keep it late.' }] } }];
    catalogue.forget([SHIPPED]);
    expect(await matched()).toEqual([]);
  });
});
