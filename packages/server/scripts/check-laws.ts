/**
 * lint:laws — code bound to law stays honest (standing plan D24–D26).
 *
 * Five checks:
 *
 *   1. **The binding is inert.** `lib/governance/LawBinding.ts` imports
 *      nothing but `SecurityApi` — a decorator that reached for anything
 *      else could make an outcome depend on a description.
 *   2. **Nothing on the simulation path reads the marks.** Only the gate
 *      (`api/security.ts`) and the decorator touch `_markLawMethod`, and no
 *      mudlib module reads `law-verification.json` (the verdict reaches the
 *      game through the authorship projection, read by draw alone).
 *   3. **Every clause id resolves** — each `LawClause` citation is a
 *      provision of shipped law (`<leaf>/<id>` under a pack's
 *      `content/law/`).
 *   4. **Every binding names its clause through `LawClause`**, in a named
 *      class, and one clause's bindings have distinct member names (the
 *      key the gate notes is `<clause>#<member>`).
 *   5. ⭐ **An edited binding fails.** Each binding's verification record —
 *      written by `pnpm gen:laws` when a passing test of its clause ran it —
 *      must carry the binding's current digest and its test's; a binding
 *      with no record, a record with no binding, or either digest stale
 *      fails, until `pnpm gen:laws` runs the clause's test again.
 *
 * Usage: pnpm -C packages/server lint:laws
 */

import { existsSync, readFileSync } from "fs";
import { join, relative } from "path";
import { pathToFileURL } from "url";
import YAML from "yaml";
import ts from "typescript";
import { CONTENT, MUD, mudSourceFiles, parseTs } from "./pack-roots";
import {
  LAW_BINDING_FILE,
  REPO,
  VERIFICATION_FILE,
  allBindings,
  isVerified,
  lawClauses,
  readVerification,
  shippedProvisions,
  type LawBindingSite,
  type LawVerificationFile,
} from "./law-bindings";

/** What the check reads — gathered by `main`, handed in whole by the test. */
export interface LawsInput {
  /** LawBinding.ts's source. */
  bindingModule: string;
  /** `LawClause`: name → citation. */
  clauses: ReadonlyMap<string, string>;
  /** Citations shipped law declares. */
  provisions: ReadonlySet<string>;
  /** Every binding found, and every decorator the read could not resolve. */
  sites: readonly LawBindingSite[];
  problems: readonly string[];
  /** The committed record. */
  verification: LawVerificationFile;
  /** A clause test's text by repo-relative path, or null when it is gone. */
  testText: (file: string) => string | null;
  /** Mudlib modules (repo-relative) and their source, for check 2. */
  modules: ReadonlyArray<{ file: string; text: string }>;
}

/** The modules a source imports (specifiers). */
function importsOf(text: string): string[] {
  const sf = parseTs(LAW_BINDING_FILE, text);
  const out: string[] = [];
  for (const s of sf.statements) {
    if (ts.isImportDeclaration(s) && ts.isStringLiteral(s.moduleSpecifier)) out.push(s.moduleSpecifier.text);
  }
  return out;
}

/** ⭐ The failures, one line each — empty when the law's bindings are honest. */
export function checkLaws(input: LawsInput): string[] {
  const fail: string[] = [];
  // 1. inert
  for (const spec of importsOf(input.bindingModule)) {
    if (spec !== "../../api/security") fail.push(`LawBinding.ts imports '${spec}' — the binding imports SecurityApi alone (it must stay inert)`);
  }
  // 2. no reader on the simulation path
  for (const { file, text } of input.modules) {
    if (/\/api\/security\.ts$|\/lib\/governance\/LawBinding\.ts$/.test(file)) continue;
    if (text.includes("_markLawMethod")) fail.push(`${file} touches _markLawMethod — only the law decorator writes the marks and only the gate reads them`);
    if (text.includes("law-verification")) fail.push(`${file} reads law-verification.json — the game reads a binding's verdict through the authorship projection only`);
  }
  // 3. ids resolve
  for (const [name, citation] of input.clauses) {
    if (!input.provisions.has(citation)) fail.push(`LawClause.${name} = '${citation}' names no provision of shipped law`);
  }
  // 4. decorators resolve, and one clause's bindings are told apart by member name
  for (const p of input.problems) fail.push(p);
  const seen = new Map<string, LawBindingSite>();
  for (const site of input.sites) {
    const other = seen.get(site.binding);
    if (other) fail.push(`${site.member} (${site.module}:${site.start}) and ${other.member} (${other.module}:${other.start}) both bind ${site.clause} as '${site.binding}' — one clause's bindings need distinct member names`);
    else seen.set(site.binding, site);
  }
  // 5. verified at the current digests
  const records = new Map(input.verification.bindings.map((r) => [r.binding, r]));
  for (const site of input.sites) {
    const record = records.get(site.binding);
    if (!record) {
      fail.push(`${site.binding} (${site.module}:${site.start}) has no passing clause test on record — write its *.law.test.ts and run \`pnpm gen:laws\``);
      continue;
    }
    const testText = input.testText(record.testFile);
    if (!isVerified(site, record, testText)) {
      const what = record.bindingDigest !== site.digest ? "the binding changed" : testText === null ? "its clause test is gone" : "its clause test changed";
      fail.push(`${site.binding} (${site.module}:${site.start}): ${what} since its test last passed — run \`pnpm gen:laws\``);
    }
  }
  const live = new Set(input.sites.map((s) => s.binding));
  for (const r of input.verification.bindings) {
    if (!live.has(r.binding)) fail.push(`law-verification.json records ${r.binding}, which no code binds — run \`pnpm gen:laws\``);
  }
  return fail;
}

function main(): void {
  const problems: string[] = [];
  const sites = allBindings(problems);
  const modules = mudSourceFiles(CONTENT, MUD).map(({ file }) => ({ file: relative(REPO, file), text: readFileSync(file, "utf8") }));
  const fail = checkLaws({
    bindingModule: readFileSync(LAW_BINDING_FILE, "utf8"),
    clauses: lawClauses(),
    provisions: shippedProvisions((t) => YAML.parse(t)),
    sites,
    problems,
    verification: readVerification(),
    testText: (file) => (existsSync(join(REPO, file)) ? readFileSync(join(REPO, file), "utf8") : null),
    modules,
  });
  if (fail.length > 0) {
    console.error(`lint:laws: ✗ ${fail.length} failure(s):\n`);
    for (const f of fail) console.error(`  ✗ ${f}`);
    process.exit(1);
  }
  const verified = readVerification(VERIFICATION_FILE).bindings.length;
  console.log(`lint:laws: ✔ ${sites.length} binding(s), ${verified} verified at their current code and test; ${lawClauses().size} clause id(s) resolve.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
