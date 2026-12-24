/**
 * ⭐⭐ The in-host arm — an affliction that carries a live POPULATION.
 *
 * The distinction this file exists to pin: a toxin is an amount you carry
 * and clear, an infection is a thing that grows in you against how well
 * you are holding up. And it does not announce itself at the table —
 * illness arrives hours after the meal, which is what forces a player to
 * reason backwards to what they DID rather than forwards from what they
 * feel.
 *
 * Also here: the `ProgressionSpec` fill. It shipped with the comment "no
 * live scheduler is built here", was authored by three rows, and was read
 * by nothing — so a body three days into starvation staged identically to
 * one that had missed lunch.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { Creature } from '../../creature/Creature';
import Condition from '../../../platform/idea/Condition';
import type { AfflictionRecord } from '../../../platform/idea/Condition';
import type { PathogenBehavior } from '../../material/Contaminable';
import { StuffApi } from '../../../api/stuff';
import { WorldClockApi } from '../../../api/worldclock';
import { TemplatePathPrefixes } from '../../paths';
import { Quantity } from '../../quantity';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import '../../../platform/idea/registry/WorldClockRegistry';
import { standBlankConditions } from './conditions';

// load-on-use W6: the rows these bodies' cascades cite, there and blank.
// A day and more of living empties the hunger and thirst bars on the one
// clock's rates (one-clock W3), so their conditions stand too. And a read
// of the food brings the heat budget current (#317): a thirsty body in the
// unit world's 310 K air cannot sweat, so the heat's conditions stand too.
beforeEach(() =>
  standBlankConditions(
    '/platform/idea/Condition/circulation/hypovolemic-shock',
    '/platform/idea/Condition/metabolism/starvation',
    '/platform/idea/Condition/metabolism/dehydration',
    '/platform/idea/Condition/thermal/hyperthermia',
    '/platform/idea/Condition/thermal/hypothermia',
  ),
);

const HOUR = 3600;
const BASE = 2_000_000;
let now = BASE;
const setNow = (s: number): void => {
  now = BASE + s;
};

/**
 * ⚠ **Game-time is not the provider's time**, and this file is where that
 * bites. The world clock RE-ANCHORS and applies its scale, so the number
 * the test feeds the provider and the number `getNow()` returns are
 * related by an offset and a factor — fine for every test that only
 * compares deltas, and wrong the moment something (an incubation) is an
 * ABSOLUTE game-time. So durations here are read off the clock itself.
 */
const gameNow = (): number => WorldClockApi.getNow().rawValue();

/**
 * Live through `gameSeconds` of world time, reading as you go.
 *
 * ⚠ Not a convenience — it is what being in the world looks like: a body
 * read as it lives, in steps, rather than one bound across a day.
 */
function live(body: Creature, gameSeconds: number, step = 2000): void {
  body.getConditions();
  const until = gameNow() + gameSeconds;
  for (let i = 0; i < 2000 && gameNow() < until; i++) {
    setNow(now - BASE + step);
    body.getConditions();
  }
}

const BUG: PathogenBehavior = {
  reach: 'infect',
  muMaxPerHour: 0.9,
  activationEnergy: 90000,
  referenceK: 303,
  minGrowthK: 280,
  killK: 331,
  killRatePerHour: 8,
  killActivationEnergy: 200000,
  awFloor: 0.94,
  inoculum: 0.03,
  infectiousDose: 0.02,
  channels: [],
  inHostPerHour: 0.6,
  incubationSec: 6 * HOUR,
};

const PATH = `${TemplatePathPrefixes.pathogenCondition}infection-test-bug`;

function infected(load: number, incubationGameSec: number): {
  body: Creature;
  record: AfflictionRecord;
} {
  const body = makeStuff(() => new Creature());
  const record: AfflictionRecord = {
    kind: 'affliction',
    templatePath: PATH,
    stage: 0,
    elapsed: 0,
    pathogenLoad: load,
    symptomsAt: gameNow() + incubationGameSec,
  };
  body.afflict(record);
  return { body, record };
}

describe('VitalsMixin — the in-host infection arm', () => {
  beforeAll(() => {
    installV1QuantityMarshallers();
    makeStuffAtPath(() => {
      const c = new Condition();
      c.setName('test bug');
      c.setObservableSigns(['feverish', 'cramping']);
      c.setProgression({ law: 'logistic' });
      c.setPathogenBehavior(BUG);
      return c;
    }, PATH);
  });

  beforeEach(() => {
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    setNow(0);
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(now) * 1000);
  });

  afterEach(() => {
    WorldClockApi._resetForTesting();
  });

  it('⭐ the population GROWS in the host', () => {
    const { body, record } = infected(0.05, 0);
    live(body, 4 * HOUR);
    expect(record.pathogenLoad!).toBeGreaterThan(0.05);
  });

  it('⭐⭐ …and NOTHING shows until the incubation is up', () => {
    // Illness arrives hours after the meal, not at the table. The whole
    // pedagogy depends on it: the information is in what you DID.
    const { body, record } = infected(0.2, 6 * HOUR);
    live(body, 2 * HOUR);
    expect(record.stage).toBe(0);
    live(body, 6 * HOUR);
    expect(record.stage).toBeGreaterThan(0);
  });

  it('⭐ D12 — a healthy body clears it faster than a failing one', () => {
    // Resistance is THIN: one read of how the body is doing at all. No
    // immune memory, no exposure history, no per-pathogen resistance.
    const weakBug: PathogenBehavior = { ...BUG, inHostPerHour: 0.05 };
    const weakPath = `${TemplatePathPrefixes.pathogenCondition}infection-test-weak`;
    if (!StuffApi.findByTemplatePath(weakPath)) {
      makeStuffAtPath(() => {
        const c = new Condition();
        c.setName('weak bug');
        c.setProgression({ law: 'logistic' });
      c.setPathogenBehavior(weakBug);
        return c;
      }, weakPath);
    }

    const mk = (): { body: Creature; rec: AfflictionRecord } => {
      const body = makeStuff(() => new Creature());
      const rec: AfflictionRecord = {
        kind: 'affliction',
        templatePath: weakPath,
        stage: 1,
        elapsed: 0,
        pathogenLoad: 0.5,
        symptomsAt: gameNow(),
      };
      body.afflict(rec);
      return { body, rec };
    };

    // ⚠ Each body lives its own four hours from its own start: with no
    // far-past guard (sleep D14) a body made first and read later would bill
    // the wait while the other lived.
    const healthy = mk();
    live(healthy.body, 4 * HOUR);
    const hurt = mk();
    // ⚠ Blood loss, not a wound: a fracture HEALS over the span this test
    // walks, so by the time the infection arm read the band the body was
    // whole again and the two runs came out byte-identical. The first cut
    // of this test asserted a difference that the trauma arm had already
    // erased two lines earlier — a real ordering subtlety, worth the
    // comment.
    hurt.body.setVitalSign(
      'bloodVolume',
      Quantity.of(
        hurt.body.getVitalBand('bloodVolume').baseline * 0.7,
        'L',
      ),
    );
    expect(hurt.body.getConditionBand()).not.toBe('healthy');

    live(hurt.body, 4 * HOUR);
    expect(healthy.rec.pathogenLoad!).toBeLessThan(hurt.rec.pathogenLoad!);
  });

  it('a body that wins is RELIEVED of the record entirely', () => {
    const gonePath = `${TemplatePathPrefixes.pathogenCondition}infection-test-gone`;
    makeStuffAtPath(() => {
      const c = new Condition();
      c.setName('feeble bug');
      c.setProgression({ law: 'logistic' });
      c.setPathogenBehavior({ ...BUG, inHostPerHour: 0 });
      return c;
    }, gonePath);
    const body = makeStuff(() => new Creature());
    body.afflict({
      kind: 'affliction',
      templatePath: gonePath,
      stage: 1,
      elapsed: 0,
      pathogenLoad: 0.4,
      symptomsAt: gameNow(),
    });
    live(body, 40 * HOUR);
    // Only the pathogen's record is asked after: forty game hours also
    // leave the body hungry and thirsty on the one clock's rates (W3).
    expect(
      body
        .getConditions()
        .filter((c) => c.kind === 'affliction' && c.templatePath === gonePath),
    ).toHaveLength(0);
  });

  // ⭐ Rule changed (sleep D14): this was "absence never costs you — the
  // far-past gap integrates nothing". A player's absence is bounded by the
  // night its return bills; an NPC off stage is out of time; a body in the
  // story that nobody read lived the gap, and an infection runs across it.
  it('a long unread gap in the story is lived: the infection moves (sleep D14)', () => {
    const { body, record } = infected(0.2, 0);
    body.getConditions();
    setNow(4000 * HOUR);
    body.getConditions();
    expect(record.pathogenLoad!).not.toBeCloseTo(0.2, 6);
  });

  // ---- the ProgressionSpec fill ----

  it('⭐ an authored `progression` cadence finally MOVES the stage', () => {
    const path = '/platform/idea/Condition/metabolism/progression-test';
    makeStuffAtPath(() => {
      const c = new Condition();
      c.setName('slow thing');
      c.setProgression({ law: 'stage', intervalMs: 3_600_000 });
      return c;
    }, path);
    const body = makeStuff(() => new Creature());
    const rec: AfflictionRecord = {
      kind: 'affliction',
      templatePath: path,
      stage: 0,
      elapsed: 0,
    };
    body.afflict(rec);
    live(body, 4 * HOUR, 1000);
    expect(rec.stage).toBe(4);
  });

  it('⚠ …and a TOXIN row is a BURDEN, not a dwell counter', () => {
    // ⭐ Was: "the toxin row is left ALONE" — `progressAffliction` carried
    // an explicit skip for anything with a `toxinBehavior`, because
    // `Metabolic.reconcileToxinConditions` owned that stage from OUTSIDE
    // the condition collection and a dwell counter fighting it would make
    // the answer depend on which arm ran last. The row now declares
    // `law: burden` and the condition's own arm derives the stage from
    // the live burden — one owner, no skip.
    const path = '/platform/idea/Condition/metabolism/toxin-progression-test';
    makeStuffAtPath(() => {
      const c = new Condition();
      c.setName('a burden');
      c.setProgression({ law: 'burden' });
      c.setToxinBehavior({
        toxinType: 'toxin-progression-test',
        absorptionRate: 1,
        clearanceRate: 0.01,
        potency: 1,
        bands: [{ threshold: 1, severity: 1 }],
      });
      return c;
    }, path);
    const body = makeStuff(() => new Creature());
    const rec: AfflictionRecord = {
      kind: 'affliction',
      templatePath: path,
      stage: 2,
      elapsed: 0,
    };
    body.afflict(rec);
    live(body, 10 * HOUR);
    // A body carrying NO burden of this toxin reads stage 0 — the honest
    // derivation, where the old skip froze whatever was there.
    expect(rec.stage).toBe(0);
  });
});
