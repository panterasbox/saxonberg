/**
 * ⭐ The content tree's write gate is title over the ROW's path (cms
 * /finalize, item 1). A row that exactly one live thing is used to ask
 * `AccessApi.can(giver, 'write', it)`, which resolves title at the
 * instance's ZONE ROOT — a sub-parcel holder was refused their own row and
 * the zone root's holder could write it. Driven against the real
 * AccessRegistry; only parcel ownership and group membership are stubbed.
 */

import "../../../test-bootstrap";
import { withSaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { CmsApi } from '../cms';
import { TemplateApi } from '../template';
import { AccessApi } from '../access';
import { ParcelApi } from '../parcel';
import { GroupApi } from '../group';
import { StuffApi } from '../stuff';
import { ExecutionContextApi } from '../execution-context';
import AccessRegistry from '../../platform/idea/registry/AccessRegistry';
import GroupRegistry from '../../platform/idea/registry/GroupRegistry';
import Avatar from '../../platform/agent/PrimaryAvatar';
import CartesianZone from '../../platform/idea/zone/CartesianZone';
import { Idea } from '../../lib/stuff/Idea';
import { Stuff } from '../../lib/stuff/Stuff';
import { makeStuffAtPath, EXIT_KIND_TEST_ROWS } from '../../lib/security/__tests__/test-setup';
import { PersistenceManager, Collections } from '../../../backend/PersistenceManager';

const ROOT = '/test/cmsmarket';
const SHOP = `${ROOT}/shop-7`;
const ROW = `${SHOP}/counter`;
const LEAF_CLASS = '/lib/stuff/Idea';

type Doc = Record<string, unknown> & { _id?: string; path: string };

function installStore(rows: Doc[]): Doc[] {
  const store: Doc[] = [...(EXIT_KIND_TEST_ROWS as unknown as Doc[]), ...rows].map((d, i) => ({ ...d, _id: String(i + 1) }));
  let next = store.length + 1;
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(withSaveMany({
    save: vi.fn(async (collection: string, doc: Doc) => {
      if (collection !== Collections.Content) return String(next++);
      const copy = { ...doc, _id: doc._id ?? String(next++) };
      const i = store.findIndex((d) => d._id === copy._id);
      if (i >= 0) store[i] = copy;
      else store.push(copy);
      return copy._id;
    }),
    find: vi.fn(async (collection: string, q: Record<string, unknown>) => {
      if (collection !== Collections.Content) return [];
      if (typeof q.path === 'string') return store.filter((d) => d.path === q.path);
      const re = (q.path as { $regex?: string } | undefined)?.$regex;
      return re ? store.filter((d) => new RegExp(re).test(d.path)) : store.slice();
    }),
    findById: vi.fn(async () => null),
    isConnected: () => true,
  }) as unknown as PersistenceManager);
  return store;
}

function makeAvatar(playerId: string): Avatar {
  const av = makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${playerId}`);
  av.setPlayerId(playerId);
  return av;
}

describe('⭐ the content write gate is title over the ROW path (cms /finalize)', () => {
  let store: Doc[];
  let shopkeeper: Avatar;
  let landlord: Avatar;

  beforeEach(async () => {
    AccessApi._resetRegistryRefForReload();
    StuffApi.clearAll();
    store = installStore([{ path: ROW, class: LEAF_CLASS, data: { hp: 1 } }]);
    const groups = makeStuffAtPath(() => new GroupRegistry(), '/platform/idea/registry/GroupRegistry');
    await groups.onCreate();
    const reg = makeStuffAtPath(() => new AccessRegistry(), '/platform/idea/registry/AccessRegistry');
    await reg.onCreate();
    shopkeeper = makeAvatar('shopkeeper');
    landlord = makeAvatar('landlord');
    // The market's root parcel is the landlord's group's; shop-7 is a
    // sub-parcel the shopkeeper's group holds.
    vi.spyOn(ParcelApi, 'ownerOf').mockImplementation(async (p: string) => {
      if (p === SHOP || p.startsWith(`${SHOP}/`)) return { kind: 'group', path: '/test/groups/shop' } as never;
      if (p === ROOT || p.startsWith(`${ROOT}/`)) return { kind: 'group', path: '/test/groups/root' } as never;
      return null;
    });
    vi.spyOn(GroupApi, 'isMember').mockImplementation(async (key: string, ref: string) =>
      (key === shopkeeper.getIdentityPath() && ref === '/test/groups/shop') ||
      (key === landlord.getIdentityPath() && ref === '/test/groups/root'),
    );
    // Exactly ONE live thing is the counter row, standing in the market's
    // zone (whose root is the landlord's parcel).
    const zone = makeStuffAtPath(() => new CartesianZone(), ROOT);
    const counter = makeStuffAtPath(() => new Idea(), ROW);
    Stuff._stampZone(counter, zone as never);
    vi.spyOn(StuffApi, 'findByIdentityPath').mockImplementation(((p: string) => (p === ROW ? [counter] : [])) as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    AccessApi._resetRegistryRefForReload();
    StuffApi.clearAll();
  });

  const as = (actor: Avatar): void => {
    vi.spyOn(ExecutionContextApi, 'getActingAuthor').mockReturnValue(actor as never);
    vi.spyOn(ExecutionContextApi, 'getActor').mockReturnValue(actor as never);
  };

  it('the sub-parcel holder writes their own single-instance row, and the CMS shows it writable', async () => {
    as(shopkeeper);
    expect(await TemplateApi.mayWrite(ROW)).toBe(true);
    expect((await CmsApi.read('content', ROW)).writable).toBe(true);
    expect(await TemplateApi.writeTemplate(ROW, { class: LEAF_CLASS, data: { hp: 2 } })).toMatchObject({ ok: true });
    expect(store.find((d) => d.path === ROW)?.data).toEqual({ hp: 2 });
  });

  it('the zone root\'s holder is refused the sub-parcel\'s row, and nothing is written', async () => {
    as(landlord);
    expect(await TemplateApi.mayWrite(ROW)).toBe(false);
    expect(await TemplateApi.writeTemplate(ROW, { class: LEAF_CLASS, data: { hp: 9 } })).toMatchObject({
      ok: false,
      reason: 'access-denied',
    });
    expect(store.find((d) => d.path === ROW)?.data).toEqual({ hp: 1 });
  });
});
