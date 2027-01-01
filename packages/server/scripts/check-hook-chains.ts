/**
 * ⭐ `lint:hook-chains` (G7, sweep-2 W5) — **a witness hook is a chain, and
 * every link calls the next.**
 *
 * ## The defect
 *
 * A witness hook (`onDestruct`, `onRestored`, `onTraversed`, …) is answered by
 * every layer that composes a concern — a mixin, its host, the host's
 * subclass. An override that does not call `super.<hook>(…)` silently stops
 * every layer beneath it from hearing the event: `Avatar.onDestruct` never
 * chained, so `Contacts.onDestruct` never ran on a player (#265);
 * `Cartographer.onTraversed` shadowed `Respiration`'s until somebody noticed.
 * A probe through `Base.prototype` is the same hole with extra steps — it
 * runs whatever the probe finds, never what the class chain says — so it
 * does not count as a chain.
 *
 * The second shape is the CALLER: a dispatcher that reads a method by name and
 * asks `typeof fn === 'function'` (`callDestructHook`, `callTraverseHook`)
 * exists only because the hook had no terminal. Give it one and call it.
 *
 * ## What it counts (the TypeScript AST, syntax only)
 *
 * Over the kernel's `src/mud/**` and every capability pack's `source/**`, tests
 * excluded:
 *
 *   1. **The witness hooks are READ from their declarations**: a method whose
 *      doc carries `@hook`, tells its overrides to chain it
 *      (`super.<its own name>(`), and answers nothing (declared `void` /
 *      `Promise<void>`). A VETO hook
 *      (`canDestruct`, `canEvict`, `canEnter`) is not one: an override may
 *      answer for its own class alone. Nothing is listed here: a new witness
 *      declared the same way joins the gate by being written.
 *   2. Every method with a body named for one of them that never calls
 *      `super.<name>(`. The canonical declaration itself is the terminal when
 *      its body does nothing (empty, or only `void x;`). ⭐ And one that chains
 *      only on some paths (a `super` call in a branch, a `return` above it),
 *      or that is a field holding a function (W11).
 *   3. A hook caller: a function that binds `x = <object>[<its own
 *      parameter>]`, asks `typeof x === 'function'`, and calls `x` (directly,
 *      or by `.apply` / `.call`) — or does both in place (`o[hook]?.()`).
 *
 * ⭐ Census, then ratchet (docs/lint-family.md): per SITE
 * (`<hook>:<file>#<class> 1`) and per caller FILE (`caller:<file> count`) in
 * `hook-chains-baseline.txt`. A line may fall, never rise; a rise is its own
 * commit quoting the owner (G10). Counted per hook until 2026-12-29, when one
 * chain mended paid for another broken (sweep-2 audit 3 #12).
 *
 * ⭐ The witnesses themselves are {@link WITNESSES}, checked against what the
 * tree declares, both ways. A hook is known only by its doc, so one whose
 * sentence was reworded used to leave the gate with nothing said: every
 * override of it was free to stop chaining. Now it is a change the gate
 * reports, and the list may lose a name only as a rise does.
 *
 * ⚠ What it cannot see: a chain through a helper method, and a `super` call
 * inside a function handed to somebody else.
 *
 * Usage:
 *   tsx scripts/check-hook-chains.ts            # the gate
 *   tsx scripts/check-hook-chains.ts --report   # every site
 *   tsx scripts/check-hook-chains.ts --census   # baseline lines
 */

import { existsSync, readFileSync } from "fs";
import { dirname, join, relative } from "path";
import { fileURLToPath } from "url";
import ts from "typescript";
import { mudSourceFiles } from "./pack-roots";
import { judge, parseBaseline } from "./check-logic-state";
import { armsOf } from "./check-set-scans";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..", "..");
export const BASELINE_FILE = join(HERE, "hook-chains-baseline.txt");

/** Every witness hook the tree declares, by name. */
export const WITNESSES: readonly string[] = [
  "_noteEmploymentChange", "announceSessionPresence", "comeIntoView", "onBypassed", "onContractSettled",
  "onCoupBegun", "onCreate", "onDefeated", "onDefeatedFoe", "onDestruct", "onDowned", "onEntered",
  "onExchangeResolved", "onExited", "onLinkdead", "onParry", "onPoiseBandChanged", "onRestored",
  "onReturnedToStory", "onSessionEntered", "onStrikeResolved", "onStruck", "onTraversed", "onUnwielded",
  "onWielded", "rebaseClocks",
];

/** One un-chained override or one hook caller. `file` is the baseline key. */
export interface ChainSite {
  /** The baseline key: `<hook>:<file>#<class>`, or `caller:<file>`. */
  file: string;
  /** Where it is, repo-relative. */
  where: string;
  line: number;
  what: string;
}

function methodName(m: ts.MethodDeclaration): string | null {
  return ts.isIdentifier(m.name) || ts.isStringLiteral(m.name) ? m.name.text : null;
}

function docOf(node: ts.Node, sf: ts.SourceFile): string {
  return (ts.getJSDocCommentsAndTags(node) as ts.Node[]).map((d) => d.getText(sf)).join("\n");
}

/** Does this declaration's doc say it is a witness its overrides chain? */
function declaresWitness(m: ts.MethodDeclaration, sf: ts.SourceFile): boolean {
  const name = methodName(m);
  if (!name) return false;
  const doc = docOf(m, sf);
  return doc.includes("@hook") && answersNothing(m) && doc.includes(`super.${name}(`);
}

/**
 * A witness answers nothing: its declared return is `void` or
 * `Promise<void>`. A veto (`VetoResult`), a guard or a value is an ANSWER,
 * and an override may give its own class's alone.
 */
function answersNothing(m: ts.MethodDeclaration): boolean {
  const t = m.type;
  if (!t) return false;
  if (t.kind === ts.SyntaxKind.VoidKeyword) return true;
  return (
    ts.isTypeReferenceNode(t) &&
    t.typeName.getText() === "Promise" &&
    t.typeArguments?.length === 1 &&
    t.typeArguments[0]!.kind === ts.SyntaxKind.VoidKeyword
  );
}

/** A body that does nothing: empty, or only `void x;` statements. */
function isInertBody(body: ts.Block): boolean {
  return body.statements.every(
    (st) => ts.isExpressionStatement(st) && ts.isVoidExpression(st.expression) && ts.isIdentifier(st.expression.expression),
  );
}

function callsSuper(body: ts.Node, name: string): boolean {
  let found = false;
  const visit = (n: ts.Node): void => {
    if (found) return;
    if (
      ts.isCallExpression(n) &&
      ts.isPropertyAccessExpression(n.expression) &&
      n.expression.expression.kind === ts.SyntaxKind.SuperKeyword &&
      n.expression.name.text === name
    ) {
      found = true;
      return;
    }
    ts.forEachChild(n, visit);
  };
  visit(body);
  return found;
}

/**
 * Can the body end before its `super` call? A `return` or a `throw` above it,
 * or a call in an arm that may not run (a branch, a loop, a `catch`, an `&&`,
 * a function handed to somebody), tells the layers beneath only sometimes. (A
 * `return` after the call is the override's own business.)
 */
function chainsSometimes(body: ts.Node, name: string): boolean {
  const calls: ts.Node[] = [];
  const find = (n: ts.Node): void => {
    if (
      ts.isCallExpression(n) &&
      ts.isPropertyAccessExpression(n.expression) &&
      n.expression.expression.kind === ts.SyntaxKind.SuperKeyword &&
      n.expression.name.text === name
    ) {
      calls.push(n);
    }
    ts.forEachChild(n, find);
  };
  find(body);
  const sure = calls.find((c) => armsOf(c, body).length === 0);
  if (!sure) return true;
  let left = false;
  const early = (n: ts.Node): void => {
    if (n !== body && ts.isFunctionLike(n)) return;
    if ((ts.isReturnStatement(n) || ts.isThrowStatement(n)) && n.getStart() < sure.getStart() && !n.getText().includes("super.")) left = true;
    ts.forEachChild(n, early);
  };
  early(body);
  return left;
}

/** The witness hook names one file declares. */
export function witnessesIn(file: string, text: string): Set<string> {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true);
  const out = new Set<string>();
  const visit = (n: ts.Node): void => {
    if (ts.isMethodDeclaration(n) && declaresWitness(n, sf)) out.add(methodName(n)!);
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

/** Every un-chained override of a hook in `witnesses`, and every hook caller, in one file. */
export function scanFile(file: string, text: string, witnesses: ReadonlySet<string>): ChainSite[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true);
  const out: ChainSite[] = [];
  const lineOf = (n: ts.Node): number => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;

  const site = (name: string, n: ts.Node): string => {
    const cls = ts.findAncestor(n, (q) => ts.isClassDeclaration(q) || ts.isClassExpression(q)) as ts.ClassLikeDeclaration | undefined;
    return `${name}:${file}#${cls?.name?.text ?? "<anonymous>"}`;
  };

  const visit = (n: ts.Node): void => {
    // `onDestruct = () => {…}` hides the hook beneath it and can chain nothing.
    if (
      ts.isPropertyDeclaration(n) &&
      n.initializer &&
      (ts.isArrowFunction(n.initializer) || ts.isFunctionExpression(n.initializer)) &&
      witnesses.has(n.name.getText(sf))
    ) {
      const name = n.name.getText(sf);
      out.push({ file: site(name, n), where: file, line: lineOf(n), what: `${name} is a field holding a function — it hides every ${name} beneath it` });
    }
    if (ts.isMethodDeclaration(n) && n.body) {
      const name = methodName(n);
      if (name && witnesses.has(name) && callsSuper(n.body, name) && chainsSometimes(n.body, name)) {
        out.push({
          file: site(name, n),
          where: file,
          line: lineOf(n),
          what: `${name} chains super.${name}() only on some paths — the layers beneath it hear it only sometimes`,
        });
      }
      if (name && witnesses.has(name) && !callsSuper(n.body, name)) {
        // The terminal: on a class with no base (the root — nothing to
        // chain to), or the canonical declaration when it does nothing.
        const cls = n.parent;
        const rootClass =
          (ts.isClassDeclaration(cls) || ts.isClassExpression(cls)) &&
          !(cls.heritageClauses ?? []).some((h) => h.token === ts.SyntaxKind.ExtendsKeyword);
        const terminal = rootClass || (declaresWitness(n, sf) && isInertBody(n.body));
        if (!terminal) {
          out.push({
            file: site(name, n),
            where: file,
            line: lineOf(n),
            what: `${name} does not chain super.${name}() — the layers beneath it never hear it`,
          });
        }
      }
    }
    if (
      (ts.isFunctionDeclaration(n) || ts.isMethodDeclaration(n) || ts.isFunctionExpression(n) || ts.isArrowFunction(n)) &&
      n.body
    ) {
      const params = new Set(n.parameters.map((p) => (ts.isIdentifier(p.name) ? p.name.text : "")).filter(Boolean));
      /** Locals bound to `<object>[<a parameter>]` — a member found by a name handed in. */
      const byName = new Set<string>();
      const probedNames = new Set<string>();
      const calledNames = new Set<string>();
      const bare = (e: ts.Expression): ts.Expression => {
        let q = e;
        while (ts.isParenthesizedExpression(q) || ts.isAsExpression(q) || ts.isNonNullExpression(q)) q = q.expression;
        return q;
      };
      const byParam = (e: ts.Expression): boolean =>
        ts.isElementAccessExpression(e) && ts.isIdentifier(e.argumentExpression) && params.has(e.argumentExpression.text);
      const inner = (c: ts.Node): void => {
        if (c !== n && (ts.isFunctionDeclaration(c) || ts.isFunctionExpression(c) || ts.isArrowFunction(c) || ts.isMethodDeclaration(c))) return;
        if (ts.isVariableDeclaration(c) && ts.isIdentifier(c.name) && c.initializer) {
          const init = bare(c.initializer);
          if (
            ts.isElementAccessExpression(init) &&
            ts.isIdentifier(init.argumentExpression) &&
            params.has(init.argumentExpression.text)
          ) {
            byName.add(c.name.text);
          }
        }
        if (
          ts.isBinaryExpression(c) &&
          (c.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken ||
            c.operatorToken.kind === ts.SyntaxKind.ExclamationEqualsEqualsToken) &&
          [c.left, c.right].some((s) => ts.isStringLiteral(s) && s.text === "function")
        ) {
          for (const side of [c.left, c.right]) {
            if (!ts.isTypeOfExpression(side)) continue;
            const probed = bare(side.expression);
            if (ts.isIdentifier(probed)) probedNames.add(probed.text);
            else if (byParam(probed)) probedNames.add(probed.getText(sf)), byName.add(probed.getText(sf));
          }
        }
        if (ts.isCallExpression(c)) {
          let callee = bare(c.expression);
          if (ts.isPropertyAccessExpression(callee) && ["apply", "call"].includes(callee.name.text)) {
            callee = bare(callee.expression);
          }
          if (ts.isIdentifier(callee)) calledNames.add(callee.text);
          else if (byParam(callee)) {
            const text = callee.getText(sf);
            calledNames.add(text);
            // `o[hook]?.()` probes and calls in one breath.
            if (c.questionDotToken) probedNames.add(text), byName.add(text);
          }
        }
        ts.forEachChild(c, inner);
      };
      inner(n);
      // A hook CALLER finds a member by a name handed in, probes it, and
      // calls it. A reflective accessor read (`get${Cap}` built from a field
      // name) is not a hook and not this gate's.
      if ([...probedNames].some((x) => byName.has(x) && calledNames.has(x))) {
        const label =
          (ts.isFunctionDeclaration(n) || ts.isMethodDeclaration(n)) && n.name ? n.name.getText(sf) : "<anonymous>";
        out.push({
          file: `caller:${file}`,
          where: file,
          line: lineOf(n),
          what: `${label} calls a hook by name through a typeof probe — give the hook a terminal and call it`,
        });
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

/** What the roster and the tree say of each other: a witness gone from its doc, or declared and not on the list. */
export function rosterMisses(declared: ReadonlySet<string>, roster: readonly string[] = WITNESSES): { gone: string[]; unlisted: string[] } {
  return {
    gone: roster.filter((w) => !declared.has(w)),
    unlisted: [...declared].filter((w) => !roster.includes(w)).sort(),
  };
}

/** Every site, files repo-relative. */
export function scanAll(): { sites: ChainSite[]; witnesses: Set<string> } {
  const files = mudSourceFiles()
    .map(({ file }) => file)
    .filter((f) => !f.endsWith(".test.ts"))
    .map((full) => ({ rel: relative(REPO, full).split("\\").join("/"), text: readFileSync(full, "utf8") }));
  const witnesses = new Set<string>();
  for (const f of files) for (const w of witnessesIn(f.rel, f.text)) witnesses.add(w);
  const sites: ChainSite[] = [];
  for (const f of files) sites.push(...scanFile(f.rel, f.text, witnesses));
  return { sites, witnesses };
}

function main(): void {
  const { sites, witnesses } = scanAll();
  if (process.argv.includes("--report")) for (const s of sites) console.log(`  ${s.where}:${s.line}\t${s.what}`);
  if (process.argv.includes("--census")) {
    const counts = new Map<string, number>();
    for (const s of sites) counts.set(s.file, (counts.get(s.file) ?? 0) + 1);
    for (const [k, n] of [...counts].sort()) console.log(`${k} ${n}`);
    return;
  }
  const baseline = existsSync(BASELINE_FILE) ? parseBaseline(readFileSync(BASELINE_FILE, "utf8")) : new Map();
  const { over, fallen } = judge(sites, baseline);
  console.log(
    `check-hook-chains: ${witnesses.size} witness hook(s) declared; ${sites.length} un-chained override(s) or hook caller(s).`,
  );
  let failed = false;
  const roster = rosterMisses(witnesses);
  if (roster.gone.length + roster.unlisted.length > 0) {
    failed = true;
    for (const w of roster.gone) {
      console.error(
        `  ✗ ${w} is a witness no declaration states any more: its doc says \`@hook\` and tells an override to chain ` +
          `\`super.${w}(\`, or no gate watches the ${w} chain. Put the sentence back, or, if the hook is gone, take it off WITNESSES`,
      );
    }
    for (const w of roster.unlisted) console.error(`  ✗ ${w} is a new witness — add it to WITNESSES, so it cannot leave again unsaid`);
  }
  if (over.length > 0) {
    failed = true;
    console.error(
      `\ncheck-hook-chains: a hook chain broke. A witness is answered by every layer that composes a concern; ` +
        `an override calls super.<hook>(…) so the layers beneath it hear it (a Base.prototype probe is not a ` +
        `chain), and a hook with a terminal is called directly, never through a typeof probe:`,
    );
    for (const o of over) {
      console.error(`  ✗ ${o.file}: ${o.count} (allowed ${o.allowed})`);
      for (const s of sites.filter((x) => x.file === o.file)) console.error(`      ${s.where}:${s.line} ${s.what}`);
    }
  }
  if (fallen.length > 0) {
    failed = true;
    console.error(`\ncheck-hook-chains: chains were mended — lower these lines in hook-chains-baseline.txt (the baseline only falls):`);
    for (const f of fallen) console.error(`  − ${f.file} ${f.allowed} → ${f.count}`);
  }
  process.exit(failed ? 1 : 0);
}

if (process.argv[1]?.includes("check-hook-chains")) main();
