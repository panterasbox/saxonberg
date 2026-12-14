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
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const HOMO = fileURLToPath(
  new URL(
    "../../../../../../content/species-and-names/content/stuff/idea/" +
      "species/animalia/chordata/mammalia/primates/hominidae/homo/",
    import.meta.url,
  ),
);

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
const STUFF = fileURLToPath(
  new URL("../../../../../../content/species-and-names/content/stuff/", import.meta.url),
);
function attacksOf(row: SpeciesRow): Fist[] {
  if (row.data?.naturalAttacks) return row.data.naturalAttacks;
  if (!row.extends?.startsWith("/stuff/")) return [];
  const parent = parse(
    readFileSync(STUFF + row.extends.slice("/stuff/".length) + ".yaml", "utf8"),
  ) as SpeciesRow;
  return attacksOf(parent);
}

describe("fisticuffs — the humanoid clade carries the mass-scaled fist", () => {
  const files = readdirSync(HOMO).filter((f) => f.endsWith(".yaml"));

  it("finds the shipped homo rows", () => {
    // 14 since species W2 retired the half species.
    expect(files.length).toBeGreaterThanOrEqual(14);
  });

  for (const file of files) {
    it(`${file} declares a mass-scaled blunt fist`, () => {
      const row = parse(readFileSync(HOMO + file, "utf8")) as SpeciesRow;
      const attacks = attacksOf(row);
      const fist = attacks.find((a) => a.key === "fist");
      expect(fist, `${file} has a fist natural attack`).toBeDefined();
      expect(fist!.channel).toBe("blunt");
      expect(fist!.massScaled).toBe(true);
    });
  }
});
