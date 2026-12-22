/**
 * TestHooks.nourishCharacter — the meals between a drive's checkpoints.
 * A route for the clock's reason: a parcel-bound `eval` may not read the
 * biome a body's reconcile reads (the ceramics drives, run 18).
 */

import '../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { TestHooks } from '../TestHooks';
import { PlayerApi } from '../../mud/api/player';
import { MixinApi } from '../../mud/api/mixin';
import { Quantity } from '../../mud/lib/quantity';
import { TemplatePaths } from '../../mud/lib/paths';
import type Avatar from '../../mud/lib/character/Avatar';

/** A body with the three reserves a meal tops up, at `level` of a 100 % capacity. */
function body(level: number) {
  const reserves: Record<string, number> = { satiation: level, hydration: level, 'vitamin-c': level };
  return {
    getReserve: (k: string) =>
      k in reserves
        ? { capacity: Quantity.of(100, '%'), current: Quantity.of(reserves[k]!, '%') }
        : undefined,
    adjustReserve: (k: string, d: Quantity<'%'>) => {
      reserves[k] = Math.min(100, (reserves[k] ?? 0) + d.rawValue());
    },
  };
}

describe('TestHooks.nourishCharacter', () => {
  beforeEach(() => {
    process.env.AUTH_MODE = 'test';
  });
  afterEach(() => {
    vi.restoreAllMocks();
    process.env.AUTH_MODE = 'test';
  });

  it('⭐ tops satiation, hydration and vitamin C up to capacity (scurvy killed a drive, run 20)', () => {
    vi.spyOn(PlayerApi, 'findAvatarByName').mockReturnValue(body(12) as unknown as Avatar);
    vi.spyOn(MixinApi, 'isReserved').mockReturnValue(true);
    expect(TestHooks.nourishCharacter('wire-potter')).toEqual({
      satiation: 100,
      hydration: 100,
      'vitamin-c': 100,
      alive: true,
      cause: null,
    });
  });

  it('⭐ with a floor, tops up only what is under it and touches nothing else (#296, the soak keep-alive)', () => {
    const reserves: Record<string, number> = { satiation: 15, hydration: 4, 'vitamin-c': 60 };
    const wet = vi.fn();
    const b = {
      getReserve: (k: string) => ({ capacity: Quantity.of(100, '%'), current: Quantity.of(reserves[k]!, '%') }),
      adjustReserve: (k: string, d: Quantity<'%'>) => {
        reserves[k] = Math.min(100, reserves[k]! + d.rawValue());
      },
      wet,
    };
    vi.spyOn(PlayerApi, 'findAvatarByName').mockReturnValue(b as unknown as Avatar);
    vi.spyOn(MixinApi, 'isReserved').mockReturnValue(true);
    vi.spyOn(MixinApi, 'isWet').mockReturnValue(true);
    expect(TestHooks.nourishCharacter('wire-sugar', { floorPct: 10 })).toEqual({
      satiation: 15,
      hydration: 100,
      'vitamin-c': 60,
      alive: true,
      cause: null,
    });
    expect(wet).not.toHaveBeenCalled();
  });

  it('⭐ a floor per reserve tops up what would not last the jump, and only reads the rest (sweep-1)', () => {
    const reserves: Record<string, number> = { satiation: 15, hydration: 60, 'vitamin-c': 5 };
    const b = {
      getReserve: (k: string) => ({ capacity: Quantity.of(100, '%'), current: Quantity.of(reserves[k]!, '%') }),
      adjustReserve: (k: string, d: Quantity<'%'>) => {
        reserves[k] = Math.min(100, reserves[k]! + d.rawValue());
      },
    };
    vi.spyOn(PlayerApi, 'findAvatarByName').mockReturnValue(b as unknown as Avatar);
    vi.spyOn(MixinApi, 'isReserved').mockReturnValue(true);
    // A quarter-day: water under 81 % would not last it; food at 15 % would.
    expect(TestHooks.nourishCharacter('wire-fieldpop', { floorPct: { hydration: 81, satiation: 10 } })).toEqual({
      satiation: 15,
      hydration: 100,
      'vitamin-c': 5,
      alive: true,
      cause: null,
    });
  });

  it('⭐ a body that dies IN the read is answered dead — never alive and fed (sweep-1)', () => {
    // Reading a reserve brings the body current; a jump's thirst can end in
    // that very reconcile. The field-population hand did, was answered
    // alive, and the next jump took the blame with no cause.
    let died = false;
    const b = {
      isDead: () => died,
      getCauseOfDeath: () => (died ? 'dehydration' : null),
      getReserve: () => {
        died = true;
        return { capacity: Quantity.of(100, '%'), current: Quantity.of(0, '%') };
      },
      adjustReserve: vi.fn(),
    };
    vi.spyOn(PlayerApi, 'findAvatarByName').mockReturnValue(b as unknown as Avatar);
    vi.spyOn(MixinApi, 'isOrganism').mockReturnValue(true);
    vi.spyOn(MixinApi, 'isVitals').mockReturnValue(true);
    vi.spyOn(MixinApi, 'isReserved').mockReturnValue(true);
    expect(TestHooks.nourishCharacter('wire-fieldpop', { floorPct: 10 })).toMatchObject({
      alive: false,
      cause: 'dehydration',
    });
  });

  it('⭐ answers a dead body as dead, with its cause, and feeds nothing (#296)', () => {
    const adjustReserve = vi.fn();
    const b = { isDead: () => true, getCauseOfDeath: () => 'dehydration', getReserve: vi.fn(), adjustReserve };
    vi.spyOn(PlayerApi, 'findAvatarByName').mockReturnValue(b as unknown as Avatar);
    vi.spyOn(MixinApi, 'isOrganism').mockReturnValue(true);
    vi.spyOn(MixinApi, 'isVitals').mockReturnValue(true);
    vi.spyOn(MixinApi, 'isReserved').mockReturnValue(true);
    expect(TestHooks.nourishCharacter('wire-sugar', { floorPct: 10 })).toMatchObject({ alive: false, cause: 'dehydration' });
    expect(adjustReserve).not.toHaveBeenCalled();
  });

  it('⭐ tends an open burn with its own resolution — not a dressed one (run 27 bled out of a scald)', () => {
    const b = body(50) as ReturnType<typeof body> & {
      getConditions(): unknown[];
      applyTreatment: ReturnType<typeof vi.fn>;
    };
    const burn = { kind: 'trauma', type: 'burn', site: 'body.hand', severity: 2, dressed: false };
    const cut = { kind: 'trauma', type: 'laceration', site: 'body.arm', severity: 1, dressed: true };
    b.getConditions = () => [burn, cut];
    b.applyTreatment = vi.fn();
    Object.assign(b, {
      hasVitalSign: (sign: string) => sign !== 'bloodVolume',
      getVitalBand: () => ({ baseline: 310, survivableMin: 301, survivableMax: 315 }),
      getVitalSign: () => Quantity.of(310, 'K'),
      setVitalSign: vi.fn(),
      relieve: vi.fn(),
    });
    vi.spyOn(PlayerApi, 'findAvatarByName').mockReturnValue(b as unknown as Avatar);
    vi.spyOn(MixinApi, 'isReserved').mockReturnValue(true);
    vi.spyOn(MixinApi, 'isVitals').mockReturnValue(true);
    TestHooks.nourishCharacter('wire-caster');
    expect(b.applyTreatment).toHaveBeenCalledTimes(1);
    expect(b.applyTreatment).toHaveBeenCalledWith(burn, { by: 'fluid', efficacy: 1 });
  });

  it('⭐ dries the body and what it WEARS — never what it carries (runs 26 and 28 died sodden)', () => {
    const coat = { wet: vi.fn() };
    const b = body(50) as ReturnType<typeof body> & {
      wet: ReturnType<typeof vi.fn>;
      wornStack(): unknown[];
    };
    b.wet = vi.fn();
    b.wornStack = () => [coat];
    vi.spyOn(PlayerApi, 'findAvatarByName').mockReturnValue(b as unknown as Avatar);
    vi.spyOn(MixinApi, 'isReserved').mockReturnValue(true);
    vi.spyOn(MixinApi, 'isWet').mockReturnValue(true);
    vi.spyOn(MixinApi, 'isAttired').mockReturnValue(true);
    TestHooks.nourishCharacter('wire-brickmaker');
    expect(b.wet).toHaveBeenCalledWith(-1);
    expect(coat.wet).toHaveBeenCalledWith(-1);
  });

  it('⭐ warms a chilled body — the off-camera hours are spent by a fire (run 35 died of a winter yard)', () => {
    const chill = { kind: 'affliction', templatePath: TemplatePaths.thermalHypothermia, stage: 0, elapsed: 900 };
    const setVitalSign = vi.fn();
    const relieve = vi.fn();
    const b = Object.assign(body(50), {
      getConditions: () => [chill],
      hasVitalSign: (sign: string) => sign !== 'bloodVolume',
      getVitalBand: () => ({ baseline: 310, survivableMin: 301, survivableMax: 315 }),
      getVitalSign: () => Quantity.of(299, 'K'),
      setVitalSign,
      relieve,
      applyTreatment: vi.fn(),
    });
    vi.spyOn(PlayerApi, 'findAvatarByName').mockReturnValue(b as unknown as Avatar);
    vi.spyOn(MixinApi, 'isReserved').mockReturnValue(true);
    vi.spyOn(MixinApi, 'isVitals').mockReturnValue(true);
    TestHooks.nourishCharacter('wire-brickmaker');
    expect(setVitalSign).toHaveBeenCalledWith('coreTemperature', expect.objectContaining({}));
    expect((setVitalSign.mock.calls[0]![1] as Quantity<'K'>).rawValue()).toBe(310);
    expect(relieve).toHaveBeenCalledWith(chill);
  });

  it('…but leaves a HOT body\'s heat alone — that is the work\'s', () => {
    const setVitalSign = vi.fn();
    const b = Object.assign(body(50), {
      getConditions: () => [],
      hasVitalSign: (sign: string) => sign !== 'bloodVolume',
      getVitalBand: () => ({ baseline: 310, survivableMin: 301, survivableMax: 315 }),
      getVitalSign: () => Quantity.of(312, 'K'),
      setVitalSign,
      relieve: vi.fn(),
    });
    vi.spyOn(PlayerApi, 'findAvatarByName').mockReturnValue(b as unknown as Avatar);
    vi.spyOn(MixinApi, 'isReserved').mockReturnValue(true);
    vi.spyOn(MixinApi, 'isVitals').mockReturnValue(true);
    TestHooks.nourishCharacter('wire-brickmaker');
    expect(setVitalSign).not.toHaveBeenCalled();
  });

  it('⭐ a shade is dead for this question, whatever it carries (#296)', () => {
    const b = { getReserve: vi.fn(), adjustReserve: vi.fn() };
    vi.spyOn(PlayerApi, 'findAvatarByName').mockReturnValue(b as unknown as Avatar);
    vi.spyOn(MixinApi, 'isIncorporeal').mockReturnValue(true);
    expect(TestHooks.nourishCharacter('wire-river', { floorPct: 10 })).toMatchObject({ alive: false });
    expect(b.adjustReserve).not.toHaveBeenCalled();
  });

  it('⚠ says so when nobody answers to the handle', () => {
    vi.spyOn(PlayerApi, 'findAvatarByName').mockReturnValue(undefined);
    expect(() => TestHooks.nourishCharacter('nobody')).toThrow(/no resident character/i);
  });

  it('⛔ refuses outright when AUTH_MODE is not test', () => {
    delete process.env.AUTH_MODE;
    expect(() => TestHooks.nourishCharacter('wire-potter')).toThrow(/test-only/i);
  });
});
