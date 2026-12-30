/**
 * check-thin-forwarder — the "don't wrap an object method in an Api"
 * lint.
 *
 * An `Api` / `*Logic` method whose ENTIRE body forwards one of its own
 * parameters' methods adds no orchestration, no security value, no
 * cross-object logic — the caller should call the object directly with
 * its own local `MixinApi.isX` narrowing. See docs/antipatterns.md §
 * Thin Api Wrappers over Object Methods.
 *
 * Flags a method under `api/**` or `obj/api/**` whose body is exactly:
 *   - `return <param>.method(...)`                       (bare forward)
 *   - `<param>.method(...)`                         (bare void forward)
 *   - `if (<cond>) return <trivial>; return <param>.method(...)`
 *                                        (narrow-then-forward-else-default)
 *   - `if (<cond>) return <trivial>; <param>.method(...)`
 *                                              (void-guard-then-forward)
 *   - the same behind one name or several: a body that only hands its
 *     parameters to a function or method in the same file whose own body
 *     is one of these (`return payImpl(payer)`), followed up to four hops
 *     (sweep-2 W11 — an `Impl` was the way past)
 *   - the same as `isX(p) ? p.m() : null`, `isX(p) && p.m()`, `await
 *     p.m()`, and through `const q = p`
 * where `<param>` is one of the method's own parameters, and `<trivial>`
 * is a no-information default (`null` / `undefined` / `[]` / `false` /
 * `true` / `0` / `''`).
 *
 * NOT flagged (by construction):
 *   - The sanctioned facade forward `return logic().m(...)` — `logic()`
 *     is a call, not a parameter.
 *   - A method with a substantive non-forward arm (e.g. a schema-default
 *     fallback) — its body isn't a pure forward.
 *   - `this.x()` / registry (`reg.x()`) forwards — the target isn't a
 *     parameter (the no-logic-registry-tier case is a finalize-checklist
 *     judgment call, not a mechanical lint).
 * ⚠ What it cannot see: a forward with one argument computed or one line
 * of anything else added.
 *
 * Standalone script (the `check-gate-strings` precedent — ESLint 8
 * legacy config can't load a local rule without `--rulesdir`). CI-gating.
 */

import { readdirSync, readFileSync, statSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join, relative } from "path";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const SERVER_SRC = join(here, "..", "src");
const API_ROOTS = [join(SERVER_SRC, "mud", "api"), join(SERVER_SRC, "mud", "platform", "idea", "api")];

/**
 * Sanctioned thin-forward exceptions — a method that genuinely must
 * live on the Api despite reading like a forward (a stable public
 * rename over an internal name, a documented seam). Keep to
 * `file#method` and add a one-line reason in review.
 */
const ALLOWLIST = new Set<string>([
  // (empty — populate as real exceptions are adjudicated)
]);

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

const TRIVIAL_KEYWORDS = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.NullKeyword,
  ts.SyntaxKind.TrueKeyword,
  ts.SyntaxKind.FalseKeyword,
]);

/** A no-information default value (the guard arm of a narrow-then-forward). */
function isTrivial(expr: ts.Expression | undefined): boolean {
  if (!expr) return true; // bare `return;`
  if (TRIVIAL_KEYWORDS.has(expr.kind)) return true;
  if (ts.isIdentifier(expr) && expr.text === "undefined") return true;
  if (ts.isArrayLiteralExpression(expr) && expr.elements.length === 0)
    return true;
  if (ts.isObjectLiteralExpression(expr) && expr.properties.length === 0)
    return true;
  if (ts.isNumericLiteral(expr) && expr.text === "0") return true;
  if (ts.isStringLiteral(expr) && expr.text === "") return true;
  return false;
}

/** Peel what changes nothing about a call: `await`, `void`, `as T`, `!`, parens. */
function peel(e: ts.Expression): ts.Expression {
  let q = e;
  while (
    ts.isAsExpression(q) ||
    ts.isParenthesizedExpression(q) ||
    ts.isNonNullExpression(q) ||
    ts.isSatisfiesExpression(q) ||
    ts.isAwaitExpression(q) ||
    ts.isVoidExpression(q)
  ) {
    q = q.expression;
  }
  return q;
}

/** The functions one file declares, by the name a hop calls them: `payImpl(…)`, `this.pay(…)`, `Foo.pay(…)`. */
export type Hops = ReadonlyMap<string, ts.SignatureDeclaration & { body?: ts.ConciseBody }>;

function hopsOf(sf: ts.SourceFile): Hops {
  const out = new Map<string, ts.SignatureDeclaration & { body?: ts.ConciseBody }>();
  for (const st of sf.statements) {
    if (ts.isFunctionDeclaration(st) && st.name && st.body) out.set(st.name.text, st);
    if (ts.isVariableStatement(st)) {
      for (const d of st.declarationList.declarations) {
        if (ts.isIdentifier(d.name) && d.initializer && (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))) {
          out.set(d.name.text, d.initializer);
        }
      }
    }
    if (ts.isClassDeclaration(st) && st.name) {
      for (const m of st.members) {
        if (!ts.isMethodDeclaration(m) || !m.body) continue;
        const n = m.name.getText(sf);
        out.set(`this.${n}`, m);
        out.set(`${st.name.text}.${n}`, m);
      }
    }
  }
  return out;
}

const NO_HOPS: Hops = new Map();

/**
 * If `stmt` is `return <ident>.method(<args>)` where `<ident>` is a
 * parameter and every `<arg>` is a bare parameter identifier (pass-
 * through, no transform / added args), return the forwarded identifier
 * text; else null. The pass-through check is what excludes an Api
 * method that ADDS behavior via its args (e.g. `forceCommand` →
 * `giver.executeCommand(text, {...opts, forced:true})`) and helpers
 * that transform (`slots.map(s => …)`, `text.replace(re, rep)`).
 */
export function forwardTarget(
  stmt: ts.Statement,
  params: ReadonlySet<string>,
  hops: Hops = NO_HOPS,
  depth = 0,
): string | null {
  if (ts.isReturnStatement(stmt) && stmt.expression) return forwardOf(stmt.expression, params, hops, depth);
  // The void-forward shape: a bare `<param>.m(...)` statement — same antipattern, no return value.
  if (ts.isExpressionStatement(stmt)) return forwardOf(stmt.expression, params, hops, depth);
  return null;
}

function forwardOf(expression: ts.Expression, params: ReadonlySet<string>, hops: Hops, depth: number): string | null {
  const expr = peel(expression);
  // `isX(p) ? p.m() : null` and `isX(p) && p.m()` are the guarded forward on one line.
  if (ts.isConditionalExpression(expr)) {
    if (isTrivial(expr.whenFalse)) return forwardOf(expr.whenTrue, params, hops, depth);
    if (isTrivial(expr.whenTrue)) return forwardOf(expr.whenFalse, params, hops, depth);
    return null;
  }
  if (ts.isBinaryExpression(expr)) {
    const op = expr.operatorToken.kind;
    if (op === ts.SyntaxKind.AmpersandAmpersandToken) return forwardOf(expr.right, params, hops, depth);
    if (op === ts.SyntaxKind.QuestionQuestionToken && isTrivial(expr.right)) return forwardOf(expr.left, params, hops, depth);
    return null;
  }
  if (!ts.isCallExpression(expr)) return null;
  // Pass-through args only: every argument is a bare identifier that is
  // itself a parameter (a subset/reorder of the method's params is
  // fine; anything computed is a transform → not a pure forward).
  const args = expr.arguments.map((a) => peel(a));
  if (!args.every((a): a is ts.Identifier => ts.isIdentifier(a) && params.has(a.text))) return null;

  // ⭐ A hop: the whole body hands its parameters to a function in this
  // file (`return payImpl(payer, amount)`), so read what THAT does.
  const callee = peel(expr.expression);
  const next = hops.get(callee.getText());
  if (next?.body && depth < 4) {
    const names = next.parameters.map((p) => (ts.isIdentifier(p.name) ? p.name.text : ""));
    const target = bodyForward(next.body, new Set(names.filter((n) => n !== "")), hops, depth + 1);
    if (target === null) return null;
    return args[names.indexOf(target)]?.text ?? null;
  }

  if (!ts.isPropertyAccessExpression(callee)) return null;
  // The receiver must be a bare parameter identifier (optionally
  // `param!` / `(param)`). NOT `logic()`, `this`, `reg`, `X.y`.
  if (throughPrivateFace(callee.expression)) return null;
  const recv = peel(callee.expression);
  return ts.isIdentifier(recv) && params.has(recv.text) ? recv.text : null;
}

/**
 * `(handle as InternalHandle).cancel()`, where this file keeps
 * `InternalHandle` to itself: an opaque handle's inside, which no caller can
 * reach directly, so there is nothing to call instead.
 */
function throughPrivateFace(recv: ts.Expression): boolean {
  let q = recv;
  while (ts.isParenthesizedExpression(q) || ts.isNonNullExpression(q)) q = q.expression;
  if (!ts.isAsExpression(q) || !ts.isTypeReferenceNode(q.type)) return false;
  const name = q.type.typeName.getText();
  return q.getSourceFile().statements.some(
    (st) =>
      (ts.isInterfaceDeclaration(st) || ts.isTypeAliasDeclaration(st)) &&
      st.name.text === name &&
      !st.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword),
  );
}

/** `if (<cond>) return <trivial>;`, braced or not, with no else. */
function isGuard(st: ts.Statement): boolean {
  if (!ts.isIfStatement(st) || st.elseStatement) return false;
  const then = ts.isBlock(st.thenStatement) && st.thenStatement.statements.length === 1 ? st.thenStatement.statements[0]! : st.thenStatement;
  return ts.isReturnStatement(then) && isTrivial(then.expression);
}

/** The parameter a whole body forwards to: guards, then one forward (`const p = <param>;` renames are read through). */
function bodyForward(body: ts.ConciseBody, params: ReadonlySet<string>, hops: Hops, depth: number): string | null {
  if (!ts.isBlock(body)) return forwardOf(body, params, hops, depth);
  const names = new Set(params);
  const renamed = new Map<string, string>();
  const rest = body.statements.filter((st) => {
    if (!ts.isVariableStatement(st)) return true;
    for (const d of st.declarationList.declarations) {
      const from = d.initializer ? peel(d.initializer) : undefined;
      if (!ts.isIdentifier(d.name) || !from || !ts.isIdentifier(from) || !names.has(from.text)) return true;
      names.add(d.name.text);
      renamed.set(d.name.text, renamed.get(from.text) ?? from.text);
    }
    return false;
  });
  if (rest.length === 0 || !rest.slice(0, -1).every(isGuard)) return null;
  const target = forwardTarget(rest[rest.length - 1]!, names, hops, depth);
  return target === null ? null : (renamed.get(target) ?? target);
}

export interface Finding {
  file: string;
  line: number;
  cls: string;
  method: string;
  target: string;
}

/**
 * Scan one file's source for thin-forwarder findings (pure — exported
 * so the fixture test can assert the lint FIRES; the
 * shipped-broken-gate clause).
 */
export function scanSource(file: string, source: string): Finding[] {
  const findings: Finding[] = [];
  const sf = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.ES2022,
    /* setParentNodes */ true,
    ts.ScriptKind.TS
  );

  const hops = hopsOf(sf);
  const visit = (node: ts.Node): void => {
    // Only PUBLIC methods of an `*Api` / `*Logic` class — the Api
    // surface. Module-private free functions and `private` helpers are
    // internal plumbing, not the "wrap an object method in an Api"
    // antipattern.
    const isPublicApiMethod =
      ts.isMethodDeclaration(node) &&
      node.parent &&
      ts.isClassDeclaration(node.parent) &&
      !!node.parent.name &&
      /(?:Api|Logic)$/.test(node.parent.name.text) &&
      !ts.isPrivateIdentifier(node.name) &&
      !node.modifiers?.some(
        (m) =>
          m.kind === ts.SyntaxKind.PrivateKeyword ||
          m.kind === ts.SyntaxKind.ProtectedKeyword
      );
    if (isPublicApiMethod && node.body && ts.isBlock(node.body)) {
      const params = new Set<string>();
      for (const p of node.parameters) {
        if (ts.isIdentifier(p.name)) params.add(p.name.text);
      }
      const target = bodyForward(node.body, params, hops, 0);

      if (target !== null) {
        const cls =
          ts.isMethodDeclaration(node) &&
          node.parent &&
          ts.isClassDeclaration(node.parent) &&
          node.parent.name
            ? node.parent.name.text
            : "<fn>";
        const method =
          node.name && ts.isIdentifier(node.name) ? node.name.text : "<anon>";
        const key = `${relative(SERVER_SRC, file)}#${method}`;
        if (!ALLOWLIST.has(key)) {
          const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
          findings.push({ file, line: line + 1, cls, method, target });
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return findings;
}

function main(): void {
  const files: string[] = [];
  for (const root of API_ROOTS) walk(root, files);

  const findings: Finding[] = [];
  for (const file of files) {
    findings.push(...scanSource(file, readFileSync(file, "utf8")));
  }

  if (files.length === 0) {
    console.error(`check-thin-forwarder: no api/ file found under ${API_ROOTS.join(", ")} — nothing was checked`);
    process.exit(1);
  }
  report(findings, files.length);
}

function report(findings: Finding[], fileCount: number): void {
  if (findings.length > 0) {
    console.error(
      `check-thin-forwarder: ${findings.length} Api/Logic method${
        findings.length === 1 ? "" : "s"
      } that only forward a parameter's method (call the object directly ` +
        `with local narrowing — see docs/antipatterns.md § Thin Api ` +
        `Wrappers over Object Methods):`
    );
    for (const f of findings) {
      console.error(
        `  ${relative(join(SERVER_SRC, ".."), f.file)}:${f.line}  ` +
          `${f.cls}.${f.method}() → ${f.target}.…()`
      );
    }
    process.exit(1);
  }

  console.log(
    `check-thin-forwarder: no parameter-forwarding Api/Logic methods ` +
      `(${fileCount} api/ files scanned).`
  );
}

if (process.argv[1] && /check-thin-forwarder\.ts$/.test(process.argv[1])) {
  main();
}
