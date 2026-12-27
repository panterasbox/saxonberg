/**
 * ⭐⭐ `lint:mixin-order` — **one canonical order for composing mixins
 * (cms D18, D19).**
 *
 * The compose order IS the prototype-chain order, and it matters only where
 * two mixins touch the same thing: both define one member (an override
 * chained through `super`, a framework-walked static), or one is the generic
 * bound of the other. Everywhere else two mixins commute, so a stable
 * tiebreak gives every set ONE order with no numbers to maintain.
 *
 * ## The order (D18) — derived, never ranked
 *
 *   1. **Constraints**, *A outside B*, from two sources read from source:
 *      (a) a generic bound naming another mixin's interface
 *      (`MobileMixin<TBase extends MixinConstructor<Stuff & Containable>>`
 *      puts Mobile outside Containable); (b) a **semantic pair** — two
 *      factories that define the same member — whose direction and reason
 *      are stated on the outer factory:
 *      `// mixin-order: outside <BMixin> -- <reason>`.
 *   2. **Order**: a topological order under those constraints, ties broken
 *      inner-to-outer by layer (kernel mixins beneath a pack's) then by name.
 *   3. A computed semantic pair with **no marker** is an error naming both
 *      files and the shared member; a cycle among constraints is an error.
 *   4. A stack that departs is a finding (the census this gate ratchets);
 *      `// mixin-order: diverges -- <reason>` beside the stack removes it
 *      from the count and lists it.
 *   5. Semantic pairs are checked across the **resolved class chain** (a
 *      mixin a base class brings counts); the tiebreak only within one stack
 *      expression — a subclass cannot reorder its base.
 *
 * ## The proof of a reorder (D19) — the resolution diff
 *
 *   `--record <file>` writes, for every stack, *member → the layer whose
 *   implementation wins* and, per static, *the ordered layers that define
 *   it* (what the framework's own-property walks visit). `--diff <file>`
 *   compares the tree against it: a reorder is correct when nothing changes
 *   except members of declared pairs. Anything else is a seventh pair —
 *   declare it, or mark the stack diverging.
 *
 *   ⚠ What it cannot see (cms plan, Risk 3): a constructor or field
 *   initializer that reads another mixin's field at build time. `tsc` and the
 *   composers' suites are the guard there.
 *
 * ## Usage
 *
 *   pnpm -C packages/server lint:mixin-order              the gate
 *   … lint:mixin-order --list                             every departing stack
 *   … lint:mixin-order --record <file> | --diff <file>    the resolution diff
 *   … lint:mixin-order --fix [<path-prefix>]              rewrite departing stacks
 */

import { existsSync, readFileSync, writeFileSync } from "fs";
import { dirname, join, relative, resolve } from "path";
import { pathToFileURL } from "url";
import ts from "typescript";
import { CONTENT, MUD, mudSourceFiles, parseTs, ratchet } from "./pack-roots";

/**
 * ⭐ The census, ratcheted (lint-family § census then ratchet): stacks that
 * depart from the canonical order with no divergence marker.
 */
export const MIXIN_ORDER_CEILING = 0; // cms W8e: zero — every stack composes in the canonical order or carries a reasoned `mixin-order: diverges` marker beside it.

/**
 * Statics every mixin declares for itself and the framework MERGES (never a
 * chain where order picks a winner): the name, the refusal, the field
 * vocabularies. Two mixins both declaring them is not a pair.
 */
const DECLARATIVE_STATICS = new Set([
  "_mixinName",
  "_mixinRefusal",
  "_mixinKind",
  "_augmentGated",
  "persistentFields",
  "instructionFields",
  "fieldMeta",
  "seedFields",
  // Unioned by an own-property walk (`MixinApi` / `CommandLogic` / `ShellLogic`):
  // every layer's entries are kept, so which layer is outer picks nothing.
  "subscribableFields",
  "commandContributions",
  "settings",
  "defaultAliases",
  "syntheticVars",
]);

/**
 * ⚠ A static the framework folds in layer order but that names no pair:
 * `markupAugmenters` (each layer's augmenters run inner to outer over a
 * description). Its order IS perceptible — the order of a look's lines — but
 * the tree has no one order for it (the directions it would imply form a
 * cycle across 24 mixins), so it decides no canonical order. The resolution
 * diff still records its walk, so a reorder that would change a description's
 * line order is refused and the stack keeps its order with a marker.
 */
const RECORDED_ONLY = new Set(["static:markupAugmenters"]);

/** The members two factories both define that make them a semantic pair. */
export function pairMembers(a: Factory, b: Factory): string[] {
  return [...a.members].filter((m) => b.members.has(m) && !RECORDED_ONLY.has(m));
}

const MARKER = /mixin-order:\s*(outside|diverges)\b\s*((?:\w+Mixin\s*,?\s*)*)\s*(?:—|--)?\s*([^\n]*)/g;

/**
 * A marker's reason may run on over the `//` lines beneath it, up to a blank
 * comment line, another marker, or the end of the comment block.
 */
function continuation(text: string, m: RegExpMatchArray): string {
  let out = "";
  const rest = text.slice((m.index ?? 0) + m[0].length).split("\n").slice(1);
  for (const line of rest) {
    const c = /^\s*\/\/\s?(.*)$/.exec(line);
    if (!c || !c[1]!.trim() || c[1]!.includes("mixin-order:")) break;
    out += " " + c[1]!.trim();
  }
  return out;
}

/** One mixin factory: `export function FooMixin(Base) { return class … }`. */
export interface Factory {
  name: string;
  file: string;
  owner: string;
  line: number;
  /** Own members: instance names, `static:<name>` for statics. */
  members: Set<string>;
  /** Mixins its generic bound names (they sit inside it). */
  bounds: string[];
  /** The names a bound may use for it: its own (`Container`) and every interface its class implements. */
  provides: Set<string>;
  /** Factories its own class composes, outer → inner. */
  nested: string[];
  /** `outside <B> -- <reason>` declarations on it. */
  outside: Array<{ mixin: string; reason: string }>;
}

/** One composition expression of mixins. */
export interface Stack {
  file: string;
  owner: string;
  line: number;
  /** The class or const it builds (stable across a reorder). */
  label: string;
  /** Outer → inner. */
  layers: string[];
  /** The call nodes, outer → inner (for `--fix`). */
  calls: ts.CallExpression[];
  /** The base the chain ends on. */
  base: ts.Expression;
  /** The base resolved to a class / const in the corpus, if any. */
  baseRef: { file: string; name: string } | null;
  /** Members the class body itself defines (they win over every layer). */
  own: Set<string>;
  /** `mixin-order: diverges -- <reason>` beside it. */
  diverges: string | null;
  sf: ts.SourceFile;
}

export interface Corpus {
  factories: Map<string, Factory>;
  stacks: Stack[];
  /** `file#Name` → what that class/const extends (for the resolved chain). */
  bases: Map<string, { layers: string[]; baseRef: { file: string; name: string } | null }>;
  /** Marker problems (an unknown mixin named, a stray word). */
  markerErrors: string[];
}

export interface SourceFileIn {
  file: string;
  owner: string;
  text: string;
}

function lineOf(sf: ts.SourceFile, pos: number): number {
  return sf.getLineAndCharacterOfPosition(pos).line + 1;
}

/** Leading comment text of a node (its trivia). */
function leadingComments(sf: ts.SourceFile, node: ts.Node): string {
  const text = sf.getFullText();
  const ranges = ts.getLeadingCommentRanges(text, node.getFullStart()) ?? [];
  return ranges.map((r) => text.slice(r.pos, r.end)).join("\n");
}

function unwrap(e: ts.Expression): ts.Expression {
  let x = e;
  while (ts.isParenthesizedExpression(x) || ts.isAsExpression(x) || ts.isNonNullExpression(x)) x = x.expression;
  return x;
}

/** `A(B(C(Base)))` → the calls outer → inner and the base. */
export function chainOf(expr: ts.Expression): { calls: ts.CallExpression[]; base: ts.Expression } {
  const calls: ts.CallExpression[] = [];
  let x = unwrap(expr);
  while (ts.isCallExpression(x) && ts.isIdentifier(x.expression) && /Mixin$/.test(x.expression.text) && x.arguments.length > 0) {
    calls.push(x);
    x = unwrap(x.arguments[0]!);
  }
  return { calls, base: x };
}

const layerName = (c: ts.CallExpression): string => (c.expression as ts.Identifier).text;

function memberKey(m: ts.ClassElement): string | null {
  if (ts.isConstructorDeclaration(m) || ts.isClassStaticBlockDeclaration(m) || ts.isIndexSignatureDeclaration(m)) return null;
  if (ts.isSemicolonClassElement(m)) return null;
  const n = m.name;
  if (!n || ts.isPrivateIdentifier(n)) return null;
  let name: string | null = null;
  if (ts.isIdentifier(n) || ts.isStringLiteralLike(n)) name = n.text;
  if (name === null) return null;
  const flags = ts.getCombinedModifierFlags(m as ts.Declaration);
  if (flags & ts.ModifierFlags.Ambient) return null; // `declare foo` — a type, no slot
  if (flags & ts.ModifierFlags.Abstract) return null;
  if (ts.isPropertyDeclaration(m) && m.modifiers?.some((x) => x.kind === ts.SyntaxKind.DeclareKeyword)) return null;
  if (flags & ts.ModifierFlags.Static) return DECLARATIVE_STATICS.has(name) ? null : `static:${name}`;
  // An overload signature with no body is a type, not a member.
  if ((ts.isMethodDeclaration(m) || ts.isGetAccessor(m) || ts.isSetAccessor(m)) && !m.body) return null;
  return name;
}

function membersOf(cls: ts.ClassLikeDeclaration): Set<string> {
  const out = new Set<string>();
  for (const m of cls.members) {
    const k = memberKey(m);
    if (k) out.add(k);
  }
  return out;
}

function firstClass(body: ts.Node): ts.ClassLikeDeclaration | null {
  let cls: ts.ClassLikeDeclaration | null = null;
  const visit = (n: ts.Node): void => {
    if (cls) return;
    if (ts.isClassExpression(n) || ts.isClassDeclaration(n)) {
      cls = n;
      return;
    }
    ts.forEachChild(n, visit);
  };
  visit(body);
  return cls;
}

function heritageOf(cls: ts.ClassLikeDeclaration): ts.Expression | null {
  for (const h of cls.heritageClauses ?? []) {
    if (h.token === ts.SyntaxKind.ExtendsKeyword && h.types[0]) return h.types[0].expression;
  }
  return null;
}

function typeRefNames(node: ts.Node | undefined, aliases: Map<string, ts.TypeNode> = new Map()): string[] {
  const out: string[] = [];
  if (!node) return out;
  const seen = new Set<string>();
  const visit = (n: ts.Node): void => {
    if (ts.isTypeReferenceNode(n) && ts.isIdentifier(n.typeName)) {
      const name = n.typeName.text;
      const alias = aliases.get(name);
      if (alias && !seen.has(name)) {
        seen.add(name);
        visit(alias);
      } else out.push(name);
    }
    ts.forEachChild(n, visit);
  };
  visit(node);
  return out;
}

/** Resolve an import specifier to a corpus file, or null. */
function resolveImport(fromFile: string, spec: string, mudDir: string): string | null {
  let base: string | null = null;
  if (spec.startsWith(".")) base = resolve(dirname(fromFile), spec);
  else if (spec.startsWith("@saxonberg/server/mud/")) base = join(mudDir, spec.slice("@saxonberg/server/mud/".length));
  if (base === null) return null;
  for (const c of [`${base}.ts`, join(base, "index.ts")]) if (existsSync(c)) return c;
  return null;
}

/** Read the whole corpus: factories, stacks, and what every class extends. */
export function scan(
  files: readonly SourceFileIn[],
  mudDir: string = MUD,
  /** Read every file, not only those that name a mixin — a class graph needs the plain `extends` links between. */
  opts: { everyClass?: boolean } = {},
): Corpus {
  const factories = new Map<string, Factory>();
  const stacks: Stack[] = [];
  const bases = new Map<string, { layers: string[]; baseRef: { file: string; name: string } | null }>();
  const markerErrors: string[] = [];
  const pendingFactoryMarkers: Array<{ factory: Factory; text: string }> = [];

  for (const { file, owner, text } of files) {
    if (!opts.everyClass && !text.includes("Mixin")) continue;
    const sf = parseTs(file, text);

    // Imports: local name → (file, exported name).
    const imports = new Map<string, { file: string; name: string }>();
    for (const st of sf.statements) {
      if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier) || !st.importClause) continue;
      const target = resolveImport(file, st.moduleSpecifier.text, mudDir);
      if (!target) continue;
      const ic = st.importClause;
      if (ic.name) imports.set(ic.name.text, { file: target, name: "default" });
      if (ic.namedBindings && ts.isNamedImports(ic.namedBindings)) {
        for (const el of ic.namedBindings.elements) {
          imports.set(el.name.text, { file: target, name: (el.propertyName ?? el.name).text });
        }
      }
    }
    const localDefault = new Map<string, string>(); // `export default X` → X
    for (const st of sf.statements) {
      if (ts.isExportAssignment(st) && ts.isIdentifier(st.expression)) localDefault.set("default", st.expression.text);
      if (ts.isClassDeclaration(st) && st.name && st.modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)) {
        localDefault.set("default", st.name.text);
      }
    }
    void localDefault;
    const refOf = (e: ts.Expression): { file: string; name: string } | null => {
      const x = unwrap(e);
      if (!ts.isIdentifier(x)) return null;
      return imports.get(x.text) ?? { file, name: x.text };
    };

    const aliases = new Map<string, ts.TypeNode>();
    for (const st of sf.statements) if (ts.isTypeAliasDeclaration(st)) aliases.set(st.name.text, st.type);

    // Factories.
    for (const st of sf.statements) {
      if (!ts.isFunctionDeclaration(st) || !st.name || !/Mixin$/.test(st.name.text) || !st.body) continue;
      const cls = firstClass(st.body);
      const nested = cls ? chainOf(heritageOf(cls) ?? ts.factory.createIdentifier("x")).calls.map(layerName) : [];
      // A bound may name a local type alias (`type ClimateBase = Stuff & Container & …`): read through it.
      const bounds = (st.typeParameters ?? []).flatMap((tp) => typeRefNames(tp.constraint, aliases));
      const provides = new Set<string>([st.name.text.replace(/Mixin$/, "")]);
      for (const h of cls?.heritageClauses ?? []) {
        if (h.token !== ts.SyntaxKind.ImplementsKeyword) continue;
        for (const t of h.types) if (ts.isIdentifier(t.expression)) provides.add(t.expression.text);
      }
      const f: Factory = {
        name: st.name.text,
        file,
        owner,
        line: lineOf(sf, st.getStart(sf)),
        members: cls ? membersOf(cls) : new Set(),
        bounds,
        provides,
        nested,
        outside: [],
      };
      factories.set(f.name, f);
      pendingFactoryMarkers.push({ factory: f, text: leadingComments(sf, st) });
    }

    // Stacks: every `extends` chain and every `const X = chain`.
    const visit = (n: ts.Node): void => {
      let expr: ts.Expression | null = null;
      let label = "";
      let own = new Set<string>();
      let anchor: ts.Node = n;
      if ((ts.isClassDeclaration(n) || ts.isClassExpression(n)) && heritageOf(n)) {
        expr = heritageOf(n);
        own = membersOf(n);
        if (n.name) label = n.name.text;
        else {
          let p: ts.Node | undefined = n.parent;
          while (p && !(ts.isFunctionDeclaration(p) && p.name) && !(ts.isVariableDeclaration(p) && ts.isIdentifier(p.name))) p = p.parent;
          label = p ? `${((p as ts.FunctionDeclaration | ts.VariableDeclaration).name as ts.Identifier).text}:class` : "<anonymous>";
        }
      } else if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer) {
        const { calls } = chainOf(n.initializer);
        if (calls.length > 0) {
          expr = n.initializer;
          label = n.name.text;
        }
      }
      if (expr) {
        const { calls, base } = chainOf(expr);
        // The statement the stack belongs to — its leading comments carry a divergence.
        let st: ts.Node = n;
        while (st.parent && !ts.isSourceFile(st.parent) && !ts.isBlock(st.parent)) st = st.parent;
        anchor = st;
        const markerText = leadingComments(sf, anchor) + "\n" + sf.getFullText().slice(expr.getFullStart(), expr.getEnd());
        let diverges: string | null = null;
        for (const m of markerText.matchAll(MARKER)) {
          if (m[1] === "diverges") {
            diverges = `${m[2] ?? ""} ${m[3] ?? ""}${continuation(markerText, m)}`.replace(/^\s*(?:—|--)?\s*/, "").trim();
          }
        }
        const baseRef = refOf(base);
        if (ts.isClassDeclaration(n) && n.name) bases.set(`${file}#${n.name.text}`, { layers: calls.map(layerName), baseRef });
        if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name)) bases.set(`${file}#${n.name.text}`, { layers: calls.map(layerName), baseRef });
        if (calls.length > 0) {
          stacks.push({
            file,
            owner,
            line: lineOf(sf, expr.getStart(sf)),
            label,
            layers: calls.map(layerName),
            calls,
            base,
            baseRef,
            own,
            diverges,
            sf,
          });
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
    // An exported default class / re-export alias: `export { X as default }` is rare; the class name serves.
    for (const st of sf.statements) {
      if (ts.isExportAssignment(st) && ts.isIdentifier(st.expression)) {
        const b = bases.get(`${file}#${st.expression.text}`);
        if (b) bases.set(`${file}#default`, b);
      }
      if (ts.isClassDeclaration(st) && st.name && st.modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)) {
        const b = bases.get(`${file}#${st.name.text}`);
        if (b) bases.set(`${file}#default`, b);
      }
    }
  }

  for (const { factory, text } of pendingFactoryMarkers) {
    for (const m of text.matchAll(MARKER)) {
      if (m[1] !== "outside") {
        markerErrors.push(`${factory.file}:${factory.line}  ${factory.name}: 'mixin-order: diverges' belongs beside a stack, not on a factory`);
        continue;
      }
      // ⭐ One line may name several inner mixins that share one reason.
      const targets = (m[2] ?? "").split(/[\s,]+/).filter(Boolean);
      const reason = `${m[3] ?? ""}${continuation(text, m)}`.trim();
      if (targets.length === 0 || !reason) {
        markerErrors.push(`${factory.file}:${factory.line}  ${factory.name}: 'mixin-order: outside <Inner>Mixin -- <reason>' needs both a mixin and a reason`);
        continue;
      }
      for (const target of targets) {
        if (!factories.has(target)) {
          markerErrors.push(`${factory.file}:${factory.line}  ${factory.name}: 'mixin-order: outside ${target}' names no mixin factory`);
          continue;
        }
        factory.outside.push({ mixin: target, reason });
      }
    }
  }

  return { factories, stacks, bases, markerErrors };
}

/** Bounds name interfaces: `Containable` → `ContainableMixin` when it is a factory. */
/**
 * The mixins a factory's generic bound requires beneath it: any factory that
 * provides a name the bound uses — its own (`Containable` is
 * `ContainableMixin`'s) or an interface its class implements (`Powered`,
 * which `GridPoweredMixin` implements).
 */
function boundMixins(f: Factory, factories: Map<string, Factory>): string[] {
  const wanted = new Set(f.bounds.map((b) => b.replace(/Mixin$/, "")));
  const out: string[] = [];
  for (const g of factories.values()) {
    if (g.name === f.name) continue;
    if ([...g.provides].some((p) => wanted.has(p))) out.push(g.name);
  }
  return out;
}

/** Every layer a factory brings: itself, then what it composes inside. */
function expand(name: string, factories: Map<string, Factory>, seen = new Set<string>()): string[] {
  if (seen.has(name)) return [];
  seen.add(name);
  const f = factories.get(name);
  const out = [name];
  for (const n of f?.nested ?? []) out.push(...expand(n, factories, seen));
  return out;
}

/** The ordered constraints (A outside B, why) for a corpus. */
export interface Constraint {
  outer: string;
  inner: string;
  /** The member(s) for a pair, `generic bound` for a bound. */
  why: string;
  reason: string;
  semantic: boolean;
}

export function constraintsOf(corpus: Corpus): Map<string, Constraint> {
  const out = new Map<string, Constraint>();
  const { factories } = corpus;
  for (const f of factories.values()) {
    for (const b of boundMixins(f, factories)) {
      out.set(`${f.name}>${b}`, { outer: f.name, inner: b, why: "generic bound", reason: "its generic bound requires it beneath", semantic: false });
    }
    for (const o of f.outside) {
      const other = factories.get(o.mixin)!;
      const shared = pairMembers(f, other).map((m) => m.replace(/^static:/, ""));
      out.set(`${f.name}>${o.mixin}`, {
        outer: f.name,
        inner: o.mixin,
        why: shared.length > 0 ? shared.join(", ") : "declared",
        reason: o.reason,
        semantic: true,
      });
    }
  }
  return out;
}

const short = (m: string): string => m.replace(/Mixin$/, "");

/**
 * ⭐ The canonical order (D18.2) of a set: topological under the
 * constraints, inner-to-outer by layer (kernel beneath packs) then name.
 * Returns outer → inner, or null on a cycle.
 */
export function canonicalOrder(set: readonly string[], corpus: Corpus, constraints: Map<string, Constraint>): string[] | null {
  const members = [...new Set(set)];
  const inside = new Map<string, Set<string>>(members.map((m) => [m, new Set<string>()])); // m → must be inside m
  for (const a of members) for (const b of members) if (constraints.has(`${a}>${b}`)) inside.get(a)!.add(b);
  const rank = (m: string): [number, string] => {
    const owner = corpus.factories.get(m)?.owner ?? "kernel";
    return [owner === "kernel" ? 0 : 1, m];
  };
  const placed: string[] = []; // inner → outer
  const done = new Set<string>();
  while (placed.length < members.length) {
    const ready = members
      .filter((m) => !done.has(m) && [...inside.get(m)!].every((b) => done.has(b)))
      .sort((x, y) => {
        const [lx, nx] = rank(x);
        const [ly, ny] = rank(y);
        return lx - ly || (nx < ny ? -1 : nx > ny ? 1 : 0);
      });
    if (ready.length === 0) return null;
    placed.push(ready[0]!);
    done.add(ready[0]!);
  }
  return placed.reverse();
}

/** The resolved chain beneath a stack: the base's layers, recursively (outer → inner). */
export function baseChain(ref: { file: string; name: string } | null, corpus: Corpus, depth = 0): string[] {
  if (!ref || depth > 40) return [];
  const b = corpus.bases.get(`${ref.file}#${ref.name}`);
  if (!b) return [];
  return [...b.layers.flatMap((l) => expand(l, corpus.factories)), ...baseChain(b.baseRef, corpus, depth + 1)];
}

export interface Finding {
  stack: Stack;
  message: string;
}

/**
 * ⭐ The finding's words — the requirements' line (cms requirements § The
 * author's surface), the same shape for every pair.
 */
export function wording(
  canonOuter: string,
  canonInner: string,
  c: { why: string },
): string {
  return (
    `${canonInner} composes outside ${canonOuter} here; the canonical order is ` +
    `${short(canonOuter)} outside ${short(canonInner)} (${c.why}). ` +
    `Reorder, or mark the divergence with its reason.`
  );
}

/**
 * The constraints between a stack's TOP-LEVEL layers: a layer that composes
 * another mixin inside it carries that mixin's constraints with it.
 */
export function liftedConstraints(
  layers: readonly string[],
  factories: Map<string, Factory>,
  constraints: Map<string, Constraint>,
): Map<string, Constraint> {
  const out = new Map<string, Constraint>();
  for (const x of layers) {
    for (const y of layers) {
      if (x === y) continue;
      for (const a of expand(x, factories)) {
        for (const b of expand(y, factories)) {
          const c = constraints.get(`${a}>${b}`);
          if (c && !out.has(`${x}>${y}`)) out.set(`${x}>${y}`, c);
        }
      }
    }
  }
  return out;
}

export interface Report {
  /** Departing stacks with no marker — the census. */
  findings: Finding[];
  /** Departing stacks marked diverging, with the reason. */
  diverging: Array<{ stack: Stack; reason: string }>;
  /** A divergence marker on a stack that does not depart. */
  staleMarkers: Stack[];
  /** Hard errors: undeclared pairs, cycles, bad markers. */
  errors: string[];
}

export function check(corpus: Corpus, repo = ""): Report {
  const constraints = constraintsOf(corpus);
  const { factories } = corpus;
  const rel = (f: string): string => (repo ? relative(repo, f) : f);
  const errors: string[] = [...corpus.markerErrors];
  const findings: Finding[] = [];
  const diverging: Array<{ stack: Stack; reason: string }> = [];
  const staleMarkers: Stack[] = [];

  // A cycle among the declared constraints (D18.3): no set holding it could be ordered.
  for (const cycle of cyclesOf(constraints)) {
    errors.push(`the mixin-order constraints form a cycle: ${cycle.join(" > ")} — one direction is wrong`);
  }

  const undeclared = new Map<string, string>();
  for (const s of corpus.stacks) {
    const flat = s.layers.flatMap((l) => expand(l, factories));
    const below = baseChain(s.baseRef, corpus);
    const chain = [...flat, ...below];

    /*
     * ⭐ A semantic pair that meets inside ONE stack must be declared
     * (D18.3) — that is where a class chooses the order. A pair met only
     * across the chain (one from the base, one a subclass adds) is ordered by
     * inheritance; the declared ones are checked there below (D18.5).
     */
    void chain;
    for (let i = 0; i < flat.length; i++) {
      for (let j = i + 1; j < flat.length; j++) {
        const a = factories.get(flat[i]!);
        const b = factories.get(flat[j]!);
        if (!a || !b || a.name === b.name) continue;
        if (expand(a.name, factories).includes(b.name) || expand(b.name, factories).includes(a.name)) continue;
        const shared = pairMembers(a, b);
        if (shared.length === 0) continue;
        if (constraints.has(`${a.name}>${b.name}`) || constraints.has(`${b.name}>${a.name}`)) continue;
        const key = [a.name, b.name].sort().join("|");
        if (!undeclared.has(key)) {
          undeclared.set(
            key,
            `${a.name} (${rel(a.file)}:${a.line}) and ${b.name} (${rel(b.file)}:${b.line}) both define ` +
              `${shared.map((m) => m.replace(/^static:/, "static ")).join(", ")} — declare the direction: ` +
              `'// mixin-order: outside <Inner>Mixin -- <reason>' on the outer factory`,
          );
        }
      }
    }

    // The departure: the first pair whose order breaks the canonical one.
    let found: Finding | null = null;
    const lifted = liftedConstraints(s.layers, factories, constraints);
    const order = canonicalOrder(s.layers, corpus, lifted);
    if (order === null) {
      // A set no order satisfies (a mixin brings another inside it that a
      // declared pair puts elsewhere) can only diverge, on purpose.
      if (s.diverges !== null) diverging.push({ stack: s, reason: s.diverges });
      else errors.push(`${rel(s.file)}:${s.line}  ${s.label}: its mixins' constraints form a cycle — no order satisfies them; mark the divergence with its reason`);
      continue;
    }
    const pos = new Map(order.map((m, i) => [m, i]));
    outer: for (let i = 0; i < s.layers.length; i++) {
      for (let j = i + 1; j < s.layers.length; j++) {
        const x = s.layers[i]!; // outside now
        const y = s.layers[j]!; // inside now
        if (pos.get(x)! > pos.get(y)!) {
          const c = lifted.get(`${y}>${x}`);
          found = { stack: s, message: wording(y, x, c ?? { why: "by layer, then name" }) };
          // Prefer a real constraint over the tiebreak when one exists.
          if (c) break outer;
        }
      }
    }
    // Across the chain: a declared pair this stack inverts against its base.
    if (!found) {
      for (const x of s.layers.flatMap((l) => expand(l, factories))) {
        for (const y of below) {
          const c = constraints.get(`${y}>${x}`);
          if (c && c.semantic) {
            found = { stack: s, message: wording(c.outer, c.inner, c) };
            break;
          }
        }
        if (found) break;
      }
    }
    if (found) {
      if (s.diverges !== null) diverging.push({ stack: s, reason: s.diverges });
      else findings.push(found);
    } else if (s.diverges !== null) {
      staleMarkers.push(s);
    }
  }
  errors.push(...undeclared.values());
  return { findings, diverging, staleMarkers, errors };
}

/** The strongly connected components (size ≥ 2) of the constraint graph. */
export function cyclesOf(constraints: Map<string, Constraint>): string[][] {
  const edges = new Map<string, string[]>();
  for (const c of constraints.values()) edges.set(c.outer, [...(edges.get(c.outer) ?? []), c.inner]);
  const nodes = [...new Set([...constraints.values()].flatMap((c) => [c.outer, c.inner]))].sort();
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const out: string[][] = [];
  let i = 0;
  const strong = (v: string): void => {
    index.set(v, i);
    low.set(v, i);
    i++;
    stack.push(v);
    onStack.add(v);
    for (const w of edges.get(v) ?? []) {
      if (!index.has(w)) {
        strong(w);
        low.set(v, Math.min(low.get(v)!, low.get(w)!));
      } else if (onStack.has(w)) low.set(v, Math.min(low.get(v)!, index.get(w)!));
    }
    if (low.get(v) === index.get(v)) {
      const comp: string[] = [];
      let w: string;
      do {
        w = stack.pop()!;
        onStack.delete(w);
        comp.push(w);
      } while (w !== v);
      if (comp.length > 1) out.push(comp.sort());
    }
  };
  for (const v of nodes) if (!index.has(v)) strong(v);
  return out;
}

// ── D19: the resolution diff ─────────────────────────────────────────

export interface Resolution {
  /** member → the layer whose implementation wins. */
  winners: Record<string, string>;
  /** static → the layers defining it, outer → inner (the framework's walk). */
  statics: Record<string, string[]>;
}

export function resolutionOf(s: Stack, factories: Map<string, Factory>): Resolution {
  const winners: Record<string, string> = {};
  const statics: Record<string, string[]> = {};
  for (const layer of s.layers.flatMap((l) => expand(l, factories))) {
    for (const m of factories.get(layer)?.members ?? []) {
      if (m.startsWith("static:")) {
        const k = m.slice(7);
        (statics[k] ??= []).push(layer);
      }
      if (s.own.has(m)) continue; // the class body wins over every layer
      if (!(m in winners)) winners[m] = layer;
    }
  }
  for (const k of Object.keys(statics)) if (statics[k]!.length < 2) delete statics[k];
  return { winners, statics };
}

export function resolutionMap(corpus: Corpus, repo: string): Record<string, Resolution> {
  const out: Record<string, Resolution> = {};
  const seen = new Map<string, number>();
  for (const s of corpus.stacks) {
    let key = `${relative(repo, s.file)}#${s.label}`;
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    if (n > 1) key += `#${n}`;
    out[key] = resolutionOf(s, corpus.factories);
  }
  return out;
}

/** What changed between two resolution maps, minus the declared pairs. */
export function resolutionDiff(
  before: Record<string, Resolution>,
  after: Record<string, Resolution>,
  constraints: Map<string, Constraint>,
): { allowed: string[]; undeclared: string[] } {
  const allowed: string[] = [];
  const undeclared: string[] = [];
  const declared = (a: string, b: string): boolean =>
    constraints.get(`${a}>${b}`)?.semantic === true || constraints.get(`${b}>${a}`)?.semantic === true;
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const b = before[key];
    const a = after[key];
    if (!b || !a) {
      undeclared.push(`${key}: stack ${!b ? "added" : "removed"}`);
      continue;
    }
    for (const m of new Set([...Object.keys(b.winners), ...Object.keys(a.winners)])) {
      const x = b.winners[m];
      const y = a.winners[m];
      if (x === y) continue;
      const line = `${key}: ${m.replace(/^static:/, "static ")} was ${x ?? "—"}, now ${y ?? "—"}`;
      (x && y && declared(x, y) ? allowed : undeclared).push(line);
    }
    for (const m of new Set([...Object.keys(b.statics), ...Object.keys(a.statics)])) {
      const x = (b.statics[m] ?? []).join(" > ");
      const y = (a.statics[m] ?? []).join(" > ");
      if (x === y) continue;
      const layers = [...new Set([...(b.statics[m] ?? []), ...(a.statics[m] ?? [])])];
      const ok = layers.every((p) => layers.every((q) => p === q || declared(p, q)));
      (ok ? allowed : undeclared).push(`${key}: static ${m} walked ${x}, now ${y}`);
    }
  }
  return { allowed, undeclared };
}

// ── --fix: rewrite a departing stack in its canonical order ───────────

/**
 * The stack's text with its layers in `order` (outer → inner). Each layer
 * carries its own leading comment (the one that explains it), its type
 * arguments and any argument after the base. Written on one line when it
 * fits and carries no comment, else one layer per line, prettier's way.
 * Replaces the text from {@link stackSpan}'s start to its end.
 */
export function rewriteStack(s: Stack, order: readonly string[]): string {
  const text = s.sf.getFullText();
  const parts = s.calls.map((c) => {
    const trivia = text.slice(c.getFullStart(), c.expression.getStart(s.sf));
    const comments = (ts.getLeadingCommentRanges(text, c.getFullStart()) ?? []).map((r) => text.slice(r.pos, r.end));
    void trivia;
    const typeArgs = text.slice(c.expression.getEnd(), c.arguments[0]!.getFullStart()).replace(/\($/, "").replace(/\(\s*$/, "");
    const after = text
      .slice(c.arguments[0]!.getEnd(), c.getEnd() - 1)
      .trim()
      .replace(/^,/, "")
      .replace(/,$/, "")
      .trim();
    return { name: layerName(c), comments, typeArgs: typeArgs.trim(), extra: after };
  });
  const byName = new Map(parts.map((p) => [p.name, p]));
  const inner = s.calls[s.calls.length - 1]!;
  const baseText = text.slice(inner.arguments[0]!.getStart(s.sf), inner.arguments[0]!.getEnd());
  const ordered = order.map((n) => byName.get(n)!);
  const { start } = stackSpan(s);
  const lineStart = text.lastIndexOf("\n", start - 1) + 1;
  const indent = /^[ \t]*/.exec(text.slice(lineStart))![0];
  const col = start - lineStart;
  const open = (p: (typeof parts)[number]): string => `${p.name}${p.typeArgs}(`;
  const close = (p: (typeof parts)[number]): string => (p.extra ? `, ${p.extra})` : ")");

  const oneLine = ordered.map(open).join("") + baseText + [...ordered].reverse().map(close).join("");
  if (ordered.every((p) => p.comments.length === 0) && !baseText.includes("\n") && col + oneLine.length <= 76) {
    return oneLine;
  }
  // One layer per line. A comment on the OUTERMOST layer goes above the
  // whole expression, on its own lines.
  const lines: string[] = [];
  let lead = "";
  const first = ordered[0]!;
  if (first.comments.length > 0) {
    lead = "\n" + first.comments.map((c) => `${indent}  ${c}`).join("\n") + "\n" + `${indent}  `;
  }
  const base = first.comments.length > 0 ? `${indent}  ` : indent;
  // The innermost layer and the base share a line: `BulkableMixin(Thing),`.
  const depth = ordered.length;
  const last = ordered[depth - 1]!;
  const innermost = open(last) + baseText + close(last);
  if (depth === 1) return lead + innermost;
  lines.push(open(first));
  ordered.slice(1).forEach((p, i) => {
    const pad = base + "  ".repeat(i + 1);
    for (const c of p.comments) lines.push(pad + c);
    lines.push(pad + (i + 1 === depth - 1 ? innermost + "," : open(p)));
  });
  for (let i = depth - 2; i >= 0; i--) {
    const p = ordered[i]!;
    if (p.extra) lines.push(`${base}${"  ".repeat(i + 1)}${p.extra},`);
    lines.push(`${base}${"  ".repeat(i)})${i > 0 ? "," : ""}`);
  }
  return lead + lines.join("\n");
}

/** Where a stack's text starts (its outer layer's first comment, else its name) and ends. */
export function stackSpan(s: Stack): { start: number; end: number } {
  const text = s.sf.getFullText();
  const outer = s.calls[0]!;
  const comments = ts.getLeadingCommentRanges(text, outer.getFullStart()) ?? [];
  return { start: comments[0]?.pos ?? outer.getStart(s.sf), end: outer.getEnd() };
}

/**
 * ⭐ Rewrite every departing stack under `prefix` in its canonical order —
 * but only where the resolution diff stays empty outside declared pairs
 * (D19). A stack whose reorder would change anything else is left as it is
 * and reported: it is a seventh pair to declare, or a divergence to mark.
 */
function applyFixes(corpus: Corpus, prefix: string | null, repo: string): { rewritten: number; refused: string[] } {
  const constraints = constraintsOf(corpus);
  const byFile = new Map<string, Array<{ s: Stack; order: string[] }>>();
  const refused: string[] = [];
  for (const s of corpus.stacks) {
    if (prefix && !s.file.startsWith(prefix)) continue;
    if (s.diverges !== null) continue;
    const order = canonicalOrder(s.layers, corpus, liftedConstraints(s.layers, corpus.factories, constraints));
    if (!order || order.join() === s.layers.join()) continue;
    const before = resolutionOf(s, corpus.factories);
    const after = resolutionOf({ ...s, layers: order }, corpus.factories);
    const { undeclared } = resolutionDiff({ stack: before }, { stack: after }, constraints);
    if (undeclared.length > 0) {
      refused.push(`${relative(repo, s.file)}:${s.line}  ${s.label}: ${undeclared.map((u) => u.replace(/^stack: /, "")).join(" | ")}`);
      continue;
    }
    byFile.set(s.file, [...(byFile.get(s.file) ?? []), { s, order }]);
  }
  let rewritten = 0;
  for (const [file, stacks] of byFile) {
    let text = readFileSync(file, "utf8");
    // Last first, so earlier offsets hold; a stack nested in an edited one waits for the next run.
    const sorted = [...stacks].sort((a, b) => stackSpan(b.s).start - stackSpan(a.s).start);
    let floor = Infinity;
    for (const { s, order } of sorted) {
      const { start, end } = stackSpan(s);
      if (end > floor) continue;
      text = text.slice(0, start) + rewriteStack(s, order) + text.slice(end);
      floor = start;
      rewritten++;
    }
    writeFileSync(file, text);
  }
  return { rewritten, refused };
}

// ── the gate ─────────────────────────────────────────────────────────

export function liveCorpus(contentDir: string = CONTENT, mudDir: string = MUD): Corpus {
  const files = mudSourceFiles(contentDir, mudDir).map(({ file, owner }) => ({ file, owner, text: readFileSync(file, "utf8") }));
  return scan(files, mudDir);
}

function main(): void {
  const args = process.argv.slice(2);
  const repo = resolve(MUD, "..", "..", "..", "..");
  const corpus = liveCorpus();
  const constraints = constraintsOf(corpus);
  const flag = (f: string): string | null => {
    const i = args.indexOf(f);
    return i >= 0 ? (args[i + 1] ?? "") : null;
  };

  const record = flag("--record");
  if (record) {
    writeFileSync(record, JSON.stringify(resolutionMap(corpus, repo), null, 1));
    console.log(`check-mixin-order: recorded ${corpus.stacks.length} stacks → ${record}`);
    return;
  }
  const diffFile = flag("--diff");
  if (diffFile) {
    const before = JSON.parse(readFileSync(diffFile, "utf8")) as Record<string, Resolution>;
    const { allowed, undeclared } = resolutionDiff(before, resolutionMap(corpus, repo), constraints);
    for (const l of allowed) console.log(`  ✔ declared pair: ${l}`);
    for (const l of undeclared) console.error(`  ✗ ${l}`);
    console.log(`check-mixin-order --diff: ${allowed.length} declared change(s), ${undeclared.length} undeclared`);
    if (undeclared.length > 0) process.exit(1);
    return;
  }
  if (args.includes("--fix")) {
    const prefix = args[args.indexOf("--fix") + 1];
    const { rewritten, refused } = applyFixes(corpus, prefix && !prefix.startsWith("--") ? resolve(prefix) : null, repo);
    for (const r of refused) console.log(`  ✗ left as it is — its reorder changes: ${r}`);
    console.log(`check-mixin-order --fix: rewrote ${rewritten} stack(s), left ${refused.length}`);
    return;
  }

  const report = check(corpus, repo);
  const findings = report.findings.map((f) => `${relative(repo, f.stack.file)}:${f.stack.line}  ${f.stack.label}: ${f.message}`);
  if (args.includes("--list")) for (const f of findings) console.log(f);
  let ok = true;
  for (const e of report.errors) {
    console.error(`check-mixin-order: ✗ ${e}`);
    ok = false;
  }
  for (const s of report.staleMarkers) {
    console.error(`check-mixin-order: ✗ ${relative(repo, s.file)}:${s.line}  ${s.label}: marked diverging but composes in the canonical order — remove the marker`);
    ok = false;
  }
  if (report.diverging.length > 0) {
    console.log(`check-mixin-order: ${report.diverging.length} stack(s) diverge on purpose:`);
    for (const d of report.diverging) console.log(`  ${relative(repo, d.stack.file)}:${d.stack.line}  ${d.stack.label} — ${d.reason}`);
  }
  ok =
    ratchet(
      "check-mixin-order",
      "mixin stacks departing from the canonical order, unmarked",
      findings.length,
      MIXIN_ORDER_CEILING,
      findings,
      "⭐ Reorder the stack to the canonical order (`--fix <dir>` rewrites it), or —\n" +
        "  when this class needs another order — mark it beside the stack:\n" +
        "  `// mixin-order: diverges -- <reason>`.",
    ) && ok;
  if (!ok) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main();
}
