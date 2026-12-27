/**
 * What an authored character learns to like outlives a restart, and nobody
 * else's does by this door: an `Extra` is one of many, and a body that keeps its
 * own record keeps its palate there. Mongo is an in-memory map.
 */

import '../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Cast from '../../../platform/agent/Cast';
import Extra from '../../../platform/agent/Extra';
import RecipeCatalogue from '../../../platform/idea/catalogue/RecipeCatalogue';
import SolidFood from '../../../platform/idea/material/SolidFood';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import { MixinApi, type AnyConstructor } from '../../../api/mixin';
import { StuffApi } from '../../../api/stuff';
import { WorldClockApi } from '../../../api/worldclock';
import { buildAllModalities } from '../../perception/modalities/__tests__/test-helpers';
import { Collections } from '../../persistence/Collections';
import { spySaveMany } from '../../persistence/__tests__/pm-fake';
import { Quantity } from '../../quantity';
import { makeStuffAtPath } from '../../security/__tests__/test-setup';
import type { Stuff } from '../../stuff/Stuff';

const TOLLA = '/world/_test/agent/tolla';
const CHEESE = '/x/idea/material/hold-cheese';
const DAY = 86_400;

let store: Map<string, Record<string, unknown>>;
let connected: boolean;
let now: number;
let due: (() => void)[];

beforeEach(() => {
  store = new Map();
  connected = true;
  now = 5000;
  due = [];
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockImplementation(() => connected);
  vi.spyOn(pm, 'find').mockImplementation(async (col: string, query: Record<string, unknown>) =>
    (col === Collections.Palates
      ? [...store.values()].filter((d) => Object.entries(query).every(([k, v]) => d[k] === v)).map((d) => structuredClone(d))
      : []) as never,
  );
  vi.spyOn(pm, 'save').mockImplementation(async (col: string, doc: Record<string, unknown>) => {
    const id = (doc._id as string | undefined) ?? `id-${store.size}`;
    if (col === Collections.Palates) store.set(id, structuredClone({ ...doc, _id: id }));
    return id;
  });
  spySaveMany(pm);
  vi.spyOn(WorldClockApi, 'getNow').mockImplementation(() => Quantity.of(now, 's'));
  vi.spyOn(WorldClockApi, 'after').mockImplementation((_delay, fire) => {
    due.push(fire as () => void);
    return { cancel: () => undefined } as never;
  });
  world();
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

/** What a palate needs about it to have been raised on anything. */
function world(): void {
  buildAllModalities();
  const catalogue = makeStuffAtPath(() => new RecipeCatalogue(), '/platform/idea/catalogue/RecipeCatalogue');
  vi.spyOn(catalogue, 'getRecipeAt').mockReturnValue(null);
  makeStuffAtPath(() => new SolidFood(), CHEESE).setTastes([{ type: 'salty', amount: 20 }]);
}

const settle = () => new Promise((r) => setTimeout(r, 0));

/** A mint: the row's own seeding, then what the world remembers (the clone pipeline's order). */
async function mint<T extends Cast | Extra>(make: () => T, path: string, raisedOn: readonly string[] = []): Promise<{ body: T; status: string }> {
  const body = makeStuffAtPath(make, path);
  await body.seedChildhood(raisedOn);
  const source = MixinApi.getPersistenceContributors(body.constructor as AnyConstructor)
    .map((c) => c.source)
    .find((s) => s?.name === 'palates');
  const outcome = await source!.hydrate(body as unknown as Stuff);
  await settle();
  return { body, status: outcome.status };
}

/** The live world is gone and the records are not. */
function restart(): void {
  StuffApi.clearAll();
  world();
}

describe('⭐⭐ what an NPC learns, it keeps', () => {
  it('a Cast’s tastes, aversions and childhood survive a restart', async () => {
    const { body } = await mint(() => new Cast(), TOLLA, [CHEESE]);
    body.recordExposure([{ type: 'bitter', ou: 9 }], { dish: 'negroni', liked: 0.7, helping: 1 });
    now += 2 * 3600;
    body.recordAversion('oysters', now);
    due.forEach((fire) => fire());
    await settle();
    restart();
    now += 40 * DAY;
    const { body: again, status } = await mint(() => new Cast(), TOLLA, [CHEESE]);
    expect(status).toBe('hydrated');
    expect(again.getExposures()['dish:negroni']).toMatchObject({ n: 1, liked: 0.7 });
    expect(again.getAversions()).toHaveProperty('oysters');
    // The childhood is the first one: its row seeds it afresh at every mint,
    // and it does not start fading over again.
    expect(again.getChildhood()[`dish:${CHEESE}`]!.at).toBe(5000);
    expect(store.size).toBe(1);
  });

  it('an Extra’s do not, and nothing is written for one', async () => {
    const { body, status } = await mint(() => new Extra(), '/world/_test/agent/sentry');
    expect(status).toBe('skipped');
    body.recordExposure([{ type: 'bitter', ou: 9 }], { dish: 'negroni' });
    await settle();
    expect(store.size).toBe(0);
    restart();
    const { body: again } = await mint(() => new Extra(), '/world/_test/agent/sentry');
    expect(again.getExposures()).toEqual({});
  });

  it('nor does a Cast that has eaten nothing have a record', async () => {
    await mint(() => new Cast(), TOLLA);
    expect(store.size).toBe(0);
  });

  it('⭐ a palate whose record could not be read is never written over it', async () => {
    const { body } = await mint(() => new Cast(), TOLLA);
    body.recordExposure([], { dish: 'negroni' });
    await settle();
    restart();
    connected = false;
    const { body: again, status } = await mint(() => new Cast(), TOLLA, [CHEESE]);
    expect(status).toBe('unreachable');
    connected = true;
    again.recordExposure([], { dish: 'martini' });
    await settle();
    expect(Object.keys([...store.values()][0]!.exposures as object)).toEqual(['dish:negroni']);
  });

  it('it is written at most once a game hour, and holds sixty-four things and forty-eight', async () => {
    const { body } = await mint(() => new Cast(), TOLLA);
    const save = vi.mocked(PersistenceManager.get().save);
    save.mockClear();
    for (let i = 0; i < 90; i++) {
      now += 10;
      body.recordExposure([{ type: `w${i}`, ou: 9 }]);
    }
    await settle();
    expect(save).toHaveBeenCalledTimes(1);
    expect(due).toHaveLength(1);
    due[0]!();
    await settle();
    expect(save).toHaveBeenCalledTimes(2);
    expect(Object.keys([...store.values()][0]!.exposures as object)).toHaveLength(64);
    const foods = Array.from({ length: 60 }, (_, i) => `/x/idea/material/food-${i}`);
    for (const path of foods) makeStuffAtPath(() => new SolidFood(), path);
    await body.seedChildhood(foods);
    expect(Object.keys(body.getChildhood())).toHaveLength(48);
  });
});
