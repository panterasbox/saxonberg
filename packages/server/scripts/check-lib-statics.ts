/**
 * check-lib-statics — ⭐⭐ **the ratchet for the value-object statics
 * sweep.**
 *
 * > Does this static answer a question about the **TYPE**, or about the
 * > **WORLD**?

 * Type-level statics — construction (`Quantity.of`, `Currency.parse`),
 * guards over the type's own closed vocabulary (`Construction.isForm`)
 * and lookups of it (`Currency.all`) — **stay on the value class**, and
 * the projection files them under a `value-static` kind.
 *
 * ⛔⛔ **That sentence used to end "…and they are visible now", and it is
 * NOT TRUE. Do not use it to justify a new static.** `value-static` is a
 * **catch-all**, not a curated admission:
 *
 * ```ts
 * const isValueStatic =
 *   !isStaticApi && !isStuffMethod && mod.name.startsWith("mud/") && !sealedSubdir;
 * ```
 *
 * Anything that is neither an Api static nor a Stuff instance method and
 * lives under `mud/` lands in it. So the label means *this member was
 * left over*, and citing the bucket that collects the invisible members
 * as proof of visibility is circular. The whiskey-styles build raised the
 * ceiling on exactly that reasoning before anyone checked (2026-10-06).
 *
 * ⭐⭐ **The question to ask instead is WHO CALLS IT.** The two places a
 * person searches are **public methods on Stuff/mixin classes** (most
 * arriving via a mixin) and **statics in the Api layer**. Both are
 * queryable; a static on an arbitrary `lib/` class is in neither, which
 * is the whole injury. So:
 *
 *   - **an author calls it** → it belongs on an **Api** (or is already
 *     reachable through one, in which case this static is plumbing);
 *   - **only `lib/` and `platform/idea/api/` call it** → it is not
 *     author surface, and it still moves: a lookup to its family's
 *     catalogue singleton (reached through the Api), a computation about
 *     the world to a logic singleton. ⛔⛔ **Never a class-level
 *     `@internal` to leave the count** — the owner ruled it out
 *     (2026-11-10); this header recommended it until 2026-12-23.
 *
 * ⚠ **A ratchet rise wants a caller audit, not a doctrine quotation.**
 * Being type-level makes a static legitimate to EXIST; it does not make
 * it discoverable, and it is no argument for growing the population.
 *
 * ⭐ World-level statics are the sweep: `Contamination.advance` and
 * `CombatNarration.narrate` (and `Freshness`'s, until sweep-2 moved them to
 * `MaterialLogic`) compute facts about
 * the world, which is a **logic singleton**'s job
 * (`platform/idea/api/<X>Logic.ts`, `@internal`, `FromModule`-gated,
 * HMR-able) with the subsystem Api forwarding. `CLAUDE.md` already calls
 * that split mandatory; these classes predate it.
 *
 * `scripts/project-author-surface.ts` admits exactly two things into the
 * consumer tier — public statics on an `*Api`, and public *instance*
 * methods on everything else:
 *
 * ```ts
 * const isStaticApi   =  apiClass && member.flags?.isStatic === true;
 * const isStuffMethod = !apiClass && member.flags?.isStatic !== true;
 * if (!isStaticApi && !isStuffMethod) continue;   // ← dropped
 * ```
 *
 * A static on a `lib/` class satisfies neither, so it never reaches the
 * generated docs. Its *instance* methods survive; only the statics
 * vanish — which is exactly what somebody goes looking for. That is a
 * direct breach of `CLAUDE.md`'s governing invariant,
 * **`callable == visible == cared-about`**.
 *
 * ## Census, then ratchet
 *
 * The count is the ceiling. It may fall and may never rise, which is
 * what stops the population growing while the sweep works through it
 * (`docs/lint-family.md § census-then-ratchet`, the pattern that took
 * `lint:object-verbs` from 338 to 0). A static's home is its subsystem
 * **Api** (construction, guards, lookups) or an
 * `platform/idea/api/<X>Logic.ts` **logic singleton** (domain logic) —
 * see `docs/slates/tech-debt/value-object-statics-slate.md`.
 *
 * ## ⚠ What counts, stated exactly
 *
 * A **public static method** declared in the body of an **exported class
 * declaration** that does not end in `Api`, under the kernel's `lib/` or
 * `platform/`, or any capability pack's `src/`. Excluded, deliberately:
 *
 *   - `private` / `protected` / `#` statics — already invisible by
 *     intent, and the projection agrees;
 *   - `static readonly` fields and `_`-prefixed slots — data and
 *     framework seams, not a calling surface;
 *   - the framework declaration statics reached reflectively by name
 *     (`FRAMEWORK` below) — they can never move and are not surface;
 *   - ⚠ **statics inside a mixin factory's returned class expression.**
 *     They are equally invisible, but a mixin's statics are reached
 *     through the composed host and rehoming them is a different
 *     question from rehoming a value class's. Out of scope by
 *     definition, not by oversight — count them when that question is
 *     asked.
 *
 * Usage:
 *   tsx scripts/check-lib-statics.ts --lint      # CI gate
 *   tsx scripts/check-lib-statics.ts --report    # the roster
 */

import { readFileSync } from 'fs';
import { join, relative } from 'path';
import ts from 'typescript';
import { MUD, mudSourceFiles, packSources, packSrcFiles, parseTs } from './pack-roots';
import { scan, type Corpus } from './check-mixin-order';

const REPO_ROOT = join(MUD, '../../../..');

/**
 * ⭐ **The ceiling. It may fall; it may never rise.**
 *
 * ⚠ The slate quotes **461**, which was this script's first pass — and
 * that pass read only the FIRST exported class in each file, so every
 * file declaring a value class beside its mixin was undercounted (11
 * such files under the kernel's `lib/` alone) and it required a static
 * to sit at exactly two spaces of indent. W0 corrected that to
 * **159 classes · 535 statics**, every pair verified to exist.
 *
 * ⭐ W1 then widened the SCOPE to `mud/platform/` as well (D2): the
 * projection's own report showed 31 equally-invisible statics there —
 * `VisionModality.canSee` among them — and the invariant is about
 * visibility, not about which directory a class sits in. **564.**
 * Lowering it is the sweep's whole job.
 *
 * ⭐ Glass build (W0) +2 → 337 → 339: two TYPE-level statics on the
 * `Colour` value object — `fromTag` (a palette WORD → its transmittance
 * position, the inverse of `nearestTag`) and `normalised` (a Colour from
 * raw, unclamped channel sums, scaled so the largest is 1). Both are
 * construction/lookup OF the type — the category this gate's own body
 * documents as belonging here as a value-static, not world logic that
 * wants a `*Logic` singleton. Caller audit: `fromTag` is called by
 * `Window.lightTransmittance` (author word → filter) and the colour
 * tests; `normalised` by the light walk and `Light.add` (chroma →
 * hue). An Api home would be wrong for a value-object factory. The
 * ratchet still only falls from here.
 */
/**
 * ⚠ **Raised 337 → 342 by the whiskey build (2026-10-04), and the
 * arithmetic is the whole justification.** Five statics, each one the
 * twin of a static this census already counts:
 *
 *   - `DissolvedToxins.blend` / `.isClean` / `.surviving` — the fourth
 *     member of a family of four. `Freshness.blendLoads`,
 *     `Moisture.blend` and `Contamination.blend`/`.isClean` are
 *     already here, and a toxin concentration that blended by a different
 *     rule from the microbial load riding the same matter would be a bug
 *     waiting to be found. ⭐ The generalisation this family actually
 *     wants is the participant hook `bulk.md` and `maturation.md` both
 *     name — the transfer primitive is at EIGHT domain insertions now —
 *     and that refactor is filed as a slate entry rather than done
 *     inside a feature build.
 *   - `FractionSchedule.byKey` / `.forMaterial` — the roster lookups,
 *     verbatim the `MaturationProfile` pair two subsystems over, with
 *     `all()` private for `lint:whole-table`.
 *
 * ⭐ This is the shape memory warns about: *a ratchet over a figure that
 * scales with CONTENT refuses an author for doing it right.* A new
 * subsystem's value object and row class are growth, not drift, and the
 * number to watch is whether the family of four becomes a family of five
 * — which is the hook's job, not a ceiling's.
 */
/**
 * ⭐⭐ **LOWERED 342 → 339 by the whiskey-styles build (2026-10-06), and
 * the first draft of that build raised it to 347 instead.** Recording
 * both numbers because the wrong one is the instructive one.
 *
 * The build added five statics (`Concentration.blend`/`.isClean`,
 * `DissolvedAromatics.isAroma`/`.thresholdFor`/`.render`) and raised the
 * ceiling to fit them, justified as *"type-level statics, which this
 * file's own doctrine says stay on the value class and which the
 * projection documents as `value-static`."*
 *
 * ⚠⚠ **That justification was wrong, and wrong in a way worth writing
 * down.** The `value-static` kind is a **catch-all**, not a curated
 * admission:
 *
 * ```ts
 * const isValueStatic =
 *   !isStaticApi && !isStuffMethod && mod.name.startsWith("mud/") && !sealedSubdir;
 * ```
 *
 * Anything that is neither an Api static nor a Stuff instance method and
 * lives under `mud/` lands in it. So "the projection documents them" means
 * *they appear in a JSON file under a residual label* — **not** that
 * anybody can find them. And finding them is the entire point: the two
 * places a person searches are **public methods on Stuff/mixin classes**
 * (most arriving via a mixin) and **statics in the Api layer**. Both are
 * queryable. A static on an arbitrary `lib/` class is in neither, which is
 * the invisibility this gate exists to stop — and citing the bucket that
 * collects the invisible ones as proof of visibility is circular.
 *
 * ⚠ (History — the disposition below, class-level `@internal`, was
 * later ruled out by the owner; it is recorded, not recommended.) The
 * five were re-examined by CALLER, which is the question that settles
 * it:
 *
 * | class | every caller | author surface? |
 * |---|---|---|
 * | `Concentration` | `DissolvedToxins`, `DissolvedAromatics`, `BulkableLogic`, `Fractionating` | no |
 * | `DissolvedAromatics` | `Recipe` (row validation), `Fractionating` | no |
 * | `DissolvedToxins` | `BulkableLogic`, `Fractionating`, `Metabolic` | no |
 *
 * Not one is author surface. What an author actually reaches is
 * `BulkableApi.blendPayloads` — an Api static — and the readings, which
 * arrive through `smell` / `taste` on a mixin. Both queryable, both
 * unchanged. All three classes are `@internal` now, which takes the
 * surface count to **339: three BELOW where this build found it**,
 * because `DissolvedToxins` predated the sibling and had never been
 * marked.
 *
 * ⚠ Three routes considered and declined, recorded so they are not
 * re-proposed:
 *
 *   - **instance methods instead of statics** — moves them out of this
 *     count and into the `stuff-method` bucket, but that bucket means
 *     *an author calls this on an object*, which would be a lie here.
 *     Gaming the gate rather than answering it.
 *   - **a new Api** — a per-concept Api, which the project does not mint;
 *     there is no metabolism Api to host a vocabulary guard.
 *   - **folding the arithmetic into `BulkableLogic`** — puts a metabolism
 *     vocabulary inside the bulk logic singleton, restoring the exact
 *     `lib/bulk` → `lib/metabolism` edge the payload decomposition
 *     removed.
 *
 * ⭐ The standing lesson: **a ratchet rise wants a caller audit, not a
 * doctrine quotation.** Five rises had landed on this branch before
 * anybody asked who calls the things.
 */
/**
 * ⭐ **Glass build, merged onto the whiskey-styles 339 (2026-10-08): +2 →
 * 341.** The two `Colour` TYPE-level statics (`fromTag`, `normalised`)
 * were authored against the pre-whiskey 337 (see the glass note above),
 * so on this branch the rise read 337 → 339; rebased over master's
 * independent 342 → 339 lowering, the same two statics now sit on top of
 * 339 and take it to 341. The caller audit stands: `fromTag` is reached
 * by `Window.lightTransmittance` + the colour tests, `normalised` by the
 * light walk + `Light.add` — a value-object factory/lookup, the category
 * this file's own doctrine admits, not world logic wanting a `*Logic`.
 */
// sweep-2 W11: 320 → 464 — not growth, a hole closed: the 144 statics tagged `@internal` count now (G6). The tag kept
// them out of the ratchet, which is the dodge the owner ruled out on 2026-11-10; no static was added.
export const LIB_STATICS_CEILING = 458; // master merge (sweep-2, !937): −6, what a dish says of itself is BlendLabel's own methods and a slot says whether it is an item (Recipe.isItemSlot). // master merge (culture-language): both falls, ours −6 and theirs −1 (NameBank.fromData deleted, the catalogue constructs, D11), from 327. // sweep-2 W4: −6 — Freshness's six counted statics (killTemperatureK, killOver, inoculum, bandFor, doseFor, blendLoads) moved to MaterialLogic behind MaterialApi (D14, D41); the @internal tally fell 203 → 193 (Freshness six, ArchiveEvent four; Freshness.nowSeconds stays, D44). Was: master merge (money sweep): base 333, standing −5, money-sweep −1 (W1 −2, W7 +1 Currency.bySign) → 327. // master's: money-sweep W7 follow-up: +1 Currency.bySign — the only caller is the MQL amount grammar (api/mql/desugar, PG2), which read the whole table (lint:whole-table); the lookup belongs to the registry that owns the records, and the branch still nets −1 against master's 333. Earlier: money-sweep W1: −2, re-pinned — Currency lost faceValueOf, perCoinMass, baseDenomination, describeDenomination, stackValue and gained soleDenomination + a public denominationOf.
// ours: standing W6: −2 — TwitchProfile.findByTwitchUserId and KickProfile.findByKickUserId left with the profile classes; AccountLink's four finders are login machinery, class-level @internal as User's are (no rise to escape: 332 ≤ 333 counted); the slack the census held is taken in.
// floor W1: −1 — ConvictionTally's statics went with the conviction store; HouseCount and RankedCount are built by constructors. master's ceiling: front-page-sources W4's −1 left with demand (D21r). load-on-use W4: MaturationProfile.byKey/cultureForStrain/forMaterial and FractionSchedule.byKey/forMaterial went to the catalogues. Was 338 (W3)

/** ⭐ A function held in a static field: `static foo = (x) => …` is the same static under another shape. */
const STATIC_FUNCTION =
  /^\s*(?:public\s+)?static\s+(?:override\s+)?(?:readonly\s+)?([a-zA-Z]\w*)\s*(?::[^=]+)?=\s*(?:async\b\s*)?(?:function\b|\([^)]*\)\s*(?::[^=]+)?=>|\w+\s*=>)/;

const STATIC =
  /^\s*(?:public\s+)?static\s+(?:override\s+)?(?:async\s+)?(?!readonly\b|get\b|set\b|_)([a-zA-Z]\w*)\s*[(<]/;

/**
 * Statics the framework reaches **by name**, reflectively — so they can
 * never move, and they are not author surface either. They are the
 * mixin-side equivalent of an `@hook`: the class declares them and the
 * framework calls them.
 *
 * ⚠ The full set is found by grepping the framework for reflective
 * access (`hasOwnProperty.call(c, '…')`). ⭐ `cleanupOnDestruct` was
 * being counted as a movable static — making it private would have
 * silently broken destruct cleanup, because `StuffApi` finds it with
 * `hasOwnProperty`, not with an import.
 *
 * ⚠⚠ **Re-derived from that grep on 2026-10-05, and it had drifted** —
 * which is this file's own documented failure class (*a ratchet with a
 * hole in it*, *gates ship broken and silently pass*). The hydration
 * build added two names the framework reads by name
 * (`MixinApi.getPersistenceContributors`, `api/mixin.ts`) and the list
 * was never updated:
 *
 *   - **`hydrateFromSource`** — *fill the newborn from what the world
 *     remembered about it*, run by `StuffApi.#hydrateFromSources`
 *     between the content step and `onCreate`. It cannot be anything
 *     but a static read by name, and there is no compliant alternative
 *     shape to fold it into.
 *   - **`hydrateSlice`** — the restore half of the persistence slice.
 *     Note the list said **`restoreSlice`**, which the framework does
 *     not read by that name at all; the stale entry is kept because
 *     removing it would be a second change and it exempts nothing.
 *
 * `hydrationSource` and `_mixinName` are static FIELDS, and
 * `__validateComposition__` is `_`-adjacent — none matches the
 * method-shaped `STATIC` regex, so none can reach the census.
 */
const FRAMEWORK = new Set([
  'fieldMeta',
  'subscribableFields',
  'markupAugmenters',
  'cleanupOnDestruct',
  'captureSlice',
  'restoreSlice',
  'hydrateSlice',
  'hydrateFromSource',
  'settings',
]);

export interface StaticRow {
  file: string;
  cls: string;
  statics: string[];
}

/**
 * The names a module exports through a *statement* rather than inline —
 * `export default Provision;` / `export { Foo, Bar };`. ⚠ Ten files
 * under `lib/` and `platform/` declare their class bare and export it on
 * a later line, and none of them carries a static TODAY. A ratchet with
 * a hole in it is the documented failure class (*gates ship broken and
 * silently pass*), so the hole is closed while it is still empty.
 */
function deferredExportNames(source: string): Set<string> {
  const names = new Set<string>();
  for (const m of source.matchAll(/^export\s+default\s+(\w+)\s*;/gm)) {
    names.add(m[1]!);
  }
  for (const m of source.matchAll(/^export\s*\{([^}]*)\}/gm)) {
    for (const part of m[1]!.split(',')) {
      const name = part.trim().split(/\s+as\s+/)[0]?.trim();
      if (name) names.add(name);
    }
  }
  return names;
}

/**
 * Every exported class declaration in a source file, with the exact
 * extent of its body — brace-matched, so a nested class expression (a
 * mixin factory's return) is inside its OWN extent and never attributed
 * to the enclosing declaration.
 */
export function exportedClasses(
  source: string,
): { cls: string; body: string; internal: boolean }[] {
  const out: { cls: string; body: string; internal: boolean }[] = [];
  const deferred = deferredExportNames(source);
  const decl =
    /^(?:export\s+(?:default\s+)?)?(?:abstract\s+)?class\s+(\w+)|^\s+(?:return\s+)?(?:abstract\s+)?class\s+(\w+Mixin)\b/gm;
  for (const m of source.matchAll(decl)) {
    // The class a mixin factory returns: a static on it is a static on every host.
    if (m[2]) m[1] = m[2];
    else if (!m[0].startsWith('export') && !deferred.has(m[1]!)) continue;
    // A CLASS-level `@internal` is detected so it can be reported
    // separately. ⛔ It is not a way to leave the ceiling (owner,
    // 2026-11-10): a static's home is a catalogue or logic singleton.
    const before = source.slice(0, m.index);
    const lastDoc = before.lastIndexOf('/**');
    const internal =
      lastDoc !== -1 &&
      before.indexOf('*/', lastDoc) !== -1 &&
      before.slice(lastDoc, before.indexOf('*/', lastDoc)).includes('@internal') &&
      before.slice(before.indexOf('*/', lastDoc) + 2).trim().length === 0;
    const open = source.indexOf('{', m.index + m[0].length);
    if (open === -1) continue;
    let depth = 0;
    let end = -1;
    for (let i = open; i < source.length; i++) {
      const c = source[i];
      if (c === '{') depth++;
      else if (c === '}') {
        depth--;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }
    if (end === -1) continue;
    out.push({ cls: m[1]!, body: source.slice(open + 1, end), internal });
  }
  return out;
}

/**
 * The public static methods declared directly in a class body — depth 1
 * only, so a static whose implementation contains a nested class or an
 * object literal contributes once and its innards contribute nothing.
 */
export function publicStaticsOf(body: string): string[] {
  return statsOf(body).surface;
}

/**
 * Split a class body's public statics into the untagged and the
 * `@internal`.
 *
 * ⛔ `@internal` is NOT an escape (owner, 2026-11-10): **both halves count
 * toward the ceiling** since sweep-2 W11. Until then the tagged half was
 * printed and left out, and 144 statics stood outside the ratchet.
 */
export function statsOf(body: string): {
  surface: string[];
  declaredInternal: string[];
} {
  const surface: string[] = [];
  const declaredInternal: string[] = [];
  let depth = 0;
  let inDoc = false;
  let docIsInternal = false;
  let sawDocRecently = false;
  for (const raw of body.split('\n')) {
    const line = raw.trim();
    if (depth === 0) {
      if (line.startsWith('/*')) {
        inDoc = true;
        docIsInternal = line.includes('@internal');
        if (line.includes('*/')) {
          inDoc = false;
          sawDocRecently = true;
        }
      } else if (inDoc) {
        if (line.includes('@internal')) docIsInternal = true;
        if (line.includes('*/')) {
          inDoc = false;
          sawDocRecently = true;
        }
      } else {
        const m = STATIC.exec(raw) ?? STATIC_FUNCTION.exec(raw);
        if (m && !FRAMEWORK.has(m[1]!)) {
          (sawDocRecently && docIsInternal ? declaredInternal : surface).push(m[1]!);
        }
        if (line) {
          sawDocRecently = false;
          docIsInternal = false;
        }
      }
    }
    if (!inDoc) {
      for (const c of line) {
        if (c === '{') depth++;
        else if (c === '}') depth = Math.max(0, depth - 1);
      }
    }
  }
  return {
    surface: [...new Set(surface)],
    declaredInternal: [...new Set(declaredInternal)],
  };
}

function sourceFiles(): string[] {
  const files = [...packSrcFiles(join(MUD, 'lib')), ...packSrcFiles(join(MUD, 'platform'))];
  for (const pack of packSources()) files.push(...packSrcFiles(pack.srcDir));
  return files.filter((f) => f.endsWith('.ts') && !f.includes('__tests__'));
}

/** Every public static in one file, tagged or not: `internal` is how many of them carry the tag. */
export function countIn(source: string): { rows: Array<{ cls: string; statics: string[] }>; internal: number } {
  const rows: Array<{ cls: string; statics: string[] }> = [];
  let internal = 0;
  for (const { cls, body, internal: classInternal } of exportedClasses(source)) {
    const { surface, declaredInternal } = statsOf(body);
    internal += declaredInternal.length + (classInternal ? surface.length : 0);
    if (surface.length + declaredInternal.length) rows.push({ cls, statics: [...surface, ...declaredInternal] });
  }
  return { rows, internal };
}

function census(): { rows: StaticRow[]; internal: number } {
  const rows: StaticRow[] = [];
  let internal = 0;
  for (const file of sourceFiles()) {
    const counted = countIn(readFileSync(file, 'utf8'));
    internal += counted.internal;
    for (const r of counted.rows) rows.push({ file: relative(REPO_ROOT, file), ...r });
  }
  rows.sort((a, b) => b.statics.length - a.statics.length || a.cls.localeCompare(b.cls));
  return { rows, internal };
}

/** A tag that says why: `@internal — <three words or more>`. */
export function isReasoned(doc: string): boolean {
  const text = doc
    .replace(/^\/\*\*|\*\/$/g, '')
    .split('\n')
    .map((l) => l.replace(/^\s*\*?\s?/, ''))
    .join(' ');
  const m = /@internal\s+—\s+([^@]*)/.exec(text);
  return m !== null && (m[1]!.match(/[\w'`.]+/g) ?? []).length >= 3;
}

/**
 * ⭐ Every public method that hides from the docs without saying why: an
 * `@internal` tag with no reason on a Stuff or mixin class's method (which
 * an author finds on the object and then cannot look up), and a public
 * `_`-named static with no reasoned tag anywhere — a leading underscore
 * takes a static out of the count above, so it must say what earned it.
 */
export function unreasonedIn(
  file: string,
  source: string,
  isStuff: (file: string, cls: string) => boolean,
): Array<{ line: number; name: string }> {
  const sf = parseTs(file, source);
  const out: Array<{ line: number; name: string }> = [];
  const visit = (n: ts.Node, factory: boolean): void => {
    const inFactory = factory || (ts.isFunctionDeclaration(n) && /Mixin$/.test(n.name?.text ?? ''));
    if (ts.isClassLike(n)) {
      const stuff = inFactory || (n.name !== undefined && isStuff(file, n.name.text));
      const said = new Set<string>(); // an overload set documents itself once
      for (const m of n.members) {
        if (!ts.isMethodDeclaration(m) && !ts.isGetAccessor(m) && !ts.isSetAccessor(m)) continue;
        const flags = ts.getCombinedModifierFlags(m);
        if (flags & (ts.ModifierFlags.Private | ts.ModifierFlags.Protected)) continue;
        const name = m.name.getText(sf);
        // Trailing ranges too: a tag on the line of the brace or member before it is this member's.
        const at = m.getFullStart();
        const doc = [...(ts.getTrailingCommentRanges(source, at) ?? []), ...(ts.getLeadingCommentRanges(source, at) ?? [])]
          .map((r) => source.slice(r.pos, r.end))
          .filter((d) => d.startsWith('/**'))
          .at(-1);
        const tagged = doc !== undefined && /(^|\n)\s*(\/\*\*|\*)?\s*@internal\b/.test(doc);
        if (tagged && isReasoned(doc)) {
          said.add(name);
          continue;
        }
        const underscored = (flags & ts.ModifierFlags.Static) !== 0 && /^_[a-z]/.test(name) && !said.has(name);
        if ((tagged && stuff) || underscored) {
          out.push({ line: sf.getLineAndCharacterOfPosition(m.getStart(sf)).line + 1, name });
        }
      }
    }
    ts.forEachChild(n, (c) => visit(c, inFactory));
  };
  visit(sf, false);
  return out;
}

/** Does a class descend from `Stuff`, by the `extends` links? */
export function stuffTest(corpus: Corpus): (file: string, cls: string) => boolean {
  return (file, cls) => {
    let ref: { file: string; name: string } | null = { file, name: cls };
    for (let hops = 0; ref && hops < 40; hops++) {
      if (/lib\/stuff\/Stuff\.ts$/.test(ref.file)) return true;
      ref = corpus.bases.get(`${ref.file}#${ref.name}`)?.baseRef ?? null;
    }
    return false;
  };
}

function unreasoned(): string[] {
  const files = mudSourceFiles().map(({ file, owner }) => ({ file, owner, text: readFileSync(file, 'utf8') }));
  const isStuff = stuffTest(scan(files, MUD, { everyClass: true }));
  return files
    .filter((f) => !/mud\/api\//.test(f.file) && /@internal|static\s+(async\s+)?_/.test(f.text))
    .flatMap((f) =>
      unreasonedIn(f.file, f.text, isStuff).map((u) => `${relative(REPO_ROOT, f.file)}:${u.line}  ${u.name}`),
    );
}

function main(): void {
  const mode = process.argv.find((a) => a.startsWith('--')) ?? '--lint';
  const { rows, internal } = census();
  const total = rows.reduce((n, r) => n + r.statics.length, 0);

  if (mode === '--report') {
    console.log(`${rows.length} non-Api classes with public static methods\n`);
    for (const r of rows) {
      console.log(`${String(r.statics.length).padStart(2)}  ${r.cls.padEnd(24)} ${r.statics.join(', ')}`);
      console.log(`    ${r.file}`);
    }
    console.log(`\n${total} public statics in total`);
    console.log(`${internal} of them are declared @internal (dropped by TypeDoc, counted here)`);
    return;
  }

  const silent = unreasoned();
  if (silent.length > 0) {
    console.error(
      `\n✖ lint:lib-statics — ${silent.length} public method(s) hidden without a reason. A tag reads only ` +
        `as \`@internal — <why nobody outside may call it>\`; a public \`_\` static carries one too. ⛔ If ` +
        `there is no reason to write, the method is on the wrong class: move it, or make it private.\n`,
    );
    for (const u of silent) console.error(`  ${u}`);
    process.exit(1);
  }

  if (total > LIB_STATICS_CEILING) {
    console.error(
      `\n✖ lint:lib-statics — ${total} public static(s) on ${rows.length} ` +
        `non-Api class(es); the ceiling is ${LIB_STATICS_CEILING}.\n\n` +
        `  ⭐ Ask WHO CALLS IT, not what shape it is. The two places a ` +
        `person searches are public methods on Stuff/mixin classes and ` +
        `statics in the Api layer; a static on an arbitrary lib/ class ` +
        `is in neither, which is the whole injury.\n\n` +
        `    an author calls it   -> it belongs on an Api (or is already ` +
        `reachable through one, in which case this static is plumbing)\n` +
        `    only lib/ + platform/idea/api/ call it -> it is NOT author ` +
        `surface, and it still moves: a lookup to its family's catalogue ` +
        `singleton, a computation about the world to a logic singleton\n\n` +
        `  ⛔ Never meet this gate by tagging @internal (it counts), by turning the ` +
        `static into an instance method, or by raising the ceiling ` +
        `without the owner: a falling count is not the deliverable, the ` +
        `reason is.\n\n` +
        `  ⛔ Do NOT justify it as "a type-level static, documented as a ` +
        `value-static". That bucket is the projection's CATCH-ALL ` +
        `(!isStaticApi && !isStuffMethod && mud/ && !sealed), so it ` +
        `collects exactly the members nobody classified — citing it as ` +
        `proof of visibility is circular, and it is what justified five ` +
        `ceiling rises on one branch.\n\n` +
        `  ⚠ Being the right shape for the class says the member may ` +
        `EXIST; it says nothing about whether the population may grow ` +
        `while the sweep runs. World-level logic belongs on a ` +
        `platform/idea/api/<X>Logic.ts logic singleton with the ` +
        `subsystem's Api forwarding. The ceiling may fall; it may never ` +
        `rise.\n`,
    );
    for (const r of rows.slice(0, 20)) {
      console.error(`  ${String(r.statics.length).padStart(2)}  ${r.cls.padEnd(24)} ${r.file}`);
    }
    if (rows.length > 20) console.error(`  … and ${rows.length - 20} more (--report for all)`);
    process.exit(1);
  }

  if (total < LIB_STATICS_CEILING) {
    console.error(
      `✖ lint:lib-statics — ${total} public static(s), and the ceiling is still ${LIB_STATICS_CEILING}. ` +
        `Lower it to ${total}: the difference is room for the next one (and a tree that was not read counts none).`,
    );
    process.exit(1);
  }

  console.log(
    `✔ lint:lib-statics — ${total} public static(s) on non-Api classes ` +
      `(ceiling ${LIB_STATICS_CEILING}); ${internal} of them declared @internal.`,
  );
}

if (process.argv[1] && /check-lib-statics\.ts$/.test(process.argv[1])) main();
