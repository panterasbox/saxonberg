/**
 * ⭐⭐ The species-capabilities golden (species W0, plan D7) — what every
 * shipped species answers TODAY, frozen, so the decomposition (W1: a base
 * plus capabilities composed by classes, the material pattern) proves it
 * preserved every value rather than arguing it.
 *
 * For every concrete species row (abstract kinds excluded), the row is
 * minted the way the engine mints it — its effective data (`extends:`
 * resolved) through the real `TemplateApplier` — and every public getter's
 * answer is recorded under a **stable value key** (`vision`, `smell`,
 * `taste`, `smells`, `mindFeeds`, `sleepHabit`, …), never the getter's
 * name: W1 renames the reads (`senseProfile('vision')`,
 * `Physiology.getSmells`) and must reproduce these values except the lines
 * it lists as intended retirements (the sentinels; `sentient` → Personhood).
 *
 * ⭐ W1 made three edits here and no others: `CLASSES` holds the species
 * classes, `speciesRows` selects rows whose class extends the base, and
 * `answers` reads each key through its capability (absent capability →
 * the value the old default gave, which is the proof absent-is-absent did
 * not change behavior). The snapshot's W1 diff is exactly the listed
 * retirements: `sentient` → `person`; `sleeps`/`sleepHabit` on the kinds
 * that compose no `Sleep` (plants, fungi, the shade, the construct); and
 * the shade, which stopped extending the human row and states its own.
 *
 * Cheap by construction: no database. Every constituent a row cites is
 * made resident from its own row (body plans with the two figures the
 * species falls back to; kingdom clades; the aromas it smells of), the load
 * door is stubbed, and the
 * three async setters that warm catalogues (`body`, `variants`,
 * `phenology`) are applied through their fixture doors (`apply<Field>`),
 * which store the same value without the catalogue round-trip.
 *
 * Regenerate only deliberately: `npx vitest run <this file> -u`.
 */

import '../../../../../test-bootstrap';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import Species from '../../../../lib/species/Species';
import Insect from '../Insect';
import Animal from '../Animal';
import Domesticate from '../Domesticate';
import AquaticAnimal from '../AquaticAnimal';
import Person from '../Person';
import ConstructedPerson from '../ConstructedPerson';
import Spirit from '../Spirit';
import Plant from '../Plant';
import Fungus from '../Fungus';
import { MixinApi } from '../../../../api/mixin';
import BodyPlan from '../BodyPlan';
import Clade from '../Clade';
import TemplateApplier from '../../TemplateApplier';
import { StuffApi } from '../../../../api/stuff';
import { PerceptionApi } from '../../../../api/perception';
import { makeStuff, makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';
import {
  effectiveRow,
  inheritanceIndex,
  isAbstractRow,
} from '../../../../../../scripts/pack-roots';

const BODY_PLAN = '/platform/idea/species/BodyPlan';
const CLADE = '/platform/idea/species/Clade';

/** Row class → constructor: every species class (each extends the base). */
const CLASSES: Record<string, () => Species> = {
  '/platform/idea/species/Insect': () => new Insect(),
  '/platform/idea/species/Animal': () => new Animal(),
  '/platform/idea/species/Domesticate': () => new Domesticate(),
  '/platform/idea/species/AquaticAnimal': () => new AquaticAnimal(),
  '/platform/idea/species/Person': () => new Person(),
  '/platform/idea/species/ConstructedPerson': () => new ConstructedPerson(),
  '/platform/idea/species/Spirit': () => new Spirit(),
  '/platform/idea/species/Plant': () => new Plant(),
  '/platform/idea/species/Fungus': () => new Fungus(),
};

/** Fields whose setter warms a catalogue; applied through the fixture door instead. */
const FIXTURE_DOORS = ['body', 'variants', 'phenology'] as const;

interface SpeciesRow {
  path: string;
  cls: string;
  data: Record<string, unknown>;
}

const index = inheritanceIndex();

function rowData(path: string): { cls: string | undefined; data: Record<string, unknown> } {
  const eff = effectiveRow(path, index.rows, index.rules);
  return { cls: eff.class ?? undefined, data: (eff.data ?? {}) as Record<string, unknown> };
}

/** Every concrete species row: a row whose class extends the base (a species class). */
function speciesRows(): SpeciesRow[] {
  const out: SpeciesRow[] = [];
  for (const path of index.rows.keys()) {
    const eff = effectiveRow(path, index.rows, index.rules);
    if (eff.error || !eff.class || !(eff.class in CLASSES)) continue;
    if (isAbstractRow(path, index.rows)) continue;
    out.push({ path, cls: eff.class, data: eff.data as Record<string, unknown> });
  }
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

/** Make the plans and clades every species cites resident, from their own rows. */
function standConstituents(rows: readonly SpeciesRow[]): void {
  const plans = new Set<string>();
  const clades = new Set<string>();
  for (const r of rows) {
    if (typeof r.data._bodyPlanPath === 'string') plans.add(r.data._bodyPlanPath);
    for (const d of Object.values((r.data.development ?? {}) as Record<string, { plan?: unknown }>)) {
      if (typeof d?.plan === 'string') plans.add(d.plan);
    }
    // ⭐ species W5: a species names its nearest rung; the chain above it stands too.
    let c: unknown = r.data.clade;
    while (typeof c === 'string' && !clades.has(c)) {
      clades.add(c);
      c = rowData(c).data.parent;
    }
    // An aroma a species smells of: resident, so `setSmells` resolves it with no load.
    for (const t of (r.data.smells ?? []) as { aroma?: unknown }[]) {
      if (typeof t?.aroma === 'string') PerceptionApi.aromas().remember(t.aroma, { threshold: 1 }, null);
    }
  }
  for (const p of plans) {
    const { cls, data } = rowData(p);
    if (cls !== BODY_PLAN) throw new Error(`golden: ${p} is cited as a body plan and is not one (${String(cls)})`);
    makeStuffAtPath(() => {
      const plan = new BodyPlan();
      if (typeof data.baseMass === 'number') plan.setBaseMass(data.baseMass);
      if (typeof data.baseStature === 'number') plan.setBaseStature(data.baseStature);
      return plan;
    }, p);
  }
  for (const c of clades) {
    const { cls, data } = rowData(c);
    if (cls !== CLADE) throw new Error(`golden: ${c} is cited as a rung and is not a Clade (${String(cls)})`);
    makeStuffAtPath(() => {
      const clade = new Clade();
      if (typeof data.rank === 'string') clade.setRank(data.rank as never);
      if (typeof data.parent === 'string') clade.setParent(data.parent);
      return clade;
    }, c);
  }
}

async function mint(row: SpeciesRow): Promise<Species> {
  const sp = makeStuffAtPath(CLASSES[row.cls]!, row.path);
  const data = { ...row.data };
  for (const f of FIXTURE_DOORS) delete data[f];
  await makeStuff(() => new TemplateApplier()).apply(sp, data, { mode: 'mint' });
  sp.applyBody((row.data.body as never) ?? null);
  sp.applyVariants((row.data.variants as never) ?? null);
  if (MixinApi.hasPhenology(sp)) sp.applyPhenology((row.data.phenology as never) ?? null);
  return sp;
}

/** A getter's answer as plain data (value classes flattened; undefined → null). */
function plain(v: unknown): unknown {
  return v === undefined ? null : (JSON.parse(JSON.stringify(v)) as unknown);
}

/**
 * ⭐ Every public getter, under a STABLE VALUE KEY. Grouped by the
 * capability the plan (D2, N2) moves it to, so W1's diff reads by group.
 */
function answers(sp: Species): Record<string, unknown> {
  const person = MixinApi.hasPersonhood(sp) ? sp : null;
  const mind = MixinApi.hasMind(sp) ? sp : null;
  const senses = MixinApi.hasSenses(sp) ? sp : null;
  const sleep = MixinApi.hasSleep(sp) ? sp : null;
  const tract = MixinApi.hasTractability(sp) ? sp : null;
  const habitat = MixinApi.hasHabitat(sp) ? sp : null;
  const phys = MixinApi.hasPhysiology(sp) ? sp : null;
  const phen = MixinApi.hasPhenology(sp) ? sp : null;
  const weapons = MixinApi.hasNaturalWeapons(sp) ? sp : null;
  const a: Record<string, unknown> = {
    // ── the base (D2) ──
    binomial: sp.getBinomial(),
    commonNames: sp.getCommonNames(),
    variants: sp.getVariants(),
    development: sp.getDevelopment(),
    bodyPlan: sp.getBodyPlanPath(),
    kingdom: sp.getKingdom()?.getTemplatePath() ?? null,
    // ── the tree (species W5, D11) ──
    clade: sp.getCladePath(),
    folkName: sp.getFolkName(),
    marks: sp.getMarks().map((m) => m.toSpec()),
    defaultMaterial: sp.getDefaultMaterialPath(),
    lifecycleStates: sp.getLifecycleStates(),
    sexDeterminationSystem: sp.getSexDeterminationSystem(),
    reproductiveMode: sp.getReproductiveMode(),
    adultMass: sp.getAdultMass(),
    baseMass: sp.getBaseMass(),
    stature: sp.getStature(),
    body: sp.getBodyDelta(),
    breeding: phen?.getBreeding() ?? null,
    pays: sp.getPays(),
    ageCurve: sp.getAgeCurve(),
    lifespanMin: sp.getLifespanMin(),
    lifespanMax: sp.getLifespanMax(),
    diet: sp.getDiet(),
    nameBanks: person?.getNameBanks() ?? [],
    facultyProfile: person?.getFacultyProfile() ?? null,
    innateMixins: sp.getInnateMixins(),
    shortDescription: sp.getShortDescription(),
    // `illustration` left the golden with images !903: a picture is an `illustration`
    // document hung on the node, not a capability of the species row.
    // ── Personhood (was `sentient`) ──
    person: person !== null,
    // ── Mind (feeds + temperament) ──
    mind: mind !== null,
    mindFeeds: mind?.getMindFeeds() ?? [],
    // W4: where the kind's traits start (a people) or rest (any other mind).
    temperament: mind?.getTemperament() ?? [],
    // ── Senses (one capability, a profile per channel) ──
    vision: senses?.senseProfile('vision') ?? null,
    smell: senses?.senseProfile('smell') ?? null,
    taste: senses?.senseProfile('taste') ?? null,
    // W3: the hearing and touch profiles, and which channels the kind has at all.
    hearing: senses?.senseProfile('hearing') ?? null,
    touch: senses?.senseProfile('touch') ?? null,
    channels: senses ? Object.keys(senses.getSenses()).sort() : [],
    // ── Sleep ──
    sleeps: sleep !== null,
    sleepHabit: sleep?.getSleepHabit() ?? null,
    circadianBand: sp.getCircadianBand(),
    // ── Tractability ──
    handlingRange: tract?.getHandlingRange() ?? null,
    biddability: tract?.getBiddability() ?? null,
    feedingStyles: tract?.getFeedingStyles() ?? null,
    // ── Habitat ──
    habitat: habitat?.getHabitat() ?? null,
    habitatByStage: habitat?.getHabitatByStage() ?? {},
    // ── Physiology (vitals, blood, thermal strategy, moult, scent) ──
    vitalProfile: phys?.getVitalProfile() ?? null,
    bloodGroups: phys?.getBloodGroups() ?? null,
    thermalStrategy: phys?.getThermalStrategy() ?? 'endotherm',
    moultEveryDays: phys?.getMoultEveryDays() ?? 0,
    smells: phys?.getSmells() ?? [],
    // ── Phenology ──
    phenology: phen?.getPhenology() ?? [],
    // ── NaturalWeapons ──
    naturalAttacks: weapons?.getNaturalAttacks() ?? [],
    affordedGambits: weapons?.getAffordedGambits() ?? [],
  };
  return Object.fromEntries(Object.entries(a).map(([k, v]) => [k, plain(v)]));
}

describe('⭐⭐ species capabilities — every getter of every species, frozen at W0 (read through capabilities since W1)', () => {
  const rows = speciesRows();
  const golden: Record<string, Record<string, unknown>> = {};

  beforeAll(async () => {
    vi.spyOn(StuffApi, 'ensureConstituent').mockResolvedValue(undefined);
    standConstituents(rows);
    for (const r of rows) golden[r.path] = answers(await mint(r));
  });

  afterAll(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  // 87 at W0; species W2 (D17): the half species and the tutor-bot's row
  // retired (−3), four peoples added (+4).
  it('finds every concrete species row (90 since W5 — the lambret and the ringtail)', () => {
    expect(rows).toHaveLength(90);
  });

  it('every species answers every key', () => {
    const keys = Object.keys(answers(makeStuff(() => new Species()))).sort();
    for (const [path, a] of Object.entries(golden)) expect(Object.keys(a).sort(), path).toEqual(keys);
  });

  it('⭐ the answers match the golden', async () => {
    await expect(JSON.stringify(golden, null, 2) + '\n').toMatchFileSnapshot(
      './goldens/species-capabilities.golden.json',
    );
  });
});
