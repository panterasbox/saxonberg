/**
 * ⭐⭐ `lint:mixin-clusters` — **a class is one idea; members that never
 * touch belong to two.**
 *
 * The owner's test of a class (sweep-2, 2026-12-24): *"the interface has 11
 * methods that go together and 1 that obviously does not … or 6 methods for
 * one thing and 6 for another."* A concept lands on the wrong class because
 * the class was the convenient one to reach, and nobody sees it at the
 * diff: the diff shows one more member, never the shape of the whole.
 *
 * The gate began on mixins only (`Slotted → Attired`, slot.md: a rack is
 * slotted and wears nothing), under one global number, so an improvement in
 * one mixin paid for a new split in another. Since sweep-2 W11 (G3) it
 * reads **every class** in the kernel and in each pack's `source/`, and each
 * class has its own line.
 *
 * ## The heuristic (syntax only)
 *
 *   1. **Nodes** — a class's instance members (the constructor and statics
 *      are not members of an idea), a field folded with its accessors into
 *      one node by stem (`_foo`, `foo`, `getFoo`, `setFoo`, `isFoo`,
 *      `hasFoo` → `foo`).
 *   2. **Edges** — member A reads member B off `this`, off an alias of it
 *      (`const self = this`), or by destructuring it. A read that is thrown
 *      away (`void this.b;`, `this.b;` alone) is not an edge.
 *      ⭐ A field declared in the constructor's parameters (`private readonly
 *      x`) ties the groups that read it together, and makes none by itself:
 *      a value object's one-line reads of what it was given are not ideas.
 *   3. **Groups** — the connected components of two nodes or more (the six
 *      and six), plus each **stranger** (the one that obviously does not):
 *      a public method of six lines or more that never touches `this` or
 *      `super`, that no sibling calls, and whose name no other file declares. A shared name is a hook
 *      or a protocol answer, which owes its class nothing. Strangers are
 *      not counted on logic singletons, controllers and Apis, whose methods
 *      hold no state by design.
 *
 * A class over one group needs a line in `cohesion-baseline.txt`
 * (`file#Class groups`). A line may fall, never rise; a class with no line
 * is held to one group. A rise is its own commit quoting the owner (G10).
 *
 * ⚠ A split is a candidate, never a disposition (docs/lint-family.md § Four
 * ways a census lies, 1): the test is who composes it and which imports
 * leave, beside co-use. ⚠ What it cannot see: a member tied to the rest by a
 * read nobody needs, an outlier under six lines, an outlier given a name
 * some other file already uses, and a member that touches everything
 * (`describe`, a capture) making two ideas look like one.
 *
 *   tsx scripts/check-mixin-clusters.ts            # the gate
 *   tsx scripts/check-mixin-clusters.ts --report   # every class over one group
 *   tsx scripts/check-mixin-clusters.ts --census   # `file#Class groups` lines
 */

import { existsSync, readFileSync } from "fs";
import { dirname, join, relative, resolve } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import ts from "typescript";
import { CONTENT, MUD, mudSourceFiles, parseTs } from "./pack-roots";
import { parseBaseline } from "./check-logic-state";

const HERE = dirname(fileURLToPath(import.meta.url));
export const BASELINE_FILE = join(HERE, "cohesion-baseline.txt");
/** A stranger shorter than this is a constant answer, not an idea. */
const STRANGER_LINES = 6;

function memberName(m: ts.ClassElement): string | null {
  if (ts.isConstructorDeclaration(m) || ts.isClassStaticBlockDeclaration(m)) return null;
  if (ts.getCombinedModifierFlags(m as ts.Declaration) & ts.ModifierFlags.Static) return null;
  const n = m.name;
  if (!n) return null;
  if (ts.isIdentifier(n) || ts.isPrivateIdentifier(n) || ts.isStringLiteralLike(n)) return n.text;
  return null;
}

/**
 * ⭐ One STATE, one node: a field and its accessor methods (`_foo`, `foo`,
 * `getFoo`, `setFoo`, `isFoo`, `hasFoo`) are one idea, not a cluster of
 * three — read without this, every get/set pair read as its own island and
 * the census counted any mixin with two fields as split.
 */
function stemOf(name: string): string {
  const bare = name.replace(/^[_#]+/, "");
  const m = /^(get|set|is|has)([A-Z].*)$/.exec(bare);
  const core = m ? m[2]! : bare;
  return core.charAt(0).toLowerCase() + core.slice(1);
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

/** A read whose value goes nowhere ties nothing to anything. */
function thrownAway(n: ts.Node): boolean {
  let p = n.parent;
  while (p && (ts.isParenthesizedExpression(p) || ts.isAsExpression(p) || ts.isNonNullExpression(p))) p = p.parent;
  return p !== undefined && (ts.isExpressionStatement(p) || ts.isVoidExpression(p));
}

/** The members of its own object one member reads: off `this`, an alias, or a destructure. */
function readsOf(m: ts.ClassElement): { names: Set<string>; touches: boolean } {
  const names = new Set<string>();
  const aliases = new Set<string>();
  let touches = false;
  const isSelf = (e: ts.Expression): boolean => {
    const q = strip(e);
    return q.kind === ts.SyntaxKind.ThisKeyword || (ts.isIdentifier(q) && aliases.has(q.text));
  };
  const visit = (n: ts.Node): void => {
    if (n.kind === ts.SyntaxKind.ThisKeyword || n.kind === ts.SyntaxKind.SuperKeyword) touches = true;
    if (ts.isVariableDeclaration(n) && n.initializer && isSelf(n.initializer)) {
      if (ts.isIdentifier(n.name)) aliases.add(n.name.text);
      else if (ts.isObjectBindingPattern(n.name)) {
        for (const el of n.name.elements) names.add((el.propertyName ?? el.name).getText());
      }
    }
    if (ts.isPropertyAccessExpression(n) && isSelf(n.expression) && !thrownAway(n)) names.add(n.name.text);
    if (ts.isElementAccessExpression(n) && isSelf(n.expression) && ts.isStringLiteralLike(n.argumentExpression)) {
      names.add(n.argumentExpression.text);
    }
    ts.forEachChild(n, visit);
  };
  ts.forEachChild(m, visit);
  return { names, touches };
}

/** The fields a class declares in its constructor's own parameters (`constructor(private readonly x: X)`). */
function constructorFields(cls: ts.ClassLikeDeclaration): string[] {
  return cls.members.flatMap((m) =>
    ts.isConstructorDeclaration(m)
      ? m.parameters.flatMap((p) => (ts.isParameterPropertyDeclaration(p, m) && ts.isIdentifier(p.name) ? [p.name.text] : []))
      : [],
  );
}

/** The clusters (components of ≥ 2 members) of one class's co-use graph. */
export function clustersOf(cls: ts.ClassLikeDeclaration): string[][] {
  const names = new Set<string>();
  for (const m of cls.members) {
    const n = memberName(m);
    if (n) names.add(n);
  }
  const parent = new Map<string, string>([...names].map((n) => [stemOf(n), stemOf(n)]));
  const find = (x: string): string => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    parent.set(x, r);
    return r;
  };
  const linked = new Set<string>();
  for (const m of cls.members) {
    const self = memberName(m);
    if (!self) continue;
    for (const other of readsOf(m).names) {
      if (!names.has(other) || stemOf(other) === stemOf(self)) continue;
      const [a, b] = [find(stemOf(self)), find(stemOf(other))];
      if (a !== b) parent.set(a, b);
      linked.add(stemOf(self));
      linked.add(stemOf(other));
    }
  }
  // Two groups that both read a field the constructor declares share it.
  for (const field of constructorFields(cls)) {
    const readers = cls.members.flatMap((m) => {
      const self = memberName(m);
      return self && linked.has(stemOf(self)) && readsOf(m).names.has(field) ? [stemOf(self)] : [];
    });
    for (const reader of readers.slice(1)) parent.set(find(reader), find(readers[0]!));
  }
  const groups = new Map<string, string[]>();
  for (const n of linked) {
    const r = find(n);
    groups.set(r, [...(groups.get(r) ?? []), n]);
  }
  return [...groups.values()].filter((g) => g.length >= 2).map((g) => g.sort());
}

/** The public methods that never touch their own object, and that no other file's class or interface names. */
export function strangersOf(cls: ts.ClassLikeDeclaration, sharedNames: ReadonlySet<string> = new Set()): string[] {
  const out: string[] = [];
  const hidden = ts.ModifierFlags.Private | ts.ModifierFlags.Protected | ts.ModifierFlags.Static | ts.ModifierFlags.Override;
  for (const m of cls.members) {
    if (!ts.isMethodDeclaration(m) || !m.body || ts.isPrivateIdentifier(m.name)) continue;
    if (ts.getCombinedModifierFlags(m) & hidden) continue;
    const name = memberName(m);
    if (!name || sharedNames.has(name)) continue;
    if (m.body.getText().split("\n").length < STRANGER_LINES) continue;
    if (!readsOf(m).touches) out.push(name);
  }
  // One the rest of the class calls is its helper, not a stranger.
  const called = new Set(cls.members.flatMap((m) => [...readsOf(m).names]));
  return out.filter((name) => !called.has(name));
}

/** One class and the groups its members fall into. */
export interface Shape {
  key: string;
  groups: string[][];
}

/** Every class in one module under the name a reader knows it by (a factory's class by the factory). */
export function classesIn(sf: ts.SourceFile): Array<{ name: string; cls: ts.ClassLikeDeclaration }> {
  const out: Array<{ name: string; cls: ts.ClassLikeDeclaration }> = [];
  const visit = (n: ts.Node, owner: string | null): void => {
    let next = owner;
    if (ts.isFunctionDeclaration(n) && n.name) next = n.name.text;
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name)) next = n.name.text;
    if (ts.isClassLike(n)) {
      const inFactory = owner !== null && /Mixin$/.test(owner);
      const name = inFactory ? owner : (n.name?.text ?? owner);
      if (name) out.push({ name, cls: n });
      next = n.name?.text ?? owner;
    }
    ts.forEachChild(n, (c) => visit(c, next));
  };
  visit(sf, null);
  return out;
}

const STATELESS_BY_DESIGN = /\/platform\/idea\/api\/|\/idea\/cmd\/|\/mud\/api\//;

/** Every class over one group, files repo-relative. */
export function census(contentDir: string = CONTENT, mudDir: string = MUD): Shape[] {
  const repo = resolve(mudDir, "..", "..", "..", "..");
  const modules = mudSourceFiles(contentDir, mudDir).map(({ file }) => ({ file, sf: parseTs(file, readFileSync(file, "utf8")) }));
  // A name two files declare is a hook or a protocol's.
  const declaredBy = new Map<string, string>();
  const shared = new Set<string>();
  for (const { file, sf } of modules) {
    const visit = (n: ts.Node): void => {
      if (ts.isClassLike(n) || ts.isInterfaceDeclaration(n)) {
        for (const m of n.members) {
          const name = m.name && ts.isIdentifier(m.name) ? m.name.text : null;
          if (!name) continue;
          const first = declaredBy.get(name);
          if (first === undefined) declaredBy.set(name, file);
          else if (first !== file) shared.add(name);
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  const out: Shape[] = [];
  for (const { file, sf } of modules) {
    for (const { name, cls } of classesIn(sf)) {
      const strangers = STATELESS_BY_DESIGN.test(file) ? [] : strangersOf(cls, shared);
      const groups = [...clustersOf(cls), ...strangers.map((s) => [s])];
      if (groups.length >= 2) out.push({ key: `${relative(repo, file).split("\\").join("/")}#${name}`, groups });
    }
  }
  return out.sort((a, b) => a.key.localeCompare(b.key));
}

/** A class over its line (one group when it has none), and the lines above their class. */
export function judgeShapes(
  shapes: readonly Shape[],
  baseline: ReadonlyMap<string, number>,
): { over: Array<{ shape: Shape; allowed: number }>; fallen: Array<{ key: string; count: number; allowed: number }> } {
  const byKey = new Map(shapes.map((s) => [s.key, s]));
  return {
    over: shapes.filter((s) => s.groups.length > (baseline.get(s.key) ?? 1)).map((shape) => ({ shape, allowed: baseline.get(shape.key) ?? 1 })),
    fallen: [...baseline]
      .map(([key, allowed]) => ({ key, allowed, count: byKey.get(key)?.groups.length ?? 1 }))
      .filter((f) => f.count < f.allowed),
  };
}

const groupText = (g: readonly string[]): string => `{${g.slice(0, 5).join(", ")}${g.length > 5 ? `, … ${g.length}` : ""}}`;

function main(): void {
  const shapes = census();
  if (process.argv.includes("--census")) {
    for (const s of shapes) console.log(`${s.key} ${s.groups.length}`);
    return;
  }
  if (process.argv.includes("--report")) {
    for (const s of shapes) console.log(`  ${s.key}: ${s.groups.map(groupText).join(" ")}`);
  }
  const baseline = existsSync(BASELINE_FILE) ? parseBaseline(readFileSync(BASELINE_FILE, "utf8")) : new Map<string, number>();
  const { over, fallen } = judgeShapes(shapes, baseline);
  console.log(
    `check-mixin-clusters: ${shapes.length} class(es) over one group, ${shapes.reduce((n, s) => n + s.groups.length, 0)} groups.`,
  );
  if (over.length > 0) {
    console.error(
      `\ncheck-mixin-clusters: a class gained members that share nothing with the rest of it. ⭐ Read its header ` +
        `sentence: whose state changes when the new member's answer changes? Put it there (the covering half left ` +
        `Slotted for Attired, composed only where it is true). ⛔ Never tie it in with a read nobody needs:`,
    );
    for (const { shape, allowed } of over) {
      console.error(`  ✗ ${shape.key}: ${shape.groups.length} groups (allowed ${allowed})`);
      for (const g of shape.groups) console.error(`      ${groupText(g)}`);
    }
  }
  if (fallen.length > 0) {
    console.error(`\ncheck-mixin-clusters: classes came together — lower these lines in cohesion-baseline.txt (delete a line at 1):`);
    for (const f of fallen) console.error(`  − ${f.key} ${f.allowed} → ${f.count}`);
  }
  if (over.length + fallen.length > 0) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
