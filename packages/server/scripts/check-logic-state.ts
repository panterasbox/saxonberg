/**
 * check-logic-state — ⭐ **a logic singleton holds no state, and neither does
 * an Api** (G8, sweep-2).
 *
 * ## Why
 *
 * A `*Logic` singleton is the hot-reload boundary: `dest` drops it and the
 * next call builds a fresh one from the current source. Anything it held is
 * gone — silently, on a reload nobody connected to the symptom. An `*Api`
 * class is the opposite end: never reloaded, so state there is invisible to
 * the reload that fixes the code reading it, and it is the first thing an
 * author reaches for. The doctrine has said so since `WarmedIndex`'s header
 * (*"on the record class or a registry holder, never the logic
 * singleton"*); the census found about 201 initialized fields on 52 logic
 * singletons and about 107 module-level mutable bindings anyway.
 *
 * The owner of state is the object whose state it is: a registry Idea (the
 * `AccessRegistry` shape), the record class, the host, or a tracked collection
 * on `TrackedApi` (whose storage lives on `TrackedRegistry` for exactly this
 * reason). Name the event that keeps it current.
 *
 * ## What counts
 *
 * In a file declaring a class that extends `ApiLogic`:
 *   - every instance field of that class (a stateless singleton has none);
 *   - every static field that is not `readonly`, and a `static readonly`
 *     that holds state (below) — a readonly name over a mutable map is state;
 *   - every module-level mutable binding: a `let` or `var`, or a `const`
 *     that holds state.
 *
 * A `const` holds state when it is an instance of a class (a queue, a store,
 * an index — `new SerialQueue()`), or a collection or literal (`new Map`,
 * `new Set`, `[]`, `{}`) that the file writes into (`.set/.add/.delete/
 * .push/…`, a member assignment, a `delete`). A vocabulary nobody writes is
 * data; anything frozen (`Object.freeze`, `as const`) is data.
 *
 * In `src/mud/api/*.ts`: the same static and module-level rules, for every
 * class in the file. (A module binding counts too, so moving a static out of
 * the class to the module is not a way past.)
 *
 * `static readonly` declarations of data (a `TrackedDeclaration`, a policy, a
 * vocabulary) pass.
 *
 * ## The ratchet
 *
 * `scripts/logic-state-baseline.txt` holds `file count` per file, measured
 * when the gate landed. A file may fall (and then its line must fall with
 * it, so it cannot regrow), never rise; a file not listed must hold none.
 * ⚠ What it cannot see: state in a module that is neither (a `lib/` file
 * exporting an instance a logic imports), and a property hung on a function.
 * ⚠ A rise is its own commit quoting the owner (G10). Never meet this gate by
 * renaming a field, moving it to a sibling module the gate does not read,
 * or tagging it — move the state to its owner.
 *
 *   pnpm lint:logic-state                      # CI gate
 *   tsx scripts/check-logic-state.ts --report  # every site
 */

import { existsSync, readdirSync, readFileSync, statSync } from "fs";
import { dirname, join, relative } from "path";
import { fileURLToPath } from "url";
import ts from "typescript";

const HERE = dirname(fileURLToPath(import.meta.url));
const SERVER_DIR = join(HERE, "..");
const MUD_DIR = join(SERVER_DIR, "src", "mud");
export const BASELINE_FILE = join(HERE, "logic-state-baseline.txt");

/** One piece of state the gate found. */
export interface StateSite {
  file: string;
  line: number;
  what: string;
}

/** Collections: state only when the file writes into them. */
const COLLECTION_CTORS = /^new\s+(Map|Set|WeakMap|WeakSet|Array)\b/;
/** The calls that write into a collection. */
const MUTATORS = new Set([
  "set", "add", "delete", "clear", "push", "pop", "shift", "unshift", "splice", "sort", "reverse", "fill",
]);

function hasModifier(node: ts.Node, kind: ts.SyntaxKind): boolean {
  return (ts.canHaveModifiers(node) ? ts.getModifiers(node) ?? [] : []).some((m) => m.kind === kind);
}

function strip(e: ts.Expression): ts.Expression {
  let q = e;
  while (ts.isParenthesizedExpression(q) || ts.isNonNullExpression(q) || ts.isSatisfiesExpression(q)) q = q.expression;
  return q;
}

/** Is this initializer frozen (`Object.freeze(…)`, `… as const`)? */
function frozen(init: ts.Expression, sf: ts.SourceFile): boolean {
  const q = strip(init);
  if (ts.isAsExpression(q)) return q.type.getText(sf) === "const" || frozen(q.expression, sf);
  return ts.isCallExpression(q) && q.expression.getText(sf) === "Object.freeze";
}

/** The last name of a receiver: `a.b.#c` → `c`, `X` → `X`. */
function tailName(e: ts.Expression, sf: ts.SourceFile): string {
  const q = strip(e);
  if (ts.isPropertyAccessExpression(q)) return q.name.getText(sf).replace(/^#/, "");
  if (ts.isElementAccessExpression(q)) return tailName(q.expression, sf);
  return q.getText(sf).replace(/^#/, "");
}

/** Every name the file writes INTO (a mutator call, a member assignment, a `delete`). */
function writtenInto(sf: ts.SourceFile): Set<string> {
  const out = new Set<string>();
  // `const m = held;` and `const box = () => held;`: a write through either is a write into `held`.
  const stands = new Map<string, string>();
  const visit = (n: ts.Node): void => {
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer) {
      let q = strip(n.initializer);
      if (ts.isAsExpression(q)) q = strip(q.expression);
      if (ts.isArrowFunction(q) && q.parameters.length === 0 && !ts.isBlock(q.body)) q = strip(q.body);
      if (ts.isIdentifier(q)) stands.set(n.name.text, q.text);
    }
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && MUTATORS.has(n.expression.name.text)) {
      out.add(tailName(n.expression.expression, sf));
    }
    if (ts.isCallExpression(n) && /^Object\.(assign|definePropert(y|ies))$/.test(n.expression.getText(sf)) && n.arguments[0]) {
      out.add(tailName(n.arguments[0], sf));
    }
    if (
      (ts.isPostfixUnaryExpression(n) || ts.isPrefixUnaryExpression(n)) &&
      (n.operator === ts.SyntaxKind.PlusPlusToken || n.operator === ts.SyntaxKind.MinusMinusToken)
    ) {
      const t = strip(n.operand);
      if (ts.isPropertyAccessExpression(t) || ts.isElementAccessExpression(t)) out.add(tailName(t.expression, sf));
    }
    if (
      ts.isBinaryExpression(n) &&
      n.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
      n.operatorToken.kind <= ts.SyntaxKind.LastAssignment
    ) {
      const l = strip(n.left);
      if (ts.isPropertyAccessExpression(l) || ts.isElementAccessExpression(l)) out.add(tailName(l.expression, sf));
    }
    if (ts.isDeleteExpression(n)) {
      const t = strip(n.expression);
      if (ts.isPropertyAccessExpression(t) || ts.isElementAccessExpression(t)) out.add(tailName(t.expression, sf));
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  for (const name of [...out]) {
    let q = name.replace(/\(\)$/, "");
    for (let hops = 0; stands.has(q) && hops < 8; hops++) out.add((q = stands.get(q)!));
  }
  return out;
}

/**
 * Does a `const` (or a `static readonly`) hold state? An instance of any class
 * is state (a queue, a store, an index); a collection or a literal is state
 * when the file writes into it — a vocabulary set nobody writes is data.
 */
function holdsState(name: string, init: ts.Expression | undefined, sf: ts.SourceFile, written: Set<string>): boolean {
  if (!init || frozen(init, sf)) return false;
  let q = strip(init);
  if (ts.isAsExpression(q)) q = strip(q.expression);
  if (ts.isNewExpression(q)) return !COLLECTION_CTORS.test(q.getText(sf)) || written.has(name);
  if (ts.isArrayLiteralExpression(q) || ts.isObjectLiteralExpression(q)) return written.has(name);
  // `(() => { let n = 0; return () => ++n; })()`: the state is in the closure.
  if (ts.isCallExpression(q)) {
    const f = strip(q.expression);
    if ((ts.isArrowFunction(f) || ts.isFunctionExpression(f)) && ts.isBlock(f.body)) {
      return f.body.statements.some(
        (st) => ts.isVariableStatement(st) && ((st.declarationList.flags & ts.NodeFlags.Const) === 0 || /new (Map|Set|WeakMap)\b/.test(st.getText(sf))),
      );
    }
  }
  return false;
}

function extendsApiLogic(c: ts.ClassLikeDeclaration, sf: ts.SourceFile): boolean {
  for (const h of c.heritageClauses ?? []) {
    if (h.token !== ts.SyntaxKind.ExtendsKeyword) continue;
    for (const t of h.types) if (/\bApiLogic\b/.test(t.expression.getText(sf))) return true;
  }
  return false;
}

/** Every state site in one file. `isApiFile`: a top-level `src/mud/api/*.ts`. */
export function scanFile(file: string, text: string, isApiFile: boolean): StateSite[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true);
  const out: StateSite[] = [];
  const add = (node: ts.Node, what: string): void => {
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    out.push({ file, line: line + 1, what });
  };
  let isLogicFile = false;
  const classes: Array<{ c: ts.ClassLikeDeclaration; logic: boolean }> = [];
  const visit = (n: ts.Node): void => {
    if ((ts.isClassDeclaration(n) || ts.isClassExpression(n))) {
      const logic = extendsApiLogic(n, sf);
      if (logic) isLogicFile = true;
      classes.push({ c: n, logic });
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  if (!isLogicFile && !isApiFile) return out;
  const written = writtenInto(sf);

  for (const { c, logic } of classes) {
    if (!logic && !isApiFile) continue;
    const cn = c.name?.text ?? "<anon>";
    for (const m of c.members) {
      if (!ts.isPropertyDeclaration(m) || !m.name) continue;
      const name = m.name.getText(sf);
      const isStatic = hasModifier(m, ts.SyntaxKind.StaticKeyword);
      const isReadonly = hasModifier(m, ts.SyntaxKind.ReadonlyKeyword);
      if (!isStatic) {
        if (logic) add(m, `${cn}.${name} — an instance field on a logic singleton`);
        continue;
      }
      if (!isReadonly) add(m, `${cn}.${name} — a mutable static`);
      else if (holdsState(name.replace(/^#/, ""), m.initializer, sf, written)) {
        add(m, `${cn}.${name} — a readonly static holding mutable state`);
      }
    }
  }
  // Hung where no declaration shows: a field nobody declared, or the global object.
  const hung = (n: ts.Node, declared: ReadonlySet<string>, logic: boolean): void => {
    let inner = declared;
    let isLogic = logic;
    if (ts.isClassLike(n)) {
      isLogic = extendsApiLogic(n, sf);
      inner = new Set(n.members.flatMap((m) => (m.name ? [m.name.getText(sf)] : [])));
    }
    if (
      ts.isBinaryExpression(n) &&
      n.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
      n.operatorToken.kind <= ts.SyntaxKind.LastAssignment
    ) {
      const l = strip(n.left);
      if (ts.isPropertyAccessExpression(l)) {
        let on: ts.Expression = strip(l.expression);
        while (ts.isAsExpression(on)) on = strip(on.expression);
        if (on.getText(sf) === "globalThis") add(n, `globalThis.${l.name.text} — state on the global object`);
        else if (isLogic && on.kind === ts.SyntaxKind.ThisKeyword && !inner.has(l.name.getText(sf))) {
          add(n, `this.${l.name.text} — a field nobody declared, on a logic singleton`);
        }
      }
    }
    ts.forEachChild(n, (c) => hung(c, inner, isLogic));
  };
  hung(sf, new Set(), false);
  for (const st of sf.statements) {
    if (!ts.isVariableStatement(st)) continue;
    const flags = st.declarationList.flags;
    const isConst = (flags & ts.NodeFlags.Const) !== 0;
    for (const d of st.declarationList.declarations) {
      const name = d.name.getText(sf);
      if (!isConst) add(d, `${name} — a module-level ${flags & ts.NodeFlags.Let ? "let" : "var"}`);
      else if (holdsState(name, d.initializer, sf, written)) add(d, `${name} — a module-level const holding mutable state`);
    }
  }
  return out;
}

function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === "__tests__") continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (entry.endsWith(".ts") && !entry.endsWith(".d.ts") && !entry.endsWith(".test.ts")) out.push(full);
  }
  return out;
}

/** Every site in the kernel: each file that declares a logic singleton, and each `api/*.ts`. */
export function scanAll(): StateSite[] {
  const apiDir = join(MUD_DIR, "api");
  const out: StateSite[] = [];
  for (const full of walk(MUD_DIR)) {
    const isApiFile = dirname(full) === apiDir;
    const text = readFileSync(full, "utf8");
    if (!isApiFile && !/\bApiLogic\b/.test(text)) continue;
    const rel = relative(SERVER_DIR, full).split("\\").join("/");
    out.push(...scanFile(rel, text, isApiFile));
  }
  return out;
}

/** `file count` per line; `#` comments. */
export function parseBaseline(text: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = /^(\S+)\s+(\d+)$/.exec(line);
    if (m) out.set(m[1]!, Number(m[2]));
  }
  return out;
}

/** Per file: the files over their line (or unlisted with any), and the lines above their count. */
export function judge(
  sites: readonly StateSite[],
  baseline: ReadonlyMap<string, number>,
): { over: Array<{ file: string; count: number; allowed: number }>; fallen: Array<{ file: string; count: number; allowed: number }> } {
  const counts = new Map<string, number>();
  for (const s of sites) counts.set(s.file, (counts.get(s.file) ?? 0) + 1);
  const over: Array<{ file: string; count: number; allowed: number }> = [];
  const fallen: Array<{ file: string; count: number; allowed: number }> = [];
  for (const [file, count] of counts) {
    const allowed = baseline.get(file) ?? 0;
    if (count > allowed) over.push({ file, count, allowed });
  }
  for (const [file, allowed] of baseline) {
    const count = counts.get(file) ?? 0;
    if (count < allowed) fallen.push({ file, count, allowed });
  }
  return { over, fallen };
}

function main(): void {
  const sites = scanAll();
  const baseline = existsSync(BASELINE_FILE) ? parseBaseline(readFileSync(BASELINE_FILE, "utf8")) : new Map();
  if (process.argv.includes("--report")) {
    for (const s of sites) console.log(`  ${s.file}:${s.line}\t${s.what}`);
  }
  if (process.argv.includes("--census")) {
    const counts = new Map<string, number>();
    for (const s of sites) counts.set(s.file, (counts.get(s.file) ?? 0) + 1);
    for (const [f, n] of [...counts].sort()) console.log(`${f} ${n}`);
    return;
  }
  const { over, fallen } = judge(sites, baseline);
  const files = new Set(sites.map((s) => s.file)).size;
  console.log(`check-logic-state: ${sites.length} piece(s) of state on ${files} logic or Api file(s).`);
  let failed = false;
  if (over.length > 0) {
    failed = true;
    console.error(
      `\ncheck-logic-state: state grew on a logic singleton or an Api. A logic singleton is rebuilt on every ` +
        `hot reload and an Api never is: the owner of state is the object whose state it is — a registry Idea, ` +
        `the record class, the host, or a tracked collection (TrackedApi). Name the event that keeps it current:`,
    );
    for (const o of over) {
      console.error(`  ✗ ${o.file}: ${o.count} (allowed ${o.allowed})`);
      for (const s of sites.filter((x) => x.file === o.file)) console.error(`      :${s.line} ${s.what}`);
    }
  }
  if (fallen.length > 0) {
    failed = true;
    console.error(`\ncheck-logic-state: state fell — lower these lines in logic-state-baseline.txt (the baseline only falls):`);
    for (const f of fallen) console.error(`  − ${f.file} ${f.allowed} → ${f.count}`);
  }
  process.exit(failed ? 1 : 0);
}

if (process.argv[1]?.includes("check-logic-state")) main();
