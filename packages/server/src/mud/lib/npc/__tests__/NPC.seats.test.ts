/**
 * ⭐⭐ A seat's standing work and kit reach the NPC who holds it
 * (agent-taxonomy D5–D9) — `NPC.reconcileSeats`, the one join.
 *
 * Hand-built hosts: a real `Business`, a real `NPC`, records assigned the
 * way the applier and the persistence spine land them. The duty brains
 * are the deliberation fixtures, so "does the holder do the job" is read
 * off the beat that actually ran, never off a list.
 *
 * ⚠ The kit half stubs `wearGarments` (a unit fixture has no Template
 * store to clone from) and reads its result: what this file proves is the
 * RECORD — worn once, kept across a reconcile, taken off exactly — not
 * the clone-and-seat recipe, which the drive exercises in a live world.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { NPC } from '../NPC';
import { StuffApi } from '../../../api/stuff';
import { BankingApi } from '../../../api/banking';
import { SchedulerApi } from '../../../api/scheduler';
import BusinessEntity from '../../../platform/idea/Business';
import GarmentClass from '../../../platform/thing/equipment/Garment';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { dial, type CandidateDial } from '../../behavior/__tests__/fixtures/probe-candidate';
import type { EmploymentData } from '../../employment/Employment';
import type { PositionData } from '../../employment/Position';
import { Stuff as StuffBase, type Stuff } from '../../stuff/Stuff';
import EventRegistry from '../../../platform/idea/registry/EventRegistry';
import { EventApi } from '../../../api/event';
import { WorldClockApi } from '../../../api/worldclock';
import { Quantity } from '../../quantity';

const WORKS = '/test/seats/idea/works';
const SMITH = '/test/seats/agent/smith';
const OWNER = '/test/seats/agent/owner';
const DUTY = '/lib/behavior/__tests__/fixtures/probe-candidate-nightly';
const OTHER = '/lib/behavior/__tests__/fixtures/probe-candidate-work';

function works(positions: PositionData[], extra: Partial<BusinessEntity> = {}): BusinessEntity {
  const b = makeStuffAtPath(() => new BusinessEntity(), WORKS);
  b.banksAt = BankingApi.defaultCustodianBank();
  b.positions = positions;
  b.operatingLocations = ['/test/seats/place/works'];
  Object.assign(b, extra);
  return b;
}

function npc(path: string = SMITH): NPC {
  return makeStuffAtPath(() => new NPC(), path) as NPC;
}

function record(positionKey: string, status: EmploymentData['status'] = 'employed'): EmploymentData {
  return { organizationPath: WORKS, positionKey, status, hiredAt: 0, onShiftSince: status === 'on-shift' ? 0 : null };
}

const smithSeat = (over: Partial<PositionData> = {}): PositionData => ({
  key: 'smith',
  label: 'working the forge',
  wageRate: 5,
  duties: [{ brain: DUTY, trigger: 'candidate' }],
  ...over,
});

/** Run one beat through the agent's own deliberation; what ran. */
async function beat(n: NPC): Promise<string[]> {
  dial().ran = [];
  await n.fireBeat(DUTY);
  await new Promise((r) => setTimeout(r, 10));
  return [...dial().ran];
}

function brains(n: NPC): string[] {
  return n.getBehaviors().map((b) => b.brain);
}

beforeAll(async () => {
  for (const p of [DUTY, OTHER]) await StuffApi.resolveExport(p, 'brain');
});

/** A durative beat needs the EventRegistry (the deliberation tests' setup). */
async function makeRegistry(): Promise<void> {
  const reg = await StuffApi.create(() => {
    const r = new EventRegistry();
    StuffBase._stampTemplatePath(r, '/platform/idea/registry/EventRegistry');
    return r;
  });
  StuffApi.unregister(reg);
  StuffApi.register(reg);
  EventApi._setRegistryForTesting(reg);
}

beforeEach(async () => {
  await makeRegistry();
  installV1QuantityMarshallers();
  (globalThis as unknown as { __candidateDial: CandidateDial }).__candidateDial = {
    bands: { 'cand-nightly': 'wanted', 'cand-work': 'wanted' },
    ran: [],
    said: [],
  };
});

afterEach(() => {
  vi.restoreAllMocks();
  SchedulerApi._clearAllForTesting();
  StuffApi.clearAll();
});

describe('duties', () => {
  it('⭐ a holder is lent the seat’s duties; an exit takes them back', async () => {
    works([smithSeat()]);
    const n = npc();
    await n.onCreate();
    expect(brains(n)).not.toContain(DUTY);
    n.employments = [record('smith', 'on-shift')];
    await n.reconcileSeats();
    expect(brains(n)).toContain(DUTY);
    expect(await beat(n)).toEqual(['cand-nightly']);
    n.employments = [record('smith', 'fired')];
    await n.reconcileSeats();
    expect(brains(n)).not.toContain(DUTY);
  });

  it('⭐⭐ `while: shift` runs only on shift — with no rewire between', async () => {
    works([smithSeat()]);
    const n = npc();
    await n.onCreate();
    n.employments = [record('smith', 'off-shift')];
    await n.reconcileSeats();
    expect(brains(n)).toContain(DUTY);
    expect(await beat(n)).toEqual([]);
    // The shift flips; nothing reconciles — the gate reads the record.
    n.employments = [record('smith', 'on-shift')];
    expect(await beat(n)).toEqual(['cand-nightly']);
  });

  it('`while: held` runs whether or not the holder is on shift', async () => {
    works([smithSeat({ duties: [{ brain: DUTY, trigger: 'candidate', while: 'held' }] })]);
    const n = npc();
    await n.onCreate();
    n.employments = [record('smith', 'off-shift')];
    await n.reconcileSeats();
    expect(await beat(n)).toEqual(['cand-nightly']);
  });

  it('the person’s own entry of the same key wins; the seat’s is not lent', async () => {
    works([smithSeat()]);
    const n = npc();
    n.behaviors = [{ brain: DUTY, trigger: 'candidate', config: { mine: true } }];
    await n.onCreate();
    n.employments = [record('smith', 'on-shift')];
    await n.reconcileSeats();
    const mine = n.getBehaviors().filter((b) => b.brain === DUTY);
    expect(mine).toEqual([{ brain: DUTY, trigger: 'candidate', config: { mine: true } }]);
  });

  it('re-lending the same work keeps the wiring (its scratch state survives a shift flip)', async () => {
    works([smithSeat()]);
    const n = npc();
    await n.onCreate();
    n.employments = [record('smith', 'on-shift')];
    await n.reconcileSeats();
    const before = n.getBehaviors();
    await n.reconcileSeats();
    expect(n.getBehaviors()).toEqual(before);
  });
});

describe('seatsOf', () => {
  it('one seat; two seats of one house by the roster; nothing once exited', async () => {
    const b = works([smithSeat(), { key: 'keeper', label: 'keeping', wageRate: 0 }], {
      rosterSlots: [
        { positionKey: 'smith', assignee: SMITH, schedule: [] },
        { positionKey: 'keeper', assignee: SMITH, schedule: [] },
      ],
    } as never);
    const n = npc();
    n.employments = [record('smith')];
    expect((await b.seatsOf(n)).map((p) => p.key)).toEqual(['smith', 'keeper']);
    n.employments = [record('smith', 'quit')];
    expect(await b.seatsOf(n)).toEqual([]);
  });
});

describe('cover — `coveredBy: proprietor`', () => {
  /** Pin the clock to a weekday hour (0 = the calendar's first day). */
  function atClock(weekday: number, hour: number): void {
    vi.spyOn(WorldClockApi, 'getNow').mockReturnValue(Quantity.of(weekday * 86_400 + hour * 3_600, 's'));
  }

  it('⭐ the proprietor does a seat’s shift duties only while a rostered holder is absent, and only on shift (culture-language D8)', async () => {
    works(
      [
        { key: 'owner', label: 'owning', wageRate: 0 },
        smithSeat({ key: 'head', coveredBy: 'proprietor' }),
      ],
      {
        appointingAuthority: { kind: 'entity', path: OWNER },
        rosterSlots: [{ positionKey: 'head', assignee: SMITH, schedule: [{ days: [0, 1, 2, 3, 4, 5, 6], hours: [6, 14] }] }],
      } as never,
    );
    const owner = npc(OWNER);
    await owner.onCreate();
    owner.employments = [record('owner', 'off-shift')];
    await owner.reconcileSeats();
    expect(brains(owner)).toContain(DUTY);
    atClock(0, 8); // the holder's slot is on, and the holder is nowhere
    expect(await beat(owner)).toEqual([]); // he is off: inventory waits
    owner.employments = [record('owner', 'on-shift')];
    expect(await beat(owner)).toEqual(['cand-nightly']);
    // The rostered holder comes on: he stops.
    const head = npc(SMITH);
    head.employments = [record('head', 'on-shift')];
    expect(await beat(owner)).toEqual([]);
    // ⭐ Out of the holder's hours nobody is absent: the seat's work waits,
    // and he does not take it up (the rule before D8 covered it 14–6).
    head.employments = [record('head', 'off-shift')];
    atClock(0, 20);
    expect(await beat(owner)).toEqual([]);
  });

  it('a seat with no `coveredBy` is never covered', async () => {
    works([{ key: 'owner', label: 'owning', wageRate: 0 }, smithSeat()], {
      appointingAuthority: { kind: 'entity', path: OWNER },
    } as never);
    const owner = npc(OWNER);
    await owner.onCreate();
    owner.employments = [record('owner', 'on-shift')];
    await owner.reconcileSeats();
    expect(brains(owner)).not.toContain(DUTY);
  });
});

describe('kit', () => {
  /**
   * Stub the clone-and-seat recipe and the body's contents: a hand-built
   * NPC has no body plan to seat anything on, so what it "wears" is the
   * list this keeps.
   */
  function stubWear(n: NPC): { calls: number; worn: Stuff[] } {
    const state = { calls: 0, worn: [] as Stuff[] };
    let id = 0;
    vi.spyOn(n as never as { getContents(): Stuff[] }, 'getContents').mockImplementation(() =>
      state.worn.filter((g) => !g.isDestroyed()),
    );
    (n as unknown as Record<string, unknown>).wearGarments = async (paths: readonly string[]) => {
      state.calls += 1;
      return paths.map(() => {
        const g = makeStuff(() => new GarmentClass()) as unknown as Stuff;
        const mine = `kit-${++id}`;
        vi.spyOn(g as never as { getChattelId(): string }, 'getChattelId').mockReturnValue(mine);
        vi.spyOn(g as never as { stampChattel(): Promise<unknown> }, 'stampChattel').mockResolvedValue({ ok: true });
        state.worn.push(g);
        return g;
      });
    };
    return state;
  }

  it('⭐ worn once at hire, kept across reconciles, taken off exactly at exit', async () => {
    works([smithSeat({ kit: ['/trade/tailoring/thing/field-jacket'] })]);
    const n = npc();
    await n.onCreate();
    const wear = stubWear(n);
    // Something of the person's own, which an exit must not touch.
    const own = makeStuff(() => new GarmentClass()) as unknown as Stuff;
    wear.worn.push(own);

    n.employments = [record('smith', 'employed')];
    await n.reconcileSeats();
    await n.reconcileSeats();
    expect(wear.calls).toBe(1);
    expect(n.seatKit).toEqual({ [`${WORKS}#smith`]: ['kit-1'] });

    n.employments = [record('smith', 'fired')];
    await n.reconcileSeats();
    expect(n.seatKit).toBeNull();
    const left = n.getContents();
    expect(left).toContain(own);
    expect(left).toHaveLength(1);
  });

  it('a recorded kit is not put on again (the restart: the record rides the body)', async () => {
    works([smithSeat({ kit: ['/trade/tailoring/thing/field-jacket'] })]);
    const n = npc();
    n.seatKit = { [`${WORKS}#smith`]: ['kit-restored'] };
    await n.onCreate();
    const wear = stubWear(n);
    n.employments = [record('smith', 'employed')];
    await n.reconcileSeats();
    expect(wear.calls).toBe(0);
  });

  it('a covering proprietor does not put on the covered seat’s kit', async () => {
    works(
      [
        { key: 'owner', label: 'owning', wageRate: 0 },
        smithSeat({ key: 'head', coveredBy: 'proprietor', kit: ['/trade/tailoring/thing/field-jacket'] }),
      ],
      { appointingAuthority: { kind: 'entity', path: OWNER } } as never,
    );
    const owner = npc(OWNER);
    await owner.onCreate();
    const wear = stubWear(owner);
    owner.employments = [record('owner', 'on-shift')];
    await owner.reconcileSeats();
    expect(wear.calls).toBe(0);
  });
});

describe('a row with no behaviors of its own', () => {
  it('⚠ (found by the drive) `behaviors: null` reconciles, and is lent the seat’s work', async () => {
    works([smithSeat()]);
    const n = npc();
    (n as unknown as { behaviors: unknown }).behaviors = null;
    await n.onCreate();
    n.employments = [record('smith', 'on-shift')];
    await n.reconcileSeats();
    expect(n.getBehaviors().map((b) => b.brain)).toContain(DUTY);
  });
});
