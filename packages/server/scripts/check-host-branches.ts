/**
 * ⭐ `lint:host-branches` (G4, sweep-2 W4) — **a general mixin does not ask
 * what its host is.**
 *
 * ## The defect
 *
 * A mixin is composed onto many hosts, and its header sentence says what
 * every one of them is. A branch inside it on what THIS host is —
 * `if (MixinApi.isMould(this))`, `this.fuelSource().kind === 'worked'`,
 * `this instanceof Ship` — is the mixin answering for one host kind with
 * code the others carry and never run. The host decides: an override on
 * the host (or a hook the host's own mixin answers), never a rolodex of
 * host kinds inside the general one (the header-test audit, 2026-12-24,
 * `docs/audits/2026-12-24-header-test.md` § host-kind branches).
 *
 * A `lib/` class that tests `instanceof` a class imported from `platform/`
 * is the same sin one level up (#384): `lib/` is substrate, and substrate
 * naming one of its concrete instanceable classes has learned who uses it.
 *
 * ## What it counts (the TypeScript AST, syntax only)
 *
 * Over the kernel's `src/mud/lib/**` and every capability pack's
 * `src/lib/**`, tests excluded:
 *
 *   1. inside a class returned by a mixin factory (an exported function
 *      named `…Mixin`): a `MixinApi.is…` / `MixinApi.has…` call whose
 *      first argument is `this`, its constructor, or an alias of either
 *      (`const self = this`, `this as unknown as X`), called by name or
 *      destructured — ⭐ **unless every class the mixin is composed onto
 *      carries the capability asked about** (W11, below);
 *   2. inside the same: `<this or alias> instanceof X`;
 *   3. inside the same: a `===` / `!==`, or a `switch` over string cases,
 *      on a `.kind` / `getKind()` / `constructor.name` read whose chain
 *      starts at `this` or an alias — a discriminant on the host's own kind;
 *   4. anywhere: `x instanceof X` where `X` is imported from a module under
 *      `platform/`;
 *   5. inside a mixin: a BRANCH method asked of `this` or an alias
 *      (`self.isAgent()`, `isThing` · `isIdea` · `isPlace` · `isExit`), or
 *      `PlayerApi.isAvatarStuff(self)` — the same question of the host by
 *      another name (sweep-2 review);
 *   6. inside a mixin: `helper(this)`, where `helper` is a function of the
 *      same file that asks 1, 2, 3 or 5 of that parameter — the branch moved
 *      out of the class and asked for (sweep-2 review). Counted where it is
 *      CALLED, once a call, and a narrowing when all it asks is one.
 *
 * ## ⭐ The line between a branch and a narrowing (sweep-2 W11)
 *
 * W4's census counted 882 sites, and most were not the sin. `Behaved` asks
 * `MixinApi.isVitals(this)` because TypeScript does not know that every
 * mind that acts has a body; no host answers no, so nothing branches.
 * The line is drawn by the COMPOSITIONS, which the script reads: when every
 * class carrying mixin M also carries mixin X, `MixinApi.isX(this)` inside
 * M has one answer and cannot be a question about the host's kind. When
 * some hosts of M carry X and some do not, it separates them, and that is
 * the sin's shape. The day a host composes M without X, the site counts
 * again by itself.
 *
 * What stays counted that a reader may forgive: an OPTIONAL capability
 * (`isContainable(this) ? this.getContainer() : null` on a mixin rooms carry
 * too). It does separate hosts, and a hook with a default would answer it;
 * whether it is worth one is a reader's judgment, so the baseline holds it.
 * A predicate the script cannot resolve, or a mixin with no composition it
 * can find, is counted (closed, never open).
 *
 * ⚠ A branch on ANOTHER object (`MixinApi.isMould(target)`) is not this
 * rule's: that is P11 (the destination decides inside the primitive), and
 * no gate reads it yet.
 *
 * ⚠ What 6 does not follow: a helper that hands the host to another helper,
 * and a helper another file declares.
 *
 * ⭐ Census, then ratchet (docs/lint-family.md): per FILE, in
 * `host-branches-baseline.txt`. A line may fall, never rise; a rise is its
 * own commit quoting the owner (G10).
 *
 * Usage:
 *   tsx scripts/check-host-branches.ts            # the gate
 *   tsx scripts/check-host-branches.ts --report   # every site
 *   tsx scripts/check-host-branches.ts --narrowings  # the sites that separate no two hosts
 *   tsx scripts/check-host-branches.ts --census   # `file count` lines
 */

import { existsSync, readFileSync } from "fs";
import { dirname, join, relative } from "path";
import { fileURLToPath } from "url";
import ts from "typescript";
import { MUD, mudSourceFiles, packSources, packSrcFiles } from "./pack-roots";
import { baseChain, scan, type Corpus } from "./check-mixin-order";
import { judge, parseBaseline } from "./check-logic-state";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..", "..");
export const BASELINE_FILE = join(HERE, "host-branches-baseline.txt");

/** One branch the gate found. */
export interface BranchSite {
  file: string;
  line: number;
  what: string;
  /** For a site that asks `MixinApi.is…` of the host: the factory it stands in and every predicate it asks. */
  asks?: { factory: string; predicates: readonly string[] };
}

/**
 * ⭐ Which capabilities every host of a mixin carries — the test that tells
 * a narrowing from a branch (header). Read from the compositions.
 */
export class HostGraph {
  /** Mixin factory → the classes that carry it, anywhere in their chain. */
  private readonly hosts = new Map<string, Set<string>>();

  constructor(
    corpus: Corpus,
    /** `isThermal` → `ThermalMixin`. */
    private readonly predicates: ReadonlyMap<string, string>,
  ) {
    for (const key of corpus.bases.keys()) {
      const name = key.slice(key.lastIndexOf("#") + 1);
      // The class a factory builds is a layer, not a host; `default` is the class again.
      if (corpus.factories.has(name) || name === "default") continue;
      const file = key.slice(0, key.lastIndexOf("#"));
      for (const layer of baseChain({ file, name }, corpus)) {
        const set = this.hosts.get(layer) ?? new Set<string>();
        set.add(key);
        this.hosts.set(layer, set);
      }
    }
  }

  /** Does every class carrying `factory` answer yes to `predicate`? Unknown is no. */
  impliedOnEveryHost(factory: string, predicate: string): boolean {
    const asked = this.predicates.get(predicate);
    if (!asked) return false;
    if (asked === factory) return true;
    const carrying = this.hosts.get(factory);
    const answering = this.hosts.get(asked);
    if (!carrying || carrying.size === 0 || !answering) return false;
    for (const host of carrying) if (!answering.has(host)) return false;
    return true;
  }

  /** `MixinApi`'s predicates, each with the one mixin it asks about (a predicate with a second condition is not one). */
  static predicatesIn(mixinApi: string, registry: string): Map<string, string> {
    const names = new Map<string, string>();
    for (const m of registry.matchAll(/^\s*(\w+):\s*['"](\w+Mixin)['"]/gm)) names.set(m[1]!, m[2]!);
    const out = new Map<string, string>();
    for (const m of mixinApi.matchAll(
      /static (is\w+)\(\s*\w+: [^)]*\)[^{]*\{\s*return this\.hasMixin\(\w+, Mixins\.(\w+)\);?\s*\}/g,
    )) {
      const mixin = names.get(m[2]!);
      if (mixin) out.set(m[1]!, mixin);
    }
    return out;
  }

  /** The graph of the tree as it stands. */
  static live(): HostGraph {
    const files = mudSourceFiles().map(({ file, owner }) => ({ file, owner, text: readFileSync(file, "utf8") }));
    return new HostGraph(
      scan(files, MUD, { everyClass: true }),
      HostGraph.predicatesIn(
        readFileSync(join(MUD, "api", "mixin.ts"), "utf8"),
        readFileSync(join(MUD, "lib", "mixin.ts"), "utf8"),
      ),
    );
  }
}

function strip(e: ts.Expression): ts.Expression {
  let q = e;
  while (
    ts.isParenthesizedExpression(q) ||
    ts.isNonNullExpression(q) ||
    ts.isAsExpression(q) ||
    ts.isTypeAssertionExpression(q) ||
    ts.isSatisfiesExpression(q)
  ) {
    q = q.expression;
  }
  return q;
}

/** The root of a property/call chain: `this.a().b.kind` → `this`. */
function chainRoot(e: ts.Expression): ts.Expression {
  let q = strip(e);
  for (;;) {
    if (ts.isPropertyAccessExpression(q) || ts.isElementAccessExpression(q)) q = strip(q.expression);
    else if (ts.isCallExpression(q)) q = strip(q.expression);
    else return q;
  }
}

/** Is a mixin factory: an exported function named `…Mixin`. */
function isMixinFactory(n: ts.Node): n is ts.FunctionDeclaration {
  return (
    ts.isFunctionDeclaration(n) &&
    !!n.name &&
    /Mixin$/.test(n.name.text) &&
    (ts.getModifiers(n) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
  );
}

/** Is this a `.kind` / `getKind()` / `constructor.name` read? */
function isKindRead(e: ts.Expression): boolean {
  const q = strip(e);
  if (ts.isPropertyAccessExpression(q)) {
    if (q.name.text === "kind") return true;
    const on = strip(q.expression);
    return q.name.text === "name" && ts.isPropertyAccessExpression(on) && on.name.text === "constructor";
  }
  if (ts.isCallExpression(q) && ts.isPropertyAccessExpression(q.expression)) return q.expression.name.text === "getKind";
  return false;
}

function isStringLit(e: ts.Expression): boolean {
  const q = strip(e);
  return ts.isStringLiteral(q) || ts.isNoSubstitutionTemplateLiteral(q);
}

/** The methods every Stuff answers its branch by. */
const BRANCH_METHOD = /^is(Agent|Thing|Idea|Place|Exit)$/;

/** What a helper asks of one of its parameters: `MixinApi` predicates, and whether it asks anything else. */
interface HelperAsks {
  predicates: Set<string>;
  other: boolean;
}

/** Every site in one file's source. */
export function scanFile(file: string, text: string): BranchSite[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true);
  const out: BranchSite[] = [];
  const add = (node: ts.Node, what: string): void => {
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    out.push({ file, line: line + 1, what });
  };

  // Names imported from a `platform/` module.
  const platformNames = new Set<string>();
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier)) continue;
    if (!/(^|\/)platform\//.test(st.moduleSpecifier.text)) continue;
    const clause = st.importClause;
    if (!clause || clause.isTypeOnly) continue;
    if (clause.name) platformNames.add(clause.name.text);
    const nb = clause.namedBindings;
    if (nb && ts.isNamedImports(nb)) for (const el of nb.elements) if (!el.isTypeOnly) platformNames.add(el.name.text);
  }

  // `const { isMould } = MixinApi`, `const isMould = MixinApi.isMould`: the predicate under a local name.
  const localPredicates = new Map<string, string>();
  const collect = (n: ts.Node): void => {
    if (ts.isVariableDeclaration(n) && n.initializer) {
      const init = strip(n.initializer);
      if (ts.isObjectBindingPattern(n.name) && init.getText(sf) === "MixinApi") {
        for (const el of n.name.elements) {
          if (ts.isIdentifier(el.name)) localPredicates.set(el.name.text, (el.propertyName ?? el.name).getText(sf));
        }
      }
      if (ts.isIdentifier(n.name) && ts.isPropertyAccessExpression(init) && init.expression.getText(sf) === "MixinApi") {
        localPredicates.set(n.name.text, init.name.text);
      }
    }
    ts.forEachChild(n, collect);
  };
  if (text.includes("MixinApi")) collect(sf);

  /** The `MixinApi` predicate a call asks, whatever it is called here. */
  const predicateOf = (callee: ts.Expression): string | null => {
    const q = strip(callee);
    if (ts.isIdentifier(q)) return localPredicates.get(q.text) ?? null;
    if (ts.isPropertyAccessExpression(q) && q.expression.getText(sf) === "MixinApi") return q.name.text;
    return null;
  };

  /** Inside a mixin class body: `this` (or its constructor), or an alias of it. */
  const isSelf = (e: ts.Expression, aliases: ReadonlySet<string>): boolean => {
    let q = strip(e);
    if (ts.isPropertyAccessExpression(q) && q.name.text === "constructor") q = strip(q.expression);
    return q.kind === ts.SyntaxKind.ThisKeyword || (ts.isIdentifier(q) && aliases.has(q.text));
  };

  /** Is the local declared here written again in its function? */
  const reassigned = (decl: ts.VariableDeclaration, name: string): boolean => {
    if (decl.parent.flags & ts.NodeFlags.Const) return false;
    let fn: ts.Node = decl;
    while (fn.parent && !ts.isFunctionLike(fn)) fn = fn.parent;
    let hit = false;
    const look = (n: ts.Node): void => {
      if (
        ts.isBinaryExpression(n) &&
        n.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
        ts.isIdentifier(n.left) &&
        n.left.text === name
      ) {
        hit = true;
      }
      if (!hit) ts.forEachChild(n, look);
    };
    look(fn);
    return hit;
  };

  /** `x.isAgent()` or `PlayerApi.isAvatarStuff(x)` where `x` is the host: the question's name, else null. */
  const branchAsked = (n: ts.CallExpression, isHost: (e: ts.Expression) => boolean): string | null => {
    const callee = strip(n.expression);
    if (!ts.isPropertyAccessExpression(callee)) return null;
    if (BRANCH_METHOD.test(callee.name.text) && isHost(callee.expression)) return callee.name.text;
    const avatar = callee.name.text === "isAvatarStuff" && n.arguments[0] !== undefined && isHost(n.arguments[0]);
    return avatar ? "isAvatarStuff" : null;
  };

  /** This file's own functions, by name: which of their parameters they ask what it is. */
  const helpers = new Map<string, Map<number, HelperAsks>>();
  const learnHelper = (name: string, fn: ts.FunctionLikeDeclaration): void => {
    fn.parameters.forEach((param, i) => {
      if (!ts.isIdentifier(param.name) || !fn.body) return;
      const names = new Set([param.name.text]);
      const asks: HelperAsks = { predicates: new Set(), other: false };
      const isHost = (e: ts.Expression): boolean => {
        const q = strip(e);
        return ts.isIdentifier(q) && names.has(q.text);
      };
      const look = (n: ts.Node): void => {
        if (ts.isVariableDeclaration(n) && n.initializer && ts.isIdentifier(n.name) && isHost(n.initializer) && !reassigned(n, n.name.text)) {
          names.add(n.name.text);
        }
        if (ts.isCallExpression(n)) {
          const predicate = predicateOf(n.expression);
          if (predicate && /^(is|has)[A-Z]/.test(predicate) && n.arguments[0] && isHost(n.arguments[0])) asks.predicates.add(predicate);
          if (branchAsked(n, isHost) !== null) asks.other = true;
        }
        if (ts.isBinaryExpression(n)) {
          const op = n.operatorToken.kind;
          if (op === ts.SyntaxKind.InstanceOfKeyword && isHost(n.left)) asks.other = true;
          if (op === ts.SyntaxKind.EqualsEqualsEqualsToken || op === ts.SyntaxKind.ExclamationEqualsEqualsToken) {
            const kinds = (read: ts.Expression, lit: ts.Expression): boolean => isStringLit(lit) && isKindRead(read) && isHost(chainRoot(read));
            if (kinds(n.left, n.right) || kinds(n.right, n.left)) asks.other = true;
          }
        }
        ts.forEachChild(n, look);
      };
      look(fn.body);
      if (asks.other || asks.predicates.size > 0) {
        const known = helpers.get(name) ?? new Map<number, HelperAsks>();
        helpers.set(name, known.set(i, asks));
      }
    });
  };
  for (const st of sf.statements) {
    if (ts.isFunctionDeclaration(st) && st.name && !isMixinFactory(st)) learnHelper(st.name.text, st);
    if (!ts.isVariableStatement(st)) continue;
    for (const d of st.declarationList.declarations) {
      const fn = d.initializer ? strip(d.initializer) : null;
      if (ts.isIdentifier(d.name) && fn && (ts.isArrowFunction(fn) || ts.isFunctionExpression(fn))) learnHelper(d.name.text, fn);
    }
  }

  const visit = (n: ts.Node, inMixin: string | null, aliases: Set<string>): void => {
    let mixin = inMixin;
    let al = aliases;
    if (isMixinFactory(n)) {
      mixin = n.name!.text;
      al = new Set<string>();
    } else if (mixin && ts.isFunctionLike(n)) {
      al = new Set(aliases); // an alias is its own function's; `cursor` in the next method is somebody else
    }
    if (mixin && ts.isVariableDeclaration(n) && n.initializer && ts.isIdentifier(n.name)) {
      // A cursor that starts at `this` and walks outward (`let c = this; … c = c.getContainer()`) is not `this`.
      if (isSelf(n.initializer, al) && !reassigned(n, n.name.text)) al.add(n.name.text);
    }
    if (mixin && ts.isCallExpression(n)) {
      const predicate = predicateOf(n.expression);
      if (predicate && /^(is|has)[A-Z]/.test(predicate) && n.arguments.length > 0 && isSelf(n.arguments[0]!, al)) {
        add(n, `MixinApi.${predicate}(this) — a mixin asking what its host is`);
        out[out.length - 1]!.asks = { factory: mixin, predicates: [predicate] };
      }
      const branch = branchAsked(n, (e) => isSelf(e, al));
      if (branch !== null) add(n, `${branch}(this) — a mixin asking its host's branch`);
      const helper = ts.isIdentifier(n.expression) ? helpers.get(n.expression.text) : undefined;
      n.arguments.forEach((arg, i) => {
        const asked = helper?.get(i);
        if (asked === undefined || !isSelf(arg, al)) return;
        add(n, `${n.expression.getText(sf)}(this) — a mixin asking what its host is, by a helper beside it`);
        if (!asked.other) out[out.length - 1]!.asks = { factory: mixin!, predicates: [...asked.predicates] };
      });
    }
    if (mixin && ts.isSwitchStatement(n) && isKindRead(n.expression) && isSelf(chainRoot(n.expression), al)) {
      const cases = n.caseBlock.clauses.filter((c) => ts.isCaseClause(c) && isStringLit(c.expression));
      if (cases.length > 0) add(n, `switch (${strip(n.expression).getText(sf)}) — a mixin branching on its host's kind`);
    }
    if (ts.isBinaryExpression(n)) {
      const op = n.operatorToken.kind;
      if (op === ts.SyntaxKind.InstanceOfKeyword) {
        const cls = strip(n.right);
        const clsName = ts.isIdentifier(cls) ? cls.text : cls.getText(sf);
        if (mixin && isSelf(n.left, al)) add(n, `this instanceof ${clsName} — a mixin asking what its host is`);
        else if (ts.isIdentifier(cls) && platformNames.has(cls.text)) {
          add(n, `instanceof ${clsName} — lib/ naming a platform/ class (#384)`);
        }
      }
      if (
        mixin &&
        (op === ts.SyntaxKind.EqualsEqualsEqualsToken || op === ts.SyntaxKind.ExclamationEqualsEqualsToken)
      ) {
        const pair: Array<[ts.Expression, ts.Expression]> = [
          [n.left, n.right],
          [n.right, n.left],
        ];
        for (const [read, lit] of pair) {
          if (isStringLit(lit) && isKindRead(read) && isSelf(chainRoot(read), al)) {
            add(n, `${strip(read).getText(sf)} ${n.operatorToken.getText(sf)} ${strip(lit).getText(sf)} — a mixin branching on its host's kind`);
            break;
          }
        }
      }
    }
    ts.forEachChild(n, (c) => visit(c, mixin, al));
  };
  visit(sf, null, new Set());
  return out;
}

/** Every `lib/` source file: the kernel's and each capability pack's. */
export function libFiles(): string[] {
  const out = [...packSrcFiles(join(MUD, "lib"))].filter((f) => !f.endsWith(".test.ts"));
  for (const pack of packSources()) {
    const lib = join(pack.srcDir, "lib");
    if (existsSync(lib)) out.push(...packSrcFiles(lib).filter((f) => !f.endsWith(".test.ts")));
  }
  return out;
}

/** A question every host of the mixin answers yes to separates nobody: a narrowing, not a branch. */
export function isNarrowing(site: BranchSite, graph: HostGraph): boolean {
  const asks = site.asks;
  return asks !== undefined && asks.predicates.every((p) => graph.impliedOnEveryHost(asks.factory, p));
}

/** Every branch, files repo-relative; narrowings go to `narrowings` when it is given. */
export function scanAll(narrowings: BranchSite[] = []): BranchSite[] {
  const graph = HostGraph.live();
  const all = scanSites();
  narrowings.push(...all.filter((s) => isNarrowing(s, graph)));
  return all.filter((s) => !isNarrowing(s, graph));
}

function scanSites(): BranchSite[] {
  const out: BranchSite[] = [];
  for (const full of libFiles()) {
    out.push(...scanFile(relative(REPO, full).split("\\").join("/"), readFileSync(full, "utf8")));
  }
  return out;
}

function main(): void {
  const narrowings: BranchSite[] = [];
  const sites = scanAll(narrowings);
  if (process.argv.includes("--narrowings")) for (const s of narrowings) console.log(`  ${s.file}:${s.line}\t${s.what}`);
  if (process.argv.includes("--report")) for (const s of sites) console.log(`  ${s.file}:${s.line}\t${s.what}`);
  if (process.argv.includes("--census")) {
    const counts = new Map<string, number>();
    for (const s of sites) counts.set(s.file, (counts.get(s.file) ?? 0) + 1);
    for (const [f, n] of [...counts].sort()) console.log(`${f} ${n}`);
    return;
  }
  const baseline = existsSync(BASELINE_FILE) ? parseBaseline(readFileSync(BASELINE_FILE, "utf8")) : new Map();
  const { over, fallen } = judge(sites, baseline);
  console.log(`check-host-branches: ${sites.length} host-kind branch(es) on ${new Set(sites.map((s) => s.file)).size} lib file(s); ${narrowings.length} narrowing(s) every host answers yes to.`);
  let failed = false;
  if (over.length > 0) {
    failed = true;
    console.error(
      `\ncheck-host-branches: a host-kind branch grew. A mixin is composed onto many hosts; the host decides — ` +
        `an override on the host, or a hook the host's own mixin answers — never a branch inside the general ` +
        `one on what THIS host is. lib/ never names a platform/ class:`,
    );
    for (const o of over) {
      console.error(`  ✗ ${o.file}: ${o.count} (allowed ${o.allowed})`);
      for (const s of sites.filter((x) => x.file === o.file)) console.error(`      :${s.line} ${s.what}`);
    }
  }
  if (fallen.length > 0) {
    failed = true;
    console.error(`\ncheck-host-branches: branches fell — lower these lines in host-branches-baseline.txt (the baseline only falls):`);
    for (const f of fallen) console.error(`  − ${f.file} ${f.allowed} → ${f.count}`);
  }
  process.exit(failed ? 1 : 0);
}

if (process.argv[1]?.includes("check-host-branches")) main();
