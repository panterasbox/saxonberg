/**
 * check-object-verbs — the OO-conventions census (the Api OO sweep's
 * burn-down meter, then its ratchet).
 *
 * Counts every public STATIC method on an exported `*Api` class under
 * `src/mud/api/` whose FIRST parameter is typed as a world object — a
 * type that mentions `Stuff` or a class imported from `lib/**` /
 * `platform/**`. Doctrine: a verb whose subject is a typed world
 * object lives ON the object (`docs/antipatterns.md` § Thin Api
 * Wrappers; the OO calling conventions agreement); the Api tier keeps
 * only the four mandates — (a) subjectless services, (b) framework
 * lifecycle around a least-trusted host, (c) the import/exterior
 * boundary, (d) subjectless cross-cutting dispatch.
 *
 * Two enumerated lists make a widening a visible diff:
 *   - `object-verbs-allowlist.txt` — each method the mandates keep, one
 *     line with its mandate and reason (G10 holds it: a new line quotes
 *     the owner).
 *   - `NON_SUBJECT_TYPES`, here — context plumbing, not world objects
 *     (without this `CardApi.open(context, …)` false-positives).
 *
 * `Interactive` IS a subject type — Phase E is measured by the same
 * instrument.
 *
 * CI-GATING since Phase G (the sweep's exit): a non-zero census is a
 * failure. `--advisory` restores the count-only mode for local
 * burn-down work.
 *
 * ⚠ What it cannot see: a subject passed SECOND (`pour(litres, vessel)`),
 * and a subject hidden in a type that names itself a `…Spec` or `…Request`
 * (the plumbing suffixes). A local `type X = Stuff & …` is read through,
 * and so is a function held in a static field.
 *
 * Standalone script (the `check-gate-strings` precedent — ESLint 8
 * legacy config can't load a local rule without `--rulesdir`).
 */

import { readdirSync, readFileSync, statSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join, relative } from "path";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const SERVER_SRC = join(here, "..", "src");
const API_ROOT = join(SERVER_SRC, "mud", "api");

/**
 * ⭐ The one whole-Api exemption: `MixinApi` is the sanctioned narrowing
 * surface, and every one of its predicates asks a question of a `Stuff`.
 * Every other subject-first static has a line of its own in
 * `object-verbs-allowlist.txt` (sweep-2 W11). Fifty-six whole Apis were
 * exempt here until then, so a new object verb on any of them passed with
 * nobody reading it.
 */
const EXEMPT_APIS = new Set<string>(["MixinApi"]);

export const ALLOWLIST_FILE = join(here, "object-verbs-allowlist.txt");

/** `Api.method` → its mandate and reason; a line missing either is an error. */
export function parseAllowlist(text: string): { exempt: Map<string, string>; malformed: string[] } {
  const exempt = new Map<string, string>();
  const malformed: string[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = /^([abcd]) \| (\w+Api\.\w+) \| (\S.*\s\S.*)$/.exec(line);
    if (!m) malformed.push(line);
    else exempt.set(m[2]!, `(${m[1]}) ${m[3]}`);
  }
  return { exempt, malformed };
}

/**
 * First-parameter types that are context plumbing, not world objects.
 * A method whose subject is the RUNNING COMMAND or an execution frame
 * is not a verb on a thing.
 */
const NON_SUBJECT_TYPES = new Set<string>([
  // Documents are DATA ROWS, not objects with behavior — the OO
  // convention ("verbs on the objects") applies to Stuff; a Document's
  // behavior lives in its catalogue behind the Api (F2 decision:
  // Subject/Board/Entry stay catalogue-operated).
  "Subject",
  "Board",
  "Entry",
  // Value/vocabulary types — not world objects (F4): a Charge is the
  // settlement value object (the sealed money chokepoint's input), a
  // Channel/Grade are closed vocabulary strings.
  "Charge",
  "Channel",
  "Grade",
  // context plumbing
  "CommandContext",
  "ExecutionContext",
  "DispatchResponseEnvelope",
  "MessageFrame",
  "CommandFrame",
  "RawToken",
  // value objects / vocabulary (not Stuff — a verb on a value is fine)
  "Quantity",
  "Money",
  "CelestialProfile",
  "WeatherType",
  "Light",
  "Vantage", // an eye on the chart (geography) — a value, like Light
  "BeatOccurrence", // a beat as it happened (tropes) — frozen data a ledger row describes itself as
  "CommandDefinition",
  "Script",
  "CombatSession", // a lib value class, not Stuff — session lifecycle is mandate (b)
  "RollRef", // whose roll a vote counts (bodies W10) — data on the vote row, not a world object
  "BuildVersion", // the running build in words — a value the follower hands AppApi
  // typed strings
  "GroupRef",
  // Documents (persistence rows, not Stuff — the key-based ledgers'
  // kin; a Document-first method is not an object verb)
  "User",
  "TitleClaim",
  "Entry",
  "Board",
  "Thread",
  "Post",
  "RenownEvent",
  "StoredDocument",
  "Document", // the persistence row base itself
  "BeatSource", // a ledger row that describes itself as beats (tropes)
]);

/**
 * Type-name suffixes that mark a call-shape/data type, not a world
 * object (`InflictSpec`, `RenownEventFields`, `CardOpenOptions`, …).
 */
const NON_SUBJECT_SUFFIX = /(?:Fields|Spec|Opts|Options|Config|Payload|Snapshot|Result|Params|Init|Request|Profile|Descriptor|Report)$/;

interface Census {
  api: string;
  file: string;
  method: string;
  line: number;
  firstParamType: string;
}

function walk(dir: string, out: string[]): void {
  // A directory that cannot be read throws: a gate that reads nothing has checked nothing.
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (name === "__tests__" || name === "node_modules") continue;
      walk(full, out);
    } else if (
      full.endsWith(".ts") &&
      !full.endsWith(".test.ts") &&
      !full.endsWith(".d.ts")
    ) {
      out.push(full);
    }
  }
}

/** Module specifiers that make an imported name a world-object type. */
function isSubjectModule(spec: string): boolean {
  return /(^|\/)(lib|platform)\//.test(spec);
}

/**
 * Scan one api file: exported `*Api` classes' public statics whose
 * first parameter's type names `Stuff` or a `lib/**`/`platform/**`
 * import (minus `NON_SUBJECT_TYPES`). Pure — exported for the test.
 */
export function scanSource(
  file: string,
  source: string,
  exempt: ReadonlyMap<string, string> = new Map(),
): Census[] {
  const sf = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.ES2022,
    true,
    ts.ScriptKind.TS
  );

  // imported name → module specifier (value + type imports alike)
  const importOrigin = new Map<string, string>();
  for (const stmt of sf.statements) {
    if (!ts.isImportDeclaration(stmt) || !stmt.importClause) continue;
    const spec = ts.isStringLiteral(stmt.moduleSpecifier)
      ? stmt.moduleSpecifier.text
      : "";
    const clause = stmt.importClause;
    if (clause.name) importOrigin.set(clause.name.text, spec);
    const bindings = clause.namedBindings;
    if (bindings && ts.isNamedImports(bindings)) {
      for (const el of bindings.elements) {
        importOrigin.set(el.name.text, spec);
      }
    }
  }

  // `type Host = Stuff & Container` says Stuff under another name.
  const aliases = new Map<string, ts.TypeNode>();
  for (const stmt of sf.statements) if (ts.isTypeAliasDeclaration(stmt)) aliases.set(stmt.name.text, stmt.type);

  const out: Census[] = [];
  const visit = (node: ts.Node): void => {
    if (
      ts.isClassDeclaration(node) &&
      node.name &&
      /Api$/.test(node.name.text) &&
      !EXEMPT_APIS.has(node.name.text)
    ) {
      const api = node.name.text;
      for (const member of node.members) {
        // `static pour = (vessel: Stuff) => …` is the same static under another shape.
        const fn = ts.isMethodDeclaration(member)
          ? member
          : ts.isPropertyDeclaration(member) &&
              member.initializer &&
              (ts.isArrowFunction(member.initializer) || ts.isFunctionExpression(member.initializer))
            ? member.initializer
            : null;
        if (!fn) continue;
        const mods = member.modifiers ?? [];
        const isStatic = mods.some(
          (m) => m.kind === ts.SyntaxKind.StaticKeyword
        );
        const isPrivate = mods.some(
          (m) =>
            m.kind === ts.SyntaxKind.PrivateKeyword ||
            m.kind === ts.SyntaxKind.ProtectedKeyword
        );
        if (!isStatic || isPrivate) continue;
        const name =
          member.name && ts.isIdentifier(member.name)
            ? member.name.text
            : null;
        if (!name || name.startsWith("_")) continue; // test seams
        if (exempt.has(`${api}.${name}`)) continue;
        const first = fn.parameters[0];
        if (!first || !first.type) continue;
        const typeText = first.type.getText(sf);
        if (!mentionsSubject(first.type, importOrigin, sf, aliases)) continue;
        const { line } = sf.getLineAndCharacterOfPosition(
          member.getStart(sf)
        );
        out.push({
          api,
          file,
          method: name,
          line: line + 1,
          firstParamType: typeText,
        });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

/**
 * Does a type node mention a world-object type? True when any
 * identifier inside it is `Stuff`, `Interactive`, or a name imported
 * from `lib/**` / `platform/**` — minus the `NON_SUBJECT_TYPES`
 * plumbing. (An intersection like `Stuff & Containable` matches on
 * its `Stuff` arm; a plumbing type that INTERSECTS a subject still
 * counts, because the subject arm is what the method acts on.)
 */
function mentionsSubject(
  typeNode: ts.TypeNode,
  importOrigin: ReadonlyMap<string, string>,
  sf: ts.SourceFile,
  aliases: ReadonlyMap<string, ts.TypeNode> = new Map(),
  depth = 0,
): boolean {
  let found = false;
  const look = (n: ts.Node): void => {
    if (found) return;
    // A local record that HOLDS a Stuff is a request, not a subject under another name.
    if (depth > 0 && ts.isTypeLiteralNode(n)) return;
    if (depth > 0 && ts.isTypeReferenceNode(n) && /^(Record|Map|ReadonlyMap)$/.test(n.typeName.getText(sf))) return;
    if (ts.isIdentifier(n)) {
      const t = n.text;
      if (NON_SUBJECT_TYPES.has(t) || NON_SUBJECT_SUFFIX.test(t)) {
        // plumbing / value / data name — not itself a subject; keep looking
      } else if (t === "Stuff" || t === "Interactive") {
        found = true;
        return;
      } else if (aliases.has(t) && depth < 8) {
        if (mentionsSubject(aliases.get(t)!, importOrigin, sf, aliases, depth + 1)) {
          found = true;
          return;
        }
      } else {
        const origin = importOrigin.get(t);
        if (origin && isSubjectModule(origin)) {
          found = true;
          return;
        }
      }
    }
    ts.forEachChild(n, look);
  };
  look(typeNode);
  return found;
}

function main(): void {
  const gate = !process.argv.includes("--advisory");
  const files: string[] = [];
  walk(API_ROOT, files);

  const { exempt, malformed } = parseAllowlist(readFileSync(ALLOWLIST_FILE, "utf8"));
  const census: Census[] = [];
  const every = new Set<string>();
  for (const file of files) {
    const all = scanSource(file, readFileSync(file, "utf8"));
    for (const c of all) every.add(`${c.api}.${c.method}`);
    census.push(...all.filter((c) => !exempt.has(`${c.api}.${c.method}`)));
  }
  if (every.size === 0) {
    console.error(`check-object-verbs: no subject-first Api static found under ${API_ROOT}, not one of the listed — nothing was checked`);
    process.exit(1);
  }
  const stale = [...exempt.keys()].filter((k) => !every.has(k));

  const byApi = new Map<string, Census[]>();
  for (const c of census) {
    const list = byApi.get(c.api) ?? [];
    list.push(c);
    byApi.set(c.api, list);
  }

  const sorted = [...byApi.entries()].sort((a, b) => b[1].length - a[1].length);
  for (const [api, rows] of sorted) {
    console.log(`  ${api}: ${rows.length}`);
    for (const r of rows) {
      console.log(
        `    ${relative(SERVER_SRC, r.file)}:${r.line}  ` +
          `${r.method}(${r.firstParamType.replace(/\s+/g, " ")}, …)`
      );
    }
  }
  console.log(
    `check-object-verbs: ${census.length} subject-first Api static(s) ` +
      `outside the four mandates across ${byApi.size} Api(s) ` +
      `(${files.length} api/ files scanned; ${exempt.size} listed methods; MixinApi whole).`
  );
  if (malformed.length + stale.length > 0) {
    for (const m of malformed) console.error(`  ✗ not \`mandate | Api.method | reason\`: ${m}`);
    for (const k of stale) console.error(`  − ${k} is no subject-first static now — delete its line`);
    if (gate) process.exit(1);
  }
  if (gate && census.length > 0) {
    console.error(
      "check-object-verbs: the census is non-zero — a verb " +
        "whose subject is a typed world object lives ON the object. ⛔ Not a " +
        "line in object-verbs-allowlist.txt: a new one quotes the owner."
    );
    process.exit(1);
  }
}

if (process.argv[1] && /check-object-verbs\.ts$/.test(process.argv[1])) {
  main();
}
