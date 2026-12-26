/**
 * ⭐ What is made to order outlives the server: a rack comes back from its own
 * record with the one piece it kept, still nobody's to take before its time,
 * and with nothing once it has been handed over.
 */
import '../../../../test-bootstrap';
import { withSaveMany } from '../../persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Locker from '../../../platform/thing/Locker';
import TemplateApplier from '../../../platform/idea/TemplateApplier';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import { Document } from '../../persistence/Document';
import Good from '../../stuff/Good';
import Place from '../../stuff/Place';
import { Character } from '../../character/Character';
import type { Stuff } from '../../stuff/Stuff';
import { Quantity } from '../../quantity';
import { ChattelApi } from '../../../api/chattel';
import { ContainmentApi } from '../../../api/containment';
import { ParcelApi } from '../../../api/parcel';
import { PersistableApi } from '../../../api/persistable';
import { StuffApi } from '../../../api/stuff';
import { WorldClockApi } from '../../../api/worldclock';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { withHands } from '../../slot/__tests__/carrying-fixture';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';

class Shopper extends Character {}
const RACK = '/w/shop/rack';
const PAIR = '/t/pair';
let snapshots: Record<string, unknown>[];
let nowS: number;

/** A server just started: nothing but the rows, and what was recorded. */
function boot(): void {
  StuffApi.clearAll();
  installV1QuantityMarshallers();
  Document.setMarshallerResolver(() => undefined, async () => undefined);
  makeStuffAtPath(() => new TemplateApplier(), TemplateApplier.templatePath);
}
beforeEach(() => {
  nowS = 100_000;
  snapshots = [];
  ChattelApi._resetRegistryRefForReload();
  const find = vi.fn(async (col: string, q: Record<string, unknown>) =>
    col === 'holder_snapshots' ? snapshots.filter((d) => Object.entries(q).every(([k, v]) => d[k] === v)) : [],
  );
  const save = vi.fn(async (col: string, doc: Record<string, unknown>) => {
    if (col !== 'holder_snapshots') return 'id';
    snapshots = [...snapshots.filter((d) => d.scope !== doc.scope || d.owner !== doc.owner), JSON.parse(JSON.stringify(doc)) as Record<string, unknown>];
    return 'id';
  });
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(
    withSaveMany({ isConnected: () => true, save, find, findById: vi.fn(), delete: vi.fn() }) as unknown as PersistenceManager,
  );
  vi.spyOn(ParcelApi, 'ownerOf').mockResolvedValue({ kind: 'group', path: '/test/groups/g' });
  vi.spyOn(WorldClockApi, 'getNow').mockImplementation(() => Quantity.of(nowS, 's'));
  boot();
  vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => makeStuffAtPath(() => new Good(), path)) as never);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('a piece kept for its owner, across a restart', () => {
  it('one piece, the same ready time, and handed over once', async () => {
    const owner = (): Shopper => {
      const c = withHands(makeStuffAtPath(() => new Shopper(), '/platform/agent/Avatar/alice'));
      const room = makeStuff(() => new Place());
      ContainmentApi.move(c, room);
      return c;
    };
    const first = makeStuffAtPath(() => new Locker(), RACK);
    const pair = makeStuffAtPath(() => new Good(), PAIR);
    pair._chattelId = 'pair-1';
    first.keepForOwner(pair, owner(), nowS + 86_400);
    await PersistableApi.capture(first);

    boot();
    const second = makeStuffAtPath(() => new Locker(), RACK);
    await PersistableApi.materialize(second);
    const alice = owner();
    expect((second.getContents() as Stuff[]).map((s) => s.getTemplatePath())).toEqual([PAIR]);
    expect(second.unfinishedFor(alice)).toHaveLength(1);
    expect(second.handToOwner(alice)).toEqual([]);
    nowS += 86_400;
    expect(second.handToOwner(alice)).toHaveLength(1);
    expect(second.handToOwner(alice)).toEqual([]);
    await PersistableApi.capture(second);

    boot();
    const third = makeStuffAtPath(() => new Locker(), RACK);
    await PersistableApi.materialize(third);
    expect(third.getContents()).toEqual([]);
    expect(third.heldGoods).toEqual([]);
  });
});
