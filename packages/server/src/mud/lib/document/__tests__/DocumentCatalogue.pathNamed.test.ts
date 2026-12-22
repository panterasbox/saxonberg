/**
 * `DocumentCatalogue.pathNamed` (paths W4, S7) — a kind's document named by
 * the shortest-suffix rule bodies and subjects already follow: the whole
 * path, or a trailing part of it; a word two packs share is a TIE of paths
 * (the caller refuses naming them), never the first hit.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { PartyApi } from '../../../api/party';
import { PersistApi } from '../../../api/persist';
import { DocumentApi } from '../../../api/document';
import { StoredDocument } from '../StoredDocument';

const formations = () => PartyApi.formations();

function remember(path: string, roles: string[]): void {
  formations().remember(path, formations().parse({ roles }, path));
}

beforeEach(() => {
  formations().forget();
  remember('/alpha/formations/wedge', ['point', 'flank']);
  remember('/trade/ice/formations/wedge', ['tip']);
  remember('/alpha/formations/vanguard', ['front', 'back']);
});
afterEach(() => {
  vi.restoreAllMocks();
  formations().forget();
});

describe('pathNamed — a word, a suffix, a path', () => {
  it('a word one document has names it', async () => {
    const named = await formations().pathNamed('vanguard');
    expect(named).toMatchObject({ kind: 'one', one: { path: '/alpha/formations/vanguard' } });
  });

  it('⭐ a word two packs share is a tie of their paths, in path order', async () => {
    const named = await formations().pathNamed('wedge');
    expect(named.kind).toBe('tie');
    if (named.kind === 'tie') expect(named.titles).toEqual(['/alpha/formations/wedge', '/trade/ice/formations/wedge']);
  });

  it('more of the path names one; a whole path names itself; case is not significant', async () => {
    expect(await formations().pathNamed('ice/formations/wedge')).toMatchObject({ kind: 'one', one: { path: '/trade/ice/formations/wedge' } });
    expect(await formations().pathNamed('/alpha/formations/wedge')).toMatchObject({ kind: 'one', one: { path: '/alpha/formations/wedge' } });
    expect(await formations().pathNamed('ALPHA/formations/Wedge')).toMatchObject({ kind: 'one' });
  });

  it('a trailing part is matched by whole segments — `ice/formations/wedge` never names `/x/vice/formations/wedge`', async () => {
    remember('/x/vice/formations/wedge', ['tip']);
    expect(await formations().pathNamed('ice/formations/wedge')).toMatchObject({ kind: 'one', one: { path: '/trade/ice/formations/wedge' } });
  });

  it('nothing by that name, or an empty name, is none', async () => {
    expect((await formations().pathNamed('phalanx')).kind).toBe('none');
    expect((await formations().pathNamed('  ')).kind).toBe('none');
  });

  it('with a store, the card finds what is not resident — and a resident one is not counted twice', async () => {
    const doc = new StoredDocument();
    doc.path = '/beta/formations/wedge';
    doc.kind = 'formation';
    doc.data = { roles: ['tip'] };
    const resident = new StoredDocument();
    resident.path = '/alpha/formations/wedge';
    resident.kind = 'formation';
    resident.data = { roles: ['point', 'flank'] };
    vi.spyOn(PersistApi, 'isConnected').mockReturnValue(true);
    const find = vi.spyOn(DocumentApi, 'findByKey').mockResolvedValue([doc, resident]);
    const named = await formations().pathNamed('wedge');
    expect(find).toHaveBeenCalledWith('formation', 'word', { eq: 'wedge' });
    expect(named.kind === 'tie' ? named.titles : []).toEqual([
      '/alpha/formations/wedge',
      '/beta/formations/wedge',
      '/trade/ice/formations/wedge',
    ]);
    // What the store answered is kept: the next read is resident.
    expect(formations().has('/beta/formations/wedge')).toBe(true);
  });
});

describe('byWord — the store card is lowercased (#354)', () => {
  it('a word with a capital letter is asked of the store as its card is kept', async () => {
    const doc = new StoredDocument();
    doc.path = '/beta/formations/Testudo';
    doc.kind = 'formation';
    doc.data = { roles: ['shield'] };
    const find = vi.spyOn(DocumentApi, 'findByKey').mockImplementation(async (_kind, _key, q) =>
      (q as { eq?: string }).eq === 'testudo' ? [doc] : []);
    const hits = await formations().byWord('Testudo');
    expect(find).toHaveBeenCalledWith('formation', 'word', { eq: 'testudo' });
    expect(hits.map((h) => h.path)).toEqual(['/beta/formations/Testudo']);
  });
});
