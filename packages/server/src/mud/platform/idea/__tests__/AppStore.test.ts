/**
 * AppStore — the one app store (stream arrival D21): the apps packs
 * PUBLISHED, one `app-listing` document each, named by the shortest unique
 * suffix of the listing's path (paths W4). An app
 * not listed (the person's own wallet) is not in it; a listing that names
 * no App row is refused as malformed; nothing searches the template table.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DocumentApi } from '../../../api/document';
import { TemplateApi } from '../../../api/template';
import { Template } from '../../../lib/stuff/Template';
import { StoredDocument } from '../../../lib/document/StoredDocument';
import { PersistApi } from '../../../api/persist';

function listing(path: string, app: unknown): StoredDocument {
  const d = new StoredDocument();
  d.path = path;
  d.kind = 'app-listing';
  d.data = { app };
  return d;
}

let docs: StoredDocument[];

beforeEach(() => {
  TemplateApi.appStore().forget();
  docs = [
    listing('/platform/apps/messages', '/platform/idea/app/messages'),
    listing('/platform/apps/rodney', '/platform/idea/app/rodney'),
    listing('/trade/games/apps/chess', '/trade/games/idea/chess-app'),
  ];
  vi.spyOn(DocumentApi, 'listOfKind').mockImplementation((async (kind: string) =>
    docs.filter((d) => d.getKind() === kind)) as never);
  vi.spyOn(DocumentApi, 'findByKey').mockImplementation((async (_k: string, _key: string, q: { eq: string }) =>
    docs.filter((d) => d.getPath().endsWith(`/${q.eq}`))) as never);
  vi.spyOn(DocumentApi, 'read').mockImplementation((async (path: string) =>
    docs.find((d) => d.getPath() === path) ?? null) as never);
  vi.spyOn(PersistApi, 'isConnected').mockReturnValue(true);
});

afterEach(() => {
  vi.restoreAllMocks();
  TemplateApi.appStore().forget();
});

describe('the app store', () => {
  it('lists what the packs published, in key order', async () => {
    expect((await TemplateApi.appStore().published()).map((a) => a.key)).toEqual(['chess', 'messages', 'rodney']);
  });

  it('looks a key up by its word, and names the App row to install', async () => {
    expect(await TemplateApi.appStore().lookup('Rodney')).toEqual({
      kind: 'one',
      one: {
        key: 'rodney',
        listing: '/platform/apps/rodney',
        path: '/platform/idea/app/rodney',
        price: 0,
        license: 'free',
        termDays: 0,
        publisher: '',
      },
    });
    expect((await TemplateApi.appStore().lookup('wallet')).kind).toBe('none');
  });

  it('a listing\'s price, license and publisher must agree (the Exchange build)', () => {
    const store = TemplateApi.appStore();
    const at = '/platform/apps/x';
    expect(() => store.parse({ app: '/a/b', price: 10 }, at)).toThrow(/free listing has price 0/);
    expect(() => store.parse({ app: '/a/b', price: 10, license: 'owned' }, at)).toThrow(/names its publisher/);
    expect(() => store.parse({ app: '/a/b', price: 10, license: 'subscription', publisher: '/p' }, at)).toThrow(/names its term/);
    expect(store.parse({ app: '/a/b', price: 10, license: 'subscription', termDays: 30, publisher: '/p' }, at)).toEqual({
      key: 'x', listing: at, path: '/a/b', price: 10, license: 'subscription', termDays: 30, publisher: '/p',
    });
  });

  it('a listing that names no App row is malformed', () => {
    expect(() => TemplateApi.appStore().parse({ app: 'messages' }, '/platform/apps/x')).toThrow(/App row/);
  });

  it('⭐ two packs listing a `clock`: the word names both paths; more of the path names one (paths W4)', async () => {
    docs.push(
      listing('/platform/apps/clock', '/platform/idea/app/clock'),
      listing('/trade/ice/apps/clock', '/trade/ice/idea/app/clock'),
    );
    const store = TemplateApi.appStore();
    expect(await store.lookup('clock')).toMatchObject({ kind: 'tie', titles: ['/platform/apps/clock', '/trade/ice/apps/clock'] });
    expect(await store.lookup('ice/apps/clock')).toMatchObject({ kind: 'one', one: { listing: '/trade/ice/apps/clock', path: '/trade/ice/idea/app/clock' } });
    expect(await store.lookup('/platform/apps/clock')).toMatchObject({ kind: 'one', one: { listing: '/platform/apps/clock' } });
    expect((await store.lookup('/nowhere/apps/clock')).kind).toBe('none');
    // Two listings by one word are two in the store, by path.
    expect((await store.published()).filter((a) => a.key === 'clock').map((a) => a.listing)).toEqual([
      '/platform/apps/clock',
      '/trade/ice/apps/clock',
    ]);
  });

  it('never searches the template table', async () => {
    const scans = [
      vi.spyOn(Template, 'findByPathInfix'),
      vi.spyOn(Template, 'findWhereDataHas'),
      vi.spyOn(Template, 'findByClass'),
    ];
    await TemplateApi.appStore().published();
    await TemplateApi.appStore().lookup('chess');
    for (const s of scans) expect(s).not.toHaveBeenCalled();
  });
});
