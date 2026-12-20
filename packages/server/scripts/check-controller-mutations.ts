/**
 * ⭐⭐ `lint:controller-mutations` — **a controller asks the object to act;
 * it does not change the world itself.**
 *
 * The owner's brief (controllers-are-io): *"controllers simply do too
 * much."* A controller that calls `stack.setQuantity(…)`, `soil.addN(…)`,
 * `wound.setSeverity(…)` is carrying the act — the rule of what changes,
 * by how much, in which order — in the one layer no other verb, brain or
 * script can reach. The act belongs on the object (a mixin method that
 * returns an outcome), and the controller reads the outcome and words it.
 *
 * **What it counts** (the TypeScript AST), in every controller module
 * (`pack-roots.controllerFiles()`): each call `<receiver>.<name>(…)` whose
 * name is MUTATOR-shaped (`set*`, `add*`, `remove*`, `record*`, `apply*`,
 * `consume*`, … — the `MUTATOR` prefix list below, an uppercase letter
 * following) or is one of the slate's bare state writers (`soil`,
 * `recordHeat`), where the receiver is a world object — i.e. NOT:
 *
 *   - `this` / `super` (the controller's own surface);
 *   - an `*Api` class (orchestration through the gated facade is the
 *     sanctioned path — `ContainmentApi.move`, `StuffApi.destruct`);
 *   - `context` / `ctx` (the dispatch envelope: `ctx.note`);
 *   - the controller's own CLASS — a name bound to `this.constructor`
 *     (`const words = this.constructor as typeof X`, the static-words
 *     pattern a completion must use, controller-liquidity D12) or a class
 *     declared in the same module. A static word method is the
 *     controller's own surface exactly as `this.<method>` is.
 *
 * ⚠ A SHAPE census (docs/lint-family.md § Four ways a census lies, 1): a
 * mutator-named call on a local scene builder counts the same as one on a
 * Stuff. It is the candidate list the burn-down reads, not a disposition.
 *
 * ⭐ Census, then ratchet: the ceiling is this gate's own count; it may
 * fall, never rise.
 */

import { readFileSync } from "fs";
import { resolve } from "path";
import { pathToFileURL } from "url";
import ts from "typescript";
import { controllerFiles, parseTs, ratchet } from "./pack-roots";

export const CONTROLLER_MUTATIONS_CEILING = 133; // paths W3: −3, the `group` controllers write through GroupApi. // money-sweep W4: −1, `rent` no longer puts the boat on hire itself (`HirableMixin.hireOut`). // master merge (privacy-holes): base 136, branch +2, master −1 → 137; privacy-holes: −1, re-pinned at the fallen floor (the inspect/mute wording moved into the model). // broadcast W1 (2026-12-05): +2, a STATED rise by owner ruling — `rodney mark` and `rodney cut` call `host.markMoment(…)`, the body's own outcome-returning act (BroadcastRecordMixin); counted only because `mark` is a mutator prefix. Caller audit: the two new controllers are its only callers. // moderation-go-live W1: −1, the group-DM post moved onto the catalogue (`ChannelCatalogue.postAdHoc`, the fan-out beside its gate). // tropes W4: −1, petting is the animal's own act (`Bonded.pettedBy`). // aether-devices: +1, a STATED rise — `title transfer <good>` (D10) ends in `good.transferChattel(recipient)`, the verb's one act. Caller audit: the parcel arm reaches its act through `ParcelApi.transfer`, the share arm through the cap table; a good has no Api (the object-verbs sweep moved title onto the good), so the act is the good's own sealed method and the refusal (bound, a stack) is its. No other caller added. // controller-liquidity W15 merge: −1, re-pinned at the merged floor. // controller-liquidity W9: −29, the metal chain's writes live in its plans' completions. // controller-liquidity W13: −12, the let, the sale, the stall, the wound records. // controller-liquidity W11: −49 (the mints moved onto the saw, the tree, the stock, the pieces, the garment, the bath, the pit). // controller-liquidity W12: −24 (the hole, the glass, the trap, the deed and the fish answer their verbs). // controller-liquidity W10: −30 (the grind, the breakdown, the cut, the draft, the return). // controller-liquidity W7: −20. // controller-liquidity W3: the shell writes and refusals moved onto their objects. W8: −15

/** Mutator-shaped method names: one of these prefixes, then an uppercase letter. */
const MUTATOR =
  /^(set|add|remove|clear|record|apply|mark|stamp|consume|deposit|withdraw|increment|decrement|reset|grant|revoke|spend|drain|deduct|credit|debit|append|insert|attach|detach|assign|unassign|register|unregister|transfer|split|merge)[A-Z]/;

/** Bare state writers the slate's census named. */
const BARE_WRITERS = new Set(["soil", "recordHeat", "setPathogenLoads"]);

/** Receivers that are not a world object. */
const NOT_WORLD = new Set(["context", "ctx"]);

/** The leftmost identifier of a receiver chain (`a.b().c` → `a`), or the keyword. */
function rootOf(e: ts.Expression): string {
  let x: ts.Expression = e;
  for (;;) {
    if (ts.isPropertyAccessExpression(x) || ts.isElementAccessExpression(x)) x = x.expression;
    else if (ts.isCallExpression(x)) x = x.expression;
    else if (ts.isParenthesizedExpression(x) || ts.isAsExpression(x) || ts.isNonNullExpression(x)) {
      x = x.expression;
    } else break;
  }
  if (x.kind === ts.SyntaxKind.ThisKeyword) return "this";
  if (x.kind === ts.SyntaxKind.SuperKeyword) return "super";
  return ts.isIdentifier(x) ? x.text : "<expr>";
}

/** The names that stand for the module's own controller class (`this.constructor` bindings, declared classes). */
function ownClassNames(sf: ts.SourceFile): Set<string> {
  const own = new Set<string>();
  const visit = (n: ts.Node): void => {
    if (ts.isClassDeclaration(n) && n.name) own.add(n.name.text);
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer) {
      let x: ts.Expression = n.initializer;
      while (ts.isAsExpression(x) || ts.isParenthesizedExpression(x) || ts.isNonNullExpression(x)) x = x.expression;
      if (
        ts.isPropertyAccessExpression(x) &&
        x.name.text === "constructor" &&
        x.expression.kind === ts.SyntaxKind.ThisKeyword
      ) {
        own.add(n.name.text);
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return own;
}

export function mutationsIn(sf: ts.SourceFile): Array<{ call: string; line: number }> {
  const out: Array<{ call: string; line: number }> = [];
  const own = ownClassNames(sf);
  const visit = (n: ts.Node): void => {
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression)) {
      const name = n.expression.name.text;
      if (MUTATOR.test(name) || BARE_WRITERS.has(name)) {
        const root = rootOf(n.expression.expression);
        if (root !== "this" && root !== "super" && !root.endsWith("Api") && !NOT_WORLD.has(root) && !own.has(root)) {
          out.push({
            call: `${root}….${name}(`,
            line: sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1,
          });
        }
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

export function census(): string[] {
  const out: string[] = [];
  for (const c of controllerFiles()) {
    for (const m of mutationsIn(parseTs(c.file, readFileSync(c.file, "utf8")))) {
      out.push(`${c.rel}:${m.line}  ${m.call}`);
    }
  }
  return out;
}

function main(): void {
  const findings = census();
  const ok = ratchet(
    "check-controller-mutations",
    "direct mutator calls on world objects in controllers",
    findings.length,
    CONTROLLER_MUTATIONS_CEILING,
    findings,
    "⭐ Ask the object to act (a mixin method returning an outcome) and word\n" +
      "  the outcome; never change the world from the controller.",
  );
  if (!ok) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main();
}
