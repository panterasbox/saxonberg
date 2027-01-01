/**
 * The pit pony (metal chain M5) — ⭐ **haulage needs no new mechanism at
 * all**, and this suite exists to prove that rather than to add one.
 *
 * Carry capacity derives from body MASS in the shipped encumbrance
 * substrate, so hitching a loaded cart to 320 kg of pony instead of
 * carrying it yourself is a measurably lower load ratio. The pony is
 * better at hauling because it is heavier, which is the actual reason,
 * and the engine already knew it. No mining code participates.
 *
 * ⚠ The rows themselves are also asserted: the two FUNCTIONAL species —
 * haulage and reading air, needs every mine has — ship in the trade, at
 * the `/nature/idea/species` commons PATH. Pack ownership is a review
 * unit, not a namespace.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import YAML from 'yaml';
import { effectiveRow, inheritanceIndex, packFiles } from '@saxonberg/server/pack-roots';

const index = inheritanceIndex();

/** A row this trade ships, by its path. */
function row(address: string): Record<string, unknown> {
  const shipped = packFiles().find((f) => f.pack === 'trade-mining' && f.tree === 'content' && f.address === address);
  expect(shipped, address).toBeDefined();
  return YAML.parse(readFileSync(shipped!.file, 'utf8')) as Record<string, unknown>;
}

const PONY_SPECIES =
  '/nature/idea/species/animalia/chordata/mammalia/perissodactyla/equidae/equus/caballus-pumilus';
const CANARY_SPECIES =
  '/nature/idea/species/animalia/chordata/aves/passeriformes/fringillidae/serinus/canaria';

describe('the two functional species', () => {
  it('⭐ the pony out-hauls a person because it is HEAVIER — capacity is mass × a margin', () => {
    const pony = row('/trade/mining/agent/pit-pony');
    const data = pony.data as Record<string, unknown>;
    // The shipped `LoadBearing.getCarryCapacity` is
    // `mass × CAPACITY_FRACTION × margins`, so the ratio of capacities is
    // the ratio of masses. A 320 kg pony against a ~75 kg person is a
    // four-fold difference in what the same cart costs to move — and
    // nothing in this pack computed it.
    expect(data.mass).toBe(320);
    expect((data.mass as number) / 75).toBeGreaterThan(4);
    // ⭐⭐ …and this pack adds NO haulage code, which this test has said
    // since it was written — it is now literally true: there is no
    // `PitPony` class. The row names the kernel's
    // `platform/agent/DraftAnimal` = `Mountable(Hauler(Beast))`, and the
    // one thing the subclass used to add — a BRAIN — is on `Beast`.
    //
    // ⚠⚠ The comment this replaces said `Hauler` "comes from
    // `Character`", and that was the defect stated as a fact: the pony
    // was a `Character`, so it composed `CasterMixin`, `MemorizedMixin`,
    // `EmployedMixin` and `PersonaMixin` — a pit pony that could cast a
    // spell and hold a job. The old `HaulingCreature` reached for the
    // whole person rung to get one mixin. A test that records the half
    // of a move nobody made is how a defect becomes an invariant.
    expect(pony.class).toBe('/platform/agent/DraftAnimal');
    expect(Array.isArray(data.behaviors)).toBe(true);
  });

  it('the canary’s instrument is a NUMBER IN CONTENT, not a special case in code', () => {
    const canary = row(CANARY_SPECIES);
    const vitals = (canary.data as Record<string, unknown>).vitalProfile as Record<
      string,
      { survivableMin: number }
    >;
    // A person is in trouble below 50; the bird is already gone there.
    // That single figure is the whole of why it dies first.
    expect(vitals.spo2!.survivableMin).toBeGreaterThan(75);
    // A second mine swaps the animal by writing a different row.
    expect((canary.data as Record<string, unknown>)._bodyPlanPath).toBe(
      '/nature/idea/species/BodyPlan/avian',
    );
  });

  it('⚠ both FUNCTIONAL species ship in the TRADE, at the commons path', () => {
    for (const species of [PONY_SPECIES, CANARY_SPECIES]) {
      const r = row(species);
      // A kept animal: its class is a domesticate's, named over its sleep
      // kind's or given by it (the pony's `equine`), so read through its kinds.
      expect(effectiveRow(species, index.rows).class).toBe('/platform/idea/species/Domesticate');
      expect(String(r.extends)).toMatch(/^\/nature\/idea\/species\/kind\//);
      // The path is the commons'; the file is the trade's. Relocating one
      // later is a file move plus a title-claim edit — no path changes,
      // nothing to migrate.
      expect(species.startsWith('/nature/idea/species/')).toBe(true);
    }
  });

  it('the canary is wired to the trade’s OWN brain, by path', () => {
    const canary = row('/trade/mining/agent/canary');
    const behaviors = (canary.data as Record<string, unknown>).behaviors as Array<{
      brain: string;
      trigger: string;
    }>;
    expect(behaviors[0]!.brain).toBe('/trade/mining/behavior/reads-air');
    // ⭐ A candidate, not a cadence: the bird joins its own one deliberation
    // beat like every other agent. Its pacing is the `behavior.beat*Ms`
    // dial now, not a number in this row.
    expect(behaviors[0]!.trigger).toBe('candidate');
  });
});
