/**
 * ⭐ Acting in the world mints no standing (floor D28): the dispatch tap that
 * turned a command into a participation bucket is gone, and so is the labor
 * tap that routed it to a place's author. A dispatch still FIRES — a
 * settling ship counts the acts aboard her — but neither ledger gets a row,
 * while the event's receive side stays locked (floor D35). And the
 * participation pass still runs one at a time.
 *
 * EventApi is wired with a transient `EventRegistry`; Mongo is faked with an
 * in-memory collection; the recompute scheduler is stubbed so the warm
 * leaves no real timer.
 */

import "../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ConsumerApi } from '../../../../api/consumer';
import { EventApi } from '../../../../api/event';
import EventRegistry from '../../registry/EventRegistry';
import { StuffApi } from '../../../../api/stuff';
import ParticipationStandings from '../../standings/ParticipationStandings';
import ProducerStandings from '../../standings/ProducerStandings';
import { makeStuffAtPath, asSystem } from '../../../../lib/security/__tests__/test-setup';
import { Stuff } from '../../../../lib/stuff/Stuff';
import { Idea } from '../../../../lib/stuff/Idea';
import { AppSettings } from '../../../../lib/config/AppSettings';
import { WorldClockApi } from '../../../../api/worldclock';
import { ScheduleApi } from '../../../../api/schedule';
import type { ScheduleHandle } from '../../../../api/schedule';
import { PersistenceManager } from '../../../../../backend/PersistenceManager';
import { CommandDispatchedEvent } from '../../../../lib/events/CommandDispatchedEvent';

let store: Map<string, Record<string, unknown>>;
let idCounter = 0;

async function makeRegistry(): Promise<void> {
  const reg = await StuffApi.create(() => {
    const r = new EventRegistry();
    Stuff._stampTemplatePath(r, '/platform/idea/registry/EventRegistry');
    return r;
  });
  StuffApi.unregister(reg);
  StuffApi.register(reg);
  EventApi._setRegistryForTesting(reg);
}

async function flush(): Promise<void> {
  // The tap handler is fire-and-forget; settle past the macrotask boundary.
  await new Promise((r) => setTimeout(r, 0));
  await new Promise((r) => setTimeout(r, 0));
}

const PRIMARY = '/platform/agent/PrimaryAvatar';

/**
 * Mint a registered Stuff of `lineage` (its template row) carrying the
 * minted `identity` — the shape the clone pipeline stamps on a player's
 * body (D17: lineage and identity apart). An auto-assigned, distinct stuffId.
 */
async function mint(lineage: string | null, identity?: string): Promise<Stuff> {
  return StuffApi.create(() => {
    const s = new Idea();
    Stuff._stampTemplatePath(s, lineage);
    if (identity) Stuff._stampIdentityPath(s, identity);
    return s;
  });
}

function fireDispatch(subjectId: string, commandId: string): void {
  EventApi.fire(
    new CommandDispatchedEvent({
      subjectId,
      commandId,
      at: 4242,
      realAt: 1_000_000,
    })
  );
}

beforeEach(async () => {
  store = new Map();
  idCounter = 0;
  StuffApi.clearAll();
  EventApi._clearAllForTesting();
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'find').mockImplementation(
    async (_col: string, query: Record<string, unknown>) =>
      [...store.values()].filter((d) =>
        Object.entries(query).every(([k, v]) => d[k] === v)
      ) as never
  );
  vi.spyOn(pm, 'save').mockImplementation(
    async (_col: string, doc: Record<string, unknown>) => {
      const id = (doc._id as string | undefined) ?? `id-${idCounter++}`;
      store.set(id, { ...doc, _id: id });
      return id;
    }
  );
  vi.spyOn(pm, 'saveMany').mockImplementation(async (_col: string, writes) => {
    for (const w of writes) store.set(`id-${idCounter++}`, { ...w.doc });
    return writes.length;
  });
  WorldClockApi._setNowProviderForTesting(() => 4242);
  vi.spyOn(ScheduleApi, 'recurring').mockReturnValue({
    id: 'test-handle',
  } as unknown as ScheduleHandle);
  const s = new AppSettings();
  s.setValue('participation.bucketSeconds', '600');
  await s.save();
  await AppSettings.warm();
  await makeRegistry();
});

afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
  AppSettings._resetForTesting();
});

/**
 * Arm the dispatch lock + recompute schedule the way production does
 * since the boot() retirement: the ParticipationStandings singleton's
 * warm (its template stamp is what the widened Logic gate admits).
 */
async function bootConsumer(): Promise<void> {
  const s =
    StuffApi.findByTemplatePath<ParticipationStandings>(
      '/platform/idea/standings/ParticipationStandings',
    ) ??
    makeStuffAtPath(
      () => new ParticipationStandings(),
      '/platform/idea/standings/ParticipationStandings',
    );
  await s.warm();
}

/** Warm the labor standings singleton the way production does. */
async function bootProducer(): Promise<void> {
  const s =
    StuffApi.findByTemplatePath<ProducerStandings>('/platform/idea/standings/ProducerStandings') ??
    makeStuffAtPath(() => new ProducerStandings(), '/platform/idea/standings/ProducerStandings');
  await s.warm();
}

describe('acting in the world writes no standing (floor D28)', () => {
  it('⭐ a dispatch writes no participation_events and no producer_events row', async () => {
    await bootConsumer();
    await bootProducer();
    const giver = await mint(PRIMARY, '/platform/agent/Avatar/p1');
    fireDispatch(giver.stuffId, 'cmd-1');
    fireDispatch(giver.stuffId, 'cmd-2');
    await flush();
    const ledgers = [...store.values()].filter((d) => 'bucket' in d);
    expect(ledgers).toEqual([]);
    expect(await asSystem(() => ConsumerApi.eventsFor('/platform/agent/Avatar/p1'))).toHaveLength(0);
  });

  it('the event stays receive-locked: a class that is not its listener cannot subscribe (D35)', async () => {
    await bootConsumer();
    class Snoop extends Idea {
      listen(): void {
        EventApi.on(CommandDispatchedEvent.KIND, () => undefined);
      }
    }
    const snoop = makeStuffAtPath(() => new Snoop(), '/test/snoop');
    expect(() => snoop.listen()).toThrow();
  });
});

describe('the scheduled recompute runs one pass at a time (ceramics drive, run 32)', () => {
  it('⚠ a fire while a pass is still running is skipped — passes never stack on the pool', async () => {
    let fire: (() => void) | null = null;
    vi.spyOn(ScheduleApi, 'recurring').mockImplementation(((_ms: number, fn: () => void) => {
      fire = fn;
      return { id: 'test-handle' } as unknown as ScheduleHandle;
    }) as never);
    await bootConsumer();
    expect(fire).not.toBeNull();

    // Hold the pass at its first read: the event log.
    let release: () => void = () => undefined;
    const held = new Promise<void>((r) => (release = r));
    const pm = PersistenceManager.get();
    const logReads: string[] = [];
    const realFind = pm.find.bind(pm);
    vi.spyOn(pm, 'find').mockImplementation((async (c: string, q: Record<string, unknown>) => {
      // A pass's read (the whole log, or the changed subjects) — not an
      // append's {subject, bucket} dedup.
      if (c === 'participation_events' && !('bucket' in q)) {
        logReads.push(c);
        await held;
      }
      return realFind(c, q);
    }) as never);

    fire!();
    fire!();
    fire!();
    await flush();
    expect(logReads).toHaveLength(1);

    release();
    await flush();
    // Nothing changed since: a fire reads nothing (db-performance W3).
    fire!();
    await flush();
    expect(logReads).toHaveLength(1);
    // A row is written (the harness's append): the next fire reads the log again.
    await ConsumerApi.append({ subject: '/platform/agent/Avatar/p9', realAt: 1_000_000 });
    await flush();
    fire!();
    await flush();
    expect(logReads).toHaveLength(2);
  });
});
