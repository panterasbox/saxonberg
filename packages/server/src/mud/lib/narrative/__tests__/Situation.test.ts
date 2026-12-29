/**
 * A situation (religion D15): it reads, it refuses what an author got wrong by
 * name, and the ones a pack ships are found by their word — while one in
 * somebody's home never answers for everybody's.
 */
import '../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Situation } from '../Situation';
import SituationCatalogue from '../../../platform/idea/catalogue/SituationCatalogue';
import { DocumentApi } from '../../../api/document';
import { StuffApi } from '../../../api/stuff';

const PROMISE = {
  name: 'The Promise', happens: 'Somebody gives their word.', acts: ['keep or break', 'stand by or desert'],
  involved: ['somebody who gave their word'], heard: ['Ruth'], choice: 'Do it anyway.',
  endings: [{ name: 'You keep it.', trope: 'the-word-kept', mark: 'owes' }, { name: 'You keep it late.' }],
};
const read = (over: object = {}): Situation => new Situation({ ...PROMISE, ...over }, '/x/situations/the-promise');

describe('a situation', () => {
  it('reads: its two acts, who is in it, and every ending, seen or not', () => {
    const s = read();
    expect(s.acts).toEqual(['keep or break', 'stand by or desert']);
    expect(s.endings).toEqual([
      { name: 'You keep it.', trope: 'the-word-kept', mark: 'owes' },
      { name: 'You keep it late.', trope: null, mark: null },
    ]);
    expect([s.endsIn(new Set(['the-word-kept'])), s.endsIn(new Set(['the-slight'])), s.endsIn(new Set())]).toEqual([true, false, false]);
  });

  it.each([
    [{ name: ' ' }, /name must be words/],
    [{ happens: undefined }, /happens must be words/],
    [{ acts: ['keep or break'] }, /the two it pulls between/],
    [{ acts: ['a', 'a'] }, /the two it pulls between/],
    [{ involved: [] }, /involved must list at least one/],
    [{ heard: 'Ruth' }, /heard must list/],
    [{ endings: [] }, /endings must list/],
    [{ endings: [{ name: 'x', sees: 'y' }] }, /ending 1: unknown key 'sees'/],
    [{ endings: [{ name: 'x', mark: 'good' }] }, /mark 'good' is not one of owes, leans to the rule, leans to the person/],
    [{ endings: [{ name: 'x', trope: 'a' }, { name: 'y', trope: 'a' }] }, /two endings name the trope 'a'/],
    [{ moral: 'Keep your word.' }, /unknown key 'moral'/],
  ])('refuses %j by name', (over, why) => expect(() => read(over)).toThrow(why));
});

describe('found by its word', () => {
  let docs: Array<{ path: string; data: Record<string, unknown> }>;
  let catalogue: SituationCatalogue;
  beforeEach(() => {
    docs = [];
    vi.spyOn(DocumentApi, 'findByKey').mockImplementation((async (_kind: string, _key: string, q: { eq: string }) =>
      docs.filter((d) => d.path.endsWith(`/${q.eq}`)).map((d) => ({ getPath: () => d.path, getKind: () => 'situation', getData: () => d.data }))) as never);
    vi.spyOn(DocumentApi, 'read').mockImplementation((async (path: string) => {
      const d = docs.find((x) => x.path === path);
      return d === undefined ? null : { getPath: () => d.path, getKind: () => 'situation', getData: () => d.data };
    }) as never);
    catalogue = StuffApi.singletonSync('/platform/idea/catalogue/SituationCatalogue', () => new SituationCatalogue());
    catalogue.forget();
  });
  afterEach(() => {
    catalogue.forget();
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });
  const named = async (word: string): Promise<string[]> => (await catalogue.byWord(word)).map((s) => s.path);

  it('the one a pack ships, once from the store; a word nobody tells is nothing', async () => {
    docs = [{ path: '/morality/keep-or-break/situations/the-promise', data: PROMISE }];
    expect(await named('the-promise')).toEqual(['/morality/keep-or-break/situations/the-promise']);
    expect(await named('the-promise')).toHaveLength(1);
    expect(DocumentApi.findByKey).toHaveBeenCalledTimes(1);
    expect(await named('the-word')).toEqual([]);
  });

  it('⛔ one in a home or a studio never answers, whichever was read first', async () => {
    docs = [
      { path: '/home/ben/situations/the-promise', data: PROMISE },
      { path: '/studio/x/situations/the-promise', data: PROMISE },
      { path: '/morality/keep-or-break/situations/the-promise', data: PROMISE },
    ];
    // Its writer reads their own by its path, and it is not kept for anybody.
    expect((await catalogue.ensure('/home/ben/situations/the-promise')).name).toBe('The Promise');
    expect(await named('the-promise')).toEqual(['/morality/keep-or-break/situations/the-promise']);
    docs.pop();
    catalogue.forget();
    expect(await named('the-promise')).toEqual([]);
  });
});
