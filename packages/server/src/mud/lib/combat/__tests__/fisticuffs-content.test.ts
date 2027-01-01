/**
 * Fisticuffs content invariant (the bar-fight build): every humanoid
 * species row in the shipped `homo` clade declares the mass-scaled blunt
 * fist, so a disarmed or bare-handed person can always brawl. A
 * content-shape test (the libations-annexes precedent — read the pack
 * yaml directly), scoped to the `hominidae/homo` directory: the
 * `tutor-bot` construct and every beast are deliberately out of scope
 * (a robot throwing hands is a separate design question).
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { rowFile, packFiles } from "../../../../../scripts/pack-roots";

const HOMO = "/nature/idea/species/animalia/chordata/mammalia/primates/hominidae/homo/";

interface Fist {
  key?: string;
  channel?: string;
  massScaled?: boolean;
}
interface SpeciesRow {
  extends?: string;
  data?: { sentient?: boolean; naturalAttacks?: Fist[] };
}

// The peoples state the fist once, on the `hominid` kind they extend
// (idea-rows W5), so the row under test is the EFFECTIVE one: the nearest
// `naturalAttacks` along the row's `extends:` chain.
function attacksOf(row: SpeciesRow): Fist[] {
  if (row.data?.naturalAttacks) return row.data.naturalAttacks;
  if (!row.extends) return [];
  const parent = parse(
    readFileSync(rowFile(row.extends), "utf8"),
  ) as SpeciesRow;
  return attacksOf(parent);
}

describe("fisticuffs — the humanoid clade carries the mass-scaled fist", () => {
  const rows = packFiles().filter(
    (f) => f.tree === "content" && f.address.startsWith(HOMO) && !f.address.slice(HOMO.length).includes("/"),
  );

  it("finds the shipped homo rows", () => {
    // 14 since species W2 retired the half species.
    expect(rows.length).toBeGreaterThanOrEqual(14);
  });

  for (const { address, file } of rows) {
    it(`${address.slice(HOMO.length)} declares a mass-scaled blunt fist`, () => {
      const row = parse(readFileSync(file, "utf8")) as SpeciesRow;
      const attacks = attacksOf(row);
      const fist = attacks.find((a) => a.key === "fist");
      expect(fist, `${address} has a fist natural attack`).toBeDefined();
      expect(fist!.channel).toBe("blunt");
      expect(fist!.massScaled).toBe(true);
    });
  }
});
