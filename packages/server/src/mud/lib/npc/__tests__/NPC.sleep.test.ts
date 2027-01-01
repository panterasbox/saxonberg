/**
 * ⭐ A person on stage answers tiredness (organism-sleep D14, D15, D17, D18).
 *
 * - the band by level, and idle outside the rule (drowsy at 14:00);
 * - idle on watch, and a malformed watch throws;
 * - thirst outranks sleep at an equal band;
 * - the three rungs: on a host that takes lying · the first free bed in a
 *   place it may use (a routine's place among them) · the ground, with the
 *   rough sleeper's diagnostic once a game day;
 * - the bout, and the wake at its end.
 *
 * The verbs are stubbed: `forceCommand` records the line and does what the
 * verb would to the posture, so what this file proves is the CHOICE — the
 * verbs themselves are the drive's.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NPC } from '../NPC';
import Species from '../../species/Species';
import Fauna from '../../species/Fauna';
import Condition from '../../../platform/idea/Condition';
import Furniture from '../../../platform/thing/Furniture';
import { Template } from '../../stuff/Template';
import { SLEEP_RESERVE_KEY } from '../../reserve/Reserved';
import { StuffApi } from '../../../api/stuff';
import { AppApi } from '../../../api/app';
import { WorldClockApi } from '../../../api/worldclock';
import { ContainmentApi } from '../../../api/containment';
import { DiagnosticApi } from '../../../api/diagnostics';
import { Quantity } from '../../quantity';
import { TemplatePaths } from '../../paths';
import { Postures } from '../../slot/Postured';
import { Idea } from '../../stuff/Idea';
import { ContainerMixin } from '../../spatial/Container';
import { WaterDrawableMixin, type WaterDrawAnswer } from '../../bulk/WaterDrawable';
import { DefaultCalendar } from '../../time/DefaultCalendar';
import { makeStuff, makeStuffAtPath, stampTemplatePathForTest } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import WorldClockRegistry from '../../../platform/idea/registry/WorldClockRegistry';
import { standShippedConditions } from '../../vitals/__tests__/conditions';
import type { Stuff } from '../../stuff/Stuff';
import BusinessEntity from '../../../platform/idea/Business';
import { BankingApi } from '../../../api/banking';

const HOUR = 3600;
const DAY = 86_400;

class TestRoom extends ContainerMixin(Idea) {}

/** A water source whose answer the test sets: holding water, or empty. */
class TestBasin extends WaterDrawableMixin(Furniture) {
  public holding = false;
  public override async drawWaterFor(): Promise<WaterDrawAnswer> {
    if (!this.holding) return { ok: false, reason: 'no-water' } as WaterDrawAnswer;
    return { ok: true, source: this, draw: { materialPath: '/nature/idea/material/water', temperatureK: 285 } } as never;
  }
}

let seq = 0;

describe('a person on stage answers tiredness', () => {
  let now: number;
  let midnight: number;

  beforeEach(async () => {
    await standShippedConditions();
    installV1QuantityMarshallers();
    if (!StuffApi.findByTemplatePath(TemplatePaths.dormancyAsleep)) {
      const c = makeStuff(() => new Condition());
      c.setSignature([{ kind: 'sleep' }] as never);
      stampTemplatePathForTest(c, TemplatePaths.dormancyAsleep);
    }
    makeStuffAtPath(() => new WorldClockRegistry(), '/platform/idea/registry/WorldClockRegistry');
    midnight = Math.ceil(WorldClockApi.getNow().rawValue() / DAY) * DAY + DAY;
    now = midnight + 23 * HOUR;
    vi.spyOn(WorldClockApi, 'getNow').mockImplementation(() => Quantity.of(now, 's'));
    vi.spyOn(AppApi, 'setting').mockImplementation(() => '');
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  const at = (hour: number): void => {
    now = midnight + hour * HOUR;
  };

  function person(opts: { read?: boolean } = {}): { p: NPC; lines: string[] } {
    const s = makeStuff(() => new Fauna());
    s.setCircadianBand('diurnal');
    s.setSleepNeed(8);
    s.setSleepBout(8);
    s.setSleepDepth('deep');
    stampTemplatePathForTest(s, `/nature/idea/species/test/npc-sleep-${seq++}`);
    const p = makeStuffAtPath(() => new NPC(), `/test/npc-sleep/agent/hand-${seq++}`) as NPC;
    p.setSpecies(s);
    p.setLifecycleState('alive');
    if (opts.read !== false) p.reconcileSleep();
    const lines: string[] = [];
    vi.spyOn(p, 'forceCommand').mockImplementation(async (line: string) => {
      lines.push(line);
      if (line.startsWith('lie')) p.setPosture(Postures.Lie);
      if (line === 'sleep') p.fallAsleep();
      return { ok: true } as never;
    });
    return { p, lines };
  }

  const level = (p: NPC): number => {
    const r = p.reserves[SLEEP_RESERVE_KEY]!;
    return (r.currentValue / r.capacityValue) * 100;
  };
  const setLevel = (p: NPC, pct: number): void => {
    p.reconcileSleep();
    p.adjustReserve(SLEEP_RESERVE_KEY, Quantity.of(pct - level(p), '%'));
  };

  function bed(room: Stuff, quality = 2): Furniture {
    const b = makeStuff(() => new Furniture());
    b.setFixedInPlace(false);
    b.setKeywords(['bed']);
    b.setRestQuality(quality);
    b.setStaticSlots([{ name: 'lie:1', accepts: 'SlottableMixin', capacity: 1, postures: ['lie'] }] as never);
    ContainmentApi.move(b as never, room as never);
    return b;
  }

  it('the band by level; idle outside the rule (drowsy at 14:00)', () => {
    const { p } = person();
    setLevel(p, 60);
    expect(p.discomfort('sleep').band).toBe('wanted');
    expect(p.discomfort('sleep').because).toBe('goes to bed');
    setLevel(p, 30);
    expect(p.discomfort('sleep').band).toBe('pressing');
    setLevel(p, 5);
    expect(p.discomfort('sleep').band).toBe('critical');
    at(14);
    setLevel(p, 60);
    expect(p.discomfort('sleep').band).toBe('idle');
  });

  it('⭐ stood up with a thing to carry, it is as new four days on as one with nothing, and lives from there', async () => {
    const { p } = person({ read: false });
    // What the taking up of a card, a brush or a billhook asks: can it carry this?
    vi.spyOn(Template, '_stageEntries').mockImplementation(async () => void p.getReserve('endurance'));
    await p.applyProps(['/platform/thing/issued/PaymentCard']);
    now += 4 * DAY;
    // The order a beat asks in: tiredness sends it to bed, and going to bed reads its food and water.
    expect(p.discomfort('sleep').band).toBe('idle');
    const left = (): number[] => ['hydration', 'satiation'].map((k) => p.getReserve(k)!.current.rawValue());
    expect(left()).toEqual([100, 100]);
    now += DAY;
    expect(left().every((n) => n < 60)).toBe(true);
  });

  it('a person with a home yawns, and heads off home', () => {
    const { p } = person();
    p.setPresence({ offShift: '/test/npc-sleep/place/cottage' });
    setLevel(p, 60);
    expect(p.discomfort('sleep').because).toBe('yawns, and heads off home');
  });

  it('on watch it is idle; a malformed watch throws', () => {
    const { p } = person();
    const weekday = DefaultCalendar.singleton().decompose(Quantity.of(now, 's')).weekday;
    p.setWatch([{ days: [weekday], hours: [22, 6] }]);
    setLevel(p, 5);
    expect(p.onWatch(now)).toBe(true);
    expect(p.discomfort('sleep').band).toBe('idle');
    at(24 + 3); // the small hours of the next day: still the night window
    expect(p.onWatch(now)).toBe(true);
    at(24 + 7);
    expect(p.onWatch(now)).toBe(false);
    expect(() => p.setWatch([{ days: [1], hours: [22] }])).toThrow(/malformed/);
    expect(() => p.setWatch('nights')).toThrow();
  });

  it('thirst outranks sleep at an equal band', () => {
    const { p } = person();
    setLevel(p, 60);
    p.adjustReserve('hydration', Quantity.of(40 - (p.reserves.hydration!.currentValue / p.reserves.hydration!.capacityValue) * 100, '%'));
    expect(p.worstDiscomfort()?.kind).toBe('thirst');
  });

  it('rung 1: resting on a host that takes lying, it lies there and sleeps a bout', async () => {
    const { p, lines } = person();
    const room = makeStuff(() => new TestRoom());
    const b = bed(room);
    ContainmentApi.move(p as never, room as never);
    vi.spyOn(p, 'currentRest').mockReturnValue({ phrase: 'on the bed', host: b as never });
    setLevel(p, 30);
    expect(await p.seeTo('sleep')).toBe(true);
    expect(lines).toEqual([`lie #${b.stuffId}`, 'sleep']);
    expect(p.isSleeping()).toBe(true);
    expect(p.sleepNextAtS).toBe(now + 8 * HOUR);
  });

  it('rung 1 is a bed it rests on, never the floor it stands on (found by the drive)', async () => {
    const { p, lines } = person();
    const room = makeStuff(() => new TestRoom());
    const floor = bed(room, 1); // takes lying, rests no better than the ground
    ContainmentApi.move(p as never, room as never);
    vi.spyOn(p, 'currentRest').mockReturnValue({ phrase: 'on the floor', host: floor as never });
    vi.spyOn(DiagnosticApi, 'record').mockImplementation(() => undefined as never);
    setLevel(p, 30);
    expect(await p.seeTo('sleep')).toBe(true);
    expect(lines).toEqual(['lie', 'sleep']);
  });

  it('rung 2: the first free bed in a place its routine calls it to (D15)', async () => {
    const { p, lines } = person();
    const room = makeStuffAtPath(() => new TestRoom(), '/test/npc-sleep/place/loft');
    bed(room, 1); // no better than the ground: not a bed
    const b = bed(room);
    ContainmentApi.move(p as never, room as never);
    vi.spyOn(p, 'calledToAt').mockReturnValue('/test/npc-sleep/place/loft');
    setLevel(p, 30);
    expect(await p.answerFor('sleep')).toBe(b);
    const record = vi.spyOn(DiagnosticApi, 'record');
    expect(await p.seeTo('sleep')).toBe(true);
    expect(lines).toEqual([`lie #${b.stuffId}`, 'sleep']);
    expect(record).not.toHaveBeenCalled();
  });

  it('a bed whose free slot this body may not take is no bed (found by the drive)', async () => {
    const { p } = person();
    const room = makeStuffAtPath(() => new TestRoom(), '/test/npc-sleep/place/bathhouse');
    const tub = bed(room);
    ContainmentApi.move(p as never, room as never);
    vi.spyOn(p, 'calledToAt').mockReturnValue('/test/npc-sleep/place/bathhouse');
    vi.spyOn(tub, 'canOccupy').mockReturnValue(false);
    setLevel(p, 30);
    expect(await p.answerFor('sleep')).toBeNull();
  });

  it('a refused lie on a bed does not ask for sleep standing; it falls to the ground', async () => {
    const { p, lines } = person();
    const room = makeStuffAtPath(() => new TestRoom(), '/test/npc-sleep/place/loft2');
    const b = bed(room);
    ContainmentApi.move(p as never, room as never);
    vi.spyOn(p, 'calledToAt').mockReturnValue('/test/npc-sleep/place/loft2');
    vi.spyOn(DiagnosticApi, 'record').mockImplementation(() => undefined as never);
    (p.forceCommand as unknown as { mockImplementation(f: (l: string) => Promise<never>): void }).mockImplementation(
      async (line: string) => {
        lines.push(line);
        if (line === 'lie') p.setPosture(Postures.Lie); // the bed's `lie #id` is refused
        if (line === 'sleep') p.fallAsleep();
        return { ok: true } as never;
      },
    );
    setLevel(p, 30);
    expect(await p.seeTo('sleep')).toBe(true);
    expect(lines).toEqual([`lie #${b.stuffId}`, 'lie', 'sleep']);
  });

  it('rung 3: no bed anywhere — the ground, and the diagnostic once a game day', async () => {
    const { p, lines } = person();
    const room = makeStuff(() => new TestRoom());
    ContainmentApi.move(p as never, room as never);
    const record = vi.spyOn(DiagnosticApi, 'record').mockImplementation(() => undefined as never);
    setLevel(p, 30);
    expect(await p.seeTo('sleep')).toBe(true);
    expect(lines).toEqual(['lie', 'sleep']);
    await vi.waitFor(() => expect(record).toHaveBeenCalledTimes(1));
    expect(record.mock.calls[0]![0]).toMatchObject({ severity: 'warning' });
    p.wake('self');
    await p.seeTo('sleep');
    await new Promise((r) => setTimeout(r, 10));
    expect(record).toHaveBeenCalledTimes(1);
  });

  it('the bout ends in waking', async () => {
    const { p } = person();
    const room = makeStuff(() => new TestRoom());
    ContainmentApi.move(p as never, room as never);
    vi.spyOn(DiagnosticApi, 'record').mockImplementation(() => undefined as never);
    setLevel(p, 30);
    await p.seeTo('sleep');
    expect(p.isSleeping()).toBe(true);
    at(23 + 4);
    p.reconcileSleep();
    expect(p.isSleeping()).toBe(true);
    at(23 + 8);
    p.reconcileSleep();
    expect(p.isSleeping()).toBe(false);
    expect(level(p)).toBeGreaterThan(30);
  });

  it('woken, it gets up out of the bed and goes back to work (found by the regression drives)', async () => {
    const { p, lines } = person();
    (p.forceCommand as unknown as { mockImplementation(f: (l: string) => Promise<never>): void }).mockImplementation(
      async (line: string) => {
        lines.push(line);
        if (line.startsWith('lie')) p.setPosture(Postures.Lie);
        if (line === 'stand') p.setPosture(Postures.Stand);
        if (line === 'sleep') p.fallAsleep();
        return { ok: true } as never;
      },
    );
    const room = makeStuff(() => new TestRoom());
    const b = bed(room);
    ContainmentApi.move(p as never, room as never);
    vi.spyOn(p, 'currentRest').mockReturnValue({ phrase: 'on the bed', host: b as never });
    setLevel(p, 30);
    expect(p.isAwayFending()).toBe(false);
    await p.seeTo('sleep');
    at(23 + 8);
    p.reconcileSleep();
    expect(p.isSleeping()).toBe(false);
    // Awake, still lying in the bed: it is away from its post until it rises.
    expect(p.getPosture()).toBe(Postures.Lie);
    expect(p.isAwayFending()).toBe(true);
    expect(await p.returnFromFending()).toBe(true);
    expect(lines[lines.length - 1]).toBe('stand');
    expect(p.getPosture()).toBe(Postures.Stand);
    expect(p.isAwayFending()).toBe(false);
    expect(await p.returnFromFending()).toBe(false);
  });

  it('woken cold, it gets up as it sees to the cold — one act, not a beat of its own', async () => {
    const { p, lines } = person();
    (p.forceCommand as unknown as { mockImplementation(f: (l: string) => Promise<never>): void }).mockImplementation(
      async (line: string) => {
        lines.push(line);
        if (line.startsWith('lie')) p.setPosture(Postures.Lie);
        if (line === 'stand') p.setPosture(Postures.Stand);
        if (line === 'sleep') p.fallAsleep();
        return { ok: true } as never;
      },
    );
    const room = makeStuff(() => new TestRoom());
    ContainmentApi.move(p as never, room as never);
    vi.spyOn(DiagnosticApi, 'record').mockImplementation(() => undefined as never);
    setLevel(p, 30);
    await p.seeTo('sleep');
    p.wake('self');
    expect(p.getPosture()).toBe(Postures.Lie);
    // Nothing answers the cold here; it stood all the same, in the same act.
    await p.seeTo('cold');
    expect(lines).toContain('stand');
    expect(p.getPosture()).toBe(Postures.Stand);
    expect(p.isAwayFending()).toBe(false);
  });

  it('#326: thirst is answered by a source that HOLDS water, never an empty vessel', async () => {
    const { p, lines } = person();
    const room = makeStuffAtPath(() => new TestRoom(), '/test/npc-sleep/place/scullery');
    const basin = (holding: boolean): TestBasin => {
      const b = makeStuff(() => new TestBasin());
      b.setKeywords(['basin']);
      b.holding = holding;
      ContainmentApi.move(b as never, room as never);
      return b;
    };
    basin(false);
    ContainmentApi.move(p as never, room as never);
    vi.spyOn(p, 'calledToAt').mockReturnValue('/test/npc-sleep/place/scullery');
    p.adjustReserve('hydration', Quantity.of(20 - (p.reserves.hydration!.currentValue / p.reserves.hydration!.capacityValue) * 100, '%'));
    expect(p.worstDiscomfort()?.kind).toBe('thirst');
    // Only an empty basin: nothing answers, and no drink is tried.
    expect(await p.answerFor('thirst')).toBeNull();
    expect(await p.seeTo('thirst')).toBe(false);
    expect(lines).toEqual([]);
    // A full one beside it is the answer.
    const full = basin(true);
    expect(await p.answerFor('thirst')).toBe(full);
  });

  it('⭐ the station of its seat is a place it may use — an owner kept in the back office drinks there (D11)', async () => {
    const { p } = person();
    const bar = makeStuffAtPath(() => new TestRoom(), '/test/npc-sleep/place/bar');
    const office = makeStuffAtPath(() => new TestRoom(), '/test/npc-sleep/place/office');
    const house = makeStuffAtPath(() => new BusinessEntity(), '/test/npc-sleep/idea/house');
    house.banksAt = BankingApi.defaultCustodianBank();
    house.positions = [{ key: 'owner', label: 'owning', wageRate: 0 }] as never;
    house.operatingLocations = ['/test/npc-sleep/place/bar'];
    house.rosterSlots = [
      { positionKey: 'owner', assignee: p.getTemplatePath()!, station: '/test/npc-sleep/place/office', schedule: [{ days: [0, 1, 2, 3, 4, 5, 6], hours: [0, 24] }] },
    ] as never;
    p.employments = [{ organizationPath: '/test/npc-sleep/idea/house', positionKey: 'owner', status: 'employed', hiredAt: 0, onShiftSince: null }] as never;
    const tap = makeStuff(() => new TestBasin());
    tap.setKeywords(['tap']);
    tap.holding = true;
    ContainmentApi.move(tap as never, office as never);
    ContainmentApi.move(p as never, bar as never);
    vi.spyOn(p, 'calledToAt').mockReturnValue(null);
    expect(await p.answerFor('thirst')).toBe(tap);
  });
});
