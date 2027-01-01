/**
 * ⭐ Sleep pressure (sleep D7, D8) — the played body's `sleep` reserve on its
 * own clock (organism-sleep D2, `SleepRegulation.reconcileSleep`). The constraints the dials are FOR, pinned:
 *
 * - a diurnal body awake from dawn reads `weary` at dusk-plus (16 h) and
 *   is at 0 by the next dawn (24 h), where it reads `exhausted`;
 * - eight hours asleep in the shipped bed (restQuality 2, lying) refill it
 *   from 0 to full; the same eight hours on the bare floor refill less;
 * - a nocturnal body mirrors a diurnal one;
 * - exhaustion slows coupled recovery and nothing else (S7);
 * - a body without the reserve has no word and
 *   an unthrottled recovery; a species that does not sleep, no word.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Creature } from '../../creature/Creature';
import Species from '../../species/Species';
import Fauna from '../../species/Fauna';
import Condition from '../../../platform/idea/Condition';
import { SLEEP_RESERVE_KEY } from '../../reserve/Reserved';
import { StuffApi } from '../../../api/stuff';
import { AppApi } from '../../../api/app';
import { WorldClockApi } from '../../../api/worldclock';
import { Quantity } from '../../quantity';
import { TemplatePaths } from '../../paths';
import { Postures } from '../../slot/Postured';
import { makeStuff, makeStuffAtPath, stampTemplatePathForTest } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import WorldClockRegistry from '../../../platform/idea/registry/WorldClockRegistry';
import { standShippedConditions } from '../../vitals/__tests__/conditions';

const HOUR = 3600;

/** A fed, watered body that integrates every gap; rest quality pinned. */
class Sleeper extends Creature {
  public rest = 1;
  /** A person's pins: its sleep is chosen, never its body's rule (organism-sleep D4). */
  public override sleepsOfItself(): boolean {
    return false;
  }
  protected override currentRestQuality(): number {
    return this.rest;
  }
  protected override basalDrain(stepMin: number): void {
    super.basalDrain(stepMin);
    const sat = this.getReserve('satiation')?.current.rawValue() ?? 0;
    this.adjustReserve('satiation', Quantity.of(80 - sat, '%'));
    const hyd = this.getReserve('hydration')?.current.rawValue() ?? 0;
    this.adjustReserve('hydration', Quantity.of(80 - hyd, '%'));
  }
  /** The `coupledRecovery` gain multiplier, for S7. */
  public throttle(): number {
    return this.sleepThrottle();
  }
}

let seq = 0;

describe('sleep pressure — the played body asks for sleep', () => {
  let clock: ReturnType<typeof vi.spyOn>;
  let now: number;

  beforeEach(async () => {
    await standShippedConditions();
    installV1QuantityMarshallers();
    if (!StuffApi.findByTemplatePath(TemplatePaths.dormancyAsleep)) {
      const c = makeStuff(() => new Condition());
      c.setSignature([{ kind: 'sleep' }] as never);
      stampTemplatePathForTest(c, TemplatePaths.dormancyAsleep);
    }
    makeStuffAtPath(() => new WorldClockRegistry(), '/platform/idea/registry/WorldClockRegistry');
    const base = WorldClockApi.getNow().rawValue();
    // Start at a dawn (06:00).
    now = Math.ceil(base / 86_400) * 86_400 + 6 * HOUR;
    clock = vi.spyOn(WorldClockApi, 'getNow');
    clock.mockImplementation(() => Quantity.of(now, 's'));
    vi.spyOn(AppApi, 'setting').mockImplementation(() => '');
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  function body(opts: { band?: string; reserve?: boolean; sleeps?: boolean } = {}): Sleeper {
    // A kind that does not sleep composes no `Sleep` (species W1): the base.
    const species = makeStuff(() => (opts.sleeps === false ? new Species() : new Fauna()));
    species.setCircadianBand(opts.band ?? 'diurnal');
    stampTemplatePathForTest(species, `/nature/idea/species/test/sleep-p-${seq++}`);
    const c = makeStuff(() => new Sleeper());
    c.setSpecies(species);
    c.setLifecycleState('alive');
    // Every body carries the reserve (organism-sleep D1); the no-reserve
    // case removes it.
    if (opts.reserve === false) c.removeReserve(SLEEP_RESERVE_KEY);
    c.reconcileSleep(); // first touch seeds the stamp
    return c;
  }

  /** Advance the clock by `h` hours, reconciling each hour. */
  function pass(c: Sleeper, h: number): void {
    for (let i = 0; i < h; i++) {
      now += HOUR;
      c.reconcileSleep();
    }
  }

  const level = (c: Sleeper): number => c.getReserve(SLEEP_RESERVE_KEY)!.current.rawValue();

  it('a diurnal body up from dawn is drowsy, then weary at 16 h, and at 0 by the next dawn', () => {
    const c = body();
    pass(c, 8);
    expect(c.sleepinessBand()).toBe('none'); // 8 h — just above the line
    pass(c, 1);
    expect(c.sleepinessBand()).toBe('drowsy');
    pass(c, 6);
    expect(c.sleepinessBand()).toBe('drowsy'); // 15 h — not yet
    pass(c, 1);
    expect(c.sleepinessBand()).toBe('weary'); // 16 h
    pass(c, 8);
    expect(level(c)).toBeLessThan(0.5); // 24 h
    expect(c.sleepinessBand()).toBe('exhausted');
    expect(c.bodyState().sleepiness).toBe('exhausted');
  });

  it('a nocturnal body up from dusk mirrors it', () => {
    now += 12 * HOUR; // 18:00
    const c = body({ band: 'nocturnal' });
    pass(c, 16);
    expect(c.sleepinessBand()).toBe('weary');
    pass(c, 8);
    expect(level(c)).toBeLessThan(0.5);
  });

  it('eight hours asleep in the shipped bed refill it from 0; on the floor, clearly less', () => {
    const bed = body();
    bed.adjustReserve(SLEEP_RESERVE_KEY, Quantity.of(-100, '%'));
    bed.setPosture(Postures.Lie);
    bed.rest = 2; // the shipped bed's restQuality
    expect(bed.fallAsleep().ok).toBe(true);
    pass(bed, 8);
    expect(level(bed)).toBeGreaterThan(99.5);
    expect(bed.sleepinessBand()).toBe('none');

    const floor = body();
    floor.adjustReserve(SLEEP_RESERVE_KEY, Quantity.of(-100, '%'));
    floor.setPosture(Postures.Lie);
    floor.rest = 1; // the bare floor
    floor.fallAsleep();
    pass(floor, 8);
    expect(level(floor)).toBeLessThan(60);
  });

  it('⭐ a night nobody reads is billed asleep at the waking (found by the drive)', () => {
    const c = body();
    c.adjustReserve(SLEEP_RESERVE_KEY, Quantity.of(-100, '%'));
    c.setPosture(Postures.Lie);
    c.rest = 2;
    expect(c.fallAsleep().ok).toBe(true);
    now += 8 * HOUR; // nothing reads the body all night
    expect(c.wake('self').ok).toBe(true);
    expect(level(c)).toBeGreaterThan(99.5);
  });

  it('exhaustion slows recovery and nothing else (S7)', () => {
    const c = body();
    expect(c.throttle()).toBe(1);
    c.adjustReserve(SLEEP_RESERVE_KEY, Quantity.of(-65, '%'));
    expect(c.sleepinessBand()).toBe('weary');
    expect(c.throttle()).toBe(0.75);
    const rested = body();
    expect(c.breathBand()).toBe(rested.breathBand());
    expect(c.canExert(300, 60)).toBe(rested.canExert(300, 60));
    c.adjustReserve(SLEEP_RESERVE_KEY, Quantity.of(-30, '%'));
    expect(c.throttle()).toBe(0.5);
  });

  it('a body without the reserve has no word and an unthrottled recovery; a non-sleeper no word', () => {
    const animal = body({ reserve: false });
    pass(animal, 24);
    expect(animal.sleepinessBand()).toBe('none');
    expect(animal.bodyState().sleepiness).toBeUndefined();
    expect(animal.throttle()).toBe(1);

    const bot = body({ sleeps: false });
    pass(bot, 24);
    expect(bot.sleepinessBand()).toBe('none');
    expect(level(bot)).toBe(100);
  });
});

describe("the night's sweat — the dials' constraints (sleep D10)", () => {
  it('one night marks a clean shirt; four unwashed nights soil a bed, three do not', async () => {
    const { readFileSync } = await import('fs');
    const { fileURLToPath } = await import('url');
    const YAML = (await import('yaml')).default;
    const { SOIL_DEFAULTS } = await import('../../cleanliness/Soilable');
    const seed = YAML.parse(
      readFileSync(fileURLToPath(new URL('../../../../../../content/platform/documents/settings/body/body.settings.yaml', import.meta.url)), 'utf8'),
    ) as { settings?: Array<{ key: string; value: string }> } | Array<{ key: string; value: string }>;
    const list = Array.isArray(seed) ? seed : (seed.settings ?? []);
    const v = (k: string): number => Number(list.find((e) => e.key === k)?.value);
    const night = 8 * v('sleep.sweatLoadPerH');
    expect(night).toBeGreaterThanOrEqual(SOIL_DEFAULTS.MARKED_AT);
    expect(night).toBeLessThan(SOIL_DEFAULTS.SOILED_AT);
    const bed = night * v('sleep.bedShare');
    expect(4 * bed).toBeGreaterThanOrEqual(SOIL_DEFAULTS.SOILED_AT);
    expect(3 * bed).toBeLessThan(SOIL_DEFAULTS.SOILED_AT);
  });
});
