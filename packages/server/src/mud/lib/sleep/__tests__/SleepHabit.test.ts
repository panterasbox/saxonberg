/**
 * SleepHabit — how a kind sleeps (organism-sleep W0: D3, D6, D7, D9).
 * Pure arithmetic; every hour and dial is passed in.
 */
import { describe, expect, it } from 'vitest';
import { SHIPPED_SLEEP_DIALS as D, SleepHabit } from '../SleepHabit';

const person = new SleepHabit({ needH: 8, boutH: 8, depth: 'deep', band: 'diurnal' });
const wolf = new SleepHabit({ needH: 10, boutH: 2, depth: 'deep', band: 'crepuscular', cover: ['bracken', 'den'] });
const W = { nameDb: 60, shoutDb: 90, exposure: 1 };

describe('SleepHabit — phases (D7)', () => {
  it('diurnal is active 06–18', () => {
    expect(person.phaseAt(6)).toBe('active');
    expect(person.phaseAt(17.9)).toBe('active');
    expect(person.phaseAt(18)).toBe('rest');
    expect(person.phaseAt(3)).toBe('rest');
  });
  it('nocturnal is active 18–06', () => {
    const h = new SleepHabit({ needH: 12, boutH: 1, band: 'nocturnal' });
    expect(h.phaseAt(23)).toBe('active');
    expect(h.phaseAt(2)).toBe('active');
    expect(h.phaseAt(12)).toBe('rest');
  });
  it('crepuscular is active 04–08 and 16–20', () => {
    for (const x of [4, 7.5, 16, 19.9]) expect(wolf.phaseAt(x)).toBe('active');
    for (const x of [3.9, 8, 12, 20, 0]) expect(wolf.phaseAt(x)).toBe('rest');
  });
  it('cathemeral, aperiodic and unset have no phase', () => {
    for (const band of ['cathemeral', 'aperiodic', '']) {
      expect(new SleepHabit({ needH: 6, boutH: 0.25, band }).phaseAt(12)).toBe('none');
    }
  });
});

describe('SleepHabit — scales (D3)', () => {
  it('both are 1 for a person', () => {
    expect(person.drainScale()).toBe(1);
    expect(person.refillScale()).toBe(1);
  });
  it('a cat drains faster and refills slower', () => {
    const cat = new SleepHabit({ needH: 14, boutH: 1.5 });
    expect(cat.drainScale()).toBeCloseTo(1.6);
    expect(cat.refillScale()).toBeCloseTo(8 / 14);
  });
  it('a bad row throws', () => {
    expect(() => new SleepHabit({ needH: 0, boutH: 1 })).toThrow(/sleepNeed/);
    expect(() => new SleepHabit({ needH: 4, boutH: 5 })).toThrow(/sleepBout/);
  });
});

describe('SleepHabit — the rule (D7)', () => {
  it('in the rest phase, due under drowsy', () => {
    expect(person.due(69, 22, D)).toBe(true);
    expect(person.due(71, 22, D)).toBe(false);
  });
  it('in the active phase, due only under exhausted', () => {
    expect(person.due(30, 12, D)).toBe(false);
    expect(person.due(9, 12, D)).toBe(true);
  });
  it('with no phase, due under drowsy at any hour', () => {
    const h = new SleepHabit({ needH: 6, boutH: 0.25, band: 'cathemeral' });
    expect(h.due(60, 12, D)).toBe(true);
  });
});

describe('SleepHabit — placed on the rhythm (D6)', () => {
  it('active: awake, drained by the hours into the window, floored', () => {
    const p = person.placedAt(10, D);
    expect(p.asleep).toBe(false);
    expect(p.levelPct).toBeCloseTo(100 - 3.704 * 4);
    expect(person.placedAt(17.9, D).levelPct).toBeGreaterThanOrEqual(45);
  });
  it('a single-bout kind sleeps a need-wide window centered in its rest', () => {
    // Rest 18–06 (12 h); 8 h centered → 20–04.
    expect(person.placedAt(19, D).asleep).toBe(false);
    expect(person.placedAt(21, D)).toEqual({ asleep: true, levelPct: 55 });
    expect(person.placedAt(3.5, D).asleep).toBe(true);
    expect(person.placedAt(5, D)).toEqual({ asleep: false, levelPct: 75 });
  });
  it('a napping kind sleeps a bout in every bout × rest / need', () => {
    // Wolf: rest 16 h, cycle 3.2 h, asleep the first 2 of each.
    expect(wolf.placedAt(8.5, D).asleep).toBe(true);
    expect(wolf.placedAt(10.5, D).asleep).toBe(false);
    expect(wolf.placedAt(11.5, D).asleep).toBe(true);
  });
  it('a placement agrees with the rule a minute later, for every band (R3)', () => {
    for (const band of ['diurnal', 'nocturnal', 'crepuscular', 'cathemeral', 'aperiodic', '']) {
      for (const h of [new SleepHabit({ needH: 8, boutH: 8, band }), new SleepHabit({ needH: 10, boutH: 2, band })]) {
        for (let hour = 0; hour < 24; hour += 0.5) {
          const p = h.placedAt(hour, D);
          if (!p.asleep) expect(h.due(p.levelPct, hour + 1 / 60, D)).toBe(false);
        }
      }
    }
  });
});

describe('SleepHabit — what wakes a sleeper (D9)', () => {
  it('its own name, aloud', () => {
    expect(wolf.wakesTo({ db: 60, text: 'Here, Gray!' }, 'Gray', W)).toBe('name');
    expect(wolf.wakesTo({ db: 30, text: 'gray' }, 'Gray', W)).toBeNull();
    expect(wolf.wakesTo({ db: 60, text: 'greyhound' }, 'Gray', W)).toBeNull();
  });
  it('a shout disturbs any sleeper', () => {
    expect(person.wakesTo({ db: 90, text: 'hey' }, null, W)).toBe('disturbed');
  });
  it('what is felt on the body itself wakes any sleeper, as a hand would', () => {
    expect(person.wakesTo({ felt: true }, null, W)).toBe('shaken');
    expect(wolf.wakesTo({ felt: true }, 'Gray', W)).toBe('shaken');
    expect(person.wakesTo({}, null, W)).toBeNull();
  });
  it('a footstep disturbs a light sleeper only, and only with exposure', () => {
    const light = new SleepHabit({ needH: 14, boutH: 1.5 });
    expect(light.wakesTo({ pace: 'walk' }, null, W)).toBe('disturbed');
    expect(light.wakesTo({ pace: 'sneak' }, null, { ...W, exposure: 0 })).toBeNull();
    expect(person.wakesTo({ pace: 'walk' }, null, W)).toBeNull();
  });
});
