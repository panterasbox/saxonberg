/**
 * check-one-substance — a substance is defined ONCE.
 *
 * Two material rows for one stuff are two different things to a palate, to a
 * pile and to a pour: the juice in the carton never met the juice from the
 * press (orange juice and spent grain each had two rows until the cuisine
 * move, 2026-12-29). One owner for each substance, the pack whose process
 * makes it; as many goods made of it as anybody likes.
 *
 * It compares NAMES: two instanceable material rows (`…/idea/material/…`, not
 * `abstract`), wherever they ship, whose effective `name` is the same word. A
 * child that inherits its parent's name is the same finding, for it reads the
 * same to a player. ⚠ So two names for one substance pass it.
 *
 * Two different things may share a word. Each such name is listed in
 * {@link TWO_THINGS} with its rows and its reason; a listing that no longer
 * matches the tree fails too, so the list cannot outlive its rows.
 */

import { effectiveRow, inheritanceIndex, isAbstractRow, type TemplateRow } from "./pack-roots";

/** One word, two stuffs: the rows that may share it, and why. */
export const TWO_THINGS: Readonly<Record<string, { rows: readonly string[]; why: string }>> = {
  ash: {
    rows: ["/nature/idea/material/mineral/ash", "/nature/idea/material/wood/ash"],
    why: "what a fire leaves, and the timber of the ash tree",
  },
  blood: {
    rows: ["/nature/idea/material/food/meat/blood", "/nature/idea/material/tissue/blood"],
    why: "the kitchen's blood, a food that spoils, and the blood in a body",
  },
  plaster: {
    rows: ["/nature/idea/material/mineral/plaster", "/trade/ceramics/idea/material/cast-plaster"],
    why: "the powder in the sack, and what it is once it has set in a mold; a second word is the owner's to choose, for a player reads it",
  },
};

const normal = (name: string): string => name.replace(/-/g, " ").trim().toLowerCase();

export function sharedNames(rows: ReadonlyMap<string, TemplateRow>): Map<string, string[]> {
  const by = new Map<string, string[]>();
  for (const path of rows.keys()) {
    if (!path.includes("/idea/material/") || isAbstractRow(path, rows)) continue;
    const name = effectiveRow(path, rows).data.name;
    if (typeof name !== "string" || name.length === 0) continue;
    by.set(normal(name), [...(by.get(normal(name)) ?? []), path]);
  }
  return new Map([...by].filter(([, paths]) => paths.length > 1).map(([n, paths]) => [n, paths.sort()]));
}

export function checkOneSubstance(
  rows: ReadonlyMap<string, TemplateRow>,
  allowed: Readonly<Record<string, { rows: readonly string[]; why: string }>> = TWO_THINGS,
): string[] {
  const shared = sharedNames(rows);
  const out: string[] = [];
  for (const [name, paths] of [...shared].sort()) {
    const known = allowed[name];
    if (known && paths.join() === [...known.rows].sort().join()) continue;
    out.push(`'${name}' is ${paths.length} rows: ${paths.join(", ")}`);
  }
  for (const [name, known] of Object.entries(allowed)) {
    if (!shared.has(name)) out.push(`'${name}' is listed as two things (${known.rows.join(", ")}), and no two rows share it now — drop the listing`);
  }
  return out;
}

function main(): void {
  const { rows } = inheritanceIndex();
  const substances = [...rows.keys()].filter((p) => p.includes("/idea/material/")).length;
  const findings = checkOneSubstance(rows);
  if (substances === 0) findings.push("read no material row at all — the walk is broken");
  if (findings.length === 0) {
    console.info(
      `check-one-substance: ok — ${substances} material rows, one row to a name but for ${Object.keys(TWO_THINGS).length} words that are two things (${Object.keys(TWO_THINGS).join(", ")}).`,
    );
    return;
  }
  for (const f of findings) console.error(`  ✗ ${f}`);
  console.error(
    `\n✖ check-one-substance: ${findings.length} finding(s). Keep the row of the pack whose process makes it, point the rest at it, ` +
      `or say in TWO_THINGS why the word names two different stuffs.`,
  );
  process.exitCode = 1;
}

if (process.argv[1] && process.argv[1].endsWith("check-one-substance.ts")) {
  main();
}
