/**
 * WorldClockApi core-axis tests — advance / scale / pause / resume
 * (acceptance AC1, AC2). Real time is controlled through the injected
 * clock seam (`_setNowProviderForTesting`) so the formula is checked
 * deterministically with no wall-clock wait.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { WorldClockApi } from '../../../api/worldclock';
import { WorldClockLogic } from '../../../platform/idea/api/WorldClockLogic';
import { StuffApi } from '../../../api/stuff';
import { SecurityError } from '../../security/errors';

/** The default scale: game seconds per real second. */
const D = WorldClockApi.DEFAULT_SCALE;

describe('WorldClockApi advance + scale (AC1)', () => {
  let real: number;

  beforeEach(() => {
    WorldClockApi._resetForTesting();
    real = 0;
    WorldClockApi._setNowProviderForTesting(() => real);
  });

  afterEach(() => {
    WorldClockApi._resetForTesting();
  });

  it('advances scale game-seconds per real second (the default scale)', () => {
    expect(WorldClockApi.getScale()).toBe(D);
    expect(WorldClockApi.getNow().rawValue()).toBe(0);
    real = 1000;
    expect(WorldClockApi.getNow().rawValue()).toBe(D);
    real = 2000;
    expect(WorldClockApi.getNow().rawValue()).toBe(2 * D);
  });

  it('reflects a custom scale', () => {
    WorldClockApi.setScale(60);
    real = 1000;
    expect(WorldClockApi.getNow().rawValue()).toBe(60);
  });

  it('setScale re-anchors with no time discontinuity', () => {
    real = 1000;
    expect(WorldClockApi.getNow().rawValue()).toBe(D);
    WorldClockApi.setScale(24);
    // The instant of the scale change must read the same game-time.
    expect(WorldClockApi.getNow().rawValue()).toBe(D);
    real = 2000;
    // 1000 ms more at 24x adds 24 game-seconds.
    expect(WorldClockApi.getNow().rawValue()).toBe(D + 24);
  });

  it('never reads before its anchor when the host clock steps back (a fresh world never goes negative)', () => {
    real = 5000;
    WorldClockApi.setScale(D); // re-anchors at real 5000, game 5·D
    real = 3400; // the wall clock steps back 1.6 s (a VM's time sync)
    expect(WorldClockApi.getNow().rawValue()).toBe(5 * D);
    real = 6000;
    expect(WorldClockApi.getNow().rawValue()).toBe(6 * D);
  });

  it('rejects a non-positive scale', () => {
    expect(() => WorldClockApi.setScale(0)).toThrow();
    expect(() => WorldClockApi.setScale(-5)).toThrow();
  });
});

describe('WorldClockApi pause / resume (AC2)', () => {
  let real: number;

  beforeEach(() => {
    WorldClockApi._resetForTesting();
    real = 0;
    WorldClockApi._setNowProviderForTesting(() => real);
  });

  afterEach(() => {
    WorldClockApi._resetForTesting();
  });

  it('pause freezes getNow; resume continues with no time lost', () => {
    real = 1000;
    expect(WorldClockApi.getNow().rawValue()).toBe(D);

    WorldClockApi.pause();
    expect(WorldClockApi.isPaused()).toBe(true);

    // Real time keeps passing while paused — game-time must not move.
    real = 5000;
    expect(WorldClockApi.getNow().rawValue()).toBe(D);

    WorldClockApi.resume();
    expect(WorldClockApi.isPaused()).toBe(false);
    // Resumes from the frozen value exactly.
    expect(WorldClockApi.getNow().rawValue()).toBe(D);

    // 1000 ms after resume advances D game-seconds — nothing gained
    // or lost across the pause.
    real = 6000;
    expect(WorldClockApi.getNow().rawValue()).toBe(2 * D);
  });

  it('pause / resume are idempotent', () => {
    real = 1000;
    WorldClockApi.pause();
    WorldClockApi.pause();
    expect(WorldClockApi.getNow().rawValue()).toBe(D);
    real = 9000;
    WorldClockApi.resume();
    WorldClockApi.resume();
    real = 10000;
    expect(WorldClockApi.getNow().rawValue()).toBe(2 * D);
  });
});

describe('WorldClockLogic singleton encapsulation', () => {
  beforeEach(() => {
    WorldClockApi._resetForTesting();
  });
  afterEach(() => {
    WorldClockApi._resetForTesting();
  });

  it('lives at /platform/idea/api/worldclock once the facade has materialized it', () => {
    // A facade call lazily creates the logic singleton.
    WorldClockApi.getScale();
    const logic = StuffApi.findByTemplatePath('/platform/idea/api/worldclock');
    expect(logic).toBeDefined();
    expect(StuffApi.findByPathGlob('/platform/idea/api/*')).toContain(logic);
  });

  it('denies a direct logic-method call from a non-WorldClockApi caller', () => {
    WorldClockApi.getScale();
    const logic = StuffApi.findByTemplatePath<WorldClockLogic>(
      '/platform/idea/api/worldclock'
    );
    expect(logic).toBeDefined();
    // The test module is not `mud/api/worldclock#WorldClockApi`, so the
    // FromModule gate on the logic's own methods denies the call.
    expect(() => logic!.getScale()).toThrow(SecurityError);
  });
});
