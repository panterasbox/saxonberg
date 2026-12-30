/**
 * lint:laws — code bound to law stays honest (standing plan D24–D26).
 *
 * Six checks:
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
 *   6. ⭐ **A law cites code that is there.** A provision's `deliberation`
 *      names the code it was received from (`MaterialApi.killOver`), and
 *      nothing read those names: moving `Freshness`'s arithmetic left three
 *      laws citing methods that were gone (sweep-2 audit 3 #14), and fifteen
 *      citations in all named nothing. Every `Name.member` in a deliberation
 *      is a class, an interface or a constant some module declares, with that
 *      member in it. ⚠ It cannot tell that a member which is still there no
 *      longer does what the law says.
 *
 * Usage: pnpm -C packages/server lint:laws
 */

import { existsSync, readFileSync, readdirSync } from "fs";
import { join, relative } from "path";
import { pathToFileURL } from "url";
import YAML from "yaml";
import ts from "typescript";
import { CONTENT, MUD, extendsExpressions, mudSourceFiles, parseTs } from "./pack-roots";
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
  /** Mudlib modules (repo-relative) and their source, for checks 2 and 6. */
  modules: ReadonlyArray<{ file: string; text: string }>;
  /** Every shipped law file and its text, for check 6. */
  laws: ReadonlyArray<{ file: string; text: string }>;
}

/** Every `Name.member` the deliberations of one law name, with nothing said of a file or a doc (`spoilage.md`). */
export function citationsIn(doc: unknown): string[] {
  const out: string[] = [];
  const walk = (o: unknown): void => {
    if (Array.isArray(o)) o.forEach(walk);
    else if (o !== null && typeof o === "object") {
      for (const [k, v] of Object.entries(o)) {
        if (k !== "deliberation") walk(v);
        else {
          for (const m of JSON.stringify(v).matchAll(/(?<![\w./-])([A-Z][A-Za-z_0-9]+)\.([A-Za-z_]\w*)\b/g)) {
            if (!/^(md|ts|yaml|test)$/.test(m[2]!)) out.push(`${m[1]}.${m[2]}`);
          }
        }
      }
    }
  };
  walk(doc);
  return [...new Set(out)];
}

/** What the modules declare, for {@link resolves}. */
export interface Declared {
  /** `Name` (a `NameMixin` counts, and a file's own name) → the text of each module that has it, comments off. */
  code: Map<string, string[]>;
  /** `Name` → the names its `extends` is built from, both ways: what it stands on, and what stands on it. */
  kin: Map<string, Set<string>>;
}

export function declarationsIn(modules: ReadonlyArray<{ file: string; text: string }>): Declared {
  const code = new Map<string, string[]>();
  const kin = new Map<string, Set<string>>();
  const link = (from: string, to: string): void => void kin.set(from, (kin.get(from) ?? new Set()).add(to));
  for (const { file, text } of modules) {
    const bare = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "");
    const own = (file.split("/").pop() ?? "").replace(/\.ts$/, "");
    const names = new Set([own]);
    for (const m of bare.matchAll(/\b(?:class|interface|const|enum|type|function)\s+([A-Za-z_]\w*)/g)) {
      names.add(m[1]!).add(m[1]!.replace(/Mixin$/, ""));
    }
    for (const n of names) code.set(n, [...(code.get(n) ?? []), bare]);
    for (const e of extendsExpressions(bare)) {
      for (const id of e.match(/[A-Z]\w*/g) ?? []) {
        const base = id.replace(/(Mixin|Base)$/, "");
        if (base === own) continue;
        link(own, base);
        link(base, `<${own}`);
      }
    }
  }
  return { code, kin };
}

/**
 * Does the code `cite` names exist: a member some module that declares the
 * name has, or one of what it is built from, or of what is built on it
 * (`Material.heatOfCombustion` is a capability of the materials that burn).
 */
export function resolves(cite: string, declared: Declared): boolean {
  const [name = "", member = ""] = cite.split(".");
  if (name === "Math") return member in Math;
  const has = new RegExp(`(?:^|[^\\w.$])(?:get |set )?${member}\\s*(?:[(<:=?!,;}]|$)`, "m");
  const seen = new Set<string>();
  const look = (n: string, way: "up" | "down"): boolean => {
    if (seen.has(way + n)) return false;
    seen.add(way + n);
    if ((declared.code.get(n) ?? []).some((c) => has.test(c))) return true;
    return [...(declared.kin.get(n) ?? [])].some((k) => (k.startsWith("<") ? way === "down" && (look(k.slice(1), "down") || look(k.slice(1), "up")) : way === "up" && look(k, "up")));
  };
  return declared.code.has(name) && (look(name, "up") || look(name, "down"));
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
  // 6. a law cites code that is there
  const declared = declarationsIn(input.modules);
  for (const law of input.laws) {
    for (const cite of citationsIn(YAML.parse(law.text))) {
      if (!resolves(cite, declared)) fail.push(`${law.file} cites ${cite}, which no module has — name the code that does it now`);
    }
  }
  if (input.laws.length === 0) fail.push("no law file was read — nothing was checked");
  return fail;
}

/** Every pack's `content/law/` file, repo-relative. */
function shippedLaws(): Array<{ file: string; text: string }> {
  const out: Array<{ file: string; text: string }> = [];
  for (const pack of readdirSync(CONTENT)) {
    const dir = join(CONTENT, pack, "content", "law");
    if (!existsSync(dir)) continue;
    for (const entry of readdirSync(dir, { recursive: true, encoding: "utf8" })) {
      if (entry.endsWith(".yaml")) out.push({ file: relative(REPO, join(dir, entry)), text: readFileSync(join(dir, entry), "utf8") });
    }
  }
  return out;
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
    laws: shippedLaws(),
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
