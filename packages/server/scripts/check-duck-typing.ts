/**
 * ⭐⭐ `lint:duck-typing` — **a target's capability is a predicate, never
 * a probe.**
 *
 * ## The defect
 *
 * ```typescript
 * // BAD — asking an object whether it happens to have a method
 * if (typeof target.getHandling === "function") target.getHandling();
 * if ("organization" in thing) …
 * thing.beforeRestore?.();
 * ```
 *
 * A probe answers *"does this object carry a member spelled X"*, which is
 * not the question the code means (*"is this a kind of thing that does
 * Y"*). The predicate (`MixinApi.isX`, a protocol mixin) is the question,
 * threads the type, and is the one place the answer can change. A probe is
 * invisible to every reader of the composition — and when nothing defines
 * the name at all, it is dead code that reads as live.
 *
 * ## What it counts (the TypeScript AST, syntax only)
 *
 * Over every mud module (kernel `src/mud/**` and every pack's `source/**`,
 * `__tests__` excluded), three shapes, each on a property of a receiver:
 *
 *   1. `typeof <x>.<name> === "function"` (or `!==`, `==`, `!=`, either
 *      side) — a **method probe**;
 *   2. `<x>.<name>?.(…)` — an optional call, also a **method probe**;
 *   3. `"<name>" in <x>` — a **member probe**.
 *
 * ⚠ The thenable idiom (`typeof x.then === "function"`, and `catch`) and
 * V8's stack-frame `getFileName` are NOT counted: they are the language's
 * and the runtime's own protocols, with no predicate to replace them
 * (controllers-are-io D7a allowlists the thenable).
 *
 * ## ⭐ The hard sub-count — a probe on a name NOBODY defines
 *
 * A method probe whose name no class member and no object-literal member
 * anywhere in the corpus declares (interface/type members do not count —
 * a shape is not an implementation). Each is a branch that can never be
 * taken. The W0 census, read off the AST (seven sites, six names):
 * `setHandling` (apiculture `Colony`), `grazingDemandPerGameDay` (farming
 * `Tract`), `getFixedInPlace` (mining `AssayController`), `getVentilated`
 * (mining `Working`), and `onConnectionDetached` ×2 / `onLinkRestored`
 * (`ConnectionLogic` — declared optional on the `HasInteractive`
 * interface, implemented by nobody). ⚠ The plan's heuristic list named
 * `beforeRestore` as the fifth; it is DEFINED — `MineWarren` passes it as
 * an options callback — so the probe is honest and not counted. Its
 * ceiling falls to 0 at W3 (each wired or deleted).
 *
 * ⭐ Census, then ratchet (docs/lint-family.md): both ceilings are this
 * gate's own measured count; they may fall, never rise. ⚠ This is a
 * SHAPE census — a probe on a JS builtin (`process.send?.()`) counts the
 * same as one on a Stuff; it is a candidate list, not a disposition.
 */

import { readFileSync } from "fs";
import { relative, resolve } from "path";
import { pathToFileURL } from "url";
import ts from "typescript";
import { CONTENT, MUD, mudSourceFiles, parseTs, ratchet } from "./pack-roots";

/** All probes (method + member), kernel and packs. */
export const DUCK_PROBE_CEILING = 420; // lazy-places W-B1: −3, the grid stands no street, so it probes none for its exits. // lazy-places W-A3: −1, re-pinned — the sky of a place asks the zone it stands in off a typed `Stuff` (no `getZone?.()` probe). // sweep-1 W4: −1, a pack maintainer's group key reads `getIdentityPath()` off a typed `Stuff` (no `getIdentityPath?.()` probe). // paths W11: −4, a pack's title-claim holder is parsed into a typed `ParcelOwner` (the group's shape), so the installer asks `holder.kind` — four `'group' in` / `'organization' in` probes went. // master merge (standing !890, species !889, 2026-12-18): master 433 − paths W0/W1 4 = 429, measured. // paths W1: −1, the pack installer's `flatKeysOf?.()` went with the descriptor-bank branch (measured and pinned at W0). // paths W0: −3, the CMS content-read gate and the Studio draft path read `getIdentityPath()` off a typed `Stuff` (no `getIdentityPath?.()` / `getTemplatePath?.()` probes). // master merge (money sweep !887, 2026-12-17): base 442, species W1 −5, money-sweep W1 −4 → 433, measured. // master merge (!886, 2026-12-16): master 442 − species W1 5 = 437, measured. // species W1: −5, the innate-mixin conferral asks `MixinApi.isOrganism` (no `getSpecies?.()`/`getInnateMixins?.()`), the blood reading asks `hasPhysiology` and the fishery asks `hasHabitat` (no `typeof getBloodGroups`/`getHabitat`). // the MCP finalize: −1, the disconnect asks `PlayerApi.isAvatarStuff` before `setLeaveIntent` (no `?.()` through a cast). // master merge (!857, 2026-12-13): −1 measured (the floor's). // the !861 merge (2026-12-13): −1 measured — this branch's W10 (−1) and eternal-city W6 (−1, the grid catalogue read once) each re-pinned 446 → 445 apart; together 444. // alpha-places W10: −1, a street's lamps read their locality's source label by a typed `Locality` call (no `getLightingSourceLabel?.()` probe through a cast). // first-hour W3: −1, re-pinned — `publishedStops?.()` left the kernel teleport controller. // master merge (privacy-holes): base 449, branch −1, master −1 → 447; privacy-holes audit: −1, a wielded weapon is narrowed `instanceof Weapon` (two `getExercises?.()` probes went) and a sanction names its seat's organization through `Sanction.seatOrganization` (one `in` narrowing of the stored union). // broadcast W7b: −1, the runtime-fields read moved onto the capture seam (`ctx.runtimeFields`), where `isFieldsSlice` is the typed guard and no `'fields' in` probe repeats it. // idea-rows W5: −1, a species names its kingdom (`Species.getKingdom` is a typed `instanceof Clade`), so `resolveKingdom`'s `typeof getRank` probe went. // power-utility W1: −4, the grid narrows a source with `MixinApi.isPowerSource` (no `typeof isGenerating`), and the power reading narrows on `isPowerSource`/`isWaterPowered`/`isPowered`/`isComminuting`/`isPumping` (no `typeof availablePowerW`/`throughputNow`/`flowAt`). // cast-in-winter: −2, `Behaved` asks `MixinApi.isContainable` for the body's watched predicate, not a `typeof isWatched` probe. // master merge: tropes −2 and decomposition −3 over 461. // tropes W1: −2, harm and the trait-of-the-hand name who is ACTING by `instanceof Stuff`, not a `getTemplatePath?.()` probe on the author. // decomposition W2: −3, the durable look line asks `MixinApi.isDurable` instead of probing `getCondition`/`getMends`/`isBroken`. // which: −1, the `onConnectionAttached?.()` probe retired with its hook. // stream arrival A2: −3, the streamer axis and the founder's env readers went with the program. // persistence-model W6: −2, re-pinned — the estate's probes went with it. // matter-model-overlaps W6: −2, the retort and the condenser ask `VolatileReceiverMixin` of what stands on them (no `typeof receiver.receive` probe). // matter-model-overlaps W1: −1, the batch is signed with `getIdentityPath()` on the acting author (no `typeof getTemplatePath` probe). // aether-devices: −1, the per-body `getConferredMixinNames` conferral leg retired (every shade is the shade species, tuned by its innate mixins). // geography W4: −3, the horizon ashore's and the sea's landmark `hasMember` probes went with their functions (the skyline reads rows), and an unlit craft is asked `isLitByNight` (Positioned). // master merge (documents path-identity): −2 (formation roles read off a resident document; the recipe dictionary reads through `CraftingApi.recipes()`). controller-liquidity W21: −1, the rooms read asks a `WayIndex` instead of probing `typeof lanesAt`. // master merge after W20: −1, the boundary build retired the anchor walk's marker probe. // controller-liquidity W18 (pinned in W17): −2, measured after the stir/knead/churn/rake split landed. // controller-liquidity W15 merge: −3, material decomposition's capability narrowing (`MixinApi.has<X>`) on the merged tree. // controller-liquidity W9: −25, getWarren/getWarrenPath/metalFractionOf/consolidate/clamp-statics probes became declared imports and predicates. // controller-liquidity W13: −6, PlatBook names its PlatWarren; the letting views became LettingWarren; DormRoom.isUnit. // controller-liquidity W11: −3 (the brash names, the spinnable probe, onBegin read once). // controller-liquidity W12: −4 (the outfit seed's seats, fishing's reach pick). // controller-liquidity W10: −8 (the herdbook by class, the tract reads its own ground). // controller-liquidity W7: −5. // controller-liquidity W8: −2 (Launchable, the Readable read). controller-liquidity W3: −2, shape probes became declared protocol methods (e.g. `canHitch` on Haulable, D9). finalize self-review: −5 (the pump asks `isSwitchable`; three survey reads call `getZone()` on the Stuff they hold). W3b: the supply, generator and name-rule probes became `MixinApi.isPowered` / `isWaterPowered` / `NameTakingMixin`. (W8: −4, the plat book and the deed desk are named by the pack that owns them.) Green after W2/W4/W6: −1.
/** Method probes on a name nobody in the corpus defines. */
export const UNDEFINED_PROBE_CEILING = 0;

/**
 * Probe names that are protocols of the language or the runtime, not of
 * the model: the thenable pair (`then`, `catch`) and V8's `CallSite`
 * (`getFileName`, read off a stack frame by `ModuleApi`).
 */
const LANGUAGE_PROTOCOLS = new Set(["then", "catch", "getFileName"]);

export type ProbeKind = "typeof" | "optional-call" | "in";

export interface Probe {
  kind: ProbeKind;
  name: string;
  file: string;
  line: number;
}

function propName(node: ts.Expression): string | null {
  if (ts.isPropertyAccessExpression(node)) return node.name.text;
  if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression)) {
    return node.argumentExpression.text;
  }
  return null;
}

/** The probes in one module, and the member names it defines. */
export function scanModule(
  sf: ts.SourceFile,
  file: string,
): { probes: Probe[]; defines: Set<string> } {
  const probes: Probe[] = [];
  const defines = new Set<string>();
  const at = (n: ts.Node): number => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
  const visit = (n: ts.Node): void => {
    if (ts.isBinaryExpression(n)) {
      const op = n.operatorToken.kind;
      if (
        op === ts.SyntaxKind.EqualsEqualsEqualsToken ||
        op === ts.SyntaxKind.ExclamationEqualsEqualsToken ||
        op === ts.SyntaxKind.EqualsEqualsToken ||
        op === ts.SyntaxKind.ExclamationEqualsToken
      ) {
        for (const [a, b] of [
          [n.left, n.right],
          [n.right, n.left],
        ] as const) {
          if (ts.isTypeOfExpression(a) && ts.isStringLiteralLike(b) && b.text === "function") {
            const name = propName(a.expression);
            if (name && !LANGUAGE_PROTOCOLS.has(name)) {
              probes.push({ kind: "typeof", name, file, line: at(n) });
            }
          }
        }
      } else if (op === ts.SyntaxKind.InKeyword && ts.isStringLiteralLike(n.left)) {
        probes.push({ kind: "in", name: n.left.text, file, line: at(n) });
      }
    } else if (ts.isCallExpression(n) && n.questionDotToken) {
      const name = propName(n.expression);
      if (name && !LANGUAGE_PROTOCOLS.has(name)) {
        probes.push({ kind: "optional-call", name, file, line: at(n) });
      }
    }
    if (
      (ts.isMethodDeclaration(n) ||
        ts.isPropertyDeclaration(n) ||
        ts.isGetAccessorDeclaration(n) ||
        ts.isSetAccessorDeclaration(n) ||
        ts.isPropertyAssignment(n)) &&
      n.name &&
      (ts.isIdentifier(n.name) || ts.isStringLiteralLike(n.name) || ts.isPrivateIdentifier(n.name))
    ) {
      defines.add(n.name.text);
    } else if (ts.isShorthandPropertyAssignment(n)) {
      defines.add(n.name.text);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return { probes, defines };
}

export interface DuckReport {
  probes: Probe[];
  /** Method probes (typeof / optional-call) on a name nobody defines. */
  undefinedProbes: Probe[];
}

export function census(contentDir: string = CONTENT, mudDir: string = MUD): DuckReport {
  const probes: Probe[] = [];
  const defines = new Set<string>();
  const repo = resolve(mudDir, "..", "..", "..", "..");
  for (const { file } of mudSourceFiles(contentDir, mudDir)) {
    const r = scanModule(parseTs(file, readFileSync(file, "utf8")), relative(repo, file));
    probes.push(...r.probes);
    for (const d of r.defines) defines.add(d);
  }
  const undefinedProbes = probes.filter((p) => p.kind !== "in" && !defines.has(p.name));
  return { probes, undefinedProbes };
}

function main(): void {
  const r = census();
  const fmt = (p: Probe): string => `${p.file}:${p.line}  ${p.kind} ${p.name}`;
  const ok1 = ratchet(
    "check-duck-typing",
    "duck probes (typeof-function / ?.() / 'x' in)",
    r.probes.length,
    DUCK_PROBE_CEILING,
    r.probes.map(fmt),
    "⭐ Ask the predicate (`MixinApi.isX`, a protocol mixin), never whether the\n" +
      "  object happens to carry a member spelled X.",
  );
  const ok2 = ratchet(
    "check-duck-typing",
    "method probes on a name NOBODY defines",
    r.undefinedProbes.length,
    UNDEFINED_PROBE_CEILING,
    r.undefinedProbes.map(fmt),
    "⚠ No class or object literal in the tree defines these names, so the\n" +
      "  branch can never be taken: wire the method, or delete the probe.",
  );
  if (!ok1 || !ok2) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main();
}
