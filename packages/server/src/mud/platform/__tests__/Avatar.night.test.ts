/**
 * ⭐⭐ Logout is a night (sleep D11–D14) — the wake reconcile, billed at the
 * return by the shipped clocks: under the blip nothing; a body that does not
 * sleep, out of time; else at most one night asleep where it lies, the time
 * past it as basal food and water down to a floor, never dying.
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Avatar from '../agent/PrimaryAvatar';
import Species from '../../lib/species/Species';
import Fauna from '../../lib/species/Fauna';
import Condition from '../idea/Condition';
import WorldClockRegistry from '../idea/registry/WorldClockRegistry';
import { StuffApi } from '../../api/stuff';
import { AppApi } from '../../api/app';
import { WorldClockApi } from '../../api/worldclock';
import { Quantity } from '../../lib/quantity';
import { TemplatePaths } from '../../lib/paths';
import { SLEEP_RESERVE_KEY } from '../../lib/reserve/Reserved';
import { makeStuff, makeStuffAtPath, stampTemplatePathForTest } from '../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { standShippedConditions } from '../../lib/vitals/__tests__/conditions';

const HOUR = 3600;
let now = 0;
let seq = 0;

/** What the wake reconcile reads and writes, reached as the test's seam. */
interface Night {
  wakeFromAbsence(): void;
  settleToLeaving(leftAtS: number): void;
  _leftAtS: number;
  _nightLine: string | null;
}

/** The test's seam onto the wake reconcile's private members. */
const n = (a: Avatar): Night => a as unknown as Night;

function body(opts: { sleeps?: boolean } = {}): Avatar {
  const a = makeStuff(() => new Avatar());
  (a as unknown as { playerId: string }).playerId = `night-${seq}`;
  // A kind that does not sleep composes no `Sleep` (species W1): the base.
  const species = makeStuff(() => (opts.sleeps === false ? new Species() : new Fauna()));
  stampTemplatePathForTest(species, `/nature/idea/species/test/night-${seq++}`);
  a.setSpecies(species);
  a.setLifecycleState('alive');
  a.reconcileMetabolism(); // first touch seeds the stamp
  return a;
}

const pct = (a: Avatar, key: string): number => a.getReserve(key)!.current.rawValue();

describe('logout is a night', () => {
  beforeEach(async () => {
    await standShippedConditions();
    installV1QuantityMarshallers();
    if (!StuffApi.findByTemplatePath(TemplatePaths.dormancyAsleep)) {
      const c = makeStuff(() => new Condition());
      c.setSignature([{ kind: 'sleep' }] as never);
      stampTemplatePathForTest(c, TemplatePaths.dormancyAsleep);
    }
    makeStuffAtPath(() => new WorldClockRegistry(), '/platform/idea/registry/WorldClockRegistry');
    now = Math.ceil(WorldClockApi.getNow().rawValue() / 86_400) * 86_400 + 22 * HOUR;
    vi.spyOn(WorldClockApi, 'getNow').mockImplementation(() => Quantity.of(now, 's'));
    vi.spyOn(AppApi, 'setting').mockImplementation(() => '');
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('under the blip the body resumes exactly as saved — awake, told nothing', () => {
    const a = body();
    n(a)._leftAtS = now;
    now += 1800;
    n(a).wakeFromAbsence();
    expect(a.isSleeping()).toBe(false);
    expect(n(a)._nightLine).toBeNull();
  });

  it('an 8-hour absence is a night: lying down, the sleep refilled, told how it went', () => {
    const a = body();
    a.adjustReserve(SLEEP_RESERVE_KEY, Quantity.of(-80, '%'));
    n(a)._leftAtS = now;
    now += 8 * HOUR;
    n(a).wakeFromAbsence();
    expect(a.getPosture()).toBe('lie');
    expect(a.isSleeping()).toBe(false); // woken at the return
    // ⭐ The floor (1) at the night's heat: a unit world's air is the body's
    // own 310 K, so the sleeper sweats — *too warm*, × 0.8 — and 8 h refill
    // 12.5 %/h × 0.8 / 2 (the shipped bed) = 40 points: 20 → 60. (This read
    // `> 60` and passed by the float noise of 480 sliced steps; organism-sleep
    // integrates the night in one closed step, which lands on 60 exactly.)
    expect(pct(a, SLEEP_RESERVE_KEY)).toBeCloseTo(60, 6);
    expect(n(a)._nightLine).toMatch(/You slept badly — on the ground, too warm/);
    expect(n(a)._leftAtS).toBe(now);
  });

  it('⭐ a night is well, all right or badly slept: the cushions, a bedroll and straw are all right', () => {
    const nightAt = (quality: number, reasons: string[]): string | null => {
      const a = body();
      vi.spyOn(a, 'restRead').mockReturnValue({ quality, reasons } as never);
      n(a)._leftAtS = now;
      now += 8 * HOUR;
      n(a).wakeFromAbsence();
      return n(a)._nightLine;
    };
    expect(nightAt(1.5, [])).toBe('You slept well.');
    expect(nightAt(1.4, [])).toBe('You slept all right.');
    // An armchair, or beside a fire, and the bare ground.
    expect(nightAt(1.2, [])).toBe('You slept badly — restlessly.');
    expect(nightAt(1.0, ['ground'])).toBe('You slept badly — on the ground.');
  });

  it('thirty days away: exactly the floor, one night, alive and not dying', () => {
    const a = body();
    n(a)._leftAtS = now;
    now += 30 * 24 * HOUR;
    n(a).wakeFromAbsence();
    expect(pct(a, 'satiation')).toBeCloseTo(15, 0);
    expect(pct(a, 'hydration')).toBeCloseTo(15, 0);
    expect(a.getConsciousness()).toBe('conscious');
    expect(a.isDying()).toBe(false);
  });

  it('a parched body and a night: not dying, the dwell cleared', () => {
    const a = body();
    a.adjustReserve('hydration', Quantity.of(-100, '%'));
    n(a)._leftAtS = now;
    now += 10 * HOUR;
    n(a).wakeFromAbsence();
    expect(a.isDying()).toBe(false);
    expect(pct(a, 'hydration')).toBeGreaterThanOrEqual(14.9);
    const dwell = a.getConditions().find((c) => c.kind === 'affliction' && c.templatePath === TemplatePaths.metabolismDehydration);
    if (dwell && dwell.kind === 'affliction') expect(dwell.elapsed).toBe(0);
  });

  it('a body that does not sleep is out of time: its clocks shift, nothing is billed', () => {
    const a = body({ sleeps: false });
    const sat = pct(a, 'satiation');
    n(a)._leftAtS = now;
    now += 3 * 24 * HOUR;
    n(a).wakeFromAbsence();
    expect(a.isSleeping()).toBe(false);
    a.reconcileMetabolism();
    expect(pct(a, 'satiation')).toBeCloseTo(sat, 1);
  });

  it('a drop: the held window is wound out at the leaving, and the night counts from the drop', () => {
    const a = body();
    a.adjustReserve(SLEEP_RESERVE_KEY, Quantity.of(-80, '%'));
    n(a)._leftAtS = now; // the drop
    now += 24 * HOUR; // two real hours held: the window ends, the body retires
    n(a).settleToLeaving(n(a)._leftAtS);
    now += 10 * 60; // back ten minutes after the retire
    n(a).wakeFromAbsence();
    // A full night's refill (8 h at the floor's quality, × 0.8 too warm, as
    // above: 20 → 60), not ten minutes' (≈ 20.8).
    expect(pct(a, SLEEP_RESERVE_KEY)).toBeCloseTo(60, 6);
  });

  it("⭐ off stage is a night too (an NPC's return): slept elsewhere in a bed, woken where it stands", () => {
    // The night is Character's, so this body stands in for any person.
    const a = body();
    a.adjustReserve(SLEEP_RESERVE_KEY, Quantity.of(-90, '%'));
    a.reconcileMetabolism(); // cursors at the moment it left the story
    const away = 16 * HOUR;
    now += away;
    // Cast-in-winter's walk has moved its clocks (out of time); the return
    // adds the night's sleep.
    a.onReturnedToStory(away);
    expect(pct(a, SLEEP_RESERVE_KEY)).toBeGreaterThan(99); // a full night in a bed of its own
    expect(a.getPosture()).toBe('stand'); // it woke where it came back
    expect(a.isSleeping()).toBe(false);
  });

  it('⚠ a record from before this build (no leftAtS) bills its absence as a night from its own last stamp', () => {
    const a = body();
    n(a)._leftAtS = 0; // what an old record restores as
    now += 20 * 24 * HOUR; // away since before the deploy
    n(a).wakeFromAbsence();
    expect(pct(a, 'satiation')).toBeCloseTo(15, 0); // the floor, not starving
    expect(a.isDying()).toBe(false);
    expect(n(a)._nightLine).toMatch(/You slept/);
  });
});

