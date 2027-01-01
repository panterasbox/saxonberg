/**
 * ⭐ Broken glass left where things are kept is still there after a restart,
 * still a broken bottle, and still on the record of whoever let it fall.
 */
import '../../../../test-bootstrap';
import { withSaveMany } from '../../persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Locker from '../../../platform/thing/Locker';
import TemplateApplier from '../../../platform/idea/TemplateApplier';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import { Document } from '../../persistence/Document';
import { Quantity } from '../../quantity';
import { ChattelApi } from '../../../api/chattel';
import { ContainmentApi } from '../../../api/containment';
import { ParcelApi } from '../../../api/parcel';
import Shards from '../../../platform/thing/Shards';
import { PersistableApi } from '../../../api/persistable';
import { StuffApi } from '../../../api/stuff';
import { WorldClockApi } from '../../../api/worldclock';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';

const FLOOR = '/w/store/kept';
const GLASS = '/nature/thing/broken-glass';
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
  vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => makeStuffAtPath(() => new Shards(), path)) as never);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('what somebody left on a kept floor', () => {
  it('⭐ comes back as what it was, and whose', async () => {
    const host = '/platform/agent/Avatar/host';
    const first = makeStuffAtPath(() => new Locker(), FLOOR);
    const left = makeStuffAtPath(() => new Shards(), GLASS);
    left.setStanding(true);
    left.setBrokenFrom('bottle');
    left.placedBy = host;
    ContainmentApi.move(left, first);
    await PersistableApi.capture(first);

    boot();
    const second = makeStuffAtPath(() => new Locker(), FLOOR);
    await PersistableApi.materialize(second);
    const [back, more] = second.getContents() as unknown as Shards[];
    expect(more).toBeUndefined();
    expect(back).toBeInstanceOf(Shards);
    expect([back!.getPlacedBy(), back!.getBrokenFrom(), back!.isStanding()]).toEqual([host, 'bottle', true]);
  });
});
