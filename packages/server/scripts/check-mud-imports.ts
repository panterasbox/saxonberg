/**
 * check-mud-imports — the driver/mudlib import boundary.
 *
 * The rule: **nothing under `src/mud/` imports anything from outside
 * `src/mud/` — Node built-ins included — except the Api layer, which
 * imports and wraps.**
 *
 * This is the classic driver/mudlib split stated for our tree. Mudlib
 * code cannot **import** a capability — no filesystem, no network, no
 * child process, no code-eval; it asks the gated Api surface. The rule
 * is the import-graph twin of call-security: call-security governs who
 * may call what at runtime, this governs what a module can reach at all.
 *
 * Scope, stated honestly: this checks IMPORTS. Ambient globals
 * (`process` and `process.env`, `Buffer`, `console`, `globalThis`) are
 * not imports and stay reachable — several mudlib registries read
 * `process.env` today for founder/wizard allowlists. Closing that wants
 * a different mechanism (an identifier lint, or a real module sandbox).
 * So: a strong architectural boundary, not a security perimeter. The
 * runtime twin is the loader hook's guard (`import-rule.js`), which holds
 * the same rule for a file written on the box after any lint ran.
 *
 * Four tiers:
 *   - **mudlib** (the default — `lib/`, `platform/` outside `platform/idea/api/`,
 *     `world/`, …): relative imports resolving inside `src/mud/`, plus
 *     `@saxonberg/types`, plus any `import type`. Nothing else.
 *   - **api** (`mud/api/**`) and **objapi** (`mud/platform/idea/api/**`): the
 *     wrapping tier — additionally may import an enumerated set of Node
 *     built-ins and npm packages, and may reach `backend/`. These two are
 *     the halves of the mandatory `XApi` <-> `XLogic` split: `api/` is the
 *     thin non-HMR forwarding shell, the logic singleton is where the
 *     capability actually gets used. Exempting only `api/` would force the
 *     wrap to forward backwards into logic that could not do the work.
 *   - **test** (`**\/__tests__/**`): unrestricted. Tests are not shipped
 *     mudlib and already reach for white-box seams by design.
 *   - **pack** (`packages/content/<pkg>/source/**`, tests unrestricted): a
 *     capability pack's classes — `packImportRefusal` below, the pack
 *     import profile the server's `exports` map cannot see.
 *
 * Type-only imports are exempt everywhere: `import type` is erased at
 * compile time and confers no runtime capability. The rule is about
 * capability, not about vocabulary.
 *
 * Both allowlists are **enumerated, not open** — a new built-in or npm
 * dependency in the Api tier is a deliberate edit to
 * `src/services/loader/import-rule.js` (the one rule this lint and the
 * runtime import guard both read — cms D24), which is the
 * tripwire that forces the conversation (the same discipline as the
 * export-discipline exception registry). Driver-level dependencies
 * (mongodb / express / ws / passport) are not on the list at any tier:
 * they belong to `backend/`.
 *
 * Dynamic `import()`, `require()` and `createRequire` are checked with the
 * same matrix — a soundness hole there would make the whole rule
 * decorative.
 *
 * Usage:
 *   tsx scripts/check-mud-imports.ts            # CI mode, exits 1 on findings
 *   tsx scripts/check-mud-imports.ts --report   # grouped survey, always exits 0
 *
 * CI-gating. A standalone script, not an ESLint rule, for the same
 * ESLint-8-legacy reason as `check-gate-strings` — and because
 * `no-restricted-imports` cannot express "a relative import that escapes
 * this subtree" without a resolver plugin.
 */

import { readFileSync, readdirSync, statSync, existsSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join, relative, resolve } from "path";
import { CONTENT, packSources, type PackSource } from "./pack-roots";
import { allowedKey, bareKey, tierOf as ruleTierOf, type KernelTier } from "../src/services/loader/import-rule";

const here = dirname(fileURLToPath(import.meta.url));
const SERVER_SRC = resolve(join(here, "..", "src"));
const MUD = join(SERVER_SRC, "mud");
const SERVER_PACKAGE_JSON = join(here, "..", "package.json");

const REPORT = process.argv.includes("--report");

/* ------------------------------------------------------------------ */
/* The rule                                                            */
/* ------------------------------------------------------------------ */

/*
 * ⭐ The tiers, the allowlists and the built-in / package classification
 * are NOT here: they are `src/services/loader/import-rule.js`, the one
 * rule the runtime guard (the loader hook's `resolve`) reads too (cms
 * D24). A widening is an edit there, and it widens both. What stays here
 * is what only a static reader of a checkout needs: comment stripping,
 * `import type`, computed specifiers, `createRequire`, and the pack
 * import profile below.
 *
 * There is no per-file exception registry: the guard has no switch, so
 * an exception here would pass the lint and stop the world at its next
 * boot. The answer to a finding is "fold it into an Api".
 */

/* ------------------------------------------------------------------ */
/* Scanning                                                            */
/* ------------------------------------------------------------------ */

type Tier = KernelTier | "pack";

/* ------------------------------------------------------------------ */
/* The pack tier                                                       */
/* ------------------------------------------------------------------ */

/**
 * What a capability pack's `source/` may import (content-packs, D4 — the
 * pack import profile). The server package's **`exports` map is the
 * boundary**: Node, tsx, vitest and tsc all refuse a subpath it does not
 * list, so this tier checks only what the map cannot see —
 *
 *   - a **relative escape**: any relative import leaving the pack's own
 *     `source/` (`../../../server/src/…` encodes this monorepo's layout into
 *     the pack and dies at the repo split);
 *   - a **pack-to-pack** import (`@saxonberg/content-<x>/…`) — allowed
 *     only when `<x>` is in the importer's `package.json` dependencies
 *     (the one graph the installer orders by);
 *   - **any other package** — only `@saxonberg/server/<subpath>` (and
 *     the subpath must be exported), `@saxonberg/types`, and declared
 *     pack dependencies; no Node built-ins.
 *
 * A pack's tests (`source/**\/__tests__/`) are unrestricted, as the
 * kernel's are.
 */
export interface PackImportContext {
  /** The importer's pack. */
  pack: Pick<PackSource, "id" | "srcDir">;
  /** Pack ids from the importer's `package.json` `@saxonberg/content-*` dependencies. */
  dependsOn: readonly string[];
  /** The server package's `exports` keys (`./mud/lib/*`, …) and their targets (`null` = blocked). */
  serverExports: Readonly<Record<string, string | null>>;
}

/** Does an `exports` map serve `subpath` (`./mud/lib/stuff/Thing`)? Longest matching key wins; a `null` target blocks. */
export function exportServes(exportsMap: Readonly<Record<string, string | null>>, subpath: string): boolean {
  let best: { key: string; target: string | null } | null = null;
  for (const [key, target] of Object.entries(exportsMap)) {
    const star = key.indexOf("*");
    const hit =
      star === -1
        ? key === subpath
        : subpath.startsWith(key.slice(0, star)) && subpath.endsWith(key.slice(star + 1)) && subpath.length >= key.length - 1;
    if (!hit) continue;
    if (!best || key.length > best.key.length) best = { key, target };
  }
  return best !== null && best.target !== null;
}

/**
 * Server subpaths a pack's TESTS may import and its shipped code may not:
 * the scripts' row reader (`effectiveRows`, #213) is a build-time tool, not
 * runtime surface.
 */
export const TEST_ONLY_SUBPATHS: readonly string[] = ["./pack-roots"];

/**
 * The pure decision for one import in a pack file: `null` when allowed,
 * else the reason. `abs` is the importer's absolute path.
 */
export function packImportRefusal(abs: string, spec: string, ctx: PackImportContext): string | null {
  if (spec.startsWith(".")) {
    const target = resolve(dirname(abs), spec);
    const src = resolve(ctx.pack.srcDir);
    if (target === src || target.startsWith(src + "/") || target.startsWith(src + "\\")) return null;
    return `relative import escapes the pack's source/ — import the kernel as @saxonberg/server/mud/…`;
  }
  const bare = spec.startsWith("node:") ? spec.slice(5) : spec;
  if (allowedKey("pack", bareKey(bare))) return null;
  if (bare === "@saxonberg/server" || bare.startsWith("@saxonberg/server/")) {
    const subpath = "." + bare.slice("@saxonberg/server".length);
    if (subpath === ".") return `'@saxonberg/server' has no root export — import a subpath the exports map lists`;
    if (TEST_ONLY_SUBPATHS.includes(subpath)) {
      return `'${bare}' is the lint family's row reader — only a test (\`__tests__/\`) may import it (#213)`;
    }
    return exportServes(ctx.serverExports, subpath)
      ? null
      : `'${bare}' is not in @saxonberg/server's exports map — the pack import profile`;
  }
  const packDep = /^@saxonberg\/content-([^/]+)(?:\/|$)/.exec(bare);
  if (packDep) {
    return ctx.dependsOn.includes(packDep[1]!)
      ? null
      : `pack '${packDep[1]}' is not in ${ctx.pack.id}'s package.json dependencies`;
  }
  return `'${bare}' — a pack imports only @saxonberg/server/<exported>, @saxonberg/types and its declared pack dependencies (no Node built-ins, no other packages)`;
}


/**
 * Import / re-export bodies contain only identifiers, braces, commas,
 * `as`, `type`, `*` and whitespace — never `;`, backticks, parens or
 * quotes. Constraining the body keeps template literals and prose
 * containing the word `from` out of the match.
 *
 * Runs against comment-stripped source (see `stripComments`), so a
 * hand-formatted list with a `// note` between specifiers still matches.
 */
const STATIC_IMPORT =
  /^[ \t]*(?:import|export)(?<body>[A-Za-z0-9_$*{},\s]*?)from\s*['"](?<spec>[^'"]+)['"]/gm;
/** `import './side-effect'` — no body, no `from`. */
const SIDE_EFFECT_IMPORT = /^[ \t]*import\s*['"](?<spec>[^'"]+)['"]/gm;
/** `import('x')` / `require('x')` with a literal specifier. */
const DYNAMIC_IMPORT = /\bimport\s*\(\s*['"]([^'"]+)['"]/g;
const REQUIRE_CALL = /(?<![.\w])require\s*\(\s*['"]([^'"]+)['"]/g;
/**
 * `import(...)` / `require(...)` whose specifier is NOT a string literal
 * — a variable, a template literal, a concatenation. The checker cannot
 * resolve those, so in the mudlib tier they are refused outright rather
 * than waved through: an unresolvable specifier is exactly how a
 * capability would slip past a static rule.
 */
const COMPUTED_IMPORT = /(?:\bimport|(?<![.\w])require)\s*\(\s*(?!['"])[^)\s]/g;
/** `createRequire` — an escape hatch that resolves outside the checker. */
const CREATE_REQUIRE = /\bcreateRequire\s*\(/g;

interface Finding {
  file: string;
  tier: Tier;
  line: number;
  spec: string;
  /** The normalized module key an allowlist is checked against. */
  key: string;
  kind: string;
}

/**
 * Blank out comments, preserving every byte offset and line break so
 * reported line numbers stay true.
 *
 * Every scan below runs on the stripped text. Without this the checker
 * reads prose: a comment saying "imported via a lazy import (it pulls
 * nothing back)" trips the computed-specifier rule, and a `// note`
 * between specifiers in a hand-formatted import list hides the import
 * entirely. String and template literals are tracked so a `//` inside a
 * URL or a regex-ish string isn't mistaken for a comment.
 */
function stripComments(src: string): string {
  const out = src.split("");
  let i = 0;
  const blank = (from: number, to: number): void => {
    for (let k = from; k < to && k < out.length; k++) {
      if (out[k] !== "\n") out[k] = " ";
    }
  };
  while (i < src.length) {
    const c = src[i];
    const next = src[i + 1];
    if (c === "/" && next === "/") {
      const end = src.indexOf("\n", i);
      blank(i, end === -1 ? src.length : end);
      i = end === -1 ? src.length : end;
    } else if (c === "/" && next === "*") {
      const end = src.indexOf("*/", i + 2);
      const stop = end === -1 ? src.length : end + 2;
      blank(i, stop);
      i = stop;
    } else if (c === "'" || c === '"' || c === "`") {
      const quote = c;
      i++;
      while (i < src.length) {
        if (src[i] === "\\") {
          i += 2;
          continue;
        }
        if (src[i] === quote) {
          i++;
          break;
        }
        i++;
      }
    } else {
      i++;
    }
  }
  return out.join("");
}

function lineOf(src: string, index: number): number {
  let n = 1;
  for (let i = 0; i < index; i++) if (src.charCodeAt(i) === 10) n++;
  return n;
}

function walk(dir: string, out: string[]): void {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    // `.mts` / `.cts` are valid under NodeNext and would otherwise be a
    // blind spot in the scan.
    else if (/\.(ts|tsx|mts|cts)$/.test(p)) out.push(p);
  }
}

/**
 * Normalize a specifier to the key the allowlists speak:
 *   - a relative path staying inside `src/mud/` -> null (always fine)
 *   - a relative path escaping it -> its path relative to `src/`
 *     (e.g. `backend/PersistenceManager`)
 *   - a bare specifier -> the package/builtin name, `node:` stripped,
 *     scoped packages kept whole (`@saxonberg/types`)
 */
function keyFor(abs: string, spec: string): string | null {
  if (spec.startsWith(".")) {
    const target = resolve(dirname(abs), spec);
    if (target.startsWith(MUD + "/") || target === MUD) return null;
    return relative(SERVER_SRC, target).split("\\").join("/");
  }
  return bareKey(spec);
}

/**
 * ⭐ The lint's decision for one import a KERNEL file makes: `null` when
 * allowed, else the allowlist key it crossed to. `rel` is the importer's
 * path inside `src/mud/`. The table test (`import-rule.test.ts`) feeds the
 * same cases to this and to the guard.
 */
export function kernelImportFinding(abs: string, rel: string, spec: string): string | null {
  const key = keyFor(abs, spec);
  if (key === null) return null;
  return allowedKey(ruleTierOf(rel), key) ? null : key;
}

function main(): void {
const files: string[] = [];
walk(MUD, files);
const sources = packSources();
/** importer file → its pack (a file under a capability pack's source/). */
const packOfFile = new Map<string, PackSource>();
for (const pack of sources) {
  const packFiles: string[] = [];
  walk(pack.srcDir, packFiles);
  for (const f of packFiles) {
    files.push(f);
    packOfFile.set(f, pack);
  }
}
const serverExports = (JSON.parse(readFileSync(SERVER_PACKAGE_JSON, "utf8")) as { exports?: Record<string, string | null> }).exports ?? {};
const dependsOnOf = (pack: PackSource): string[] => {
  const pj = join(pack.packDir, "package.json");
  if (!existsSync(pj)) return [];
  const deps = (JSON.parse(readFileSync(pj, "utf8")) as { dependencies?: Record<string, string> }).dependencies ?? {};
  return Object.keys(deps).filter((n) => n.startsWith("@saxonberg/content-")).map((n) => n.slice("@saxonberg/content-".length));
};

const findings: Finding[] = [];

for (const abs of files) {
  const pack = packOfFile.get(abs);
  const rel = pack
    ? `packages/content/${relative(CONTENT, abs).split("\\").join("/")}`
    : relative(MUD, abs).split("\\").join("/");
  const tier: Tier = pack ? (rel.includes("/__tests__/") ? "test" : "pack") : ruleTierOf(rel);
  const src = stripComments(readFileSync(abs, "utf8"));
  const ctx: PackImportContext | null = pack
    ? { pack, dependsOn: dependsOnOf(pack), serverExports }
    : null;

  const consider = (
    spec: string,
    index: number,
    kind: string,
    typeOnly: boolean
  ): void => {
    // `import type` is erased at compile time: no runtime capability.
    if (typeOnly) return;
    if (tier === "pack") {
      const refusal = packImportRefusal(abs, spec, ctx!);
      if (refusal === null) return;
      findings.push({ file: rel, tier, line: lineOf(src, index), spec, key: refusal, kind });
      return;
    }
    const key = kernelImportFinding(abs, rel, spec);
    if (key === null) return;
    findings.push({
      file: rel,
      tier,
      line: lineOf(src, index),
      spec,
      key,
      kind,
    });
  };

  for (const m of src.matchAll(STATIC_IMPORT)) {
    const body = m.groups!.body ?? "";
    consider(
      m.groups!.spec!,
      m.index!,
      "import",
      /^\s*type\s/.test(body)
    );
  }
  for (const m of src.matchAll(SIDE_EFFECT_IMPORT))
    consider(m.groups!.spec!, m.index!, "import", false);
  for (const m of src.matchAll(DYNAMIC_IMPORT))
    consider(m[1]!, m.index!, "dynamic import()", false);
  for (const m of src.matchAll(REQUIRE_CALL))
    consider(m[1]!, m.index!, "require()", false);

  // These resolve specifiers the checker cannot see, so they are refused
  // in the tiers that may not import outward at all. (`import(someVar)` in
  // the Api tier is fine — that tier may import anything on its lists.)
  if (tier === "mudlib" || tier === "pack") {
    for (const m of src.matchAll(CREATE_REQUIRE)) {
      findings.push({
        file: rel,
        tier,
        line: lineOf(src, m.index!),
        spec: "createRequire(...)",
        key: "createRequire",
        kind: "createRequire",
      });
    }
    for (const m of src.matchAll(COMPUTED_IMPORT)) {
      findings.push({
        file: rel,
        tier,
        line: lineOf(src, m.index!),
        spec: "<computed specifier>",
        key: "computed-import",
        kind: "dynamic import()/require()",
      });
    }
  }
}

/* ------------------------------------------------------------------ */
/* Output                                                              */
/* ------------------------------------------------------------------ */

if (REPORT) {
  const byKey = new Map<string, Set<string>>();
  for (const f of findings) {
    if (!byKey.has(f.key)) byKey.set(f.key, new Set());
    byKey.get(f.key)!.add(f.file);
  }
  console.info(
    `check-mud-imports --report: ${findings.length} boundary crossing(s) ` +
      `in ${new Set(findings.map((f) => f.file)).size} file(s) ` +
      `(${files.length} scanned).\n`
  );
  console.info("By module:");
  for (const [key, set] of [...byKey.entries()].sort(
    (a, b) => b[1].size - a[1].size
  ))
    console.info(`  ${String(set.size).padStart(4)} files  ${key}`);
  console.info("\nBy file:");
  const byFile = new Map<string, Finding[]>();
  for (const f of findings) {
    if (!byFile.has(f.file)) byFile.set(f.file, []);
    byFile.get(f.file)!.push(f);
  }
  for (const [file, fs_] of [...byFile.entries()].sort())
    console.info(
      `  ${file}\n      ${[...new Set(fs_.map((f) => f.key))].join(", ")}`
    );
  process.exit(0);
}

if (findings.length > 0) {
  console.error(
    `check-mud-imports: ${findings.length} import(s) cross the mudlib ` +
      `boundary. Only mud/api/** and mud/platform/idea/api/** may import outside ` +
      `src/mud/ (see docs/architecture.md § The import boundary):`
  );
  for (const f of findings.sort(
    (a, b) => a.file.localeCompare(b.file) || a.line - b.line
  ))
    console.error(`  ${f.file}:${f.line}  ${f.kind} '${f.spec}'  [${f.key}]`);
  process.exit(1);
}

console.info(
  `check-mud-imports: no imports cross the mudlib boundary ` +
    `(${files.length} files scanned).`
);
}

if (process.argv[1] && /check-mud-imports\.ts$/.test(process.argv[1])) main();
