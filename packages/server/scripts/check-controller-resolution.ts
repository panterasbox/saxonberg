/**
 * check-controller-resolution (`lint:controller-resolution`) — ⭐⭐ **a
 * controller's targets are ARGUMENTS, not searches.**
 *
 * Two counts over every controller module (`pack-roots.controllerFiles()`
 * — the kernel's, every pack's, the domain-local ones at
 * `<pack>/source/<locality>/idea/cmd/`, and the `*Controller.ts` bases):
 *
 *   1. **Instrument hunts** — the original `lint:instrument-args` rule,
 *      absorbed whole (controllers-are-io W0, D26): a walk over the
 *      actor's surroundings narrowed by a type test. Everything below this
 *      header up to `SELF_RESOLUTION` is that gate, unchanged in what it
 *      asserts.
 *   2. **Self-resolution** (census, then ratchet) — a controller resolving
 *      its own target instead of reading a view arg: a call to `MqlApi.*`,
 *      `StuffApi.find*` / `StuffApi.singleton`, or `.getContents()`
 *      anywhere in a controller. ⚠ A shape census — `getContents()` on an
 *      object the controller was handed (the sanctioned ask-the-owner rung)
 *      counts the same; it is the burn-down's candidate list. W2's
 *      resolution work lowers it.
 *
 * ## Instrument hunts — an instrument is an ARGUMENT, not a search
 *
 * ## The defect
 *
 * A controller needs the thing the verb acts *with* — the stones, the
 * furnace, the clamp, the counter — and hunts for it: walk the room's
 * contents (or the actor's), narrow by type, take the first hit.
 *
 * ```typescript
 * // BAD — the controller re-deriving what the binder already resolves
 * const mill = room.getContents().find((c) => c instanceof GristMill);
 * ```
 *
 * The house style is to **declare it** on the view, with an MQL default,
 * and read it off the model. `buy.yaml` says so in a comment left by
 * whoever fixed it there:
 *
 * > *WHERE you are buying from, DECLARED rather than re-derived. The
 * > controller used to hunt for a counter itself; now the binder resolves
 * > it like any other object and the controller just reads it.*
 *
 * ```yaml
 * - name: mill
 *   type: object
 *   required: false
 *   prepositions: [at, with]
 *   default: "reachable:[mixin.ComminutingMixin]"
 *   scope: ["reachable"]
 *   requires: [ComminutingMixin]
 * ```
 *
 * ## ⭐ Why it is worth a gate — two costs, and the second is silent
 *
 * **1. The instrument becomes unaddressable.** A room with a hand quern
 * *and* a water mill hands you whichever the walk hits first, and no
 * sentence a player can type changes it. A declared arg gets
 * `mill the wheat at the quern` for free.
 *
 * **2. ⚠⚠ The walk almost always narrows on a CLASS, and a class is the
 * wrong question.** This is what the gate really exists for.
 * `ComminutingMixin` is kernel substrate for exactly one reason — the
 * metal chain's stamp mill is its second consumer, in a pack with no
 * ancestor in common — so `instanceof GristMill` would have silently
 * refused to find the very thing the mixin was lifted to the kernel
 * *for*. The mixin query finds both; the class check finds one and says
 * nothing about the other.
 *
 * ## ⚠ What this is NOT, and why `lint:world-scan` did not catch it
 *
 * These walks are **bounded** — one room, one inventory — so the
 * world-scan gate has nothing to fire on and is right not to. This is a
 * different rule: not *"you may not be handed the world"* but
 * ***"resolution belongs to the binder."***
 *
 * So the gate is deliberately narrow. It fires only where **both** hold:
 *
 *   - the receiver is the actor or their surroundings (`giver`, `room`,
 *     `location`, a `getContainer()` call…) — never an object the
 *     controller was already handed;
 *   - the predicate is a **type test** (`instanceof X` or
 *     `MixinApi.isX`) — the signature of *finding a kind of thing*
 *     rather than reading a known one.
 *
 * Asking an object you already hold for its own contents is the
 * `ask-the-owner` rung and is always fine: `pit.getContents()` for the
 * charge inside the clamp, `furnace.getContents()` for what is in the
 * fire, `counter.getContents()` for what is on the shelf.
 *
 * ⭐⭐ **Census, then ratchet** (docs/lint-family.md). The count below is
 * what shipped the day this landed; it may fall and must never rise.
 * Each one is a view that wants an arg.
 */

import { readFileSync } from 'fs';
import { relative, resolve, dirname } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import ts from 'typescript';
import { controllerFiles, parseTs, ratchet } from './pack-roots';

const SERVER_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO_ROOT = resolve(SERVER_ROOT, '../..');

/**
 * ⭐⭐⭐ **Zero, and the ratchet is closed.** No shipped controller hunts
 * for an instrument any more.
 *
 * The census landed at 14 and the same build drove it out, in three
 * kinds of fix — worth recording, because each one names a different
 * thing that was missing:
 *
 *   1. **Five** were expressible all along. `check` and `consign`
 *      hand-rolled a keyword match against inventory — the binder's own
 *      job — three lines below a comment saying the *rack* was "bound
 *      by the view, not hunted for here". `char`, `stake` and `smelt`
 *      wanted a fixture by class or mixin.
 *   2. ⭐ **Seven** needed a word the query language did not have. Every
 *      one asked *"which thing here can do job Y"* and the bracket
 *      vocabulary had only kinds of thing, so `[capability.X]` was
 *      added to close them. Before it, declaring an arg would have
 *      bound any tool at all and then failed the verb's own check —
 *      the "fix" would have been a regression.
 *   3. ⭐⭐ **Two** needed a different SHAPE of arg. `scry`'s instrument
 *      was an option (no `default:`), and its walk did something a
 *      singular arg could not survive: try each candidate until one can
 *      reach *this* target. `type: objects` keeps both — the binder
 *      resolves every candidate, the controller asks each about the
 *      pair.
 *
 *   4. ⭐⭐⭐ **Twenty-six more were hiding behind a base class.** The day
 *      after the ratchet closed at zero, a design conversation about the
 *      capability vocabulary found `ManualBuildController.findCapability`
 *      and `findBuildVessel`: the same walk, hoisted into the shared
 *      base so that 24 controllers across seven packs hunted through a
 *      method call the census could not see — plus five more that had
 *      spread the surroundings into an accumulator instead of looping
 *      (`eat`'s cutlery, `wash`'s water, `dye`'s bath, `butcher`'s
 *      blade and block, `measure figure`'s book). The gate learned the
 *      accumulator shape, the count went 0 → 13 → 0, and the fix was
 *      the same each time: a plural arg with a default, and the
 *      controller narrowing on the one thing no predicate asks (best
 *      rate, clean, holds water, holds dyestuff, bladed).
 *
 *      ⚠⚠ And it found a shipped defect the walk had been covering:
 *      `hammer ingot` had ALWAYS been refused (`requires: DurableMixin`,
 *      which no Ingot satisfies) — the verb only ever ran through the
 *      fallback walk, which the wire suite triggered by naming a word
 *      that matched nothing. A hunt is not just unaddressable; it hides
 *      the view being wrong.
 *
 * ⭐ Which is the general lesson this file would offer the next reader:
 * when resolution looks like it has to live in a controller, the honest
 * question is usually *what can the view not say yet* — a missing atom,
 * or a plural — rather than *this one is special*. And a ratchet at zero
 * is only as honest as the shapes it knows.
 *
 * ⚠ A controller may still narrow on STATE after the binder resolves
 * identity: `bake` checks lit + fueled, `sharpen` checks unbroken,
 * `scry` checks reach. No predicate expresses those, and pretending one
 * could would be the worse lie. This gate does not fire on them,
 * because the walk is what it watches for, not the check.
 */
/**
 * ⭐⭐ **Nine, and every one of them is a platform `measure` read.**
 *
 * The ratchet stood at zero for a month while these nine hunted, because
 * they hunt through an ALIAS (see `ALIAS_DECL`) and the gate only knew
 * the inline chain. The instrumentation build widened the matcher first
 * — census, then ratchet — so that the number tells the truth *before*
 * the build that drives it to zero touches a line of it.
 *
 * The census, all in `platform/idea/cmd/perception/`:
 *
 *   1. `MeasureAtmosphereController`  — `instanceof GasAnalyzer`
 *   2. `MeasureShadowController`      — `instanceof Photometer`
 *   3. `MeasureTemperatureController` — `instanceof Thermometer`
 *   4. `MeasureGravityController`     — `instanceof GravityMeter`
 *   5. `MeasurePressureController`    — `instanceof Barometer`
 *   6. `MeasureDensityController`     — `instanceof Hydrometer`
 *   7. `MeasureHumidityController`    — `instanceof Hygrometer`
 *   8. `MeasureAltitudeController`    — `instanceof Altimeter`
 *   9. `MeasureAltitudeController`    — `instanceof Sextant` (the body arm)
 *
 * ⚠⚠ And the walk was hiding the same class of defect it hid for
 * `hammer ingot`: narrowing on the CLASS meant no other object could
 * ever serve as a thermometer, so the instrument was unaddressable AND
 * unextendable — a second maker's thermometer would have been refused by
 * a read that never asked what the thing could *do*. The instrumentation
 * build replaces all nine with a declared `tool` arg narrowed by
 * capability, and lowers this to 0.
 */
/*
 * ⭐ 9 → 1 (the carcass chain, 2026-10-04). Nothing in this build created
 * a bespoke resolution — the gate has simply been below its ceiling since
 * the instrumentation build landed and said so on every run, and a
 * ratchet that nobody lowers stops being a ratchet. Every new instrument
 * arg in this build is DECLARED (`tan`'s pit, `grind`'s stones, `dip`'s
 * pot), which is what kept it there.
 */
/*
 * ⚠ 1 → 4 (controllers-are-io W0) is the CENSUS widening, not the
 * population growing: the gate read only `src/idea/cmd/` in each pack, and
 * the shared `controllerFiles()` reaches the domain-local controllers and
 * the `*Controller.ts` bases it never saw (docs/lint-family.md § Four ways
 * a census lies — a census is only as honest as what it reads). The three
 * it found: `UnprovisionController` (duncan-hall) and `UnleaseController`
 * (mayfield-row) walk the room for occupants by type, and the kernel base
 * `CommandController` spreads the giver's contents into a candidate list.
 * The fourth is the one it already held (`AssayController`).
 */
export const BESPOKE_RESOLUTION_CEILING = 0; // size-and-carrying finalize: the last bespoke resolution is gone. // controller-liquidity W13: pinned to the measured floor.

/**
 * ⭐ Self-resolution — the census-then-ratchet half (controllers-are-io
 * W0). Pinned at this gate's own W0 count; may fall, never rise.
 */
// ⚠ 107 → 108 (controller-liquidity W4, D8c) — a RISE, with its caller
// audit: the one new site is `CommandController.pickByWords`, the base's
// answer to an object's `ActChoices` by the player's words (`admits` = the
// object's own choices; it addresses nothing the object did not offer). Its
// one caller is `HarvestController.choose` (`stand-or-labeled`), replacing
// `Growing.harvestPlanFor`'s substring match on `typed` — resolution moved
// OUT of the model into MQL. No controller surface the gate protects grew.
// 108 → 105 (green after W2/W4/W6): sites W2 and W6 moved onto the model.
export const SELF_RESOLUTION_CEILING = 74; // religion (owner, 2026-12-30): +1, `ReadController.wordsNaming` — not a target resolved again: it asks whether a book's own word finds that book and nothing else, before a button shows it. One caller, `read`'s reading page. // which: −1, contacts add reads the built-in ~ words off BuiltinRelations rather than resolving `me:~`. // soak repair (#150): −1, drop filters against the carried set, not its own getContents(). // aether-devices: −1, the dm/reply MQL search for a comms app is gone (comms is the person's). // size-and-carrying finalize run 16: −3 (shoot, feed and the two-leg pool read the carried tree where it sits). // load-on-use W3: −1 (the dye act no longer stands its dyestuff catalogue up by hand). // controller-liquidity W13: −12 (pinned to the measured floor with every lane's tree in), the stalls fixture is a bound arg; the warrens let themselves. // controller-liquidity W11: −1 (the print view binds what it prints). // controller-liquidity W12: −4 (the pilot, the hole, the gather bound by their views). // controller-liquidity W10: −7 (draft, return, breed, plow, mill). // controller-liquidity W7: −1.

/**
 * ⭐ Raw re-reads (naming overhaul D-C10, count 3) — a bound argument's
 * `.raw` read anywhere but a refusal's facts or an echo. The binder already
 * resolved the words; reading them again is a second resolution (`buy`'s
 * `counter.raw` sniff). Measured at C0 (2026-11-21).
 */
export const RAW_REREAD_CEILING = 0;

/**
 * ⭐ Via reads and word work (naming overhaul D-C10, count 4) — a `.via` read
 * of anything but a declared facet (`detailPath`, `bulk`, `region`,
 * `relation`) or through `MqlApi.effectiveTarget`, and a model string
 * lower-cased in a controller. Measured at C0 (2026-11-21).
 */
export const VIA_AND_WORDS_CEILING = 0; // naming overhaul C6: −9, the vocabularies became enums and the controller leftovers name through the rule. C3: −4, the reading, cast and record words go through the rule.

/** The `via` facets a controller may read (`MqlMatchVia`). */
const DECLARED_FACETS = new Set(['detailPath', 'bulk', 'region', 'relation']);

/** The calls a `.raw` read may sit inside: a refusal's facts, an echo. */
const ECHO_CALLS = new Set(['refuse', 'fail', 'reject', 'notFound', 'note', 'send', 'toSelf', 'compose', 'fromMarkup', 'escape']);

/** A truthiness test — `if (x.raw)`, `a && x.raw`, `!x.raw` — asks whether anything was typed. */
function isTruthTest(node: ts.Node): boolean {
  const p = node.parent;
  if (!p) return false;
  if (ts.isPrefixUnaryExpression(p) && p.operator === ts.SyntaxKind.ExclamationToken) return true;
  if (ts.isIfStatement(p) && p.expression === node) return true;
  if (ts.isConditionalExpression(p) && p.condition === node) return true;
  if (ts.isBinaryExpression(p) && [ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken].includes(p.operatorToken.kind)) {
    return isTruthTest(p) || ts.isIfStatement(p.parent) || ts.isConditionalExpression(p.parent);
  }
  return false;
}

function inEcho(node: ts.Node): boolean {
  for (let p: ts.Node | undefined = node.parent; p; p = p.parent) {
    if (ts.isNewExpression(p) && ts.isIdentifier(p.expression) && p.expression.text === 'Refusal') return true;
    if (ts.isTaggedTemplateExpression(p) || ts.isTemplateExpression(p)) return true;
    if (ts.isCallExpression(p)) {
      const callee = p.expression;
      const name = ts.isPropertyAccessExpression(callee) ? callee.name.text : ts.isIdentifier(callee) ? callee.text : '';
      if (ECHO_CALLS.has(name)) return true;
    }
    if (ts.isStatement(p) || ts.isFunctionLike(p)) return false;
  }
  return false;
}

/**
 * A `.raw` held in a variable (`const raw = model.x?.raw ?? ''`) whose
 * every later use is an echo or a refusal's facts — quoting the player,
 * not re-resolving their words.
 */
function onlyEchoed(node: ts.Node, sf: ts.SourceFile): boolean {
  let p: ts.Node = node;
  while (p.parent && !ts.isVariableDeclaration(p.parent) && !ts.isStatement(p.parent)) p = p.parent;
  const decl = p.parent;
  if (!decl || !ts.isVariableDeclaration(decl) || !ts.isIdentifier(decl.name)) return false;
  const name = decl.name.text;
  let scope: ts.Node | undefined = decl;
  while (scope && !ts.isFunctionLike(scope) && !ts.isSourceFile(scope)) scope = scope.parent;
  if (!scope) return false;
  const uses: ts.Identifier[] = [];
  const walk = (x: ts.Node): void => {
    if (
      ts.isIdentifier(x) && x.text === name && x !== decl.name &&
      !(ts.isPropertyAccessExpression(x.parent) && x.parent.name === x)
    ) {
      uses.push(x);
    }
    ts.forEachChild(x, walk);
  };
  walk(scope);
  // Uses that only test whether anything was typed (`if (!raw)`) are not
  // a resolution either.
  const benign = (u: ts.Identifier): boolean => inEcho(u) || isTruthTest(u);
  void sf;
  return uses.length > 0 && uses.every(benign);
}

/** Is this node lowered / compared / tested where it stands (one step up its chain)? */
function workedHere(n: ts.Node): boolean {
  let x: ts.Node = n;
  // Climb the `.trim()` / `?? ''` / `String(…)` / parens wrappers.
  for (;;) {
    const p = x.parent;
    if (!p) return false;
    if (ts.isPropertyAccessExpression(p) && p.expression === x) {
      const name = p.name.text;
      if (['toLowerCase', 'toLocaleLowerCase', 'includes', 'startsWith', 'endsWith', 'indexOf', 'match', 'replace', 'split'].includes(name)) return true;
      x = p;
      continue;
    }
    if (ts.isCallExpression(p) && p.expression === x) { x = p; continue; }
    if (ts.isParenthesizedExpression(p) || ts.isNonNullExpression(p) || ts.isAsExpression(p)) { x = p; continue; }
    if (ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken) { x = p; continue; }
    if (ts.isCallExpression(p) && ts.isIdentifier(p.expression) && p.expression.text === 'String') { x = p; continue; }
    if (ts.isBinaryExpression(p) && [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken].includes(p.operatorToken.kind)) {
      // `x.trim() === ''` asks whether anything was typed — not a resolution.
      const other = p.left === x ? p.right : p.left;
      return !((ts.isStringLiteral(other) && other.text === '') || ts.isNumericLiteral(other) || other.kind === ts.SyntaxKind.NullKeyword);
    }
    if (ts.isCallExpression(p) && ts.isPropertyAccessExpression(p.expression) && ['test', 'exec'].includes(p.expression.name.text)) return true;
    return false;
  }
}

/** A `.raw` worked on in the controller — directly, or through the variable holding it. */
function reResolved(node: ts.Node, sf: ts.SourceFile): boolean {
  if (workedHere(node)) return true;
  // Follow a variable only when it holds the RAW itself (through `.trim()`,
  // `?? ''`, `String(…)`), never one holding something computed FROM it.
  let p: ts.Node = node;
  for (;;) {
    const up: ts.Node | undefined = p.parent;
    if (!up) break;
    const wraps =
      (ts.isPropertyAccessExpression(up) && up.expression === p) ||
      (ts.isCallExpression(up) && (up.expression === p || (ts.isIdentifier(up.expression) && up.expression.text === 'String'))) ||
      ts.isParenthesizedExpression(up) || ts.isNonNullExpression(up) || ts.isAsExpression(up) ||
      (ts.isBinaryExpression(up) && [ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken].includes(up.operatorToken.kind));
    if (!wraps) break;
    p = up;
  }
  const decl = p.parent;
  if (!decl || !ts.isVariableDeclaration(decl) || !ts.isIdentifier(decl.name)) return false;
  const name = decl.name.text;
  let scope: ts.Node | undefined = decl;
  while (scope && !ts.isFunctionLike(scope) && !ts.isSourceFile(scope)) scope = scope.parent;
  let hit = false;
  const walk = (x: ts.Node): void => {
    if (hit) return;
    if (ts.isIdentifier(x) && x.text === name && x !== decl.name && !(ts.isPropertyAccessExpression(x.parent) && x.parent.name === x) && workedHere(x)) hit = true;
    else ts.forEachChild(x, walk);
  };
  if (scope) walk(scope);
  void sf;
  return hit;
}

/** Counts 3 and 4 over one controller module. */
export function bindingRereadsIn(src: string, file = '/x.ts'): { raw: number[]; via: number[] } {
  const sf = parseTs(file, src);
  const raw: number[] = [];
  const via: number[] = [];
  const lineOf = (n: ts.Node): number => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
  const visit = (node: ts.Node): void => {
    if (ts.isPropertyAccessExpression(node)) {
      const prop = node.name.text;
      // ⭐ A `.raw` RE-RESOLVED here — lowered, compared, regex- or
      // substring-tested in the controller (directly, or through the
      // variable that holds it). Handing the words to the object's own
      // naming method (`groundRefusal(raw)`, `planWork(what)`) is the D-C4
      // holder shape and is not counted; nor is an echo or a typed-or-not test.
      if (prop === 'raw' && !inEcho(node) && !isTruthTest(node) && reResolved(node, sf)) raw.push(lineOf(node));
      // ⭐ An UNDECLARED facet read off a bound arg's `.via`
      // (`model.x.via.weird`). The whole `.via` handed to the object that
      // reads its own facets (`BulkableApi.slotFor(target, via)`) is fine.
      if (prop === 'via' && /\bmodel\b/.test(node.expression.getText(sf))) {
        const parent = node.parent;
        const facet = ts.isPropertyAccessExpression(parent) && parent.expression === node ? parent.name.text : null;
        if (facet !== null && !DECLARED_FACETS.has(facet)) via.push(lineOf(node));
      }
      // A model string lower-cased: `model.x.toLowerCase()` / `String(model.x).toLowerCase()`.
      if (prop === 'toLowerCase' && /\bmodel\.\w+/.test(node.expression.getText(sf))) via.push(lineOf(node));
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return { raw: [...new Set(raw)], via: [...new Set(via)] };
}

/** A controller resolving its own target: the MQL facade, a store find, a contents walk. */
const SELF_RESOLUTION =
  /\bMqlApi\.[A-Za-z]\w*\s*\(|\bStuffApi\.(?:find\w*|singleton)\s*\(|\.getContents\(\)/g;

/** Every self-resolution site in one (comment-stripped) controller module. */
export function selfResolutionsIn(src: string): Array<{ line: number; text: string }> {
  const out: Array<{ line: number; text: string }> = [];
  const lines = stripComments(src).split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    for (const m of lines[i]!.matchAll(SELF_RESOLUTION)) {
      out.push({ line: i + 1, text: m[0] });
    }
  }
  return out;
}

/**
 * Receivers that mean *the actor, or the world around them*. A walk over
 * one of these is a search; a walk over anything else is an object
 * answering about itself, which is the sanctioned rung.
 */
const SURROUNDINGS = new Set([
  'giver',
  'actor',
  'commandGiver',
  'room',
  'loc',
  'location',
  'place',
  'where',
  'here',
  'scope',
  'env',
  'environment',
  'container',
  'holder',
  'surroundings',
]);

/**
 * A predicate that asks *what KIND is this* rather than reading it.
 *
 * ⚠ It must be applied to the **candidate**, never to the receiver. The
 * first cut of this gate matched anywhere in a three-line window, so the
 * near-universal guard
 *
 * ```typescript
 * if (!MixinApi.isContainer(giver)) return null;
 * for (const item of giver.getContents()) { …read its contents… }
 * ```
 *
 * read as a type-narrowed search and produced a third of the census as
 * false positives. A gate that cries wolf teaches people to ignore it,
 * which is the mirror of the failure this family already knows (gates
 * that ship broken and silently pass).
 */
const TYPE_TEST = /instanceof\s+[A-Z]|MixinApi\.is[A-Z]|\bis[A-Z]\w*\s*\(/;

/** `for (const <name> of <recv>.getContents())` — the loop form. */
const FOR_WALK =
  /for\s*\(\s*const\s+([A-Za-z_$][\w$]*)\s+of\s+([^)]*?)\.getContents\(\)/;

/** `<recv>.getContents().find(…)` / `.filter(…)` — the inline form. */
const CHAIN_WALK = /\.getContents\(\)\s*(?:as[^;]*?)?\.(find|filter|some)\(/;

/**
 * `candidates.push(...<recv>.getContents())` — the ACCUMULATOR form.
 *
 * ⚠⚠ The first cut of this gate did not know this shape, and it hid the
 * biggest offender in the tree: `ManualBuildController.findCapability`
 * gathered the actor's kit and the room into one array, then ranked it
 * by type test and rate — a walk in every respect, hoisted into a base
 * class so that **fourteen** controllers across six packs hunted for
 * their instrument through one method the census could not see. The
 * ratchet read zero while the pattern was at its widest.
 *
 * The lesson is the one `lint:family` already carries: a gate that
 * reads zero is only as honest as the shapes it knows. A spread of
 * surroundings into a list is a walk; what the list is then filtered by
 * is read from the lines that follow.
 */
const SPREAD_WALK = /\.\.\.\s*([^)]*?)\.getContents\(\)/;

/**
 * `const NAME = <recv>.getContents()` … `NAME.some(x => x instanceof T)` —
 * the ALIAS form.
 *
 * ⚠⚠ **This is the shape that made the ratchet read zero while nine
 * shipped reads hunted.** Every platform `measure` controller does the
 * same three lines:
 *
 * ```typescript
 * const inv = MixinApi.isContainer(giver)
 *   ? (giver as Stuff & Container).getContents()
 *   : [];
 * if (!inv.some((i) => i instanceof GasAnalyzer)) { …refuse… }
 * ```
 *
 * It is `CHAIN_WALK` with a name in the middle. The chain matcher wants
 * the walk and the predicate on one statement, and the ternary breaks
 * the statement in two — so a walk that is *more* explicit about what it
 * is doing read as no walk at all.
 *
 * ⭐ The lesson is `SPREAD_WALK`'s, a second time: **a ratchet at zero is
 * only as honest as the shapes it knows**, and the shapes it does not
 * know are found by reading code, never by watching the number. The
 * census this taught it is the nine below.
 */
const ALIAS_DECL =
  /(?:const|let)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]*?)?=\s*[^;]*?\.getContents\(\)/;

/** How far below an alias declaration its search may sit. */
const ALIAS_WINDOW = 12;

interface Finding {
  file: string;
  line: number;
  text: string;
}

/**
 * Strip comments so a doc block describing the defect is not the defect.
 *
 * ⚠ **Line-count preserving**, and that is not a nicety: collapsing a
 * block comment to one space shifts every line number after it, so the
 * gate reports a real finding at a line that has nothing to do with it —
 * which is worse than no line number, because it sends the reader to an
 * innocent piece of code and invites them to call the gate wrong.
 */
function stripComments(src: string): string {
  const blank = (m: string): string => m.replace(/[^\n]/g, ' ');
  return src
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .replace(/\/\/[^\n]*/g, blank);
}

/**
 * The receiver of a `.getContents()` call — the identifier immediately
 * before it, or `'<expr>'` when the call hangs off an expression (which
 * `getContainer()` does, and which counts as surroundings).
 */
function receiverOf(window: string): string {
  const call = /([A-Za-z_$][\w$]*)\s*(?:as[^)]*\))?\s*\.getContents\(\)/.exec(
    window,
  );
  if (call) return call[1]!;
  if (/getContainer\(\)[^;]*\.getContents\(\)/.test(window)) return '<expr>';
  return '';
}

/**
 * The list a spread lands in — `NAME.push(...x.getContents())` or
 * `const NAME: Stuff[] = [...x.getContents()]`.
 */
function accumulatorOf(statement: string): string {
  const push = /([A-Za-z_$][\w$]*)\.push\(\s*\.\.\./.exec(statement);
  if (push) return push[1]!;
  const lit = /(?:const|let)\s+([A-Za-z_$][\w$]*)[^=]*=\s*\[\s*\.\.\./.exec(
    statement,
  );
  return lit ? lit[1]! : '';
}

/**
 * Whether the gathered list is then hunted through for a KIND — a loop
 * whose variable is type-tested, an inline find/filter with a type test,
 * or the list returned bare for a caller to do the same.
 */
function searchesAccumulator(after: string, acc: string): boolean {
  const loop = new RegExp(`for\\s*\\(\\s*const\\s+([A-Za-z_$][\\w$]*)\\s+of\\s+${acc}\\b`).exec(
    after,
  );
  if (loop) {
    const v = loop[1]!;
    const aboutVar = new RegExp(
      `(instanceof\\s+[A-Z]|MixinApi\\.is[A-Z]\\w*|\\bis[A-Z]\\w*)` +
        `\\s*\\(?\\s*${v}\\b|${v}\\s+instanceof\\s+[A-Z]`,
    );
    if (aboutVar.test(after)) return true;
  }
  const chain = new RegExp(`${acc}\\.(find|filter|some)\\(`).exec(after);
  if (chain && TYPE_TEST.test(after.slice(chain.index))) return true;
  return new RegExp(`return\\s+${acc}\\s*;`).test(after);
}

/** The last identifier in an expression — the thing being walked. */
function tailIdentifier(expr: string): string {
  const ids = expr.match(/[A-Za-z_$][\w$]*/g);
  if (/getContainer\(\)/.test(expr)) return '<expr>';
  return ids && ids.length > 0 ? ids[ids.length - 1]! : '';
}

/** The instrument hunts in one controller module's source. */
export function instrumentHuntsIn(source: string, file: string): Finding[] {
  const findings: Finding[] = [];
  {
    const src = stripComments(source);
    const lines = src.split('\n');
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i]!;
      if (!line.includes('.getContents()')) continue;

      // The statement a chained walk lives on can wrap; the BODY of a
      // for-walk is what carries its predicate. Read each accordingly.
      const statement = lines.slice(i, i + 3).join(' ');
      const forMatch = FOR_WALK.exec(statement);

      const spreadMatch = forMatch ? null : SPREAD_WALK.exec(statement);

      let receiver: string;
      let predicate: string;
      if (spreadMatch) {
        // What is gathered is then SEARCHED — or handed back for someone
        // else to search (`reachOf()`), which is the same act one call
        // away. A perception verb that gathers the room because the room
        // is its SUBJECT and passes the set on whole (`look`'s hints,
        // `search`'s scope) is not hunting for anything and must not
        // fire — that was the false positive the first spread cut had.
        const acc = accumulatorOf(statement);
        receiver = tailIdentifier(spreadMatch[1]!);
        const after = lines.slice(i + 1, i + 24).join(' ');
        if (!acc || !searchesAccumulator(after, acc)) continue;
        predicate = after;
      } else if (forMatch) {
        // ⭐ The loop VARIABLE is what a type test has to be about. A
        // body that only reads each item's contents, tags or slots is
        // asking the owner, not hunting for a kind.
        const varName = forMatch[1]!;
        receiver = tailIdentifier(forMatch[2]!);
        const body = lines.slice(i + 1, i + 10).join(' ');
        const aboutVar = new RegExp(
          `(instanceof\\s+[A-Z]|MixinApi\\.is[A-Z]\\w*|\\bis[A-Z]\\w*)` +
            `\\s*\\(?\\s*${varName}\\b|${varName}\\s+instanceof\\s+[A-Z]`,
        );
        if (!aboutVar.test(body)) continue;
        predicate = body;
      } else if (CHAIN_WALK.test(statement)) {
        // The predicate is the arrow body, which is inside the same
        // statement — so a receiver guard on an EARLIER line cannot
        // reach it.
        const from = statement.indexOf('.getContents()');
        predicate = statement.slice(from);
        if (!TYPE_TEST.test(predicate)) continue;
        receiver = receiverOf(statement);
      } else {
        // ⭐ The ALIAS form: the walk is named, and the type test is on
        // the NAME a few lines below. The declaration may START above
        // the `.getContents()` line (a ternary wraps), so the window
        // reaches backwards as well as forwards.
        const wide = lines.slice(Math.max(0, i - 2), i + 3).join(' ');
        const alias = ALIAS_DECL.exec(wide);
        if (!alias) continue;
        const name = alias[1]!;
        const after = lines.slice(i + 1, i + 1 + ALIAS_WINDOW).join(' ');
        const use = new RegExp(`\\b${name}\\.(find|filter|some)\\(`).exec(after);
        if (!use) continue;
        predicate = after.slice(use.index);
        if (!TYPE_TEST.test(predicate)) continue;
        receiver = receiverOf(wide);
      }

      const isSearch =
        receiver === '<expr>' ||
        SURROUNDINGS.has(receiver) ||
        /getContainer\(\)/.test(line);
      if (!isSearch) continue;

      findings.push({
        file,
        line: i + 1,
        text: lines[i]!.trim().slice(0, 96),
      });
    }
  }
  return findings;
}

function main(): void {
  const files = controllerFiles();
  const findings: Finding[] = [];
  const selves: string[] = [];
  // ⭐ The reviewed exemptions (file suffix + why): never an `@internal`.
  const RAW_EXEMPT: ReadonlyArray<{ file: string; why: string }> = [
    { file: 'social/people/contacts/ContactsRemoveController.ts', why: 'the offline `~list:name` fallback (D-B12) — a person not in the world binds nothing' },
    { file: 'social/speech/HailController.ts', why: 'signaling-slate — hail\'s matchers' },
    { file: 'social/people/WhoController.ts', why: '`who --country` is a search, not a name' },
    { file: 'social/speech/soul/SoulControllerBase.ts', why: 'an emote VERB — a command word, normalized as the key it is (C2)' },
    { file: 'social/speech/soul/SoulDeleteController.ts', why: 'an emote VERB key (C2)' },
    { file: 'social/speech/soul/SoulEditController.ts', why: 'an emote VERB key (C2)' },
    { file: 'social/speech/soul/SoulMakeController.ts', why: 'a NEW emote verb key, normalized as it is minted (C2)' },
    { file: 'social/speech/soul/SoulSearchController.ts', why: '`soul search` is a search, not a name' },
    { file: 'social/speech/soul/SoulShowController.ts', why: 'an emote VERB key (C2)' },
  ];
  const raws: string[] = [];
  const vias: string[] = [];
  for (const c of files) {
    const source = readFileSync(c.file, 'utf8');
    findings.push(...instrumentHuntsIn(source, relative(REPO_ROOT, c.file)));
    for (const r of selfResolutionsIn(source)) selves.push(`${c.rel}:${r.line}  ${r.text}`);
    if (RAW_EXEMPT.some((e) => c.rel.endsWith(e.file))) continue;
    const b = bindingRereadsIn(source, c.file);
    for (const l of b.raw) raws.push(`${c.rel}:${l}  .raw`);
    for (const l of b.via) vias.push(`${c.rel}:${l}  .via / lowered model word`);
  }

  console.log(
    `check-controller-resolution: ${files.length} controller(s) scanned; ` +
      `${findings.length} bespoke instrument resolution(s) ` +
      `(ceiling ${BESPOKE_RESOLUTION_CEILING}).`,
  );

  if (findings.length > BESPOKE_RESOLUTION_CEILING) {
    console.error(
      `\ncheck-controller-resolution: ✗ ${findings.length} controller(s) hunt ` +
        `for an instrument instead of reading it off the model, above the ` +
        `ceiling of ${BESPOKE_RESOLUTION_CEILING}.\n\n` +
        `⭐ Declare it on the VIEW and let the binder resolve it:\n\n` +
        `  - name: <instrument>\n` +
        `    type: object\n` +
        `    required: false\n` +
        `    prepositions: [at, with]\n` +
        `    default: "reachable:[mixin.<Capability>Mixin]"\n` +
        `    scope: ["reachable"]\n` +
        `    requires: [<Capability>Mixin]\n\n` +
        `⚠ The query is the MIXIN, never the class: a class check finds ` +
        `one implementation and silently refuses every other.\n\n` +
        findings
          .map((f) => `  ✗ ${f.file}:${f.line}\n      ${f.text}`)
          .join('\n'),
    );
    process.exit(1);
  }

  if (findings.length < BESPOKE_RESOLUTION_CEILING) {
    console.log(
      `check-controller-resolution: ⭐ below the ceiling — lower ` +
        `BESPOKE_RESOLUTION_CEILING to ${findings.length}.`,
    );
  }
  const ok = ratchet(
    'check-controller-resolution',
    'self-resolution sites (MqlApi.* / StuffApi.find*|singleton / .getContents())',
    selves.length,
    SELF_RESOLUTION_CEILING,
    selves,
    '⭐ Declare the target on the VIEW (an object arg with a default) and read\n' +
      '  it off the bound args; resolution belongs to the binder.',
  );
  const okRaw = ratchet(
    'check-controller-resolution',
    'raw re-reads (a bound arg\'s .raw outside a refusal or an echo)',
    raws.length,
    RAW_REREAD_CEILING,
    raws,
    '⭐ The binder resolved the words; read the bound result, and quote `.raw`\n' +
      '  only to echo the player or in a refusal\'s facts.',
  );
  const okVia = ratchet(
    'check-controller-resolution',
    'via reads off the declared facets, and lowered model words',
    vias.length,
    VIA_AND_WORDS_CEILING,
    vias,
    '⭐ Read a declared facet (`detailPath`, `bulk`, `region`, `relation`) or\n' +
      '  `MqlApi.effectiveTarget`; name a non-Stuff entry through the holder\'s\n' +
      '  `…Named(text)` (GrammarApi.nameAmong), never by lower-casing the model.',
  );
  if (!ok || !okRaw || !okVia) process.exit(1);
  console.log('check-controller-resolution: ✔');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main();
}
