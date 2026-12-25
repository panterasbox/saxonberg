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
 *      first argument is `this` or an alias of it (`const self = this`,
 *      `this as unknown as X`);
 *   2. inside the same: `<this or alias> instanceof X`;
 *   3. inside the same: a `===` / `!==` between a string literal and a
 *      `.kind` (or `getKind()`) read whose chain starts at `this` or an
 *      alias — a discriminant on the host's own kind;
 *   4. anywhere: `x instanceof X` where `X` is imported from a module under
 *      `platform/`.
 *
 * ⚠ A branch on ANOTHER object (`MixinApi.isMould(target)`) is not this
 * rule's: that is P11 (the destination decides inside the primitive), and
 * no gate reads it yet.
 *
 * ⭐ Census, then ratchet (docs/lint-family.md): per FILE, in
 * `host-branches-baseline.txt`. A line may fall, never rise; a rise is its
 * own commit quoting the owner (G10).
 *
 * Usage:
 *   tsx scripts/check-host-branches.ts            # the gate
 *   tsx scripts/check-host-branches.ts --report   # every site
 *   tsx scripts/check-host-branches.ts --census   # `file count` lines
 */

import { existsSync, readFileSync } from "fs";
import { dirname, join, relative } from "path";
import { fileURLToPath } from "url";
import ts from "typescript";
import { MUD, packSources, packSrcFiles } from "./pack-roots";
import { judge, parseBaseline } from "./check-logic-state";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..", "..");
export const BASELINE_FILE = join(HERE, "host-branches-baseline.txt");

/** One branch the gate found. */
export interface BranchSite {
  file: string;
  line: number;
  what: string;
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

/** Is this a `.kind` / `getKind()` read? */
function isKindRead(e: ts.Expression): boolean {
  const q = strip(e);
  if (ts.isPropertyAccessExpression(q)) return q.name.text === "kind";
  if (ts.isCallExpression(q) && ts.isPropertyAccessExpression(q.expression)) return q.expression.name.text === "getKind";
  return false;
}

function isStringLit(e: ts.Expression): boolean {
  const q = strip(e);
  return ts.isStringLiteral(q) || ts.isNoSubstitutionTemplateLiteral(q);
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

  /** Inside a mixin class body: `this` or an alias of it. */
  const isSelf = (e: ts.Expression, aliases: ReadonlySet<string>): boolean => {
    const q = strip(e);
    return q.kind === ts.SyntaxKind.ThisKeyword || (ts.isIdentifier(q) && aliases.has(q.text));
  };

  const visit = (n: ts.Node, inMixin: boolean, aliases: Set<string>): void => {
    let mixin = inMixin;
    let al = aliases;
    if (isMixinFactory(n)) {
      mixin = true;
      al = new Set<string>();
    }
    if (mixin && ts.isVariableDeclaration(n) && n.initializer && ts.isIdentifier(n.name)) {
      if (strip(n.initializer).kind === ts.SyntaxKind.ThisKeyword) al.add(n.name.text);
    }
    if (mixin && ts.isCallExpression(n)) {
      const callee = n.expression;
      if (
        ts.isPropertyAccessExpression(callee) &&
        callee.expression.getText(sf) === "MixinApi" &&
        /^(is|has)[A-Z]/.test(callee.name.text) &&
        n.arguments.length > 0 &&
        isSelf(n.arguments[0]!, al)
      ) {
        add(n, `MixinApi.${callee.name.text}(this) — a mixin asking what its host is`);
      }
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
  visit(sf, false, new Set());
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

/** Every site, files repo-relative. */
export function scanAll(): BranchSite[] {
  const out: BranchSite[] = [];
  for (const full of libFiles()) {
    out.push(...scanFile(relative(REPO, full).split("\\").join("/"), readFileSync(full, "utf8")));
  }
  return out;
}

function main(): void {
  const sites = scanAll();
  if (process.argv.includes("--report")) for (const s of sites) console.log(`  ${s.file}:${s.line}\t${s.what}`);
  if (process.argv.includes("--census")) {
    const counts = new Map<string, number>();
    for (const s of sites) counts.set(s.file, (counts.get(s.file) ?? 0) + 1);
    for (const [f, n] of [...counts].sort()) console.log(`${f} ${n}`);
    return;
  }
  const baseline = existsSync(BASELINE_FILE) ? parseBaseline(readFileSync(BASELINE_FILE, "utf8")) : new Map();
  const { over, fallen } = judge(sites, baseline);
  console.log(`check-host-branches: ${sites.length} host-kind branch(es) on ${new Set(sites.map((s) => s.file)).size} lib file(s).`);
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
