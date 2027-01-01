/**
 * check-template-scans — ⭐⭐ **the ratchet on finding content by search.**
 *
 * The rule (the scan sweep, 2026-10-14): content is reached by following
 * an AUTHORED reference from what is already loaded — a room's `props:`,
 * the location graph's attachments, a holder's constituents — never by
 * searching the template table for rows that answer a question. A search
 * is what a reference pointing the wrong way forces: *which business
 * operates this room?* is a scan of every business; the graph's record of
 * each house's `operatingLocations`, read reversed, is a lookup.
 *
 * So every call that enumerates the table —
 * `Template.findByClass` · `findByPathInfix` · `findWhereDataHas` ·
 * `findDescendants` · `findByPathGlob` — in the kernel's `src/` and every
 * pack's `source/` (tests excluded, `Template.ts` itself excluded) must be on
 * {@link ALLOWLIST} with its reason, and the ceiling is the list's total.
 * Exact reads (`findByPath`, `findByPaths`) are not searches.
 *
 * The sanctioned homes are short: the location graph (the one index the
 * world keeps of its own shape), author tooling (a scan is a tool's job),
 * the installer, a typed-word dictionary's own lazy warm, a water system
 * compiling its own index of its courses, a structure's own members, and
 * the residency spawn sweep the unobserved economy keeps
 * (→ `docs/slates/society/unobserved-economy-slate.md`).
 *
 * A file whose count FALLS below its allowance is stale and fails too —
 * lower the entry, the ratchet only moves down.
 *
 * Usage:
 *   tsx scripts/check-template-scans.ts            # CI gate
 *   tsx scripts/check-template-scans.ts --report   # every site
 */

import { existsSync, readdirSync, readFileSync, statSync } from "fs";
import { relative, resolve } from "path";
import { MUD, packSources, packSrcFiles } from "./pack-roots";
import { RAW_READERS } from "./check-row-repeats";

/** The table-enumerating reads. */
export const SCAN =
  /Template\.(findByClass|findByPathInfix|findWhereDataHas|findDescendants|findByPathGlob)\s*(?:<[^>]*>)?\(/g;

export interface AllowEntry {
  /** Repo-relative file. */
  file: string;
  /** How many scan sites the file may hold. */
  count: number;
  /** Why a search is right here. */
  reason: string;
  /**
   * ⭐ What the site does with the rows it finds (idea-rows D2.3):
   * `raw` — reads their `data:` straight off the table, so it never sees a
   * class initializer (its classes and the defaults it applies are listed
   * in `lint:row-repeats`' RAW_READERS, which must name this file);
   * `hydrated` — stands each row up as a Stuff, which applies them;
   * `tooling` — lists or installs rows and reads no field as a fact.
   */
  reads: "raw" | "hydrated" | "tooling";
}

const LAZY_DICT =
  "a typed-word / keyed dictionary's own warm — built once on first use, never booted";
const TOOL = "author tooling — a scan is a tool's job";

/**
 * ⭐ Every sanctioned search, with its reason.
 */
export const ALLOWLIST: AllowEntry[] = [
  // ── the sanctioned index ──
  { file: "packages/server/src/mud/platform/idea/registry/LocationGraphRegistry.ts", count: 1, reads: "raw", reason: "the location graph — the one index the world keeps of its own shape" },
  // ── author tooling ──
  { file: "packages/server/src/mud/platform/idea/api/CmsLogic.ts", count: 2, reads: "tooling", reason: "the CMS explorer's listing and its search box's content arm (a path match, cms D2) — " + TOOL },
  { file: "packages/server/src/mud/platform/idea/api/SandboxLogic.ts", count: 1, reads: "tooling", reason: TOOL },
  { file: "packages/server/src/mud/platform/idea/api/IllustrationLogic.ts", count: 1, reads: "tooling", reason: "`illustrate --set <path>` — the image set an author reads (every subject under a path, captioned), out of the fiction — " + TOOL },
  { file: "packages/server/src/mud/platform/idea/registry/WikiRegistry.ts", count: 1, reads: "tooling", reason: "the wiki's composers index (cms W5), which the composition page reads — " + TOOL },
  // ── the installer ──
  { file: "packages/server/src/mud/platform/idea/api/TemplateLogic.ts", count: 2, reads: "tooling", reason: "the template installer — its one descendant read (`_descendantsOf`), shared by the folder/leaf validators and the mv/rm writes that moved here from the shell (controller-liquidity W3); and `rowsUnder`, the gated row-read door `ls`, `grep` and the CMS's `cms <path>` list through (cms D8 — the two shell sites moved here)" },
  { file: "packages/server/src/backend/BootstrapManager.ts", count: 1, reads: "tooling", reason: "the boot sequencer expanding a prefix entry — boot itself, which lint:boot-entries holds" },
  // ── lazy dictionaries ──
  { file: "packages/server/src/mud/platform/idea/catalogue/ReadingCatalogue.ts", count: 1, reads: "hydrated", reason: LAZY_DICT },
  { file: "packages/server/src/mud/platform/idea/catalogue/SpellCatalogue.ts", count: 1, reads: "raw", reason: "a dictionary's own warm — booted under the scan sweep's reader rule (read synchronously; no async seam before the read)" },
  { file: "packages/server/src/mud/platform/idea/catalogue/DisciplineCatalogue.ts", count: 1, reads: "raw", reason: LAZY_DICT },
  { file: "packages/server/src/mud/platform/idea/catalogue/CorpoCatalogue.ts", count: 2, reads: "raw", reason: "a dictionary's own warm — booted under the scan sweep's reader rule (read synchronously; no async seam before the read)" },
  { file: "packages/server/src/mud/platform/idea/catalogue/GovernmentCatalogue.ts", count: 1, reads: "raw", reason: "a dictionary's own warm — booted under the scan sweep's reader rule (read synchronously; no async seam before the read)" },
  { file: "packages/server/src/mud/platform/idea/registry/AddressRegistry.ts", count: 1, reads: "hydrated", reason: LAZY_DICT },
  { file: "packages/server/src/mud/platform/idea/catalogue/MaterialCatalogue.ts", count: 1, reads: "hydrated", reason: "a dictionary's own warm — booted under the scan sweep's reader rule (read synchronously; no async seam before the read)" },
  { file: "packages/server/src/mud/platform/idea/catalogue/ConditionCatalogue.ts", count: 1, reads: "hydrated", reason: "the roster warm a body awaits in onCreate (load-on-use W6) — every condition read on a body is sync" },
  // ── systems compiling their own index ──
  { file: "packages/content/water/source/idea/WatercourseCatalogue.ts", count: 2, reads: "raw", reason: "the water system compiling its own keyed index of its courses (and the localities draining to them) — once, lazily, never booted" },
  { file: "packages/content/transport/source/idea/LaneCatalogue.ts", count: 2, reads: "raw", reason: "the transport system compiling its own index of its lanes and service routes, under its own namespace — once, lazily" },
  { file: "packages/content/energy/source/idea/GridCatalogue.ts", count: 1, reads: "raw", reason: "the energy system compiling its own feeder reachability, under its own namespace — once, lazily" },
  { file: "packages/server/src/mud/lib/expanse/Expanse.ts", count: 1, reads: "hydrated", reason: "a sea compiling its own nodes and bands — the rows under its own extent, which it owns (Expanse.compile)" },
  { file: "packages/server/src/mud/platform/idea/api/MagicLogic.ts", count: 1, reads: "raw", reason: "the tracker of the decoy names a cursed identify borrows (`magic.decoyKinds`): every row that states an `identifiedName`, read when first asked and again only after a row is written — the owner, 2026-12-27" },
  // ── the wrong-way references the sweep flips ── (none left: controller-liquidity W9 — the smelt asks `Material.getCastTemplate()`)
  // ── the unobserved economy ──
  { file: "packages/server/src/mud/platform/idea/api/ResidencyLogic.ts", count: 1, reads: "hydrated", reason: "the residency spawn sweep's censusKey read — the unobserved economy's faucet, kept by the scan sweep (→ unobserved-economy-slate)" },
];

/** ⚠ A fact about the past: the census the day the gate landed. */
export const CENSUS_AT_LANDING = 43;

/** ⭐ The ceiling — the allowlist's total. It may fall, never rise. */
export const TEMPLATE_SCAN_CEILING = ALLOWLIST.reduce((n, e) => n + e.count, 0);

export interface ScanSite {
  file: string;
  line: number;
  method: string;
}

/** Strip comments so prose that NAMES a scan is not counted as one. */
function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/(^|[^:])\/\/[^\n]*/g, "$1");
}

/** Every scan site in `files`, by repo-relative path. */
export function sitesIn(files: string[], repoRoot: string): ScanSite[] {
  const out: ScanSite[] = [];
  for (const f of files) {
    if (!f.endsWith(".ts") || f.includes("__tests__")) continue;
    if (f.endsWith("/lib/stuff/Template.ts")) continue;
    const src = stripComments(readFileSync(f, "utf8"));
    if (!src.includes("Template.")) continue;
    for (const m of src.matchAll(SCAN)) {
      const line = src.slice(0, m.index ?? 0).split("\n").length;
      out.push({ file: relative(repoRoot, f), line, method: m[1]! });
    }
  }
  return out;
}

export function census(repoRoot: string): ScanSite[] {
  const files: string[] = [...packSrcFiles(resolve(MUD, ".."))];
  for (const s of packSources()) files.push(...packSrcFiles(s.srcDir));
  return sitesIn(files, repoRoot);
}

export function check(sites: ScanSite[], allow: AllowEntry[] = ALLOWLIST): string[] {
  const problems: string[] = [];
  const byFile = new Map<string, ScanSite[]>();
  for (const s of sites) byFile.set(s.file, [...(byFile.get(s.file) ?? []), s]);
  const allowed = new Map(allow.map((e) => [e.file, e]));
  for (const [file, list] of byFile) {
    const entry = allowed.get(file);
    if (!entry) {
      problems.push(
        `${file}:${list[0]!.line}  Template.${list[0]!.method}() searches the ` +
          `template table. Content is reached by following an authored ` +
          `reference — the place loads what the location graph attaches to ` +
          `it, a holder its constituents, a row what it names. A search is legitimate only in ` +
          `a sanctioned home; add one to ALLOWLIST with its reason only if ` +
          `this is one.`,
      );
    } else if (list.length > entry.count) {
      problems.push(
        `${file}  ${list.length} scan sites, allowed ${entry.count} — a new ` +
          `search in a file that already had one is still a new search`,
      );
    }
  }
  for (const e of allow) {
    if (e.reads === "raw" && !RAW_READERS.some((r) => r.reader === e.file)) {
      problems.push(
        `${e.file}  reads rows raw, and lint:row-repeats' RAW_READERS does not ` +
          `name it — say whose rows it reads and which class defaults it ` +
          `applies itself, or the gate's --fix can cut a line it needs (!782)`,
      );
    }
    const n = byFile.get(e.file)?.length ?? 0;
    if (n < e.count) {
      problems.push(
        `${e.file}  allowed ${e.count}, holds ${n} — lower the ALLOWLIST entry ` +
          `(or drop it); the ratchet only moves down`,
      );
    }
  }
  return problems;
}

// ──────────────────────────────────────────────────────────────────────
// ⭐⭐ The readers arm (#213) — the scripts' and tests' half of the question
// ──────────────────────────────────────────────────────────────────────

/** A call into the one row reader (or the shims it is built from). */
const READER = /\b(effectiveRows|effectiveRow|effectiveDoc|templateRows|inheritanceIndex)\b/;
/** Parses YAML. */
const PARSES_YAML = /YAML\.parse\(|parseYaml\(/;
/** Reads the packs' files: their directory, or the reader of every file of theirs. */
const READS_CONTENT = /\b(?:CONTENT\w*|packFiles|packYaml)\b|["']content["']|content\//;
/** Walks a directory, or every file the packs ship. */
const WALKS = /readdirSync|walkYamlFiles|\bwalk\w*\(|\bpack(?:Files|Yaml)\(/;
/** Selects by a row's raw `class`. */
const SELECTS_CLASS = /\.class\s*(===|!==|==|\)|\?\?)|\[["']class["']\]/;

const MANIFESTS = "reads pack manifests (`pack.yaml`), not template rows";
const VIEWS = "reads command views (the `command-view` document kind), not template rows";
const OWN_TEXT =
  "a citation scan over every shipped file — rows and documents alike — judging what each FILE states; inheritance does not change what a file cites";
const DOCS = (kind: string): string => `reads ${kind} documents, not template rows`;

/**
 * ⭐ Scripts that parse content YAML and are NOT row readers, each with its
 * reason. A script that parses content and is neither here nor calling the
 * reader fails: under template inheritance a child row states no class, so
 * a gate with its own walk skips it silently — five gates did (#213).
 */
export const NON_ROW_READERS: ReadonlyArray<{ file: string; reason: string }> = [
  { file: "check-command-views.ts", reason: VIEWS },
  { file: "check-verb-collisions.ts", reason: VIEWS },
  { file: "check-boot-entries.ts", reason: MANIFESTS },
  { file: "check-committees-are-players.ts", reason: MANIFESTS },
  { file: "check-power-posture.ts", reason: MANIFESTS },
  { file: "check-water-posture.ts", reason: MANIFESTS },
  { file: "gen-authorship.ts", reason: MANIFESTS + " — it reads who wrote a file, never what the file says" },
  { file: "check-untitled-paths.ts", reason: "reads paths and pack manifests, never a row's fields" },
  { file: "check-capabilities.ts", reason: OWN_TEXT },
  { file: "check-content-refs.ts", reason: OWN_TEXT },
  { file: "check-toxin-keys.ts", reason: OWN_TEXT },
  { file: "check-document-kinds.ts", reason: DOCS("shipped") },
  { file: "check-fraction-schedules.ts", reason: DOCS("fraction-schedule") },
  { file: "check-placement-words.ts", reason: DOCS("placement") },
  { file: "check-reason-rows.ts", reason: DOCS("reason") },
  { file: "check-tropes.ts", reason: DOCS("trope") },
  { file: "check-texts.ts", reason: DOCS("text") },
  { file: "check-laws.ts", reason: DOCS("law") },
  { file: "build-reference.ts", reason: DOCS("wiki-page") + " (the front matter of the packs' wiki pages)" },
];

/**
 * ⭐ Tests that walk `content/`, parse rows and select them by their RAW
 * `class` — the #213 failure shape — not yet on the reader. A ceiling: it
 * may fall, never rise. A test that reads one row's own text to assert
 * what it states is not counted (that is its job).
 */
export const TEST_CLASS_WALKERS_CEILING = 30;

export interface ReaderFinding {
  file: string;
  kind: "script" | "test";
}

/** Is `src` a content-YAML parser that never calls the one reader? */
export function bypassesReader(src: string): boolean {
  const s = stripComments(src);
  return PARSES_YAML.test(s) && READS_CONTENT.test(s) && !READER.test(s);
}

/** Is `src` a test that walks content and selects rows by raw class without the reader? */
export function walksRawClass(src: string): boolean {
  const s = stripComments(src);
  return bypassesReader(src) && WALKS.test(s) && SELECTS_CLASS.test(s);
}

/** The readers census: scripts that bypass the reader, and tests that select by raw class. */
export function readersCensus(repoRoot: string): { scripts: string[]; tests: string[] } {
  const scriptsDir = resolve(MUD, "../../scripts");
  const scripts: string[] = [];
  for (const f of readdirSync(scriptsDir)) {
    if (!f.endsWith(".ts") || f === "pack-roots.ts") continue;
    if (bypassesReader(readFileSync(resolve(scriptsDir, f), "utf8"))) scripts.push(f);
  }
  const testFiles: string[] = [];
  const collect = (dir: string): void => {
    if (!existsSync(dir)) return;
    for (const e of readdirSync(dir)) {
      if (e === "node_modules" || e.startsWith(".")) continue;
      const p = resolve(dir, e);
      if (statSync(p).isDirectory()) collect(p);
      else if (e.endsWith(".test.ts")) testFiles.push(p);
    }
  };
  collect(resolve(MUD, ".."));
  collect(resolve(scriptsDir, "__tests__"));
  collect(resolve(repoRoot, "packages/wire"));
  for (const src of packSources()) collect(src.srcDir);
  const tests = testFiles
    .filter((f) => walksRawClass(readFileSync(f, "utf8")))
    .map((f) => relative(repoRoot, f))
    .sort();
  return { scripts: scripts.sort(), tests };
}

/** The readers arm's problems. */
export function checkReaders(
  found: { scripts: string[]; tests: string[] },
  allow: ReadonlyArray<{ file: string }> = NON_ROW_READERS,
  ceiling: number = TEST_CLASS_WALKERS_CEILING,
): string[] {
  const problems: string[] = [];
  const listed = new Set(allow.map((e) => e.file));
  for (const f of found.scripts) {
    if (listed.has(f)) continue;
    problems.push(
      `scripts/${f}  parses content YAML and never calls the one row reader — ` +
        `iterate \`effectiveRows()\` (pack-roots), which folds \`extends:\` and skips ` +
        `kinds; a gate with its own walk skips a class-less child silently (#213). ` +
        `If it reads no template row, add it to NON_ROW_READERS with what it reads.`,
    );
  }
  const seen = new Set(found.scripts);
  for (const e of allow) {
    if (!seen.has(e.file)) {
      problems.push(`scripts/${e.file}  is on NON_ROW_READERS but no longer parses content without the reader — drop the entry`);
    }
  }
  if (found.tests.length > ceiling) {
    problems.push(
      `${found.tests.length} tests select rows by raw \`class\` over a content walk ` +
        `(ceiling ${ceiling}) — read rows through \`@saxonberg/server/pack-roots\`'s ` +
        `\`effectiveRows\`/\`effectiveRow\` (#213). --report lists them.`,
    );
  } else if (found.tests.length < ceiling) {
    problems.push(`TEST_CLASS_WALKERS_CEILING is ${ceiling}, the census ${found.tests.length} — lower it; the ratchet only moves down`);
  }
  return problems;
}

function main(): void {
  const repoRoot = resolve(MUD, "../../../..");
  const sites = census(repoRoot);
  const readers = readersCensus(repoRoot);
  if (process.argv.includes("--report")) {
    const verdict = new Map(ALLOWLIST.map((e) => [e.file, e.reads]));
    for (const s of sites) console.log(`${s.file}:${s.line}  ${s.method}  ${verdict.get(s.file) ?? "?"}`);
    for (const t of readers.tests) console.log(`${t}  selects rows by raw class (#213)`);
    return;
  }
  const problems = [...check(sites), ...checkReaders(readers)];
  if (TEMPLATE_SCAN_CEILING > CENSUS_AT_LANDING) {
    problems.push(
      `the allowlist totals ${TEMPLATE_SCAN_CEILING}, above the landing ` +
        `census ${CENSUS_AT_LANDING} — a ceiling rise wants a CALLER AUDIT ` +
        `(docs/lint-family.md § ratchet lesson 4)`,
    );
  }
  if (problems.length > 0) {
    console.error(`\n[check-template-scans — ERROR] ${problems.length} finding(s):\n`);
    for (const p of problems) console.error(`  ${p}`);
    process.exit(1);
  }
  console.log(
    `check-template-scans: ${sites.length}/${TEMPLATE_SCAN_CEILING} template-table ` +
      `searches, every one in a sanctioned home; every script reads rows through ` +
      `the one reader (${NON_ROW_READERS.length} read no rows); ${readers.tests.length}/` +
      `${TEST_CLASS_WALKERS_CEILING} tests still select by raw class.`,
  );
}

if (process.argv[1] && /check-template-scans\.ts$/.test(process.argv[1])) main();
