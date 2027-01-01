/**
 * check-world-scan — **you may not be handed the world.**
 *
 * Two patterns, one rule. `StuffApi.getAllObjects()` is a raw
 * enumeration of the entire object registry; `world:` is the same thing
 * behind nicer syntax.
 *
 * ⚠⚠ **This gate used to point offenders AT the second one.** Its
 * header said the fix for a bespoke `getAllObjects()` loop was
 * `MqlApi.resolveMany('world:[mixin.X]', …)` — so the pattern was not
 * drift, it was the documented house style, and it spread. Inverting the
 * guidance is part of the change that closes the door, not a footnote to
 * it: a gate whose rationale still recommends the thing it forbids gets
 * argued away the first time it is inconvenient.
 *
 * **The sanctioned fix is now the OWNER'S QUESTION.** *Which business
 * operates here*, *who works at this organization*, *which host holds
 * this item*, *what lanes touch this place* — each is asked of the
 * object whose state changes when the answer changes, and that read
 * must cost in proportion to the answer: name the event that keeps it
 * current (a presence event, a subscribe/unsubscribe, the write that
 * changes the relation), or it is still a scan behind a new name.
 *
 * ⚠ `StuffApi.findByMixin(name)` from a method NAMED in the
 * `RegistryWideReaders` pair list in `api/stuff.ts` is ONLY for a
 * population that genuinely is global and selective — every
 * `PersistableMixin`, every `BankMixin` — where the whole population is
 * the answer. It is not a way to get a frame for a narrow question:
 * code that re-enters its own Api to reach a listed method, and then
 * narrows, has moved the scan, not removed it.
 *
 * A person typing `world:` is refused outright, with one exception:
 * somebody the executive says may read the world (today the holder of
 * the Prime Minister's seat), who is told what it cost. See
 * docs/antipatterns.md § Bespoke Object-Search Algorithms and
 * docs/subsystems/mql.md.
 *
 * The sanctioned homes are allowlisted below:
 *   - `api/mql/resolver.ts` — the `world` seed's OWN implementation
 *     (MQL is the mechanism; its internals legitimately enumerate).
 *   - `platform/idea/api/ResidencyLogic.ts` — the residency sweeps deliberately
 *     walk RAW unwrapped proxies so enumeration never counts as a
 *     touch (documented at both loops), which MQL can't express.
 *   - `api/stuff.ts` — where `getAllObjects` is DEFINED.
 *
 * ⭐ The water catalogue used to be a fourth, granted a shape scan
 * because *"a capability pack cannot ship a mixin"*. That stopped being
 * true when a pack gained a `lib/` of its own, so the withdrawers and
 * dischargers now declare themselves and the entry is gone. Whenever an
 * allowlist entry's REASON expires, the entry goes — that is what keeps
 * the list from becoming the place exceptions retire to.
 *
 * ⚠ **It walks capability packs' `source/` as well as the kernel tree.**
 * It did not until the watershed build put a scan in one and nothing
 * said a word — the rule is about the codebase, not about one
 * directory, and a gate that cannot see half the code is worse than it
 * looks.
 *
 * Standalone script, not an ESLint rule, for the same reason as
 * `check-gate-strings` (ESLint 8 legacy config can't load a local rule
 * without `--rulesdir`). CI-gating.
 */

import { readdirSync, readFileSync, statSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join, relative } from "path";
import { packSources, ratchet } from "./pack-roots";

const here = dirname(fileURLToPath(import.meta.url));
const SERVER_SRC = join(here, "..", "src");
const MUD_ROOT = join(SERVER_SRC, "mud");

/**
 * Files permitted to call `getAllObjects()`. Adding a file here is a
 * deliberate edit with a one-line reason in review — keep it short.
 */
const ALLOWLIST = [
  /\/mud\/api\/stuff\.ts$/, // the definition
  /\/mud\/api\/mql\/resolver\.ts$/, // the `world` seed implementation
  /\/mud\/platform\/idea\/api\/ResidencyLogic\.ts$/, // raw-proxy sweeps (documented)
];

const CALL = /\bStuffApi\.getAllObjects\s*\(/;

/**
 * The second pattern: a `world:` query, or a YAML/`MqlContext` scope of
 * `world`, written anywhere but the resolver and the owners on the pair
 * list. It is a build-time echo of a runtime refusal — the resolver
 * throws for an ungated caller either way — so that a new one is caught
 * in review rather than at the moment somebody's shop stops working.
 */
const WORLD_QUERY = /["']world:\[/;
const WORLD_SCOPE = /scope:\s*["']world["']/;

/**
 * Files permitted to write a `world:` query or a `world` scope — the
 * mechanism, and nothing else.
 *
 * ⭐ It used to name nine engine files as well. It does not any more,
 * because none of them writes a query: every one of the realm's own
 * registry-wide reads was `world:[mixin.X]`, which is
 * `StuffApi.findByMixin` with extra steps. They ask the registry
 * directly, so `world:` is now purely a thing a PERSON can type — and
 * the only person who may is the office holder.
 */
const WORLD_QUERY_ALLOWLIST = [
  // ⭐ ONE. The seed's own implementation, and nothing else in the
  // engine. `api/mql.ts` came off this list in review round 3: with the
  // seat entry gone there is no second door to describe, so the facade
  // no longer names the seed at all.
  /\/mud\/api\/mql\/resolver\.ts$/,
];


function walk(dir: string, out: string[]): void {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (name === "__tests__" || name === "node_modules") continue;
      walk(full, out);
    } else if (full.endsWith(".ts") && !full.endsWith(".d.ts")) {
      out.push(full);
    }
  }
}

/**
 * ⭐ How many callers `RegistryWideReaders` (`api/stuff.ts`) admits to
 * `StuffApi.findByMixin` — each one a sweep of a whole mixin's population.
 * Pinned (sweep-2 W11): the build that ended the narrow sweeps took the list
 * from fourteen to these, and a caller added here is a new world scan nobody
 * else would see. A rise is its own commit quoting the owner (G10).
 */
export const REGISTRY_WIDE_READERS_CEILING = 8;

/** The policies `RegistryWideReaders` names, one per admitted caller. */
export function registryWideReaders(stuffApi: string): string[] {
  const at = stuffApi.indexOf("const RegistryWideReaders");
  if (at < 0) return [];
  const block = stuffApi.slice(at, stuffApi.indexOf("\n);", at)).replace(/\/\/[^\n]*/g, "");
  return [...block.matchAll(/SecurityPolicies\.(From\w+)\(\s*([^)]*?),?\s*\)/g)].map((m) => m[2]!.replace(/\s+/g, " "));
}

function checkReaders(): boolean {
  const readers = registryWideReaders(readFileSync(join(MUD_ROOT, "api", "stuff.ts"), "utf8"));
  if (readers.length === 0) {
    console.error("check-world-scan: RegistryWideReaders was not found in api/stuff.ts — the pin reads nothing.");
    return false;
  }
  return ratchet(
    "check-world-scan",
    "callers RegistryWideReaders admits to a whole mixin's population",
    readers.length,
    REGISTRY_WIDE_READERS_CEILING,
    readers,
    "⭐ Declare a tracker (TrackedApi) fed by the event that changes the answer; its\n  `rebuild` is the one full walk, and it is on the list already.",
  );
}

function main(): void {
  const files: string[] = [];
  walk(MUD_ROOT, files);
  // Every capability pack's own `src/` is code by the same rules — a
  // pack class searching the world is exactly the thing this gate is
  // about, and it was invisible here until it was not.
  for (const pack of packSources()) walk(pack.srcDir, files);

  interface Finding {
    file: string;
    line: number;
    text: string;
  }

  const findings: Finding[] = [];

  const worldQueryFindings: Finding[] = [];

  for (const file of files) {
    const source = readFileSync(file, "utf8");
    const lines = source.split("\n");
    const rawAllowed = ALLOWLIST.some((re) => re.test(file));
    const queryAllowed = WORLD_QUERY_ALLOWLIST.some((re) => re.test(file));
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!;
      if (line.trimStart().startsWith("*") || line.trimStart().startsWith("//")) {
        continue; // prose about the pattern is not the pattern
      }
      if (!rawAllowed && CALL.test(line)) {
        findings.push({ file, line: i + 1, text: line.trim().slice(0, 100) });
      }
      if (!queryAllowed && (WORLD_QUERY.test(line) || WORLD_SCOPE.test(line))) {
        worldQueryFindings.push({
          file,
          line: i + 1,
          text: line.trim().slice(0, 100),
        });
      }
    }
  }

  if (worldQueryFindings.length > 0) {
    console.error(
      `check-world-scan: ${worldQueryFindings.length} 'world:' quer${
        worldQueryFindings.length === 1 ? "y" : "ies"
      } outside the owners on the pair list:`
    );
    for (const f of worldQueryFindings) {
      console.error(
        `  ${relative(join(SERVER_SRC, ".."), f.file)}:${f.line}  ${f.text}`
      );
    }
    console.error(
      `\nAsk the owner — the object whose state changes when the answer\n` +
        `changes: 'which business operates here', 'who works at this\n` +
        `organization', 'which host holds this item'. Name the event that\n` +
        `keeps its read current, or it is still a scan behind a new name.\n` +
        `RegistryWideReaders + StuffApi.findByMixin(name) is only for a\n` +
        `population that is global AND is the whole answer — never a frame\n` +
        `to narrow from.`
    );
    process.exit(1);
  }

  if (findings.length > 0) {
    console.error(
      `check-world-scan: ${findings.length} bespoke ` +
        `StuffApi.getAllObjects() call${findings.length === 1 ? "" : "s"} ` +
        `outside the sanctioned homes (ask the owner whose state changes ` +
        `when the answer does — see ` +
        `docs/antipatterns.md § Bespoke Object-Search Algorithms):`
    );
    for (const f of findings) {
      console.error(
        `  ${relative(join(SERVER_SRC, ".."), f.file)}:${f.line}  ${f.text}`
      );
    }
    process.exit(1);
  }

  console.log(
    `check-world-scan: no bespoke getAllObjects() scans and no stray ` +
      `'world:' queries (${files.length} files scanned; ${ALLOWLIST.length} ` +
      `raw-enumeration homes, ${WORLD_QUERY_ALLOWLIST.length} query homes).`
  );
  if (!checkReaders()) process.exit(1);
}

if (process.argv[1]?.includes("check-world-scan")) main();
