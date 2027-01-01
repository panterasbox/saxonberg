/**
 * ⭐ The shipped species rows say how their kind sleeps (organism-sleep
 * W0: D3, D13, D21). Every animal row extends a kind; every row that
 * sleeps resolves a habit; and a body that sleeps whenever the rule says
 * settles, on bare ground, within `[0.7, 1.4] × need` hours a day.
 */
import { describe, expect, it } from 'vitest';
import { effectiveRow, inheritanceIndex, isAbstractRow } from '../../../../../scripts/pack-roots';
import { SHIPPED_SLEEP_DIALS as D, SleepHabit, type SleepDepth } from '../SleepHabit';

const KIND = '/nature/idea/species/kind/';
const C = '/platform/idea/species/';
/** The species classes (each extends the base); the sleepers compose `Sleep` (species W1). */
const SPECIES = new Set(['Insect', 'Animal', 'Domesticate', 'AquaticAnimal', 'Person', 'ConstructedPerson', 'Spirit', 'Plant', 'Fungus'].map((c) => C + c));
const SLEEPERS = new Set(['Insect', 'Animal', 'Domesticate', 'AquaticAnimal', 'Person'].map((c) => C + c));

interface Row { path: string; cls: string; data: Record<string, unknown>; chain: string[] }

function speciesRows(): Row[] {
  const idx = inheritanceIndex();
  const out: Row[] = [];
  for (const [path, row] of idx.rows) {
    const eff = effectiveRow(path, idx.rows, idx.rules);
    if (eff.error || !eff.class || !SPECIES.has(eff.class)) continue;
    if (isAbstractRow(path, idx.rows)) continue;
    const chain: string[] = [];
    let p = row.raw.extends;
    while (typeof p === 'string') { chain.push(p); p = idx.rows.get(p)?.raw.extends; }
    out.push({ path, cls: eff.class, data: eff.data as Record<string, unknown>, chain });
  }
  return out;
}

function habitOf(r: Row): SleepHabit | null {
  if (!SLEEPERS.has(r.cls)) return null;
  const d = r.data;
  return new SleepHabit({
    needH: (d.sleepNeed as number | undefined) ?? 8,
    boutH: (d.sleepBout as number | undefined) ?? 8,
    standing: d.sleepsStanding === true,
    depth: ((d.sleepDepth as SleepDepth | undefined) ?? 'light'),
    cover: (d.cover as string[] | undefined) ?? [],
    band: (d.circadianBand as string | undefined) ?? '',
  });
}

/**
 * Hours a day asleep for a body that sleeps whenever the rule says, lying
 * on bare ground — the case D3 states (*horse lying 3.5 h*). A standing
 * kind dozing on its feet rests shallower and so sleeps longer, by design.
 */
function settledHours(h: SleepHabit): number {
  const dt = 1 / 60;
  const days = 30;
  const quality = 1 / 2; // bare ground against the reference bed
  let level = 100;
  let boutLeft = 0;
  const base = 1; // lying
  let asleepH = 0;
  for (let t = 0; t < days * 24; t += dt) {
    const hour = (6 + t) % 24;
    if (boutLeft > 0) {
      level = Math.min(100, level + D.refillPctPerH * h.refillScale() * base * quality * dt);
      boutLeft -= dt;
      if (t >= 5 * 24) asleepH += dt;
    } else if (h.due(level, hour, D)) {
      boutLeft = h.boutH;
    } else {
      level = Math.max(0, level - h.drainPerH(hour, D) * dt);
    }
  }
  return asleepH / (days - 5);
}

describe('species rows — how a kind sleeps', () => {
  const rows = speciesRows();
  // ⭐ idea-rows D8: `kind/animal`, `kind/plant` and `kind/fungus` state the
  // kingdom; the SLEEP kinds are build-3's seven, which extend `kind/animal`.
  // The insect kind (species W1) names a class, not a sleep; the animate kind
  // (species W3) is the kingdom the animal kind and the shade share.
  const FAMILY = new Set([`${KIND}animate`, `${KIND}animal`, `${KIND}plant`, `${KIND}fungus`, `${KIND}insect`]);
  const sleepKind = (c: string): boolean => c.startsWith(KIND) && !FAMILY.has(c);
  const animals = rows.filter((r) => r.path.includes('/animalia/') || r.chain.some(sleepKind));

  it('finds the census', () => {
    expect(animals.length).toBeGreaterThanOrEqual(38);
  });

  it('every animal row extends a sleep kind, except the two that are not bodies', () => {
    const loose = animals.filter((r) => !r.chain.some(sleepKind)).map((r) => r.path);
    // The silkworm is a tray's state and the honeybee a colony: neither is a Creature.
    expect(loose.sort()).toEqual([
      '/nature/idea/species/animalia/arthropoda/insecta/hymenoptera/apidae/apis/mellifera',
      '/nature/idea/species/animalia/arthropoda/insecta/lepidoptera/bombycidae/bombyx/mori',
    ]);
  });

  it('every homo row is a deep sleeper (D8); the shade does not sleep', () => {
    for (const r of rows.filter((x) => x.path.includes('/hominidae/homo/'))) {
      expect(habitOf(r)?.depth, r.path).toBe('deep');
    }
    expect(habitOf(rows.find((r) => r.path === '/nature/idea/species/shade')!)).toBeNull();
  });

  it('the wolf is crepuscular and beds in bracken', () => {
    const w = habitOf(rows.find((r) => r.path === '/nature/idea/species/wolf')!)!;
    expect(w.band).toBe('crepuscular');
    expect(w.cover).toEqual(['bracken', 'den']);
  });

  // ⚠ People are out of the bound: a person's sleep is chosen and taken in a
  // bed (D4), never the animal's rule on bare ground. Each still resolves.
  it('every kind-backed animal row resolves a habit inside the D3 bound on bare ground', () => {
    for (const r of animals.filter((x) => x.chain.some(sleepKind))) {
      if (r.chain.includes(`${KIND}hominid`)) {
        expect(habitOf(r) === null || habitOf(r)!.needH === 8, r.path).toBe(true);
        continue;
      }
      const h = habitOf(r);
      if (h === null) continue;
      const got = settledHours(h);
      expect(got, `${r.path}: ${got.toFixed(1)} h against a need of ${h.needH}`).toBeGreaterThanOrEqual(0.7 * h.needH);
      expect(got, `${r.path}: ${got.toFixed(1)} h against a need of ${h.needH}`).toBeLessThanOrEqual(1.4 * h.needH);
    }
  });

  // ⭐ The bedding a kept animal lies in is found by a WORD (D12): a fixture
  // whose keyword is one of its species' `cover` words. A bedding row whose
  // words no species names is straw no animal ever lies in — silently.
  it('every authored bedding answers to a cover word some species names (W5)', () => {
    const BEDDING = '/goods/furniture/thing/fixture/furniture/straw-bedding';
    const idx = inheritanceIndex();
    const words = new Set(rows.flatMap((r) => (r.data.cover as string[] | undefined) ?? []));
    const bedding: string[] = [];
    for (const path of idx.rows.keys()) {
      let p: string | undefined = path;
      let isBedding = false;
      while (typeof p === 'string') {
        if (p === BEDDING) { isBedding = true; break; }
        p = idx.rows.get(p)?.raw.extends as string | undefined;
      }
      if (!isBedding) continue;
      bedding.push(path);
      const keywords = (effectiveRow(path, idx.rows, idx.rules).data as { keywords?: string[] }).keywords ?? [];
      expect(keywords.some((k) => words.has(k)), `${path} answers to none of ${[...words].join(', ')}`).toBe(true);
    }
    expect(bedding).toContain(BEDDING);
  });
});
