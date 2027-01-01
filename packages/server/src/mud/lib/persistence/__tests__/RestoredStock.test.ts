/**
 * ⭐⭐ **Stock is not made twice** (lazy places D15). A thing in a kept room
 * comes back from the room's record with what the record says is in it; its
 * row's own stock is neither made nor destroyed on the way.
 */

import '../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StuffApi } from '../../../api/stuff';
import { ContainmentApi } from '../../../api/containment';
import { PersistableApi } from '../../../api/persistable';
import { AppSettings } from '../../config/AppSettings';
import { attachGraph } from '../../place/__tests__/attachments-fixture';
import { installV1QuantityMarshallers } from './quantity-marshaller-test-helpers';
import { installStore, type Doc } from './backend-store';
import type { Stuff } from '../../stuff/Stuff';
import type { Container } from '../../spatial/Container';
import type PersistentLocation from '../../../platform/place/PersistentLocation';
import { Document } from '../Document';
import type { MixinSlice } from '../PersistenceSlice';

const INN = '/world/_stock';
const ROOM = `${INN}/pantry`;
const JAR = `${INN}/thing/jar`;
const OLIVE = `${INN}/thing/olive`;
const LEMON = `${INN}/thing/lemon`;
const COOK = `${INN}/agent/cook`;

const row = (path: string, cls: string, data: Record<string, unknown> = {}): Doc => ({ path, class: cls, data });
let store: Doc[];

async function world(jarProps: unknown, room: Record<string, unknown> = {}): Promise<void> {
  const kept = store?.filter((d) => 'scope' in d) ?? [];
  StuffApi.clearAll();
  installV1QuantityMarshallers();
  attachGraph();
  store = installStore([
    row(INN, '/platform/idea/zone/CartesianZone'),
    row(ROOM, '/platform/place/PersistentLocation', {
      shortDescription: 'pantry',
      coords: { x: 0, y: 0, z: 0 },
      props: [JAR],
      ...room,
    }),
    row(JAR, '/platform/thing/Chest', { shortDescription: 'jar', ...(jarProps === null ? {} : { props: jarProps }) }),
    row(OLIVE, '/platform/thing/Good', { shortDescription: 'olive' }),
    row(LEMON, '/platform/thing/Good', { shortDescription: 'lemon' }),
    row(COOK, '/platform/agent/Extra', { shortDescription: 'cook' }),
  ]);
  const { PersistenceManager } = await import('./backend-store');
  for (const { _id, ...record } of kept) await PersistenceManager.get().save('holder_snapshots', record as never);
  await AppSettings.warm();
}

const stand = (): Promise<PersistentLocation> => StuffApi.singleton<PersistentLocation>(ROOM);
const named = (host: Stuff & Container, path: string): Array<Stuff & Container> =>
  host.getContents().filter((c) => (c as Stuff).getTemplatePath() === path) as never;
const jarIn = (room: PersistentLocation): Stuff & Container => named(room as never, JAR)[0]!;
const holds = (host: Stuff & Container): number => host.getContents().length;

/** Stand the room again and count what that makes, and destroys, of `path`. */
async function restored(path: string): Promise<{ room: PersistentLocation; made: number; destroyed: number }> {
  const clone = vi.spyOn(StuffApi, 'clone');
  const destruct = vi.spyOn(StuffApi, 'destruct');
  const room = await stand();
  const made = clone.mock.calls.filter(([p]) => p === path).length;
  const destroyed = destruct.mock.calls.filter(([o]) => (o as Stuff).getTemplatePath() === path).length;
  clone.mockRestore();
  destruct.mockRestore();
  return { room, made, destroyed };
}

/** The state the room's record holds for the jar. */
const recordOfJar = (): Record<string, MixinSlice> => {
  const record = store.find((d) => d.scope === ROOM) as unknown as { state: Record<string, { contents?: Array<{ templatePath: string; state: Record<string, MixinSlice> }> }> };
  for (const slice of Object.values(record.state)) {
    const jar = slice.contents?.find((c) => c.templatePath === JAR);
    if (jar) return jar.state;
  }
  throw new Error('no jar on the record');
};

beforeEach(() => {
  store = [];
  Document.setMarshallerResolver(
    () => undefined,
    async () => undefined,
  );
});
afterEach(() => {
  AppSettings._resetForTesting();
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

const TWENTY_FOUR = [{ template: OLIVE, count: 24 }];

describe('a thing restored in a kept room', () => {
  it('⭐⭐ a jar of 24 olives: 24 made and none destroyed', async () => {
    await world(TWENTY_FOUR);
    const first = await stand();
    expect(holds(jarIn(first))).toBe(24);
    await PersistableApi.capture(first);

    await world(TWENTY_FOUR);
    const again = await restored(OLIVE);
    expect(holds(jarIn(again.room))).toBe(24);
    expect({ made: again.made, destroyed: again.destroyed }).toEqual({ made: 24, destroyed: 0 });
  });

  it('⭐ a jar somebody emptied stays empty', async () => {
    await world(TWENTY_FOUR);
    const first = await stand();
    for (const olive of [...jarIn(first).getContents()]) StuffApi.destruct(olive as Stuff);
    await PersistableApi.capture(first);

    await world(TWENTY_FOUR);
    const again = await restored(OLIVE);
    expect(holds(jarIn(again.room))).toBe(0);
    expect({ made: again.made, destroyed: again.destroyed }).toEqual({ made: 0, destroyed: 0 });
  });

  it('⭐ a jar whose record has no word about contents is filled from its row', async () => {
    await world(TWENTY_FOUR);
    const first = await stand();
    await PersistableApi.capture(first);
    const state = recordOfJar();
    for (const [key, slice] of Object.entries(state)) if ('contents' in slice) delete state[key];

    await world(TWENTY_FOUR);
    expect(holds(jarIn((await restored(OLIVE)).room))).toBe(24);
  });

  it('a room with no record at all is born with its stock', async () => {
    await world(TWENTY_FOUR);
    const { room, made, destroyed } = await restored(OLIVE);
    expect(holds(jarIn(room))).toBe(24);
    expect([made, destroyed]).toEqual([24, 0]);
  });

  it('a prop its row gained since it was saved does not appear in it, as before', async () => {
    await world(TWENTY_FOUR);
    await PersistableApi.capture(await stand());

    await world([...TWENTY_FOUR, LEMON]);
    const { room, made, destroyed } = await restored(LEMON);
    expect(named(jarIn(room), LEMON)).toHaveLength(0);
    expect(holds(jarIn(room))).toBe(24);
    // It used to be made and destroyed; now it is never made.
    expect([made, destroyed]).toEqual([0, 0]);
  });

  it('a row with no stock is told nothing, and keeps what was put in it', async () => {
    await world(null);
    const first = await stand();
    ContainmentApi.move(await StuffApi.clone(LEMON), jarIn(first));
    await PersistableApi.capture(first);

    await world(null);
    const clone = vi.spyOn(StuffApi, 'clone');
    const room = await stand();
    expect(clone.mock.calls.find(([p]) => p === JAR)?.[2]).toBeUndefined();
    expect(named(jarIn(room), LEMON)).toHaveLength(1);
  });

  it('the cast of a restored room comes back, once', async () => {
    await world(TWENTY_FOUR, { cast: [COOK] });
    const first = await stand();
    expect(named(first as never, COOK)).toHaveLength(1);
    await PersistableApi.capture(first);

    await world(TWENTY_FOUR, { cast: [COOK] });
    const { room, made, destroyed } = await restored(COOK);
    expect(named(room as never, COOK)).toHaveLength(1);
    expect([made, destroyed]).toEqual([1, 0]);
  });
});
