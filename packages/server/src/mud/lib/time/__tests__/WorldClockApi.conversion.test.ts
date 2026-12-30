/**
 * WorldClockApi conversion tests — `toRealSeconds` / `toGameSeconds`, the
 * one conversion between game and real seconds (one-clock N1). Both are
 * pure reads of the live scale; they are checked against the advance
 * formula through the injected clock seam so the conversion and the clock
 * cannot disagree.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { WorldClockApi } from '../../../api/worldclock';

describe('WorldClockApi game/real conversion (one-clock N1)', () => {
  let real: number;

  beforeEach(() => {
    WorldClockApi._resetForTesting();
    real = 0;
    WorldClockApi._setNowProviderForTesting(() => real);
  });

  afterEach(() => {
    WorldClockApi._resetForTesting();
  });

  it('converts at the default scale', () => {
    const scale = WorldClockApi.DEFAULT_SCALE;
    expect(WorldClockApi.toRealSeconds(scale * 60)).toBe(60);
    expect(WorldClockApi.toGameSeconds(60)).toBe(scale * 60);
  });

  it('follows a scale change', () => {
    WorldClockApi.setScale(60);
    expect(WorldClockApi.toRealSeconds(3600)).toBe(60);
    expect(WorldClockApi.toGameSeconds(1)).toBe(60);
    WorldClockApi.setScale(4.25);
    expect(WorldClockApi.toRealSeconds(8.5)).toBe(2);
    expect(WorldClockApi.toGameSeconds(2)).toBe(8.5);
  });

  it('round-trips and maps zero to zero', () => {
    WorldClockApi.setScale(7);
    expect(WorldClockApi.toGameSeconds(WorldClockApi.toRealSeconds(91))).toBe(
      91
    );
    expect(WorldClockApi.toRealSeconds(0)).toBe(0);
    expect(WorldClockApi.toGameSeconds(0)).toBe(0);
  });

  it('agrees with the clock: real seconds of a game span advance it by that span', () => {
    WorldClockApi.setScale(30);
    const start = WorldClockApi.getNow().rawValue();
    real += WorldClockApi.toRealSeconds(900) * 1000;
    expect(WorldClockApi.getNow().rawValue() - start).toBeCloseTo(900, 9);
  });

  it('⭐ realAt: when a game second fell — over a jump, a pause and a stopped world', () => {
    real = 1_000_000;
    WorldClockApi.restore({ elapsedGameTimeS: 1000, lastShutdownRealMs: 400_000 });
    // Before this run: reckoned back from where the last one ended, never into the time the world was down.
    expect(WorldClockApi.realAt(1000 - WorldClockApi.toGameSeconds(60))).toBeCloseTo(400_000 - 60_000, 6);
    // In this run, at its rate, and as the clock itself says.
    real += 30_000;
    const g = WorldClockApi.getNow().rawValue();
    expect(WorldClockApi.realAt(g)).toBeCloseTo(real, 6);
    // A jump passes every second it skips at one real instant.
    WorldClockApi.advance('1d');
    expect(WorldClockApi.realAt(g + 40_000)).toBeCloseTo(real, 6);
    real += 5000;
    expect(WorldClockApi.realAt(WorldClockApi.getNow().rawValue())).toBeCloseTo(real, 6);
    // A pause passes none.
    WorldClockApi.pause();
    const held = WorldClockApi.getNow().rawValue();
    real += 90_000;
    WorldClockApi.resume();
    real += 1000;
    expect(WorldClockApi.realAt(WorldClockApi.getNow().rawValue())).toBeCloseTo(real, 6);
    expect(WorldClockApi.realAt(held - WorldClockApi.toGameSeconds(2))).toBeCloseTo(real - 91_000 - 2000, 6);
  });

  it('⭐ realAt is on the clock wallNowMs reads: a wall jump moves what comes after it, never what came before', () => {
    real = 1_000_000;
    WorldClockApi.restore({ elapsedGameTimeS: 1000, lastShutdownRealMs: 400_000 });
    real += 30_000;
    const g = WorldClockApi.getNow().rawValue();
    WorldClockApi.advanceWall(86_400_000);
    real += 1000;
    expect(WorldClockApi.realAt(g - WorldClockApi.toGameSeconds(10))).toBeCloseTo(1_020_000, 6);
    expect(WorldClockApi.realAt(WorldClockApi.getNow().rawValue())).toBeCloseTo(WorldClockApi.wallNowMs(), 6);
  });
});
