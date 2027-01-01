/**
 * check-set-scans — **a read costs in proportion to its answer, not to the
 * world** (G1 + G2, sweep-2).
 *
 * ## Why
 *
 * The owner, 2026-12-24: *"if there's collections of stuff or data
 * structures we iterate over … whenever they're needed, we should just be
 * tracking such collections as objects are created and destroyed or mutated
 * and everything needs to report to some caching layer that's maintaining
 * these collections."* A whole-set walk that answers a narrow question —
 * who is online, which business operates here, which parcels does this
 * person hold — costs every caller the size of the world, and the cost
 * grows with every player. The 2026-12-24 scan census
 * (`docs/audits/2026-12-24-scan-census.md`) found 145 such reads, 34 of
 * them on a per-command or per-tick path.
 *
 * The fix is never a new name over the same walk. **The owner of a read is
 * the object whose state changes when the answer changes; name the event
 * that keeps the read current** — a tracker on the tracked-collection layer
 * (`TrackedApi`, fed by the create / destroy / move funnels or by the act that
 * changes the relation), or, for rows, an index the schema doc declares.
 *
 * ## The rules
 *
 * In memory (G1):
 *   M1   world sweep — `findByMixin`, `getAllObjects`, `findTemplatesByPath`,
 *        `connectedAvatars`, `getAllAvatars`, `getAllInteractives`,
 *        `getSocketIds`, `getDeepContents`, `allRecipes`, `SocialApi.online`
 *        (a same-named forwarder is the accessor's own tier, not a caller)
 *   M1b  path-index population — `findAllByTemplatePath` / `findByPathGlob`
 *        whose argument is not a literal concrete path
 *   M2   enumeration of a kept map or set (a static field, a module-level
 *        binding, or a field of a `*Catalogue/*Registry/*Index/*Logic/
 *        *Manager/*Store/*Api` class; made with `new`, or declared a Map or a
 *        Set and `null` at first): `values`/`keys`/`entries`/`forEach`,
 *        `for…of`, a spread, `Array.from`, `new Set(…)`, `yield*`. ⭐ And the
 *        whole of a tracker: `TrackedApi.members(X)` with no key
 *   M2c  enumeration of connections / sockets / sessions
 *   M3   `all*()` / `list*()` on an Api, catalogue, registry, index or
 *        class; on `this` in one; and any `all*()` that is a singleton's
 *        accessor (`isAccessor`), whatever name its holder goes by. The
 *        accessor's own body is not a hit: each caller is
 *   M4   iteration over an array field of a singleton-shaped class
 *
 * Three walks are not reads of the world, by what they are: a map written
 * once in the source and never again (a vocabulary), a map the function has
 * just made for itself, and a DRAIN (`isDrain`), which empties what it took.
 *
 * Against the database (G2), read against `src/schema/<collection>.yaml`'s
 * declared indexes (the gate carries that knowledge itself):
 *   D1   no filter — `find({})`, `findAll()`, `all()`, `distinct`, an
 *        unfiltered count, an aggregate with no leading `$match`
 *   D2   a filter none of whose keys starts a declared index (`$or`/`$and`
 *        descend; a compound index serves only its PREFIX)
 *   D3   a filter the gate cannot read (a variable, a call, an unknown
 *        collection)
 *   D4   a document-tree read — `DocumentApi.list`, `listOfKind`, `listKept`,
 *        `findKept`, `foldersUnder`, `listMatching`, `shippedOfKind`, …
 *   D5   an index-defeating predicate — `$regex` not anchored `^`, or with
 *        `$options` `i`; a filter whose only predicates are
 *        `$exists` / `$nin` / `$ne`
 *
 * A module is read twice, as written and with its local aliases written out
 * (`canonicalText`): `const rows = this.rows`, `const { items } = this`, a
 * cast and a sweep held in a const are no way past.
 *
 * ⚠ What it cannot see: a collection handed whole to a helper that walks it,
 * or returned by a getter not called `all*`; a declaration's own `rebuild()`
 * called straight from a command (`BankingLogic`'s audit does, on purpose);
 * and a key that holds everything (`members(X, 'any')`). P34–P36 are a
 * reader's questions for that reason.
 *
 * ## How a hit passes
 *
 * Only two ways:
 *   1. it sits inside a tracked-collection declaration's `rebuild` (an object
 *      literal carrying `storage` and `feed` — the one sanctioned full walk);
 *   2. it has a line in `scripts/set-scans-allowlist.txt`:
 *        `rule | file | enclosing function | source | verdict | reason`
 *      keyed WITHOUT line numbers; two hits of one key need two lines.
 *
 * Verdicts are a closed set: `LEGIT` (a broadcast, a boot warm, an admin or
 * audit read, a reset sweep, a test harness, a pack install — the whole set
 * IS the answer), `FP` (the classifier is wrong about this site; say why),
 * `sweep-5` (a real scan the later sweep removes), `sweep-2` (a scan this
 * build removed — refused since it closed, {@link SWEEP_2_REFUSED}).
 *
 * ⚠ **The list only shrinks.** An unlisted hit fails. A listed key with
 * more hits than lines fails. A line with no hit left is STALE and fails —
 * delete it, which records the fall. There is no name-based exemption (no
 * `warm*`, no `*ForTest`): a method name is a reshape away, a line in the
 * list is a review.
 *
 * ## And the other half: every writer reports (D5)
 *
 * A `derived` tracker is kept by its members telling the layer they changed.
 * So every method that writes a field some declaration's `feed.reads` names
 * must call `TrackedApi.touch(this)` ({@link touchMisses}): AFTER the write, on
 * every road the write is on, in the class itself and in whoever stands on it.
 * No allowlist: a writer that skips the report fails. (The one test a report
 * may stand behind is the layer's own `quietFor`.)
 *
 * ⚠ What that half cannot see: a write from outside the class (`other.field =
 * …`, which the inter-stuff contract forbids, or a getter's live array pushed
 * into by its caller), a write reached through a helper that is handed the
 * array, and a write made while an `await` holds the report back, when the
 * reader comes in between.
 *
 * ⛔ Never meet this gate by moving the walk behind a new name, a wrapper,
 * a boolean or an `@internal`. The census's own § Step 3 lists the shapes
 * no AST rule sees (wrapper indirection, a parameter carrying a whole set,
 * per-item awaits, quadratic composition); review question P36 asks them.
 *
 * ## Usage
 *
 *   pnpm lint:set-scans                     # CI gate
 *   tsx scripts/check-set-scans.ts --report # every hit, by rule
 */

import { existsSync, readdirSync, readFileSync, statSync } from "fs";
import { dirname, join, relative } from "path";
import { fileURLToPath } from "url";
import ts from "typescript";
import YAML from "yaml";
import { canonicalText, extendsExpressions, packSources } from "./pack-roots";

const HERE = dirname(fileURLToPath(import.meta.url));
const SERVER_DIR = join(HERE, "..");
const REPO_ROOT = join(SERVER_DIR, "..", "..");
const SCHEMA_DIR = join(SERVER_DIR, "src", "schema");
const COLLECTIONS_FILE = join(SERVER_DIR, "src", "mud", "lib", "persistence", "Collections.ts");
export const ALLOWLIST_FILE = join(HERE, "set-scans-allowlist.txt");

/** ⭐ Sweep-2 has closed (W11): a `sweep-2` verdict is a failure, never a place to park a new scan. */
export const SWEEP_2_REFUSED = true;

export const RULES = ["M1", "M1b", "M2", "M2c", "M3", "M4", "D1", "D2", "D3", "D4", "D5"] as const;
export type Rule = (typeof RULES)[number];
export const VERDICTS = ["LEGIT", "FP", "sweep-5", "sweep-2"] as const;

export interface Hit {
  rule: Rule;
  file: string;
  line: number;
  enclosing: string;
  source: string;
}

export interface AllowEntry {
  rule: string;
  file: string;
  enclosing: string;
  source: string;
  verdict: string;
  reason: string;
}

/** What the gate knows about the whole codebase before it reads one file. */
export interface Project {
  /** collection → the first key of every declared index (and `_id`, `$text`, `x.$**`). */
  indexFirsts: Map<string, Set<string>>;
  /** Document class → its collection (`static collectionName`). */
  docCollection: Map<string, string>;
  /** class → the class it extends. */
  parentOf: Map<string, string>;
  /** class → its `new Map/Set` fields that count as kept (static, or on a singleton-shaped class). */
  classMaps: Map<string, Set<string>>;
  /** file → its module-level `new Map/Set` bindings. */
  fileMaps: Map<string, Set<string>>;
  /** class → its array-valued fields (`= []`, `T[]`, `Array<T>`). */
  classArrays: Map<string, Set<string>>;
  /** `Collections.<Member>` → the collection name. */
  collections: Map<string, string>;
  /** `all*` methods of singleton-shaped classes: each CALLER is the hit, whatever it calls the holder ({@link isAccessor}). */
  accessors: Set<string>;
}

const WORLD_SWEEPS = new Set([
  "findByMixin",
  "getAllObjects",
  "findTemplatesByPath",
  "connectedAvatars",
  "getAllAvatars",
  "getAllInteractives",
  "getSocketIds",
  "getDeepContents",
  "allRecipes",
]);
const PATH_INDEX = new Set(["findAllByTemplatePath", "findByPathGlob"]);
const DOCUMENT_TREE = new Set([
  "list",
  "listMatching",
  "foldersUnder",
  "listOfKind",
  "shippedOfKind",
  "listKept",
  "findKept",
  "readMaps",
  "berthRollOf",
  "accessTokensOf",
]);
const SINGLETON_CLASS = /(Catalogue|Registry|Index|Logic|Api|Manager|Store)$/;
const SINGLETON_RECEIVER = /(Catalogue|Registry|Index|catalogue|registry|index)\b|Catalogue\(\)|Registry\(\)/;
const CONNECTIONS = /interactive|connection|socket|clients|sessions/i;
/** A map or set by how it is made, and by what it is declared to be (`cache: Map<…> | null = null` is one). */
const KEPT_NEW = /^new (Map|Set|WeakMap|WarmedIndex)\b/;
const KEPT_TYPE = /(^|\|)\s*(readonly\s+)?(Readonly)?(Map|Set|WarmedIndex)\b/;
/** What copies a whole collection out without a method of its own. */
/** Every method of an array that reads all of it. */
const ARRAY_WALKS = new Set([
  "filter", "map", "flatMap", "find", "findIndex", "findLast", "some", "every", "forEach", "reduce", "reduceRight",
  "includes", "indexOf", "join", "slice", "concat", "toSorted", "entries", "values",
]);
const COPIES = new Set(["Array.from", "Object.fromEntries", "structuredClone"]);
/** Index-defeating operators when they are a field's only predicate. */
const DEFEATING = new Set(["$exists", "$nin", "$ne"]);

/* ───────────────────────── the project pass ───────────────────────── */

/** Read the declared indexes: `collection → first keys`. */
export function readIndexes(schemaDir: string = SCHEMA_DIR): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const f of readdirSync(schemaDir)) {
    if (!f.endsWith(".yaml")) continue;
    const doc = YAML.parse(readFileSync(join(schemaDir, f), "utf8")) as {
      indexes?: Array<{ keys?: Record<string, unknown> }>;
    };
    const firsts = new Set<string>(["_id"]);
    for (const idx of doc.indexes ?? []) {
      const keys = Object.keys(idx.keys ?? {});
      if (keys[0]) firsts.add(keys[0]);
      if (Object.values(idx.keys ?? {}).includes("text")) firsts.add("$text");
    }
    out.set(f.replace(/\.yaml$/, ""), firsts);
  }
  return out;
}

/** `Collections.X` → the collection name. */
function readCollectionsEnum(): Map<string, string> {
  const out = new Map<string, string>();
  if (!existsSync(COLLECTIONS_FILE)) return out;
  for (const m of readFileSync(COLLECTIONS_FILE, "utf8").matchAll(/^\s*(\w+) = '(\w+)'/gm)) {
    out.set(m[1]!, m[2]!);
  }
  return out;
}

function hasModifier(node: ts.Node, kind: ts.SyntaxKind): boolean {
  return (ts.canHaveModifiers(node) ? ts.getModifiers(node) ?? [] : []).some((m) => m.kind === kind);
}

/**
 * An accessor that hands over the whole of a tracked collection, and says so by
 * its name: `allSpells() { this.ensureCache(); return [...this.cache.values()] }`
 * on a singleton. Nothing is asked in it, so it is not where the walk is
 * wrong or right: each of its callers is, and each has its own line.
 */
function isAccessor(m: ts.MethodDeclaration, sf: ts.SourceFile): boolean {
  const cls = m.parent;
  if (!/^all[A-Z]\w*$/.test(m.name.getText(sf)) || !m.body || m.parameters.length > 0) return false;
  if (!ts.isClassDeclaration(cls) || !SINGLETON_CLASS.test(cls.name?.text ?? "")) return false;
  const last = m.body.statements.at(-1);
  const said = last && ts.isReturnStatement(last) ? (last.expression?.getText(sf) ?? "") : "";
  return m.body.statements.length <= 2 && /^\[\.\.\.this\.\w+!?\.(values|keys|entries)\(\)\](\.map\(\w+\)|\.sort\([^;{}]*\))?$/s.test(said);
}

/** Build the project's knowledge from every file's text. */
export function buildProject(
  files: ReadonlyArray<{ path: string; text: string }>,
  indexFirsts: Map<string, Set<string>>,
  collectionsEnum: Map<string, string> = new Map(),
): Project {
  const p: Project = {
    indexFirsts,
    docCollection: new Map(),
    parentOf: new Map(),
    classMaps: new Map(),
    fileMaps: new Map(),
    classArrays: new Map(),
    collections: collectionsEnum,
    accessors: new Set(),
  };
  // A map made once from what is written in the source, and never written again, is a vocabulary: it does not grow
  // with the world. `X.add(…)` in its file makes it a collection; for a static, or one the file exports, in any file.
  const writtenIn = new Map<string, Set<string>>();
  for (const { path, text } of files) {
    for (const m of text.matchAll(/\b([A-Z][A-Z0-9_]+)\b\s*\)*!?\.(?:set|add|delete|clear)\(/g)) {
      writtenIn.set(m[1]!, (writtenIn.get(m[1]!) ?? new Set()).add(path));
    }
  }
  const written = (name: string, path: string, shared: boolean): boolean =>
    shared ? writtenIn.has(name) : (writtenIn.get(name)?.has(path) ?? false);
  const fixed = (name: string, decl: ts.VariableDeclaration | ts.PropertyDeclaration, constant: boolean, path: string, shared: boolean): boolean =>
    constant && !written(name, path, shared) && /^[A-Z][A-Z0-9_]+$/.test(name) && madeOnce(decl.initializer?.getText() ?? "");
  // The map itself, or another vocabulary under its own name (`static readonly WORDS = WORDS`).
  const madeOnce = (init: string): boolean => /^new (Map|Set)\b/.test(init) || (/^[A-Z][A-Z0-9_]+$/.test(init) && !writtenIn.has(init));
  for (const { path, text } of files) {
    const sf = ts.createSourceFile(path, text, ts.ScriptTarget.ES2022, true);
    const visit = (n: ts.Node): void => {
      if (ts.isClassDeclaration(n) && n.name) {
        const cn = n.name.text;
        for (const h of n.heritageClauses ?? []) {
          if (h.token === ts.SyntaxKind.ExtendsKeyword && h.types[0]) {
            p.parentOf.set(cn, h.types[0].expression.getText(sf).replace(/\(.*$/s, ""));
          }
        }
        for (const m of n.members) {
          if (ts.isMethodDeclaration(m) && isAccessor(m, sf)) p.accessors.add(m.name.getText(sf));
          if (!ts.isPropertyDeclaration(m) || !m.name) continue;
          const name = m.name.getText(sf).replace(/^#/, "");
          const init = m.initializer?.getText(sf) ?? "";
          if (name === "collectionName" && init) {
            const e = /Collections\.(\w+)/.exec(init);
            p.docCollection.set(cn, e ? collectionsEnum.get(e[1]!) ?? e[1]! : init.replace(/['"]/g, ""));
          }
          if (KEPT_NEW.test(init) || KEPT_TYPE.test(m.type?.getText(sf) ?? "")) {
            const constant = hasModifier(m, ts.SyntaxKind.StaticKeyword) && hasModifier(m, ts.SyntaxKind.ReadonlyKeyword);
            if (fixed(name, m, constant, path, true)) continue;
            if (hasModifier(m, ts.SyntaxKind.StaticKeyword) || SINGLETON_CLASS.test(cn)) {
              if (!p.classMaps.has(cn)) p.classMaps.set(cn, new Set());
              p.classMaps.get(cn)!.add(name);
            }
          }
          const type = m.type?.getText(sf) ?? "";
          if (init.startsWith("[") || /\[\]$|^(readonly )?Array<|^ReadonlyArray</.test(type)) {
            if (!p.classArrays.has(cn)) p.classArrays.set(cn, new Set());
            p.classArrays.get(cn)!.add(name);
          }
        }
      }
      if (ts.isVariableStatement(n) && n.parent === sf) {
        for (const d of n.declarationList.declarations) {
          const name = d.name.getText(sf);
          if (fixed(name, d, (n.declarationList.flags & ts.NodeFlags.Const) !== 0, path, hasModifier(n, ts.SyntaxKind.ExportKeyword))) continue;
          if (KEPT_NEW.test(d.initializer?.getText(sf) ?? "") || KEPT_TYPE.test(d.type?.getText(sf) ?? "")) {
            if (!p.fileMaps.has(path)) p.fileMaps.set(path, new Set());
            p.fileMaps.get(path)!.add(name);
          }
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  return p;
}

/* ───────────────────────── the per-file pass ───────────────────────── */

function chainHas(p: Project, cn: string, field: string, depth = 0): boolean {
  if (p.classMaps.get(cn)?.has(field)) return true;
  const parent = p.parentOf.get(cn);
  return parent !== undefined && depth < 20 && chainHas(p, parent, field, depth + 1);
}

function collectionOf(p: Project, cn: string, depth = 0): string | null {
  const own = p.docCollection.get(cn);
  if (own) return own;
  const parent = p.parentOf.get(cn);
  return parent !== undefined && depth < 20 ? collectionOf(p, parent, depth + 1) : null;
}

function classOf(node: ts.Node): ts.ClassLikeDeclaration | null {
  for (let q = node.parent; q; q = q.parent) {
    if (ts.isClassDeclaration(q) || ts.isClassExpression(q)) return q;
  }
  return null;
}

function inStaticMethod(node: ts.Node): boolean {
  for (let q = node.parent; q; q = q.parent) {
    if (ts.isMethodDeclaration(q)) return hasModifier(q, ts.SyntaxKind.StaticKeyword);
  }
  return false;
}

/** `Class.method`, or the function's own name, or `<module>`. */
function enclosingOf(node: ts.Node, sf: ts.SourceFile): string {
  let fn: string | null = null;
  let cls: string | null = null;
  for (let q = node.parent; q; q = q.parent) {
    if (!fn) {
      if ((ts.isMethodDeclaration(q) || ts.isFunctionDeclaration(q) || ts.isGetAccessor(q)) && q.name) {
        fn = q.name.getText(sf);
      } else if (ts.isConstructorDeclaration(q)) {
        fn = "constructor";
      } else if (ts.isArrowFunction(q) || ts.isFunctionExpression(q)) {
        const r = q.parent;
        if (r && (ts.isVariableDeclaration(r) || ts.isPropertyDeclaration(r) || ts.isPropertyAssignment(r)) && r.name) {
          fn = r.name.getText(sf);
        }
      }
    }
    if (!cls && (ts.isClassDeclaration(q) || ts.isClassExpression(q))) {
      cls = q.name ? q.name.text : q.parent && ts.isVariableDeclaration(q.parent) ? q.parent.name.getText(sf) : "<anon>";
    }
  }
  return cls ? `${cls}.${fn ?? "<module>"}` : fn ?? "<module>";
}

/** The innermost function's own name (for the forwarder test). */
function innermostName(node: ts.Node, sf: ts.SourceFile): string | null {
  for (let q = node.parent; q; q = q.parent) {
    if ((ts.isMethodDeclaration(q) || ts.isFunctionDeclaration(q) || ts.isGetAccessor(q)) && q.name) {
      return q.name.getText(sf);
    }
    if (ts.isArrowFunction(q) || ts.isFunctionExpression(q)) {
      const r = q.parent;
      if (r && (ts.isPropertyAssignment(r) || ts.isVariableDeclaration(r) || ts.isPropertyDeclaration(r)) && r.name) {
        return r.name.getText(sf);
      }
      if (!r || !ts.isCallExpression(r)) return null;
    }
  }
  return null;
}

/**
 * Inside a tracked-collection declaration's `rebuild` — an object literal that
 * carries `storage` and `feed` (the `TrackedDeclaration` shape) — the one
 * sanctioned full walk.
 */
function typedAsDeclaration(owner: ts.ObjectLiteralExpression, sf: ts.SourceFile): boolean {
  for (let q: ts.Node | undefined = owner.parent; q && !ts.isBlock(q); q = q.parent) {
    if (ts.isAsExpression(q) || ts.isSatisfiesExpression(q)) {
      if (ts.isSatisfiesExpression(q) && /\bTrackedDeclaration\b/.test(q.type.getText(sf))) return true;
      if (ts.isAsExpression(q)) return false; // a cast is a claim, not a check
    }
    if (ts.isVariableDeclaration(q) || ts.isPropertyDeclaration(q) || ts.isFunctionLike(q)) {
      return q.type !== undefined && /\bTrackedDeclaration\b/.test(q.type.getText(sf));
    }
  }
  return false;
}

function inDeclarationRebuild(node: ts.Node, sf: ts.SourceFile): boolean {
  for (let q = node.parent; q; q = q.parent) {
    const owner =
      ts.isMethodDeclaration(q) && q.name.getText(sf) === "rebuild"
        ? q.parent
        : (ts.isArrowFunction(q) || ts.isFunctionExpression(q)) &&
            q.parent &&
            ts.isPropertyAssignment(q.parent) &&
            q.parent.name.getText(sf) === "rebuild"
          ? q.parent.parent
          : null;
    if (owner && ts.isObjectLiteralExpression(owner)) {
      const names = new Set(owner.properties.map((pr) => pr.name?.getText(sf) ?? ""));
      // ⭐ Typed as a declaration, so the compiler holds its shape: a literal with the two words in it is not one.
      if (names.has("storage") && names.has("feed") && typedAsDeclaration(owner, sf)) return true;
    }
  }
  return false;
}

/** Is `id` a local or a parameter of a function round it, and not the module's own binding? */
function declaredInside(id: ts.Identifier, sf: ts.SourceFile): boolean {
  const binds = (name: ts.Node): boolean =>
    ts.isIdentifier(name)
      ? name.text === id.text
      : (ts.isObjectBindingPattern(name) || ts.isArrayBindingPattern(name)) &&
        name.elements.some((el) => ts.isBindingElement(el) && binds(el.name));
  for (let q: ts.Node | undefined = id.parent; q && q !== sf; q = q.parent) {
    if (ts.isFunctionLike(q) && q.parameters.some((pm) => binds(pm.name))) return true;
    if (ts.isBlock(q) || ts.isCaseClause(q)) {
      for (const st of q.statements) {
        if (ts.isVariableStatement(st) && st.declarationList.declarations.some((d) => binds(d.name))) return true;
      }
    }
    if ((ts.isForOfStatement(q) || ts.isForStatement(q)) && q.initializer && ts.isVariableDeclarationList(q.initializer)) {
      if (q.initializer.declarations.some((d) => binds(d.name))) return true;
    }
  }
  return false;
}

/** Is `e` a map the function round it has just made for itself, whatever it is called (`const index = new Map()`)? */
function madeHere(e: ts.Expression, sf: ts.SourceFile): boolean {
  if (!ts.isIdentifier(e)) return false;
  for (let q: ts.Node | undefined = e.parent; q && q !== sf; q = q.parent) {
    if (!ts.isBlock(q)) continue;
    for (const st of q.statements) {
      if (!ts.isVariableStatement(st)) continue;
      for (const d of st.declarationList.declarations) {
        if (d.name.getText(sf) === e.text) return /^new (Map|Set)\b/.test(d.initializer?.getText(sf) ?? "");
      }
    }
  }
  return false;
}

function isKeptMap(p: Project, e: ts.Expression, sf: ts.SourceFile, path: string): boolean {
  if (ts.isIdentifier(e)) return (p.fileMaps.get(path)?.has(e.text) ?? false) && !declaredInside(e, sf);
  if (ts.isPropertyAccessExpression(e)) {
    const base = e.expression.getText(sf);
    const tail = e.name.getText(sf).replace(/^#/, "");
    if (base === "this") {
      const c = classOf(e);
      return !!(c && c.name && chainHas(p, c.name.text, tail));
    }
    if (/^[A-Z]\w*$/.test(base)) return chainHas(p, base, tail);
  }
  return false;
}

function strip(e: ts.Expression): ts.Expression {
  let q = e;
  while (ts.isAsExpression(q) || ts.isParenthesizedExpression(q) || ts.isTypeAssertionExpression(q) || ts.isNonNullExpression(q)) {
    q = q.expression;
  }
  return q;
}

/**
 * Is this a DRAIN — the collection emptied by the very function that took it,
 * after it took it? What came in since the last time is handled once each, so
 * the cost is the events', and a tracked collection cannot be walked this way: it
 * would be gone. `X.clear()` after the take, a new one put in its place, or a
 * loop whose first act is `X.delete(<the one in hand>)`.
 */
function isDrain(node: ts.Node, taken: ts.Expression, sf: ts.SourceFile): boolean {
  const said = (n: ts.Node): string => n.getText(sf).replace(/!/g, "");
  const what = said(strip(taken));
  let fn: ts.Node | undefined = node.parent;
  while (fn && !ts.isFunctionLike(fn)) fn = fn.parent;
  if (!fn) return false;
  const loop = ts.isForOfStatement(node) ? node : ts.findAncestor(node, (q) => q === fn || ts.isForOfStatement(q));
  if (loop && ts.isForOfStatement(loop) && loop.expression.pos <= node.pos && ts.isBlock(loop.statement)) {
    const first = loop.statement.statements[0];
    if (first && said(first).startsWith(`${what}.delete(`)) return true;
  }
  let emptied = false;
  let refilled = false;
  const after = node.getEnd();
  // Emptied wherever it was taken, and not only on some roads from there.
  const around = armsOf(node, fn);
  const surely = (q: ts.Node): boolean => armsOf(q, fn!).every(([w, arm]) => around.some(([x, a]) => x === w && a === arm));
  const visit = (q: ts.Node): void => {
    if (ts.isCallExpression(q) && ts.isPropertyAccessExpression(q.expression) && said(q.expression.expression) === what) {
      if (q.expression.name.text === "clear" && q.getStart(sf) > after && surely(q)) emptied = true;
      if (q.expression.name.text === "set" || q.expression.name.text === "add") refilled = true;
    }
    if (ts.isBinaryExpression(q) && q.operatorToken.kind === ts.SyntaxKind.EqualsToken && q.getStart(sf) > after) {
      if (said(q.left) === what && /^(new (Map|Set)\b|\[\]$)/.test(q.right.getText(sf)) && surely(q)) emptied = true;
    }
    ts.forEachChild(q, visit);
  };
  visit(fn);
  return emptied && !refilled;
}

/** A filter's top-level keys, `$or`/`$and` branches flattened. */
function filterKeys(obj: ts.ObjectLiteralExpression, sf: ts.SourceFile): string[] {
  const keys: string[] = [];
  for (const pr of obj.properties) {
    if (!pr.name) {
      keys.push("...");
      continue;
    }
    const k = pr.name.getText(sf).replace(/['"]/g, "");
    if ((k === "$or" || k === "$and") && ts.isPropertyAssignment(pr) && ts.isArrayLiteralExpression(pr.initializer)) {
      for (const el of pr.initializer.elements) {
        if (ts.isObjectLiteralExpression(el)) keys.push(...filterKeys(el, sf));
      }
    } else keys.push(k);
  }
  return keys;
}

/** Is every branch of an `$or` (and the top level) served by an index? */
function served(p: Project, coll: string, obj: ts.ObjectLiteralExpression, sf: ts.SourceFile): boolean {
  const firsts = p.indexFirsts.get(coll) ?? new Set(["_id"]);
  const hit = (k: string): boolean =>
    firsts.has(k) || [...firsts].some((f) => f.endsWith("$**") && k.startsWith(f.slice(0, -3)));
  const top: string[] = [];
  for (const pr of obj.properties) {
    const k = pr.name?.getText(sf).replace(/['"]/g, "") ?? "...";
    if (k === "$or" && ts.isPropertyAssignment(pr) && ts.isArrayLiteralExpression(pr.initializer)) {
      // Mongo serves an `$or` from indexes only when EVERY branch is served.
      const all = pr.initializer.elements.every((el) => ts.isObjectLiteralExpression(el) && served(p, coll, el, sf));
      if (all) return true;
    } else if (k === "$and" && ts.isPropertyAssignment(pr) && ts.isArrayLiteralExpression(pr.initializer)) {
      if (pr.initializer.elements.some((el) => ts.isObjectLiteralExpression(el) && served(p, coll, el, sf))) return true;
    } else top.push(k);
  }
  return top.some(hit);
}

/** D5: an index-defeating predicate anywhere in a filter literal. */
function defeats(obj: ts.ObjectLiteralExpression, sf: ts.SourceFile): boolean {
  let found = false;
  const fieldValues: ts.ObjectLiteralExpression[] = [];
  for (const pr of obj.properties) {
    if (!ts.isPropertyAssignment(pr)) continue;
    const v = strip(pr.initializer);
    if (ts.isObjectLiteralExpression(v)) fieldValues.push(v);
    if (ts.isArrayLiteralExpression(v)) {
      for (const el of v.elements) if (ts.isObjectLiteralExpression(el) && defeats(el, sf)) found = true;
    }
  }
  for (const v of fieldValues) {
    const regex = v.properties.find((pr) => pr.name?.getText(sf).replace(/['"]/g, "") === "$regex");
    if (regex && ts.isPropertyAssignment(regex)) {
      const r = strip(regex.initializer);
      const lit = ts.isStringLiteralLike(r) ? r.text : ts.isRegularExpressionLiteral(r) ? r.text.replace(/^\//, "") : null;
      const anchored = (lit ?? "").startsWith("^") || /^`\^/.test(r.getText(sf));
      const opts = v.properties.find((pr) => pr.name?.getText(sf).replace(/['"]/g, "") === "$options");
      const insensitive = !!opts && /i/.test(opts.getText(sf).split(":").slice(1).join(":"));
      if (!anchored || insensitive) found = true;
    }
  }
  const allFields = obj.properties.filter((pr) => !(pr.name?.getText(sf) ?? "").startsWith("$"));
  if (allFields.length > 0 && allFields.length === fieldValues.length) {
    const onlyDefeating = fieldValues.every((v) => {
      const ops = v.properties.map((pr) => pr.name?.getText(sf).replace(/['"]/g, "") ?? "");
      return ops.length > 0 && ops.every((o) => DEFEATING.has(o));
    });
    if (onlyDefeating) found = true;
  }
  return found;
}

/** Judge one filter argument against its collection: a rule, or null (served). */
function judgeFilter(p: Project, coll: string | null, arg: ts.Expression | undefined, sf: ts.SourceFile): Rule | null {
  if (!arg) return "D1";
  const q = strip(arg);
  if (ts.isConditionalExpression(q)) {
    const a = judgeFilter(p, coll, q.whenTrue, sf);
    const b = judgeFilter(p, coll, q.whenFalse, sf);
    for (const r of ["D1", "D2", "D5", "D3"] as const) if (a === r || b === r) return r;
    return null;
  }
  if (!ts.isObjectLiteralExpression(q)) return "D3";
  if (filterKeys(q, sf).length === 0) return "D1";
  if (!coll) return "D3";
  if (defeats(q, sf)) return "D5";
  return served(p, coll, q, sf) ? null : "D2";
}

/** Every hit in one file. */
/**
 * One module's hits — read as written, and again with its local aliases
 * written out (`const rows = this.rows` is no way past, W11); a hit both
 * readings find is the one as written.
 */
export function scanFile(p: Project, path: string, text: string): Hit[] {
  const asWritten = scanText(p, path, text);
  const canonical = canonicalText(path, text);
  if (canonical === text) return asWritten;
  const at = new Set(asWritten.map((h) => `${h.line} ${h.rule}`));
  return [...asWritten, ...scanText(p, path, canonical).filter((h) => !at.has(`${h.line} ${h.rule}`))];
}

function scanText(p: Project, path: string, text: string): Hit[] {
  const sf = ts.createSourceFile(path, text, ts.ScriptTarget.ES2022, true);
  const hits: Hit[] = [];
  const add = (node: ts.Node, rule: Rule, source: string, taken?: ts.Expression): void => {
    if (inDeclarationRebuild(node, sf)) return;
    if (taken && isDrain(node, taken, sf)) return;
    const own = ts.findAncestor(node, (q): q is ts.MethodDeclaration => ts.isMethodDeclaration(q));
    if (rule === "M2" && own && isAccessor(own, sf)) return;
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    hits.push({ rule, file: path, line: line + 1, enclosing: enclosingOf(node, sf), source });
  };
  const collectionArg = (n: ts.CallExpression): string | null => {
    const a0 = n.arguments[0]?.getText(sf) ?? "";
    const e = /^Collections\.(\w+)$/.exec(a0);
    if (e) return p.collections.get(e[1]!) ?? null;
    const c = /^(\w+)\.collectionName$/.exec(a0);
    if (!c) return null;
    if (c[1] === "this") {
      const k = classOf(n);
      return k?.name ? collectionOf(p, k.name.text) : null;
    }
    return collectionOf(p, c[1]!);
  };

  /** A whole collection taken in one word: a spread, `Array.from`, `new Set(…)`, `yield*`. */
  const copied = (n: ts.Node, taken: ts.Expression, how: string): void => {
    const e = strip(taken);
    const tail = (e.getText(sf).split(".").pop() ?? "").replace(/^#/, "");
    if (isKeptMap(p, e, sf, path)) add(n, "M2", `${how} ${tail}`, e);
    else if (/^this\.#?\w+$/.test(e.getText(sf))) {
      const c = classOf(n);
      if (c?.name && SINGLETON_CLASS.test(c.name.text) && p.classArrays.get(c.name.text)?.has(tail)) add(n, "M4", `${how} ${tail}`, e);
    }
  };

  const visit = (n: ts.Node): void => {
    if (ts.isSpreadElement(n)) copied(n, n.expression, "spread");
    if (ts.isYieldExpression(n) && n.asteriskToken && n.expression) copied(n, n.expression, "yield*");
    if (ts.isNewExpression(n) && n.arguments?.length === 1 && /^(Map|Set|Array)$/.test(n.expression.getText(sf))) {
      copied(n, n.arguments[0]!, "copy of");
    }
    if (ts.isCallExpression(n) && COPIES.has(n.expression.getText(sf)) && n.arguments[0]) copied(n, n.arguments[0], "copy of");
    if (ts.isElementAccessExpression(n) && n.argumentExpression.getText(sf) === "Symbol.iterator") copied(n, n.expression, "iterator of");
    // The whole of a tracker: its members, asked for with no key.
    if (ts.isCallExpression(n) && n.expression.getText(sf) === "TrackedApi.members") {
      const key = n.arguments[1] ? strip(n.arguments[1]) : null;
      if (!key || key.getText(sf) === "undefined" || (ts.isStringLiteralLike(key) && key.text === "")) {
        add(n, "M2", `TrackedApi.members(${n.arguments[0]?.getText(sf).split(".").pop() ?? "?"})`);
      }
    }
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression)) {
      const name = n.expression.name.getText(sf);
      const recvNode = n.expression.expression;
      const recv = recvNode.getText(sf);
      const recvTail = (recv.split(".").pop() ?? "").replace(/\(\)$/, "").replace(/^#/, "");

      // ── in memory ──
      if (WORLD_SWEEPS.has(name)) {
        if (innermostName(n, sf) !== name) add(n, "M1", name);
      } else if (name === "online" && /SocialApi/.test(recv)) {
        if (innermostName(n, sf) !== name) add(n, "M1", "SocialApi.online");
      } else if (PATH_INDEX.has(name)) {
        const a0 = n.arguments[0] ? strip(n.arguments[0]) : undefined;
        const literal = a0 && ts.isStringLiteralLike(a0) ? a0.text : null;
        if (literal === null || literal.includes("*")) add(n, "M1b", name);
      } else if (["values", "entries", "keys", "forEach"].includes(name) && n.arguments.length === (name === "forEach" ? 1 : 0)) {
        if (recv === "Object") {
          /* a plain object's own keys */
        } else if (madeHere(recvNode, sf)) {
          /* made by this function, for this function */
        } else if (SINGLETON_RECEIVER.test(recv) || isKeptMap(p, recvNode, sf, path)) {
          add(n, "M2", `${recvTail}.${name}()`, recvNode);
        } else if (CONNECTIONS.test(recvTail)) {
          add(n, "M2c", `${recvTail}.${name}()`);
        }
      } else if (/^(all|list)([A-Z]\w*)?$/.test(name) && (SINGLETON_RECEIVER.test(recv) || /Api$/.test(recv) || /^[A-Z]\w*$/.test(recv))) {
        if (recv === "DocumentApi" && DOCUMENT_TREE.has(name)) add(n, "D4", `DocumentApi.${name}`);
        else if (name === "all" && collectionOf(p, recv)) add(n, "D1", `${recv}.all`);
        else if (!/^(Promise|Array|Object)$/.test(recv)) add(n, "M3", `${recv.length > 40 ? recvTail : recv}.${name}()`);
      }
      // The same accessor asked by its own class, or by whoever holds the catalogue under another name.
      const own = recv === "this" && /^all[A-Z]\w*$/.test(name) && SINGLETON_CLASS.test(classOf(n)?.name?.text ?? "");
      const held = p.accessors.has(name) && !SINGLETON_RECEIVER.test(recv) && !/Api$/.test(recv) && !/^[A-Z]\w*$/.test(recv);
      if ((own || held) && innermostName(n, sf) !== name) {
        add(n, "M3", `${recv.length > 40 ? recvTail : recv}.${name}()`);
      }
      if (recv === "DocumentApi" && DOCUMENT_TREE.has(name) && !/^(all|list)/.test(name)) add(n, "D4", `DocumentApi.${name}`);

      // ── the database ──
      if (name === "find" && /(PersistApi|PersistenceManager\.get\(\)|PersistenceManager)$/.test(recv)) {
        const coll = collectionArg(n);
        const rule = judgeFilter(p, coll, n.arguments[1], sf);
        if (rule) add(n, rule, `PersistApi.find(${coll ?? "?"})`);
      } else if (name === "find" && (collectionOf(p, recv) || (recv === "this" && inStaticMethod(n) && classOf(n)?.name && collectionOf(p, classOf(n)!.name!.text)))) {
        const coll = recv === "this" ? collectionOf(p, classOf(n)!.name!.text) : collectionOf(p, recv);
        const rule = judgeFilter(p, coll, n.arguments[0], sf);
        if (rule) add(n, rule, `${recv}.find`);
      } else if (name === "distinct" && /Persist/.test(recv)) {
        add(n, "D1", "PersistApi.distinct");
      } else if (name === "findAll") {
        add(n, "D1", `${recv}.findAll`);
      } else if (name === "countDocuments" && n.arguments.length === 0) {
        add(n, "D1", "countDocuments");
      } else if (name === "aggregate") {
        const a0 = n.arguments[0]?.getText(sf) ?? "";
        if (!/^\[\s*\{\s*\$match/.test(a0)) add(n, "D1", "aggregate");
      } else if (name === "find" && /\.collection\(/.test(recv)) {
        add(n, "D3", "collection.find");
      }

      // ── M4: an array field of a singleton-shaped class ──
      if (ARRAY_WALKS.has(name) && !(name === "slice" && n.arguments.length > 0) && /^this\.#?\w+$/.test(recv)) {
        const c = classOf(n);
        const field = recv.replace(/^this\.#?/, "");
        if (c?.name && SINGLETON_CLASS.test(c.name.text) && p.classArrays.get(c.name.text)?.has(field)) {
          add(n, "M4", `${field}.${name}()`);
        }
      }
    }

    // `for (let i = 0; i < this.rows.length; i++)` walks it as surely as `of` does.
    if (ts.isForStatement(n) && n.condition) {
      const field = /\bthis\.#?(\w+)\.length\b/.exec(n.condition.getText(sf))?.[1];
      const c = classOf(n);
      if (field && c?.name && SINGLETON_CLASS.test(c.name.text) && p.classArrays.get(c.name.text)?.has(field)) {
        add(n, "M4", `for ${field}.length`);
      }
    }

    if (ts.isForOfStatement(n)) {
      const e = strip(n.expression);
      const t = e.getText(sf);
      if (ts.isPropertyAccessExpression(e) || ts.isIdentifier(e)) {
        const tail = (t.split(".").pop() ?? "").replace(/^#/, "");
        if (madeHere(e, sf)) {
          /* made by this function, for this function */
        } else if (isKeptMap(p, e, sf, path) || SINGLETON_RECEIVER.test(t)) add(n, "M2", `for-of ${tail}`, e);
        else if (CONNECTIONS.test(tail) && !/Of$|^args/.test(tail)) add(n, "M2c", `for-of ${tail}`);
        else if (/^this\.#?\w+$/.test(t)) {
          const c = classOf(n);
          if (c?.name && SINGLETON_CLASS.test(c.name.text) && p.classArrays.get(c.name.text)?.has(tail)) {
            add(n, "M4", `for-of ${tail}`);
          }
        }
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return hits;
}

/* ─────────────── D5: every writer of a declared field reports ─────────────── */

/**
 * ⭐ A `derived` tracker is kept by the members reporting their own changes:
 * the layer re-evaluates a member when it is TOLD that member changed. So
 * every method that writes a field a declaration `reads` must call
 * `TrackedApi.touch(this)` (sweep-2 D5) — a writer that does not is a tracker
 * that silently goes stale, the exact failure the layer exists to end.
 *
 * Read from the declarations themselves: an object literal carrying
 * `storage` and `feed` whose `feed` is `kind: 'derived'` names `reads` as
 * `'Class.field'` literals. For each, the class is found by name (a mixin's
 * class expression counts) and every method, accessor or arrow-property
 * that assigns, increments, deletes from or calls a mutator on `this.field`
 * must also call `TrackedApi.touch(this…)`. The constructor and field
 * initializers are exempt: the create funnel reports the newborn after
 * `onCreate`. No allowlist — a writer that skips the report fails.
 */
export interface TouchMiss {
  file: string;
  line: number;
  /** `Class.method` (or the declaration's name, for a `reads` that names nothing). */
  where: string;
  field: string;
  why: string;
}

const FIELD_MUTATORS = new Set([
  "set", "add", "delete", "clear", "push", "pop", "shift", "unshift", "splice", "sort", "reverse", "fill",
]);

interface DeclaredRead {
  decl: string;
  file: string;
  line: number;
  cls: string;
  field: string;
}

function propNamed(obj: ts.ObjectLiteralExpression, name: string, sf: ts.SourceFile): ts.Expression | null {
  for (const pr of obj.properties) {
    if (ts.isPropertyAssignment(pr) && pr.name.getText(sf).replace(/['"]/g, "") === name) return strip(pr.initializer);
  }
  return null;
}

/** Every `derived` declaration's `reads`, across the files. */
function declaredReads(files: ReadonlyArray<{ path: string; text: string }>): { reads: DeclaredRead[]; misses: TouchMiss[] } {
  const reads: DeclaredRead[] = [];
  const misses: TouchMiss[] = [];
  for (const { path, text } of files) {
    if (!text.includes("derived")) continue;
    const sf = ts.createSourceFile(path, text, ts.ScriptTarget.ES2022, true);
    const visit = (n: ts.Node): void => {
      if (ts.isObjectLiteralExpression(n) && propNamed(n, "storage", sf) && propNamed(n, "feed", sf)) {
        const feed = propNamed(n, "feed", sf);
        const kind = feed && ts.isObjectLiteralExpression(feed) ? propNamed(feed, "kind", sf) : null;
        if (feed && ts.isObjectLiteralExpression(feed) && kind && ts.isStringLiteralLike(kind) && kind.text === "derived") {
          const nameExpr = propNamed(n, "name", sf);
          const decl = nameExpr && ts.isStringLiteralLike(nameExpr) ? nameExpr.text : "<declaration>";
          const line = sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
          const r = propNamed(feed, "reads", sf);
          if (!r || !ts.isArrayLiteralExpression(r)) {
            misses.push({ file: path, line, where: decl, field: "?", why: "a derived declaration names its `reads` as a literal list" });
          } else {
            for (const el of r.elements) {
              const lit = strip(el);
              const m = ts.isStringLiteralLike(lit) ? /^(\w+)\.#?(\w+)$/.exec(lit.text) : null;
              if (!m) {
                misses.push({ file: path, line, where: decl, field: el.getText(sf), why: "each read is a `'Class.field'` literal" });
              } else reads.push({ decl, file: path, line, cls: m[1]!, field: m[2]! });
            }
          }
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  return { reads, misses };
}

/** Is `e` `this.<field>` (or `this.#<field>`, `this['<field>']`)? */
function isThisField(e: ts.Expression, field: string, sf: ts.SourceFile): boolean {
  const q = strip(e);
  if (ts.isPropertyAccessExpression(q)) {
    return q.expression.kind === ts.SyntaxKind.ThisKeyword && q.name.getText(sf).replace(/^#/, "") === field;
  }
  if (ts.isElementAccessExpression(q) && q.expression.kind === ts.SyntaxKind.ThisKeyword) {
    const a = q.argumentExpression;
    return ts.isStringLiteralLike(a) && a.text === field;
  }
  return false;
}

/** Where `body` writes `this.<field>`: assigned, incremented, deleted from, or a mutator called on it. */
function writesOf(body: ts.Node, field: string, sf: ts.SourceFile): ts.Node[] {
  const found: ts.Node[] = [];
  const under = (e: ts.Expression): boolean => {
    // `this.f`, or something reached through it: `this.f.x`, `this.f[k]`
    let q: ts.Expression = strip(e);
    for (;;) {
      if (isThisField(q, field, sf)) return true;
      if (ts.isPropertyAccessExpression(q) || ts.isElementAccessExpression(q)) q = strip(q.expression);
      else return false;
    }
  };
  const visit = (n: ts.Node): void => {
    if (ts.isBinaryExpression(n) && n.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && n.operatorToken.kind <= ts.SyntaxKind.LastAssignment) {
      if (under(n.left)) found.push(n);
    } else if ((ts.isPrefixUnaryExpression(n) || ts.isPostfixUnaryExpression(n)) &&
      (n.operator === ts.SyntaxKind.PlusPlusToken || n.operator === ts.SyntaxKind.MinusMinusToken)) {
      if (under(n.operand)) found.push(n);
    } else if (ts.isDeleteExpression(n)) {
      if (under(n.expression)) found.push(n);
    } else if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && FIELD_MUTATORS.has(n.expression.name.text)) {
      if (under(n.expression.expression)) found.push(n);
    }
    ts.forEachChild(n, visit);
  };
  visit(body);
  return found;
}

/** Where `body` reports the member — `TrackedApi.touch(this…)`. */
function touchesOf(body: ts.Node, sf: ts.SourceFile): ts.Node[] {
  const found: ts.Node[] = [];
  const visit = (n: ts.Node): void => {
    if (ts.isCallExpression(n) && n.expression.getText(sf) === "TrackedApi.touch") {
      const a0 = n.arguments[0] ? strip(n.arguments[0]) : null;
      if (a0 && a0.kind === ts.SyntaxKind.ThisKeyword) found.push(n);
    }
    ts.forEachChild(n, visit);
  };
  visit(body);
  return found;
}

/** The one test a report may stand behind: the layer's own word that nothing draws from this class. */
const LAYERS_OWN_QUIET = /^![^&|?]*\[TRACKED_MARK\]\?\.quietFor\([^&|?]*\)$/;

/** The arms `n` sits in: every branch, loop, catch, `&&` or inner function that may not run, as `[node, arm]`. */
export function armsOf(n: ts.Node, body: ts.Node): Array<[ts.Node, ts.Node]> {
  const out: Array<[ts.Node, ts.Node]> = [];
  for (let c = n, q = n.parent; q && c !== body; c = q, q = q.parent) {
    const may =
      ts.isIfStatement(q) || ts.isConditionalExpression(q)
        ? c !== (ts.isIfStatement(q) ? q.expression : q.condition) && !(ts.isIfStatement(q) && LAYERS_OWN_QUIET.test(q.expression.getText()))
        : ts.isBinaryExpression(q)
          ? c === q.right &&
            [ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(q.operatorToken.kind)
          : ts.isCaseOrDefaultClause(q) || ts.isCatchClause(q) || ts.isFunctionLike(q) || (ts.isIterationStatement(q, false) && c === q.statement);
    if (may) out.push([q, c]);
  }
  return out;
}

/**
 * Is `write` told by `touch`? It must come after it, wherever the write runs
 * the touch must run too (every arm the touch sits in is one the write sits
 * in), and nothing between them may leave the method.
 */
function tells(touch: ts.Node, write: ts.Node, body: ts.Node, sf: ts.SourceFile): boolean {
  if (touch.getStart(sf) < write.getEnd()) return false;
  const writeArms = armsOf(write, body);
  if (!armsOf(touch, body).every(([q, arm]) => writeArms.some(([w, a]) => w === q && a === arm))) return false;
  let left = false;
  const visit = (n: ts.Node): void => {
    if (left || (n !== body && ts.isFunctionLike(n))) return;
    if ((ts.isReturnStatement(n) || ts.isThrowStatement(n)) && n.getStart(sf) > write.getEnd() && n.getEnd() < touch.getStart(sf)) {
      // A way out in the other arm of the write's own branch is not on the write's road.
      const other = armsOf(n, body).some(([q, arm]) => writeArms.some(([w, a]) => w === q && a !== arm));
      if (!other) left = true;
    }
    ts.forEachChild(n, visit);
  };
  visit(body);
  return !left;
}

/** Each write of `field` in `body` that nothing tells the layer of. */
function untold(body: ts.Node, field: string, sf: ts.SourceFile): ts.Node[] {
  const touches = touchesOf(body, sf);
  return writesOf(body, field, sf).filter((w) => !touches.some((t) => tells(t, w, body, sf)));
}

/** The members of a class that hold code, by name. */
function bodiesOf(c: ts.ClassLikeDeclaration, sf: ts.SourceFile): Array<{ name: string; body: ts.Node }> {
  const out: Array<{ name: string; body: ts.Node }> = [];
  for (const m of c.members) {
    if ((ts.isMethodDeclaration(m) || ts.isSetAccessor(m) || ts.isGetAccessor(m)) && m.body) {
      out.push({ name: m.name.getText(sf), body: m.body });
    } else if (ts.isPropertyDeclaration(m) && m.initializer && (ts.isArrowFunction(m.initializer) || ts.isFunctionExpression(m.initializer))) {
      out.push({ name: m.name.getText(sf), body: m.initializer.body });
    }
  }
  return out;
}

const declaresField = (c: ts.ClassLikeDeclaration, field: string, sf: ts.SourceFile): boolean =>
  c.members.some((m) => (ts.isPropertyDeclaration(m) || ts.isGetAccessor(m)) && m.name.getText(sf).replace(/^#/, "") === field);

/** Every class of the tree, with the names its `extends` is built from (same-file `const` bases written out). */
function classesOf(files: ReadonlyArray<{ path: string; text: string }>): Map<string, Set<string>> {
  const bases = new Map<string, Set<string>>();
  for (const { text } of files) {
    const names = [...text.matchAll(/\bclass\s+(\w+)[^{]*\bextends\b/g)].map((m) => m[1]!);
    if (names.length === 0) continue;
    const ids = extendsExpressions(text).flatMap((e) => e.match(/[A-Za-z_$][\w$]*/g) ?? []);
    for (const n of names) {
      if (!bases.has(n)) bases.set(n, new Set());
      for (const id of ids) if (id !== n) bases.get(n)!.add(id);
    }
  }
  return bases;
}

/** Every writer of a declared field that does not report (D5). */
export function touchMisses(files: ReadonlyArray<{ path: string; text: string }>): TouchMiss[] {
  const { reads, misses } = declaredReads(files);
  if (reads.length === 0) return misses;
  const bases = classesOf(files);
  const reaches = (cls: string, to: string, seen = new Set<string>()): boolean => {
    if (seen.has(cls)) return false;
    seen.add(cls);
    const up = bases.get(cls);
    return up !== undefined && (up.has(to) || [...up].some((b) => bases.has(b) && reaches(b, to, seen)));
  };
  const parsed = new Map<string, ts.SourceFile>();
  /** A file as it reads with its local names written out: `const q = this.queue; q.push(…)` writes the queue. */
  const parse = (path: string, text: string): ts.SourceFile => {
    if (!parsed.has(path)) parsed.set(path, ts.createSourceFile(path, canonicalText(path, text), ts.ScriptTarget.ES2022, true));
    return parsed.get(path)!;
  };
  for (const r of reads) {
    let found = 0;
    for (const { path, text } of files) {
      if (!text.includes(r.field)) continue;
      const sf = parse(path, text);
      const visit = (n: ts.Node): void => {
        if ((ts.isClassDeclaration(n) || ts.isClassExpression(n)) && n.name) {
          const own = n.name.text === r.cls;
          if (own) {
            found += 1;
            if (!declaresField(n, r.field, sf)) {
              misses.push({ file: r.file, line: r.line, where: r.decl, field: `${r.cls}.${r.field}`, why: `${r.cls} declares no field '${r.field}'` });
            }
          }
          // The class itself, and whoever stands on it and writes the same field.
          if (own ? declaresField(n, r.field, sf) : !declaresField(n, r.field, sf) && reaches(n.name.text, r.cls)) {
            for (const { name, body } of bodiesOf(n, sf)) {
              const at = untold(body, r.field, sf)[0];
              if (!at) continue;
              const line = sf.getLineAndCharacterOfPosition(body.parent.getStart(sf)).line + 1;
              misses.push({
                file: path,
                line,
                where: `${n.name.text}.${name}`,
                field: r.field,
                why: `writes it at line ${sf.getLineAndCharacterOfPosition(at.getStart(sf)).line + 1} and no TrackedApi.touch(this) follows on every road from there — '${r.decl}' reads it`,
              });
            }
          }
        }
        ts.forEachChild(n, visit);
      };
      visit(sf);
    }
    if (found === 0) {
      misses.push({ file: r.file, line: r.line, where: r.decl, field: `${r.cls}.${r.field}`, why: `no class ${r.cls} declares it` });
    }
  }
  return misses;
}

/* ───────────────────────── the decision ───────────────────────── */

export const keyOf = (h: { rule: string; file: string; enclosing: string; source: string }): string =>
  [h.rule, h.file, h.enclosing, h.source].join(" | ");

export interface Classified {
  ok: Hit[];
  /** Hits with no line, or more hits of a key than it has lines. */
  unlisted: Hit[];
  /** Lines with no hit left: delete them. */
  stale: AllowEntry[];
  /** Lines whose verdict is outside the closed set, or have no reason. */
  bad: AllowEntry[];
  /** `sweep-2` lines once the sweep has closed (W11). */
  refused: AllowEntry[];
}

export function classify(hits: readonly Hit[], allow: readonly AllowEntry[], sweep2Refused = SWEEP_2_REFUSED): Classified {
  const out: Classified = { ok: [], unlisted: [], stale: [], bad: [], refused: [] };
  const lines = new Map<string, AllowEntry[]>();
  for (const a of allow) {
    if (!(VERDICTS as readonly string[]).includes(a.verdict) || !(RULES as readonly string[]).includes(a.rule) || a.reason.trim() === "") {
      out.bad.push(a);
    }
    if (sweep2Refused && a.verdict === "sweep-2") out.refused.push(a);
    const k = keyOf(a);
    if (!lines.has(k)) lines.set(k, []);
    lines.get(k)!.push(a);
  }
  const sorted = [...hits].sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
  for (const h of sorted) {
    const pool = lines.get(keyOf(h));
    if (pool && pool.length > 0) {
      pool.shift();
      out.ok.push(h);
    } else out.unlisted.push(h);
  }
  for (const pool of lines.values()) out.stale.push(...pool);
  return out;
}

/** `rule | file | enclosing | source | verdict | reason` per line; `#` comments. */
export function parseAllowlist(text: string): AllowEntry[] {
  const out: AllowEntry[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const [rule = "", file = "", enclosing = "", source = "", verdict = "", ...rest] = line.split(" | ").map((s) => s.trim());
    out.push({ rule, file, enclosing, source, verdict, reason: rest.join(" | ") });
  }
  return out;
}

/* ───────────────────────── the walk ───────────────────────── */

function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === "__tests__" || entry === "migrations") continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (entry.endsWith(".ts") && !entry.endsWith(".d.ts") && !entry.endsWith(".test.ts")) out.push(full);
  }
  return out;
}

/** Every production `.ts` of the server and of every pack's `source/`, repo-relative. */
export function sourceFiles(): Array<{ path: string; text: string }> {
  const roots = [join(SERVER_DIR, "src"), ...packSources().map((p) => p.srcDir).sort()];
  const out: Array<{ path: string; text: string }> = [];
  for (const root of roots) {
    for (const full of walk(root)) {
      out.push({ path: relative(REPO_ROOT, full).split("\\").join("/"), text: readFileSync(full, "utf8") });
    }
  }
  return out;
}

export function scanAll(): Hit[] {
  const files = sourceFiles();
  const project = buildProject(files, readIndexes(), readCollectionsEnum());
  return files.flatMap((f) => scanFile(project, f.path, f.text));
}

function main(): void {
  const report = process.argv.includes("--report");
  const hits = scanAll();
  const misses = touchMisses(sourceFiles());
  const allow = existsSync(ALLOWLIST_FILE) ? parseAllowlist(readFileSync(ALLOWLIST_FILE, "utf8")) : [];
  const r = classify(hits, allow);
  const byRule = new Map<string, number>();
  const byVerdict = new Map<string, number>();
  for (const a of allow) {
    byVerdict.set(a.verdict, (byVerdict.get(a.verdict) ?? 0) + 1);
    if (a.verdict !== "FP") byRule.set(a.rule, (byRule.get(a.rule) ?? 0) + 1);
  }
  console.log(
    `check-set-scans: ${hits.length} whole-set read(s), ${r.ok.length} listed. ` +
      `Not FP, by rule: ${RULES.map((x) => `${x} ${byRule.get(x) ?? 0}`).join(" · ")}. ` +
      `By verdict: ${VERDICTS.map((v) => `${v} ${byVerdict.get(v) ?? 0}`).join(" · ")}.`,
  );
  if (report) for (const h of hits) console.log(`  ${h.rule}\t${h.file}:${h.line}\t${h.enclosing}\t${h.source}`);
  let failed = false;
  if (r.unlisted.length > 0) {
    failed = true;
    console.error(
      `\ncheck-set-scans: ${r.unlisted.length} NEW whole-set read(s). The owner of a read is the object whose ` +
        `state changes when the answer changes: keep the answer there (a tracker on TrackedApi, fed by the event ` +
        `that changes it — a create, a destroy, a move, the act that writes the relation), or query by a ` +
        `declared index (src/schema/<collection>.yaml). Name the event that keeps the read current. A new ` +
        `name, wrapper or boolean over the same walk is the same scan. A broadcast or a boot warm whose ` +
        `answer IS the whole set gets an allowlist line with a reason, in review:`,
    );
    for (const h of r.unlisted) console.error(`  ✗ ${h.file}:${h.line}  ${keyOf(h)}`);
  }
  if (r.stale.length > 0) {
    failed = true;
    console.error(`\ncheck-set-scans: ${r.stale.length} allowlist line(s) match no read any more — delete them (the list only shrinks):`);
    for (const a of r.stale) console.error(`  − ${keyOf(a)}`);
  }
  if (r.bad.length > 0) {
    failed = true;
    console.error(`\ncheck-set-scans: lines need a rule (${RULES.join(" ")}), a verdict (${VERDICTS.join(" · ")}) and a reason:`);
    for (const a of r.bad) console.error(`  ✗ ${keyOf(a)} | ${a.verdict}`);
  }
  if (misses.length > 0) {
    failed = true;
    console.error(
      `\ncheck-set-scans: ${misses.length} writer(s) of a field a derived tracker reads never report it (D5). ` +
        `The layer re-evaluates a member only when the member says it changed — a writer that does not ` +
        `call TrackedApi.touch(this) leaves every such tracker stale, silently:`,
    );
    for (const m of misses) console.error(`  ✗ ${m.file}:${m.line}  ${m.where} — ${m.field}: ${m.why}`);
  }
  if (r.refused.length > 0) {
    failed = true;
    console.error(`\ncheck-set-scans: sweep-2 has closed; these reads were its to remove:`);
    for (const a of r.refused) console.error(`  ✗ ${keyOf(a)}`);
  }
  process.exit(failed ? 1 : 0);
}

if (process.argv[1]?.includes("check-set-scans")) main();
