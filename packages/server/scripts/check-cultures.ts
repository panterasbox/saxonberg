/**
 * lint:cultures — ⭐⭐ **a culture is a set of claims, and what it shapes is
 * checked against them** (culture-slate § A culture is a set of claims;
 * culture-language D7).
 *
 * > *"we make a claim about content and then validate against that claim."*
 * > — the owner
 *
 * Every culture, language and script any pack ships (a `cultures/`,
 * `languages/` or `scripts/` folder at a content root or one folder down — one folder per culture)
 * is read through its own value class (`lib/culture/*`, the catalogues'
 * parse) and checked:
 *
 * - **Shape.** The row parses (a seed with no citation is refused there).
 * - **Conditions in the world's vocabulary** (ruling 22, G3). A `scarce` or
 *   `abundant` entry is one of the settlement model's nineteen needs, a
 *   material, a biome or an anthrome; `biome` and `above.biome` are biomes;
 *   `above.anthrome` is an anthrome. Never a free word.
 * - **Citations.** Every `expresses:` (a seed line, a holiday, a core word,
 *   a set phrase, a script) names a claim its culture makes
 *   (`Culture.hasClaim`); every word and phrase of a culture's language
 *   cites one; a language's or script's `culture:` and a culture's
 *   `language:`/`script:` name a shipped row.
 * - **Foods.** Every `foodways:` food names a shipped recipe or a shipped
 *   material (never an abstract kind) and cites a claim.
 * - **Phonology.** Every core word and set phrase fits its language's own
 *   sounds (`Language.fits`), unless marked `loan: <reason>` or
 *   `homage: <reason>`.
 * - **The ethos's rules** (ruling 29). One pole per axis; three points at
 *   most, a `fiercely` pole counting two; an empty ethos passes; nothing is
 *   conserved across cultures.
 * - **Unique handles.** No two languages share a `handle` (`say --in` takes
 *   it).
 * - **Name banks** (culture-language D2 — names follow culture). A bank
 *   parses (`NameBank`: it names its `culture:`, its tiers are `common`,
 *   `uncommon`, `rare`, a `homage`/`loan` mark sits at the rare tier and
 *   says why); its culture is shipped and names it back (`naming.bank`), as
 *   every culture's `naming.bank` names a shipped bank of its own; every
 *   name keeps the culture's naming pattern (a half the pattern draws from
 *   a list — a Ninefold surname is one of its `halls` — is one of that
 *   list); and every other name fits the culture's language's sounds,
 *   unless marked. ⛔ No bank anywhere holds a {@link RETIRED_NAMES} name.
 * - **Marks** (culture-language D5). Every row's `markScript` names a shipped
 *   script (`''`, the common letters, is the default and never written).
 *
 * ⭐ The gate carries its own lists (a linter carries its own knowledge —
 * no kernel declaration whose only reader is a gate): the nineteen needs
 * (docs/settlement-model.md § 1), the ethos axes (culture-slate § The
 * ethos) and the anthromes (biome-normalization-slate D9) are written
 * here; the materials and biomes are READ from the shipped rows (every
 * `idea/material` row's leaf, family folder and tag; every non-test
 * `idea/biome` row's leaf), plus `underground` and `alpine`, which no
 * shipped biome row names yet (G3) — biome-normalization replaces both.
 *
 * Usage: `pnpm lint:cultures` (the shipped tree) · `tsx scripts/check-cultures.ts --fixture <content dir>`.
 */

import { existsSync, readFileSync } from "fs";
import { join, relative } from "path";
import { pathToFileURL } from "url";
import YAML from "yaml";
import { CONTENT, SERVER_SRC, kindDocumentFiles, packManifests, packSources, templateRows } from "./pack-roots";
import { Culture } from "../src/mud/lib/culture/Culture";
import { Language } from "../src/mud/lib/culture/Language";
import { Script } from "../src/mud/lib/culture/Script";
import { NameBank, type NamePart } from "../src/mud/lib/culture/NameBank";

const GATE = "lint:cultures";

/** The settlement model's nineteen needs (docs/settlement-model.md § 1), as a culture names them. */
export const NEEDS: readonly string[] = [
  "food-raw", "food-prepared", "food-retail", "water", "waste", "fuel", "light", "clothing", "health",
  "tools", "repair-and-sharpening", "storage-and-exchange", "transport",
  "housing", "drink-and-assembly", "education", "care", "ceremony", "law",
];

/** The anthromes (biome-normalization-slate D9) — until that build ships their rows (G3). */
export const ANTHROMES: readonly string[] = ["dense-settlement", "village", "cropland", "rangeland", "wildland"];

/** Biomes a culture may name that no shipped biome row names yet (G3). */
export const EXTRA_BIOMES: readonly string[] = ["underground", "alpine"];

/** The ethos axes and their two poles (culture-slate § The ethos). */
export const ETHOS_AXES: ReadonlyArray<{ axis: string; poles: readonly [string, string] }> = [
  { axis: "openness", poles: ["open", "insular"] },
  { axis: "authority", poles: ["egalitarian", "hierarchical"] },
  { axis: "property", poles: ["communal", "proprietary"] },
  { axis: "change", poles: ["traditional", "innovative"] },
  { axis: "the arcane", poles: ["arcane", "mundane"] },
];

/**
 * ⛔ The names no bank may hold, anywhere (culture-slate ruling 13): the
 * Tolkien names today's species banks carried, their near-copies, and the
 * rest of the company they came from. Compared with case and accents folded.
 */
export const RETIRED_NAMES: readonly string[] = [
  "Bofur", "Bifur", "Bombur", "Durin", "Thrain", "Thror", "Throra", "Thorin", "Balin", "Dwalin", "Gloin",
  "Oin", "Fili", "Kili", "Dain", "Gimli", "Gimna", "Luthien", "Nimwe", "Thalion", "Bilbo", "Bilba",
  "Frodo", "Frodi", "Baggins", "Underhill", "Brandybuck", "Gamgee", "Samwise", "Meriadoc", "Peregrin",
  "Took", "Gandalf", "Aragorn", "Legolas", "Elrond", "Galadriel", "Arwen", "Beren", "Earendil",
];

/** A name folded for comparison: accents off, lower case. */
function fold(name: string): string {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** The most points an ethos may spend; a fierce pole counts two. */
export const ETHOS_BUDGET = 3;

/** The words a culture's conditions may use, read from the shipped rows. */
export interface Vocabulary {
  needs: ReadonlySet<string>;
  materials: ReadonlySet<string>;
  biomes: ReadonlySet<string>;
  anthromes: ReadonlySet<string>;
  /** The paths a `foodways:` food may name: every material row's and every recipe's. */
  foods: ReadonlySet<string>;
}

/** Read the materials and biomes off the shipped rows (the gate's lists beside them). */
export function vocabulary(contentDir: string = CONTENT): Vocabulary {
  const testOnly = new Set(packSources(contentDir).filter((p) => p.testOnly).map((p) => p.id));
  const materials = new Set<string>();
  const biomes = new Set<string>(EXTRA_BIOMES);
  const foods = new Set<string>();
  for (const m of packManifests(contentDir)) {
    const content = join(m.dir, "content");
    if (!existsSync(content)) continue;
    for (const f of kindDocumentFiles(content, contentDir)) if (f.dir === "recipes") foods.add(`${m.root}/${f.rel}`);
  }
  for (const row of templateRows(SERVER_SRC, contentDir).values()) {
    const m = row.path.indexOf("/idea/material/");
    if (m >= 0) {
      if (row.raw.abstract !== true) foods.add(row.path);
      // The leaf and every family folder below `material/` (`rock`, `alloy`).
      for (const seg of row.path.slice(m + "/idea/material/".length).split("/")) materials.add(seg);
      const data = row.raw.data as Record<string, unknown> | undefined;
      const tags = data?.tags;
      if (Array.isArray(tags)) for (const t of tags) if (typeof t === "string") materials.add(t);
    }
    const b = row.path.indexOf("/idea/biome/");
    if (b >= 0 && !testOnly.has(row.pack)) biomes.add(row.path.slice(row.path.lastIndexOf("/") + 1));
  }
  return { needs: new Set(NEEDS), materials, biomes, anthromes: new Set(ANTHROMES), foods };
}

/** One shipped culture-family document. */
interface Doc {
  kind: "culture" | "language" | "script" | "name-bank";
  path: string;
  where: string;
  data: Record<string, unknown>;
}

const KIND_OF_DIR: Record<string, Doc["kind"]> = {
  cultures: "culture",
  languages: "language",
  scripts: "script",
  "name-banks": "name-bank",
};

/** Every culture, language, script and name bank the packs under `contentDir` ship. */
function shippedDocs(contentDir: string): Doc[] {
  const out: Doc[] = [];
  for (const m of packManifests(contentDir)) {
    const content = join(m.dir, "content");
    if (!existsSync(content)) continue;
    for (const f of kindDocumentFiles(content, contentDir)) {
      const kind = KIND_OF_DIR[f.dir];
      if (!kind || !f.file.endsWith(".yaml")) continue;
      const raw = YAML.parse(readFileSync(f.file, "utf8")) as unknown;
      const data = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
      out.push({ kind, path: `${m.root}/${f.rel}`, where: relative(contentDir, f.file), data });
    }
  }
  return out;
}

/** The ethos's rules over one culture (ruling 29): the findings, naming it. */
export function ethosFindings(culture: Culture, where: string): string[] {
  const out: string[] = [];
  const axisOf = new Map<string, string>();
  for (const a of ETHOS_AXES) for (const p of a.poles) axisOf.set(p, a.axis);
  const taken = new Map<string, string>();
  let points = 0;
  for (const e of culture.ethos) {
    const axis = axisOf.get(e.pole);
    if (axis === undefined) {
      out.push(`${where}: ethos pole '${e.pole}' is not a pole (${[...axisOf.keys()].join(", ")})`);
      continue;
    }
    const other = taken.get(axis);
    if (other !== undefined) out.push(`${where}: ethos takes both '${other}' and '${e.pole}' on the ${axis} axis — one pole per axis`);
    else taken.set(axis, e.pole);
    points += e.fiercely ? 2 : 1;
  }
  if (points > ETHOS_BUDGET) {
    out.push(`${where}: ethos spends ${points} points — three at most, a fierce pole counting two`);
  }
  return out;
}

/** Every finding over the content tree. */
export function checkCultures(contentDir: string = CONTENT, vocab: Vocabulary = vocabulary(contentDir)): string[] {
  const findings: string[] = [];
  const cultures = new Map<string, Culture>();
  const languages: Array<{ value: Language; where: string }> = [];
  const scripts: Array<{ value: Script; where: string }> = [];
  const banks: Array<{ value: NameBank; where: string }> = [];
  const languageOf = new Map<string, Language>();
  const shipped = new Set<string>();
  const whereOf = new Map<string, string>();
  for (const d of shippedDocs(contentDir)) {
    shipped.add(d.path);
    whereOf.set(d.path, d.where);
    try {
      if (d.kind === "culture") cultures.set(d.path, new Culture(d.data, d.path));
      else if (d.kind === "language") {
        const l = new Language(d.data, d.path);
        languages.push({ value: l, where: d.where });
        languageOf.set(d.path, l);
      } else if (d.kind === "script") scripts.push({ value: new Script(d.data, d.path), where: d.where });
      else banks.push({ value: new NameBank(d.data, d.path), where: d.where });
    } catch (err) {
      findings.push(`${d.where}: ${(err as Error).message}`);
    }
  }

  const cite = (where: string, what: string, culturePath: string | null, key: string | null, required: boolean): void => {
    if (key === null) {
      if (required) findings.push(`${where}: ${what} cites no claim ('expresses:')`);
      return;
    }
    if (culturePath === null) {
      findings.push(`${where}: ${what} cites '${key}' but names no culture`);
      return;
    }
    const culture = cultures.get(culturePath);
    if (!culture) return; // reported once, as an unshipped culture
    if (!culture.hasClaim(key)) {
      findings.push(`${where}: ${what} cites '${key}', a claim ${culture.name} does not make`);
    }
  };
  const named = (where: string, field: string, path: string | null, kind: string): void => {
    if (path !== null && !shipped.has(path)) findings.push(`${where}: ${field} '${path}' names no shipped ${kind}`);
  };

  // ── cultures ──
  const conditionWords = new Set([...vocab.needs, ...vocab.materials, ...vocab.biomes, ...vocab.anthromes]);
  for (const [path, c] of cultures) {
    const where = whereOf.get(path) ?? path;
    const { conditions } = c;
    for (const [list, words] of [["scarce", conditions.scarce], ["abundant", conditions.abundant]] as const) {
      for (const w of words) {
        if (!conditionWords.has(w)) {
          findings.push(`${where}: conditions.${list} '${w}' is not a need, a material, a biome or an anthrome`);
        }
      }
    }
    if (conditions.biome !== null && !vocab.biomes.has(conditions.biome)) {
      findings.push(`${where}: conditions.biome '${conditions.biome}' is not a biome`);
    }
    if (conditions.above.biome !== null && !vocab.biomes.has(conditions.above.biome)) {
      findings.push(`${where}: conditions.above.biome '${conditions.above.biome}' is not a biome`);
    }
    if (conditions.above.anthrome !== null && !vocab.anthromes.has(conditions.above.anthrome)) {
      findings.push(`${where}: conditions.above.anthrome '${conditions.above.anthrome}' is not an anthrome (${ANTHROMES.join(", ")})`);
    }
    findings.push(...ethosFindings(c, where));
    for (const s of c.seed) cite(where, `seed '${s.disposition}'`, path, s.expresses, true);
    for (const { food, expresses } of c.foodways) {
      cite(where, `food '${food}'`, path, expresses, true);
      if (!vocab.foods.has(food)) findings.push(`${where}: food '${food}' names no shipped material or recipe`);
    }
    for (const h of c.holidays()) cite(where, `holiday '${h.name}'`, path, h.expresses, false);
    named(where, "language", c.language, "language");
    named(where, "script", c.script, "script");
    named(where, "naming.bank", c.nameBank, "name bank");
  }

  // ── languages ──
  const handles = new Map<string, string>();
  for (const { value: l, where } of languages) {
    const first = handles.get(l.handle);
    if (first !== undefined) findings.push(`${where}: handle '${l.handle}' is already ${first}'s — a handle names one language`);
    else handles.set(l.handle, where);
    named(where, "culture", l.culture, "culture");
    named(where, "script", l.script, "script");
    const ofCulture = l.culture !== null;
    for (const w of l.words) cite(where, `word '${w.word}'`, l.culture, w.expresses, ofCulture);
    for (const p of l.phrases) cite(where, `phrase "${p.text}"`, l.culture, p.expresses, ofCulture);
    for (const m of l.misfits()) {
      findings.push(`${where}: '${m}' breaks the sounds of ${l.inWords()} (mark a borrowed word 'loan: <reason>')`);
    }
  }

  // ── scripts ──
  for (const { value: s, where } of scripts) {
    named(where, "culture", s.culture, "culture");
    cite(where, `script '${s.name}'`, s.culture, s.expresses, false);
  }
  // ── name banks ──
  for (const { value: b, where } of banks) findings.push(...bankFindings(b, where, cultures, languageOf, shipped));
  // ── marks (D5): a marked row's `markScript` names a shipped script ──
  // The setter throws on a path with no row, but only when the row is
  // cloned — an exemplar nobody clones (the dotted slate) would carry a
  // typo forever.
  for (const row of templateRows(SERVER_SRC, contentDir).values()) {
    const data = row.raw.data as Record<string, unknown> | undefined;
    const script = data?.markScript;
    if (script === undefined || script === "") continue;
    if (typeof script !== "string" || !scripts.some((x) => x.value.path === script)) {
      findings.push(`${relative(contentDir, row.file)}: markScript '${String(script)}' is not a shipped script`);
    }
  }
  return findings.sort();
}

/**
 * The bank arms over one bank: its culture and the culture's `naming.bank`,
 * the naming pattern, the language's sounds and the retired names.
 */
export function bankFindings(
  bank: NameBank,
  where: string,
  cultures: ReadonlyMap<string, Culture>,
  languages: ReadonlyMap<string, Language>,
  shipped: ReadonlySet<string>,
): string[] {
  const out: string[] = [];
  const retired = new Set(RETIRED_NAMES.map(fold));
  for (const { part, tier, entry } of bank.entries()) {
    if (retired.has(fold(entry.name))) {
      out.push(`${where}: ${part}.${tier} '${entry.name}' is a retired name (a Tolkien name) — no bank may hold it`);
    }
  }
  const culture = cultures.get(bank.culture);
  if (!culture) {
    if (!shipped.has(bank.culture)) out.push(`${where}: culture '${bank.culture}' names no shipped culture`);
    return out;
  }
  if (culture.nameBank !== bank.path) {
    out.push(`${where}: ${culture.name} does not name this bank (its naming.bank is ${culture.nameBank ?? "unset"})`);
  }
  const pattern = (culture.naming.pattern ?? {}) as Record<string, unknown>;
  const language = culture.language ? (languages.get(culture.language) ?? null) : null;
  for (const part of ["given", "surname"] as const satisfies readonly NamePart[]) {
    const source = typeof pattern[part] === "string" ? (pattern[part] as string) : "bank";
    if (source !== "bank") {
      // The half is drawn from one of the culture's own lists (`halls`).
      const list = culture.naming[source];
      const allowed = new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : []);
      if (allowed.size === 0) {
        out.push(`${where}: ${culture.name}'s naming pattern draws ${part} names from '${source}', a list naming does not hold`);
        continue;
      }
      for (const { part: p, tier, entry } of bank.entries()) {
        if (p === part && !allowed.has(entry.name)) {
          out.push(`${where}: ${part}.${tier} '${entry.name}' breaks ${culture.name}'s naming pattern (a ${part} name is one of its ${source})`);
        }
      }
      continue;
    }
    if (language === null) continue;
    for (const { part: p, tier, entry } of bank.entries()) {
      if (p !== part || entry.homage !== null || entry.loan !== null) continue;
      if (!language.fits(entry.name)) {
        out.push(`${where}: ${part}.${tier} '${entry.name}' breaks the sounds of ${language.inWords()} (mark it 'homage' or 'loan' with a reason, at the rare tier)`);
      }
    }
  }
  return out;
}

function main(): void {
  const at = process.argv.indexOf("--fixture");
  const contentDir = at >= 0 && process.argv[at + 1] ? process.argv[at + 1]! : CONTENT;
  const findings = checkCultures(contentDir);
  if (findings.length > 0) {
    console.error(`✖ ${GATE} — ${findings.length} finding(s):`);
    for (const f of findings) console.error(`  ${f}`);
    process.exit(1);
  }
  console.log(`✔ ${GATE} — every culture's conditions, citations, sounds, ethos and names stand.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
