/**
 * TemplateApplier — **the content step: what the ROW says, put onto the
 * instance.** The clone pipeline's one authored-data step, three phases
 * deep and aware of which of the three occasions it is running on.
 *
 * ⭐⭐ It was called `TemplateApplier` until 2026-10-01, and the rename
 * is the point of the hydration build rather than a tidy-up. *Hydration*
 * is now reserved for the other thing entirely — filling an instance from
 * what the world REMEMBERED about it (`holder_snapshots`, `beliefs`),
 * keyed on the instance's own identity and with a capture counterpart.
 * This class does the opposite job: it applies what an AUTHOR wrote,
 * keyed on a template path, with no capture side at all. Calling both
 * "hydration" is what made the first cut of this build try to unify five
 * things that were alike with one that was not.
 *
 * ## The three phases
 *
 * Each runs to completion before the next begins, so every property has
 * settled before any instruction reads one, and both have settled before
 * anything is written to a ledger.
 *
 *   1. **property** — every `persistent` field the host's `fieldMeta`
 *      declares. Marshalled values are un-marshalled first, then
 *      `await host.set<Field>(value)` when that method exists, else
 *      bracket-assign (which still fires an accessor pair on the
 *      prototype, so a setter-declared invariant holds either way).
 *   2. **instruction** — every `instruction` field.
 *      `await host.apply<Field>(value)`, and the applier is **required**:
 *      a declared instruction field with no `applyX` is a configuration
 *      bug, surfaced loudly rather than skipped.
 *   3. **seed** — every `seed` field. `await host.seed<Field>(value)`,
 *      also required. This is an authored HISTORY being written into the
 *      ledger that owns it (a prologue into the chronicle, dispositions
 *      into the trait log, claims into renown and the transcript), which
 *      is why it is last and why it is mint-only. A `seedWhenAbsent`
 *      field is seeded from the host's own value when the row states
 *      none (a person's people's temperament rides `dispositions`).
 *
 * ## The three modes
 *
 * | mode | who calls it | phase 1 | phase 2 | phase 3 |
 * |---|---|---|---|---|
 * | `mint` | `StuffApi.clone` | all | all | all |
 * | `go-live` | `TemplateApi.restoreFromTemplate` (a CMS save, `pack sync`) | all but `birthOnly` | all | — |
 * | `restore` | `PersistableApi.materialize` | all, `birthOnly` included | — | — |
 *
 * ⚠⚠ **`go-live` skipping `birthOnly` is a money fix, not a nicety.** A
 * CMS save or a pack reconcile re-applies a row's authored fields to
 * every LIVE instance at that path. `Coin` authors `quantity: 1`, so
 * going live on the coin row reset every coin stack in the world to one
 * — minting and burning outside the conservation chokepoint, invisibly.
 * The field's owner declares the hazard (`Stackable.quantity`), because
 * it is a property of the FIELD wherever it is authored.
 *
 * ⚠ **`restore` is not go-live.** It replays a record of what this
 * instance actually had, so a birth-only field is exactly what it must
 * write. Phases 2 and 3 are skipped by SELECTION, not by special case:
 * an instruction or seed field never appears in a captured field slice.
 *
 * ## Once-ness
 *
 * The applier owns *when* (phase 3 at mint only). The LEDGER owns
 * *whether it has already happened*, and keeps its own guard — because a
 * re-clone after a destruct is a genuinely new mint, and only the ledger
 * knows the history is already written. `Cast.seedPrologue` skips if any
 * `claim` row exists; `RenownApi.seedTo` counts the evidence already on
 * the log and writes only the difference.
 *
 * ## Where a cross-field rule goes
 *
 * On the class, not here. A per-field shape rule belongs on the field's
 * setter (this applier routes through it for free); a cross-field
 * invariant belongs in the host's own `set<Field>`/`apply<Field>`. There
 * is no second applier to subclass — a row cannot name one and the
 * engine resolves exactly this one.
 */

import { MixinApi } from '../../api/mixin';
import { StuffApi } from '../../api/stuff';
import { PackApi } from '../../api/pack';
import { Idea } from '../../lib/stuff/Idea';
import type { Stuff } from '../../lib/stuff/Stuff';
import type { Marshaller } from '../../lib/persistence/Marshaller';
import { TemplatePaths } from '../../lib/paths';
import { AROMA_PATH_SHAPE } from '../../lib/perception/Aroma';
import { SENSATION_PATH_SHAPE } from '../../lib/perception/Sensation';
import { DiagnosticApi } from '../../api/diagnostics';

import type { BoundaryRole } from '../../lib/security/BoundaryRole';
type Indexable = Record<string, unknown>;

/**
 * Which occasion the applier is running on. See the table above — the
 * mode decides which phases run and whether `birthOnly` fields are
 * pushed, and there is deliberately no default: every call site states
 * which of the three it is.
 */
export type ApplyMode = 'mint' | 'go-live' | 'restore';

/**
 * Extends `Idea` so the clone pipeline can produce it the same way it
 * produces every other templated Stuff — `StuffApi.singleton` resolves
 * one instance, reused across every backing it fills (it is stateless by
 * contract). No special-case resolver; HMR comes for free through the
 * standard clone integration.
 */
export default class TemplateApplier extends Idea {
  /**
   * a stateless engine singleton used as a pure function BY the clone pipeline.
   *
   * See `lib/security/BoundaryRole.ts` — this replaces a
   * hand-maintained list in `api/security.ts` /
   * `BootstrapManager`, and `lint:boundary-roles` holds the
   * `commons` census at its measured ceiling.
   */
  static boundaryRole: BoundaryRole = 'infrastructure';

  /**
   * The applier's own row. ⭐ Its `data` is empty, which is what
   * terminates the resolution recursion now that a row no longer names
   * its applier: cloning the applier plans no applier.
   */
  public static readonly templatePath = TemplatePaths.templateApplier;

  /**
   * The template paths a constituent value carries: a string, an array of
   * strings, or an object's string values (a map of slot → material) — and,
   * one level down or deeper, every path-shaped string inside the lists and
   * records a relation field is made of (a mixture's `composition[].
   * materialPath`, a melt rung's `becomes`, an enclosure layer's
   * `material`), so a material's relations load with it (load-on-use D2 b).
   * Nested values count only when they begin `/`: a nested word (a rung's
   * `kind`, a part's name) is never a citation.
   */
  private static pathsIn(raw: unknown): string[] {
    // ⚠ (#136) A bare word is never a citation at the top level either:
    // `roof: none` / `enclosure: none` named no row and logged an
    // `ensureConstituent('none'): no such row` warning per place per boot.
    if (typeof raw === 'string') return raw.startsWith('/') ? [raw] : [];
    const out: string[] = [];
    const top = Array.isArray(raw)
      ? raw
      : raw !== null && typeof raw === 'object'
        ? Object.values(raw as Record<string, unknown>)
        : [];
    const nested = (v: unknown, depth: number): void => {
      if (depth > 6) return;
      if (typeof v === 'string') {
        // An aroma or a sensation is a document, not a row: nothing to stand
        // up here (a flavor change's `fades` and `gains`; a nose and a mouth
        // read them on use).
        if (v.startsWith('/') && !AROMA_PATH_SHAPE.test(v) && !SENSATION_PATH_SHAPE.test(v)) out.push(v);
      } else if (Array.isArray(v)) {
        for (const x of v) nested(x, depth + 1);
      } else if (v !== null && typeof v === 'object') {
        for (const x of Object.values(v as Record<string, unknown>)) nested(x, depth + 1);
      }
    };
    for (const v of top) {
      if (typeof v === 'string') {
        if (v.startsWith('/')) out.push(v);
      } else nested(v, 1);
    }
    return out;
  }

  /**
   * Put `data` onto `host`, three phases in order, as the occasion
   * named by `mode` allows.
   */
  public async apply(
    host: Stuff,
    data: Record<string, unknown>,
    opts: { mode: ApplyMode }
  ): Promise<void> {
    const constructor = host.constructor as new (...args: unknown[]) => Stuff;
    const meta = MixinApi.getAllFieldMeta(constructor) as Record<
      string,
      { birthOnly?: true; neverAuthored?: true; ref?: string } | undefined
    >;
    const persistentFields = MixinApi.getAllPersistentFields(constructor);
    const marshallerPaths = MixinApi.getAllFieldMarshallers(constructor);
    const target = host as unknown as Indexable;
    const mode = opts.mode;

    // ── Phase 1: property fields ────────────────────────────────────
    for (const field of persistentFields) {
      if (!(field in data)) continue;
      // ⚠⚠ The money fix. An authored value-bearing field is right for a
      // newly-minted instance and wrong for a live one.
      if (mode === 'go-live' && meta[field]?.birthOnly) continue;
      // ⛔ A field no row may state: refused, and its author told.
      if (mode !== 'restore' && meta[field]?.neverAuthored) {
        this.reportRefused(host, field);
        continue;
      }
      const raw = data[field];
      // ⭐ A CONSTITUENT loads with its holder (the scan sweep): what a
      // thing is made of is read synchronously, so the cited rows stand
      // up before the field is set — on mint, go-live and restore alike.
      if (meta[field]?.ref === 'identity:constituent') {
        let gone: string | null = null;
        for (const cited of TemplateApplier.pathsIn(raw)) {
          const stands = await StuffApi.ensureConstituent(cited, host.getTemplatePath());
          if (!stands && gone === null) gone = cited;
        }
        // ⭐ A stale reference never bricks a restore (stale-reference
        // boot): a record that cites a row since moved or deleted sets
        // THIS FIELD aside, says so, and the rest of the record restores.
        // Set, its setter's synchronous read would meet the missing row
        // and throw — and at boot nothing above it catches. Mint and
        // go-live keep the degraded holder (`lint:census` refuses the row).
        // ⚠ Not when the row's pack was left out of this world
        // (`SAXONBERG_PACKS`): that is a deploy missing a pack, not a stale
        // record, and the restore throws naming it rather than dropping it.
        if (gone !== null && mode === 'restore') {
          const absent = PackApi.uninstalledPackOf(gone);
          if (absent !== null) {
            throw new Error(
              `TemplateApplier: restore of '${field}' on ` +
                `${host.getIdentityPath() ?? host.stuffId} cites '${gone}', which pack ` +
                `'${absent}' ships — and this world did not install it (SAXONBERG_PACKS). ` +
                `Not a stale reference: install the pack.`,
            );
          }
          console.warn(
            `TemplateApplier: restore skipped '${field}' on ` +
              `${host.getIdentityPath() ?? host.stuffId} — it cites '${gone}', ` +
              `which no row holds (a stale reference; the rest restores)`,
          );
          continue;
        }
      }
      const path = marshallerPaths[field];
      let value: unknown;
      if (path && raw != null) {
        // Lazy resolution: `singleton(path)` returns the cached
        // marshaller if one exists, else clones from the seeded row —
        // the same way the pipeline resolves this applier. Tests bypass
        // Mongo and pre-register marshallers up front (see
        // `__tests__/quantity-marshaller-test-helpers.ts`); in
        // production the seeder put the row in `content` at boot.
        //
        // A null/undefined stored value skips the marshaller (its
        // `fromStored` expects a live value) — the null round-trip
        // mirrors the capture-side guard for an unset optional
        // marshalled field.
        const marshaller = await StuffApi.singleton<
          Marshaller<unknown, unknown>
        >(path);
        value = marshaller.fromStored(raw);
      } else {
        value = raw;
      }
      const setterName = 'set' + MixinApi.pascalCase(field);
      const setter = target[setterName];
      if (typeof setter === 'function') {
        // Async-safe: `await` of a non-Promise resolves to the value, so
        // a synchronous setter behaves exactly as a bracket-assign
        // would, while an asynchronous one that touches other Stuff
        // completes before the next field is processed.
        await (setter as (v: unknown) => unknown | Promise<unknown>).call(
          target,
          value
        );
      } else {
        // Fallback: bracket-assign. An accessor pair on the prototype
        // still fires; a plain public field just receives the value.
        target[field] = value;
      }
    }

    // ── Phase 2: instruction fields ─────────────────────────────────
    // ⚠ Skipped on `restore` by SELECTION: a captured field slice is
    // drift-guarded to declared persistent fields, so an instruction
    // field never appears in one. The explicit mode check below is
    // belt-and-braces and documents the intent.
    if (mode !== 'restore') {
      await this.dispatchPhase(
        host,
        data,
        this.instructionOrder(constructor),
        'apply',
        'instruction'
      );
    }

    // ── Phase 3: seed fields ────────────────────────────────────────
    // ⚠⚠ MINT ONLY. Going live re-applies a row to objects that are
    // already in the world; re-seeding one would write its authored
    // history into the ledger a second time.
    if (mode === 'mint') {
      await this.dispatchPhase(
        host,
        data,
        MixinApi.getAllSeedFields(constructor),
        'seed',
        'seed'
      );
      // ⭐ And say so when a key nobody will apply slipped through.
      this.reportUnapplied(host, data, constructor);
    }
  }

  /** Say that a row stated a field no row may state (`fieldMeta.neverAuthored`). */
  private reportRefused(host: Stuff, field: string): void {
    const path = host.getTemplatePath();
    if (!path) return;
    void DiagnosticApi.record({
      path,
      severity: 'error',
      message: `'${field}' is refused: the engine writes it, and no row may. The line does nothing.`,
    }).catch(() => {
      // Nothing to do: the finding is advisory, and the line is refused either way.
    });
  }

  /**
   * ⭐⭐ **A data key nobody will apply used to vanish in total silence**,
   * and that is the single most expensive property of the old content
   * step. Both loops `continue` on a key the class does not declare, so
   * the author's line simply had no effect — no throw, no warning, no
   * diagnostic. It cost `material:` on 49 rows across eight packs (a sack
   * of wheat that was "not grain" at the mill), `name:` and
   * `description:` on the bar, `primaryKeyword` on a family of rooms, and
   * a zone's whole `deposit:` orebody.
   *
   * ⚠ It is a WARNING and not a throw, because an unapplied key is a
   * legitimate authoring act: ~161 rows are parsed directly by a
   * catalogue class that reads its own `data`, and refusing those would
   * be refusing content that works. The diagnostic makes the far more
   * common cause — a typo — visible at the `errors` verb.
   *
   * One record per `(templatePath, key-set)` per process: a row cloned a
   * thousand times is one finding, not a thousand.
   */
  private reportUnapplied(
    host: Stuff,
    data: Record<string, unknown>,
    constructor: new (...args: unknown[]) => Stuff
  ): void {
    const keys = Object.keys(data);
    if (keys.length === 0) return;
    const applied = new Set<string>([
      ...MixinApi.getAllPersistentFields(constructor),
      ...MixinApi.getAllInstructionFields(constructor),
      ...MixinApi.getAllSeedFields(constructor),
    ]);
    const unapplied = keys.filter((k) => !applied.has(k));
    if (unapplied.length === 0) return;
    const path = host.getTemplatePath();
    if (!path) return;
    const fingerprint = `${path}|${unapplied.slice().sort().join(',')}`;
    if (TemplateApplier.#reported.has(fingerprint)) return;
    TemplateApplier.#reported.add(fingerprint);
    // ⚠⚠ **Fire-and-forget, and the `.catch` is NOT decoration.** This
    // runs on EVERY clone in the game, and a diagnostic that cannot be
    // written must never take down the thing it was describing. Found by
    // the full suite: a test that stubs `PersistenceManager.get` with a
    // partial object makes `DiagnosticApi.record` throw, and with no
    // catch the rejection surfaced as an unhandled error — in a file
    // that had nothing to do with this build. In production the same
    // shape is a store hiccup during a clone cascade. The precedent is
    // `BeliefStore._writeThrough`, for the same reason.
    //
    // ⚠ No `channel` — it DERIVES from the row's path
    // (`DiagnosticChannel.pathToChannel`), which is the point of that
    // taxonomy: a finding about `/world/lounge/...` belongs to the
    // lounge's channel and reaches whoever reads it, and a hardcoded
    // `'template'` would have routed every one of these to a channel
    // nobody subscribes to. Author attribution derives from the path too.
    void DiagnosticApi.record({
      path,
      severity: 'warning',
      message:
        `data key(s) [${unapplied.join(', ')}] are applied by nobody: ` +
        `${constructor.name} declares no such field, so each one is ` +
        `discarded. If the class reads this row's data itself, this is ` +
        `expected; otherwise check the spelling.`,
    }).catch(() => {
      // Nothing to do and nothing to say: the finding is advisory, and
      // the clone it describes has already succeeded.
    });
  }

  /**
   * ⭐ Per-process de-duplication for {@link reportUnapplied}, keyed on
   * `(templatePath, key-set)`.
   *
   * ⚠ A STATIC on the Api-layer side of the applier, and `#` is fine
   * here precisely because it is static — the proxy-receiver hazard that
   * forced `dispatchPhase` to be TypeScript `private` applies to instance
   * members only.
   */
  static #reported: Set<string> = new Set();

  /**
   * Clear the per-process de-dup set. ⚠ Test seam, and it has to exist:
   * the de-dup is deliberately process-wide, so a second test in the
   * same file would otherwise observe nothing and pass vacuously.
   *
   * @internal — a test seam: the de-dup lasts the process, so a second case would pass
   * vacuously.
   */
  public static _resetReportedForTesting(): void {
    TemplateApplier.#reported.clear();
  }

  /**
   * Phases 2 and 3 are the same dispatch with a different prefix and a
   * different field set: look up `<prefix><Field>`, require it, await it.
   * The method is REQUIRED in both — a declared field with no method is
   * a configuration bug, and the silent skip is the failure class this
   * whole build exists to remove.
   *
   * ⚠ TypeScript `private`, NOT `#`. Every Stuff is wrapped in the
   * call-security proxy and instance dispatch runs `method.apply(proxy,
   * args)`, so inside `apply()` `this` IS the proxy — and a `#` slot
   * lives on the raw target only, so `this.#dispatchPhase(...)` throws
   * `Receiver must be an instance of class TemplateApplier`. This is
   * CLAUDE.md § Member Privacy hard constraint 2, and it fired on the
   * first run of the phase tests.
   */
  /**
   * The Phase-2 order: the chain's instruction fields, each moved after
   * the fields its `appliedAfter` names (`props` after `costume` — a
   * person dressed before it is handed what it carries).
   */
  private instructionOrder(constructor: new (...args: unknown[]) => Stuff): string[] {
    const meta = MixinApi.getAllFieldMeta(constructor);
    const order = MixinApi.getAllInstructionFields(constructor);
    for (const field of [...order]) {
      const after = meta[field]?.appliedAfter ?? [];
      const last = Math.max(-1, ...after.map((f) => order.indexOf(f)));
      const at = order.indexOf(field);
      if (last > at) {
        order.splice(at, 1);
        order.splice(last, 0, field);
      }
    }
    return order;
  }

  private async dispatchPhase(
    host: Stuff,
    data: Record<string, unknown>,
    fields: readonly string[],
    prefix: 'apply' | 'seed',
    label: string
  ): Promise<void> {
    const target = host as unknown as Indexable;
    const constructor = host.constructor as { name: string };
    const meta = MixinApi.getAllFieldMeta(host.constructor as never);
    for (const field of fields) {
      // ⭐ A `seedWhenAbsent` field seeds at mint from the host's own value
      // when the row states none (species W4 — the people's temperament).
      const absentSeed = !(field in data) && meta[field]?.seedWhenAbsent === true;
      if (!(field in data) && !absentSeed) continue;
      const methodName = prefix + MixinApi.pascalCase(field);
      const method = target[methodName];
      if (typeof method !== 'function') {
        throw new Error(
          `TemplateApplier: ${label} field '${field}' on ` +
            `${constructor.name} declares no '${methodName}' method. ` +
            `A ${label} field must provide one; either add ` +
            `'${methodName}' or drop '${label}: true' from its fieldMeta.`
        );
      }
      await (method as (v: unknown) => unknown | Promise<unknown>).call(
        target,
        absentSeed ? target[field] : data[field]
      );
    }
  }
}
