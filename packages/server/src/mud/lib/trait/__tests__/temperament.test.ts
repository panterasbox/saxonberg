/**
 * A species temperament (species W4, D10; G5) — where a kind's traits start
 * or rest, decided by the second capability with no flag:
 *
 * - a kind with a mind and NO personhood RESTS there: its temperament is the
 *   estimator's baseline, and evidence decays back to it, not to zero;
 * - a PEOPLE's is a light seed — `claim` rows stamped `archetype: species`,
 *   written once, fading like any evidence, below every band, and outweighed
 *   by a week of contrary acts.
 *
 * Plus `Mind.temperament`'s setter (a typo throws) and `testharness trait`
 * reading an animal (DispositionedMixin is on `Actor` now — F1).
 *
 * ⚠ The resting point is proved on a test kind here; the first authored one
 * (the lambret's) lands with its row in W5.
 *
 * Mongo is faked with an in-memory collection (the disposition-face harness).
 */

import '../../../../test-bootstrap';
import { spySaveMany } from '../../persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Good from '../../stuff/Good';
import { OrganismMixin } from '../../species/Organism';
import { DispositionedMixin, SPECIES_SEED_ARCHETYPE } from '../Dispositioned';
import { TraitPosition, DEFAULT_TRAIT_DIALS } from '../TraitPosition';
import Animal from '../../../platform/idea/species/Animal';
import Person from '../../../platform/idea/species/Person';
import Beast from '../../../platform/agent/Beast';
import Extra from '../../../platform/agent/Extra';
import Cast from '../../../platform/agent/Cast';
import TemplateApplier from '../../../platform/idea/TemplateApplier';
import { makeStuff } from '../../security/__tests__/test-setup';
import { MixinApi } from '../../../api/mixin';
import { StuffApi } from '../../../api/stuff';
import { WorldClockApi } from '../../../api/worldclock';
import { TestHarnessApi } from '../../../api/test-harness';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import { makeStuffAtPath, withRootContext } from '../../security/__tests__/test-setup';
import type { ClaimSeed } from '../Dispositioned';

const DAY = 86_400;
const HALF_LIFE = DEFAULT_TRAIT_DIALS.halfLifeSeconds;
/** The weight of a people's leaning, as the kit's rows author it (G5). */
const SEED = 3;

class Body extends DispositionedMixin(OrganismMixin(Good)) {}

let store: Map<string, Record<string, unknown>>;
let idCounter = 0;
let seq = 0;
/** The injected REAL clock, ms (the provider speaks real time). */
let realMs = 0;
/** Game seconds per real second, measured off the clock itself. */
let rate = 1;

/** The game clock, in game seconds. */
function game(): number {
  return WorldClockApi.getNow().rawValue();
}

/** Move the game clock on by `seconds` of game time. */
function advance(seconds: number): void {
  realMs += (seconds / rate) * 1000;
}

function kind<T extends Animal>(make: () => T, temperament: readonly ClaimSeed[]): T {
  const sp = makeStuffAtPath(make, `/nature/idea/species/_test/kind-${seq++}`);
  sp.setTemperament(temperament);
  return sp;
}

function body(species: Animal): Body {
  const b = makeStuffAtPath(() => new Body(), `/platform/agent/Avatar/t${seq++}`);
  b.setSpecies(species);
  return b;
}

/** A deed, as a trope writes one (the test seam), at game time `at`. */
async function deed(b: Body, disposition: string, valence: number, at: number = game()): Promise<void> {
  await withRootContext(b, 'imprint', () => b._imprintForTesting({ disposition, valence }, { when: at }));
}

beforeEach(() => {
  StuffApi.clearAll();
  store = new Map();
  idCounter = 0;
  realMs = 1_000_000_000;
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'find').mockImplementation(
    async (_col: string, query: Record<string, unknown>) =>
      [...store.values()].filter((d) => Object.entries(query).every(([k, v]) => d[k] === v)) as never,
  );
  vi.spyOn(pm, 'save').mockImplementation(async (_col: string, doc: Record<string, unknown>) => {
    const id = (doc._id as string | undefined) ?? `id-${idCounter++}`;
    store.set(id, { ...doc, _id: id });
    return id;
  });
  spySaveMany(pm);
  WorldClockApi._setNowProviderForTesting(() => realMs);
  const g0 = game();
  realMs += 1000;
  rate = game() - g0;
  realMs -= 1000;
});

afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
  StuffApi.clearAll();
});

describe('Mind.temperament — the setter', () => {
  it('keeps a list of leanings', () => {
    const sp = kind(() => new Animal(), [{ disposition: 'sociability', valence: 40 }]);
    expect(sp.getTemperament()).toEqual([{ disposition: 'sociability', valence: 40 }]);
  });

  it('throws on a typo: an unknown axis, a pole word, a zero or out-of-range weight, an axis twice', () => {
    const sp = makeStuffAtPath(() => new Animal(), `/nature/idea/species/_test/typo-${seq++}`);
    expect(() => sp.setTemperament([{ disposition: 'sociabilty', valence: 3 }])).toThrow(/unknown axis/);
    expect(() =>
      sp.setTemperament([{ disposition: 'sociability', valence: 3, pole: 'Gregarious' } as unknown as ClaimSeed]),
    ).toThrow(/a leaning is/);
    expect(() => sp.setTemperament([{ disposition: 'sociability', valence: 0 }])).toThrow(/nonzero/);
    expect(() => sp.setTemperament([{ disposition: 'sociability', valence: 101 }])).toThrow(/±100/);
    expect(() =>
      sp.setTemperament([
        { disposition: 'boldness', valence: 3 },
        { disposition: 'boldness', valence: -3 },
      ]),
    ).toThrow(/twice/);
  });
});

describe('a kind without personhood RESTS at its temperament', () => {
  it('with no evidence, the body reads its kind\'s resting point (unformed — a baseline is not evidence)', async () => {
    const b = body(kind(() => new Animal(), [{ disposition: 'sociability', valence: 40 }]));
    const est = await b.traitPosition('sociability');
    expect(est.position).toBe(40);
    expect(est.band).toBe('unformed');
    expect((await b.traitPositions()).map((e) => [e.disposition, e.position])).toEqual([['sociability', 40]]);
  });

  it('evidence moves it off the resting point and decays back TO it, not to zero', async () => {
    const b = body(kind(() => new Animal(), [{ disposition: 'sociability', valence: 40 }]));
    await deed(b, 'sociability', -30);
    expect((await b.traitPosition('sociability')).position).toBeCloseTo(10, 6);
    advance(10 * HALF_LIFE);
    const rested = (await b.traitPosition('sociability')).position;
    expect(rested).toBeGreaterThan(39.9);
    expect(rested).toBeLessThanOrEqual(40);
  });

  it('writes no claim rows: an animal\'s temperament is never seeded', async () => {
    const b = body(kind(() => new Animal(), [{ disposition: 'sociability', valence: 40 }]));
    await withRootContext(b, 'seed', () => b.seedSpeciesTemperament());
    expect(await b.dispositionEntries()).toHaveLength(0);
  });
});

describe('a people\'s temperament is a light SEED that fades', () => {
  it('is written as claim rows stamped archetype species — once', async () => {
    const b = body(kind(() => new Person(), [
      { disposition: 'patience', valence: SEED },
      { disposition: 'curiosity', valence: SEED },
    ]));
    await withRootContext(b, 'seed', () => b.seedSpeciesTemperament());
    await withRootContext(b, 'seed', () => b.seedSpeciesTemperament());
    const rows = await b.dispositionEntries();
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.kind === 'claim' && r.archetype === SPECIES_SEED_ARCHETYPE)).toBe(true);
    expect(rows.map((r) => [r.disposition, r.valence]).sort()).toEqual([['curiosity', SEED], ['patience', SEED]]);
  });

  it('⭐ a failed write does not settle it: the next mint writes the seed', async () => {
    const b = body(kind(() => new Person(), [{ disposition: 'patience', valence: SEED }]));
    const write = vi.spyOn(b, 'seedTraitClaims').mockRejectedValueOnce(new Error('the store blinked'));
    await expect(withRootContext(b, 'seed', () => b.seedSpeciesTemperament())).rejects.toThrow('the store blinked');
    await withRootContext(b, 'seed', () => b.seedSpeciesTemperament());
    expect(write).toHaveBeenCalledTimes(2);
    expect(await b.dispositionEntries()).toHaveLength(1);
  });

  it('two mints at once read and write the seed once', async () => {
    const b = body(kind(() => new Person(), [{ disposition: 'patience', valence: SEED }]));
    await Promise.all([
      withRootContext(b, 'seed', () => b.seedSpeciesTemperament()),
      withRootContext(b, 'seed', () => b.seedSpeciesTemperament()),
    ]);
    expect(await b.dispositionEntries()).toHaveLength(1);
  });

  it('has no resting point: the seed decays toward zero', async () => {
    const b = body(kind(() => new Person(), [{ disposition: 'ambition', valence: SEED }]));
    await withRootContext(b, 'seed', () => b.seedSpeciesTemperament());
    expect((await b.traitPosition('ambition')).position).toBeCloseTo(SEED, 6);
    advance(HALF_LIFE);
    expect((await b.traitPosition('ambition')).position).toBeCloseTo(SEED / 2, 3);
  });

  it('never names a trait on its own (G5): below the pronounced line and every band', async () => {
    const b = body(kind(() => new Person(), [
      { disposition: 'boldness', valence: SEED },
      { disposition: 'candor', valence: SEED },
    ]));
    await withRootContext(b, 'seed', () => b.seedSpeciesTemperament());
    expect(await b.pronouncedTraits()).toEqual([]);
    expect(SEED).toBeLessThan(DEFAULT_TRAIT_DIALS.definedThreshold);
    expect(SEED).toBeLessThan(DEFAULT_TRAIT_DIALS.pronouncedThreshold);
  });

  it('a week of contrary acts outweighs it (G5) — one unit act a game day', async () => {
    const b = body(kind(() => new Person(), [{ disposition: 'patience', valence: SEED }]));
    await withRootContext(b, 'seed', () => b.seedSpeciesTemperament());
    for (let d = 1; d <= 7; d++) {
      advance(DAY);
      await deed(b, 'patience', -1);
    }
    const est = await b.traitPosition('patience');
    expect(est.position).toBeLessThan(0);
    expect(est.position).toBeCloseTo(SEED * 0.5 ** (7 / 180) - weekOfActs(1), 3);
  });

  it('…and even the most damped trope that writes 2 (falloff 0.5 a firing) outweighs it in a week', () => {
    // The estimator alone: the seed at day 0, seven daily firings of a
    // trope whose repetition halves each time (seeing-it-through: 2 · 0.5ⁿ).
    const evidence = [{ disposition: 'patience', valence: SEED, when: 0 }];
    for (let d = 1; d <= 7; d++) evidence.push({ disposition: 'patience', valence: -2 * 0.5 ** (d - 1), when: d * DAY });
    const est = TraitPosition.deriveAxis('patience', evidence, 7 * DAY);
    expect(est.position).toBeLessThan(0);
  });

  it('an authored dossier is still written after the people\'s seed, and the seed after the dossier', async () => {
    const b = body(kind(() => new Person(), [{ disposition: 'ambition', valence: SEED }]));
    await withRootContext(b, 'seed', () => b.seedSpeciesTemperament());
    await withRootContext(b, 'seed', () => b.seedTraitClaims([{ disposition: 'patience', valence: 70 }]));
    const rows = await b.dispositionEntries();
    expect(rows.map((r) => r.disposition).sort()).toEqual(['ambition', 'patience']);
  });
});

describe('every NPC person gets its people\'s seed at mint, dossier or none', () => {
  const apply = (npc: Extra | Cast, data: Record<string, unknown>) =>
    makeStuff(() => new TemplateApplier()).apply(npc, data, { mode: 'mint' });

  it('a plain Extra row (no dispositions:) — its copies share one identity: one read, one seed', async () => {
    const people = kind(() => new Person(), [{ disposition: 'candor', valence: SEED }]);
    const path = `/world/_test/agent/porter-${seq++}`;
    const reads = vi.spyOn(PersistenceManager.get(), 'find');
    const before = reads.mock.calls.length;
    for (let i = 0; i < 3; i++) {
      const porter = makeStuffAtPath(() => new Extra(), path);
      porter.setSpecies(people);
      await apply(porter, {});
    }
    const rows = [...store.values()].filter((r) => r.owner === path);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: 'claim', archetype: SPECIES_SEED_ARCHETYPE, disposition: 'candor', valence: SEED });
    expect(reads.mock.calls.length - before).toBe(1);
  });

  it('a Cast row with a dossier gets the dossier as today, and its people\'s seed', async () => {
    const people = kind(() => new Person(), [{ disposition: 'ambition', valence: SEED }]);
    const path = `/world/_test/agent/tolla-${seq++}`;
    const tolla = makeStuffAtPath(() => new Cast(), path);
    tolla.setSpecies(people);
    await apply(tolla, { dispositions: [{ disposition: 'patience', valence: 70 }] });
    const rows = await tolla.dispositionEntries();
    expect(rows.map((r) => [r.disposition, r.archetype ?? ''])).toEqual(
      expect.arrayContaining([['patience', ''], ['ambition', SPECIES_SEED_ARCHETYPE]]),
    );
    expect(rows).toHaveLength(2);
  });

  it('an animal NPC gets no seed (it rests at its kind instead)', async () => {
    const path = `/world/_test/agent/hound-${seq++}`;
    const hound = makeStuffAtPath(() => new Extra(), path);
    hound.setSpecies(kind(() => new Animal(), [{ disposition: 'sociability', valence: 30 }]));
    await apply(hound, {});
    expect(await hound.dispositionEntries()).toHaveLength(0);
  });
});

describe('testharness trait reads an animal (F1)', () => {
  it('a beast is Dispositioned, and the report reads its trait', async () => {
    const wolf = makeStuffAtPath(() => new Beast(), `/stuff/agent/_test/wolf-${seq++}`);
    wolf.setSpecies(kind(() => new Animal(), [{ disposition: 'boldness', valence: 30 }]));
    expect(MixinApi.isDispositioned(wolf)).toBe(true);
    const r = await TestHarnessApi.seedTrait(`#${wolf.stuffId}`, 'boldness', 10);
    expect(r).toMatchObject({ axis: 'boldness', valence: 10, band: 'unformed' });
    expect((await wolf.traitPosition('boldness')).position).toBeCloseTo(40, 6);
  });
});

/** Seven daily acts, read at day 7 — Σ valence · 2^(−(7−d)/180), d = 1..7 (≈ 6.94 for 1). */
function weekOfActs(valence: number): number {
  let sum = 0;
  for (let d = 1; d <= 7; d++) sum += valence * 0.5 ** ((7 - d) / 180);
  return sum;
}
