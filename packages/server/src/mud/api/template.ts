/**
 * TemplateApi — typed convenience wrapper + folder/leaf validation
 * utilities for the `content` collection.
 *
 * Templates themselves are modelled as `Template extends Document`
 * (`lib/stuff/Template`) — the standard CRUD surface
 * (`save`/`findById`/`find`/`delete`) lives there, alongside the
 * `findByPath` and `findDescendants` helpers. This Api class layers on:
 *
 *   - `saveTemplate(...)` — typed factory that upserts by path
 *   - `validateFolderLeafSave` / `validateFolderLeafDelete` — invariant
 *     enforcement consumed by `DomainHook` (the chokepoint for both
 *     direct PM writes and `Template.save()` — both flow through PM
 *     dispatch and trip the hook either way).
 *
 * Phase 7 Decision 12 — folder/leaf invariant:
 *   - Folders = Zone templates. MAY have descendant templates.
 *   - Leaves  = any non-Zone template. MUST NOT have descendant templates.
 *
 * Thin, security-gated forwarding shell: the upsert + validation +
 * snapshot/restore logic lives in the hot-reloadable {@link TemplateLogic}
 * singleton at `/platform/idea/api/template`, reached synchronously via
 * `StuffApi.singletonSync`. `dest /platform/idea/api/template` reloads it.
 */

import AppStore from '../platform/idea/AppStore';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import type { Stuff } from '../lib/stuff/Stuff';
import { TemplateLogic } from '../platform/idea/api/TemplateLogic';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';

export { TemplateError } from '../lib/stuff/TemplateError';
export type { TemplateSpec, TemplateOwn } from '../lib/stuff/Template';

import type { Template, TemplateSpec } from '../lib/stuff/Template';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import type { NounPhrase } from '../lib/description/NounPhrase';

const LOGIC_PATH = '/platform/idea/api/template';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/TemplateLogic', import.meta.url)
);

/** Resolve the HMR-able TemplateLogic singleton (sync). */
const APP_STORE = '/platform/idea/AppStore';

/**
 * ⭐ Who reads a row whole by path (cms /finalize): the shell's four
 * readers and the CMS's locate — not any script. A row's read rule is the
 * CMS's; these doors apply only a token's.
 */
const TemplateRowReaders = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/platform/idea/cmd/shell/CatController'),
  SecurityPolicies.FromModule('/platform/idea/cmd/shell/CpController'),
  SecurityPolicies.FromModule('/platform/idea/cmd/shell/LsController'),
  SecurityPolicies.FromModule('/platform/idea/cmd/shell/GrepController'),
  SecurityPolicies.FromModule('/platform/idea/api/CmsLogic#CmsLogic'),
);

function logic(): TemplateLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'TemplateLogic'
      ) as typeof TemplateLogic | null) ?? TemplateLogic)()
  );
}

/** One key the applier will put on an instance, and how. */
/**
 * What a gated template write answers: the rows it wrote or deleted, or
 * the refusal and the row it refused on — `access-denied` (no title),
 * `no-template`, `has-descendants` (a folder that still holds rows),
 * `extended` (another row names it as `extends:`).
 */
export type TemplateWrite =
  /** `version`: the row's version after a one-row write (cms D6). */
  | { ok: true; paths: string[]; version?: string }
  | {
      ok: false;
      reason: 'access-denied' | 'no-template' | 'has-descendants' | 'extended';
      path: string;
    };

export interface FillField {
  field: string;
  /** Which of the applier's three phases handles it. */
  phase: 'property' | 'instruction' | 'seed';
  /**
   * Applied at mint, never pushed by a go-live — a stack's `quantity`.
   * The thing an author most needs to know about a value-bearing field.
   */
  birthOnly: boolean;
}

/** A source an instance of this row will also be filled from. */
export interface FillSource {
  /** The declaring mixin's name. */
  mixin: string;
  /** Where it reads from — a collection, a tree, a pack's own store. */
  source: string;
}

/** See {@link TemplateApi.describeFill}. */
export interface FillDescription {
  applies: FillField[];
  /** Keys nobody will apply. A warning, never a refusal. */
  unapplied: string[];
  remembers: FillSource[];
}

export class TemplateApi {
  /**
   * Upsert a Template at `path`. Looks up an existing Template at the
   * same path (so the underlying upsert reuses its `_id`), writes the
   * RAW row (`class` / `extends` / `data` exactly as
   * the author stated them — a save never flattens an inherited value),
   * and saves through `Document.save()`. The
   * folder/leaf invariant fires through `DomainHook` against the PM
   * chokepoint — direct `template.save()` is equivalent.
   *
   * Records one append-only `AuthoringEvent` for `path` after the save
   * commits — the authorship ledger the producer stock reads. The author is
   * **derived from the dispatched execution context**, not a parameter (so
   * it can't be spoofed); an unattributable context (programmatic / system
   * save) records nothing. This is the single chokepoint both the in-world
   * authoring verbs and the REST CMS funnel through, so it is the one
   * centralized writer of provenance. See {@link ProvenanceApi}.
   *
   * ⭐ `expected` is the version the writer READ (cms D6, D7): the save
   * compares it against the row as stored, inside the row's write section,
   * and refuses `stale-version` when it moved. Omitted, the save waits its
   * turn and lands.
   *
   * @returns The saved Template's MongoDB `_id`.
   */
  public static async saveTemplate(
    path: string,
    spec: TemplateSpec,
    expected?: string,
  ): Promise<string> {
    return logic().saveTemplate(path, spec, expected);
  }

  /**
   * {@link saveTemplate} as the ACTING principal (derived from the
   * dispatched context, never passed): refuses `access-denied` unless it
   * may write at `path` (a live Zone there: the zone-mutation role;
   * else the covering title, `AccessApi.canAtPath`). The in-world
   * authoring verbs write through this — the gate is the write's
   * (controller-liquidity D9). A save error still throws `TemplateError`.
   * ⭐ The gate counts the row's live instances BY IDENTITY: exactly one
   * answers for itself (`AccessApi.can`, a Zone `canMutateZone`); none or
   * many, the covering title does (#350). `expected` as
   * {@link saveTemplate}'s; the answer carries the row's new version.
   */
  public static async writeTemplate(
    path: string,
    spec: TemplateSpec,
    expected?: string,
  ): Promise<TemplateWrite> {
    return logic().writeTemplate(path, spec, expected);
  }

  /**
   * May the ACTING principal write the row at `path`? {@link writeTemplate}'s
   * own gate, asked without a write — so a door that validates before it
   * writes (the CMS) asks the one gate first, and loads nothing for a
   * writer who may not write there. Answers only about the caller's own pen.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static async mayWrite(path: string): Promise<boolean> {
    return logic().mayWrite(path);
  }

  /**
   * ⭐ The row at `path` as the shell's readers ask for it (cms D8) — the
   * door `cat` and `cp` read a row through: through an access token,
   * refused without `read` or outside the token's extent (the token's
   * refusal is thrown); by hand, exactly `Template.findByPath`, applying
   * NO content read rule — what those verbs show a hand is unchanged (the
   * CMS asks its own read rule before it asks here). Null when there is no
   * row. ⚠ Not a public read: admitted only to its callers (cms /finalize).
   */
  @CallSecurity(TemplateRowReaders)
  public static async row(path: string): Promise<Template | null> {
    return logic().row(path);
  }

  /**
   * Every row at or under `path` as the shell's readers ask for them — the
   * door `ls` and `grep` list through, gated as {@link row} is, at `path`,
   * and admitted to the same callers.
   */
  @CallSecurity(TemplateRowReaders)
  public static async rowsUnder(path: string): Promise<Template[]> {
    return logic().rowsUnder(path);
  }

  /**
   * Make a FOLDER at `path` as the acting principal — {@link writeTemplate}
   * of the content tree's folder row (a `FolderZone`), so no verb carries
   * the tree's rule for what a folder is (controller-liquidity W8:
   * `mkdir` named the class itself).
   */
  public static async makeFolder(
    path: string,
    data: Record<string, unknown> = {},
  ): Promise<TemplateWrite> {
    return logic().makeFolder(path, data);
  }

  /**
   * Move the row at `src` to `dst` as the acting principal — title over both ends, and
   * every refusal (no row, a parent with descendants or extenders) before
   * the first write, so a refused move leaves nothing behind.
   */
  public static async move(
    src: string,
    dst: string,
  ): Promise<TemplateWrite> {
    return logic().move(src, dst);
  }

  /**
   * Delete the row at `path` — and with `recursive`, every row under it —
   * as the acting principal. Title is asked of every row it would delete, and a row
   * outside the subtree extending one inside refuses, before the first
   * delete.
   */
  public static async deleteSubtree(
    path: string,
    recursive = false,
  ): Promise<TemplateWrite> {
    return logic().deleteSubtree(path, recursive);
  }

  /**
   * The paths of every row naming `path` as its parent — the read the
   * delete refusal is built on, and the read a future go-live fan-out
   * would iterate (legibility-slate).
   */
  public static async findExtenders(path: string): Promise<string[]> {
    return logic().findExtenders(path);
  }

  /**
   * ⭐ What the row at `path` is CALLED — its `shortDescription` in its
   * `register`, as a {@link NounPhrase} (`extends:` resolved) — or `null`
   * when there is no such row or it names nothing. Load on use: one row
   * read by path, nothing instanced. For a surface that must name a KIND
   * or a place without standing it up (the `job` board's gig lines —
   * front-page-sources D26c); never a key in its place.
   */
  public static async presentationOf(path: string): Promise<NounPhrase | null> {
    return logic().presentationOf(path);
  }

  /**
   * Validate a candidate domain-template doc against the folder/leaf
   * invariant. Used by `DomainHook.aroundSave`.
   *
   * Rejects:
   *   1. Path doesn't start with `/`.
   *   2. Doc shape isn't a template (missing `path` or `class`).
   *   3. Leaf save with existing children — "Cannot save leaf template at
   *      `P`; child templates already exist beneath it."
   *   4. Any save under a non-Zone ancestor — "Ancestor `A` is a leaf
   *      template, not a zone folder."
   *
   * Zone classification uses the runtime `class` field via
   * `ZoneApi.isFolderClass` — a Zone subclass extends `Zone`,
   * regardless of whether anyone registered it in a central
   * allow-list.
   */
  public static async validateFolderLeafSave(
    doc: Record<string, unknown>
  ): Promise<void> {
    return logic().validateFolderLeafSave(doc);
  }

  /**
   * Reject saving a `domain`-collection Template under an engine-
   * reserved template-path prefix (see `ReservedTemplatePrefixes` in
   * `lib/paths.ts`). `/platform/idea/api/` is owned by the surface-architecture
   * logic singletons (`StuffApi.singletonSync`); a Template authored
   * there would be mis-returned by the singleton lookup as the
   * wrong-class logic instance, so the namespace must stay DB-free.
   *
   * Used by `DomainHook.aroundSave` alongside `validateFolderLeafSave`
   * and `validateNoAuthoredContainer`.
   */
  public static async validateReservedPath(
    doc: Record<string, unknown>
  ): Promise<void> {
    return logic().validateReservedPath(doc);
  }

  /**
   * Refuse a domain-template doc that authors `data.container` (retired
   * in the scan sweep's review, 2026-10-15): containment is runtime
   * state, set by whoever places the thing. Used by
   * `DomainHook.aroundSave`; `lint:instanceable` refuses the key in pack
   * content.
   */
  public static async validateNoAuthoredContainer(
    doc: Record<string, unknown>
  ): Promise<void> {
    return logic().validateNoAuthoredContainer(doc);
  }

  /**
   * Validate a candidate delete against the folder/leaf invariant: a Zone
   * template cannot be deleted while descendants still reference it as a
   * folder.
   *
   * Used by `DomainHook.aroundDelete`. Looks up the doc by `_id` to
   * discover its path and class — the delete primitive only carries an id.
   */
  /**
   * Every distinct backing `class` path across the templates collection —
   * the blueprint catalogue's derive input (one structural blueprint per
   * class). Strings only; a malformed row's `class` is dropped.
   */
  public static async distinctClasses(): Promise<string[]> {
    return logic().distinctClasses();
  }

  public static async validateFolderLeafDelete(id: string): Promise<void> {
    return logic().validateFolderLeafDelete(id);
  }

  /**
   * Generate ancestor paths, nearest first: `/a/b/c` → `['/a/b', '/a']`.
   * Root `/` excluded. Re-exported from `Template.ancestorPaths` for
   * symmetry with the validators that use it.
   */
  static ancestorPaths(path: string): string[] {
    return logic().ancestorPaths(path);
  }


  /**
   * ⭐⭐ **What will fill this row in** — the one answer, for the four
   * surfaces that print it.
   *
   * Three lists, and the third is the one an author had no way to see at
   * all before:
   *
   *   - **applies** — the keys the applier will put on the instance,
   *     with the phase that does it (`property` / `instruction` /
   *     `seed`) and whether the field is `birthOnly` (applied at mint,
   *     never pushed by a go-live).
   *   - **unapplied** — keys nobody will apply. ⚠ NOT an error: a
   *     catalogue class that parses its own row's `data` directly is a
   *     legitimate authoring act, and ~161 rows do it. It is a warning
   *     because the far more common cause is a typo, and until now the
   *     applier discarded such a key in total silence (`material:`
   *     instead of `_materialPath:` cost 49 rows across eight packs).
   *   - **remembers** — the sources the effective class's composition
   *     declares, so an author can see that an instance of this row will
   *     also be filled from somewhere the row does not mention.
   *
   * ⭐ One method, four readers (`cat`, `write`, the Studio's create
   * disposition, the CMS's `templateMeta`), so the sentence has exactly
   * one copy. Takes a SPEC rather than only a path, because `write` has
   * to answer before the row exists.
   */
  public static async describeFill(spec: {
    path?: string;
    class?: string;
    extends?: string;
    data?: Record<string, unknown>;
  }): Promise<FillDescription> {
    return logic().describeFill(spec);
  }

  /**
   * Re-hydrate a live Stuff host's in-memory state from its current
   * Template doc. Operates on the existing instance; preserves
   * identity / stuffId / wired Interactives. Phase 1 setters
   * overwrite field values; Phase 2 appliers re-fire (each is
   * idempotent — `props:` is once-guarded).
   *
   * v1 coordination: developer/admin operation; does NOT
   * synchronize against multiplexed observers.
   *
   * Throws on missing templatePath, missing Template doc, or
   * hydration failure.
   */
  /**
   * ⭐ The app store (stream arrival D21): the apps packs published with an
   * `app-listing` document, by the listing's word — what `apps` lists and
   * `apps install` installs.
   */
  public static appStore(): AppStore {
    return StuffApi.singletonSync(APP_STORE, () => new AppStore());
  }

  public static async restoreFromTemplate(stuff: Stuff): Promise<void> {
    return logic().restoreFromTemplate(stuff);
  }

  /**
   * ⭐ Resolves once every row write queued at the moment of the call
   * has landed (P32): the planned stop waits on it before the process
   * ends, so a write in flight is kept rather than cut. Only a root may
   * call it (`SystemRoot`, as `WorldClockApi.shutdown`: the stop runs
   * under its own root).
   */
  @CallSecurity(SecurityPolicies.SystemRoot)
  static settleWrites(): Promise<void> {
    return logic().settleWrites();
  }
}

SecurityApi.decorateApiClass(TemplateApi);
