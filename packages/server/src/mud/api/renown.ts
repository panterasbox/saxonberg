/**
 * RenownApi — the gated append/read surface for renown: the measured,
 * signed aggregate of social standing, the "quality" half of the
 * consumer-influence thesis. Renown is an **output you observe**, never an
 * **input you assign**.
 *
 * **Dumb store, smart consumer** (the chronicle/belief precedent). The
 * substrate stores {@link RenownEvent} rows — the RAW, pre-valence signal
 * — and aggregates them on a schedule. No valence, no score, no polarity
 * lives on a row; the value-function is applied only at recompute, so
 * re-legislating it re-scores history without rewriting a row. This is the
 * **system of record**, distinct from the curated `chronicle` narrative
 * timeline and from the per-pair `regard` belief scalar (its sibling, fed
 * by the same reaction but stored independently).
 *
 * This build ships the **substrate** — the log, the append/read seams, and
 * (later phases) the per-scope aggregate + recompute. It wires **no
 * consumer**: governance influence, NPC behaviour, and disguise/notoriety
 * read `renownOf` later.
 *
 * This Api is a thin forwarding shell: the logic lives in the
 * hot-reloadable {@link RenownLogic} singleton at `/platform/idea/api/renown`,
 * reached synchronously via `StuffApi.singletonSync`. `dest /platform/idea/api/renown`
 * reloads it.
 */

import type RenownEvent from '../lib/standing/RenownEvent';
import type {
  RenownEventFields,
  RenownScope,
} from '../lib/standing/RenownEvent';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { RenownLogic } from '../platform/idea/api/RenownLogic';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';
import type { BandName } from '../lib/standing/Band';

export type { RenownEventFields, RenownScope };

const LOGIC_PATH = '/platform/idea/api/renown';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/RenownLogic', import.meta.url)
);

/** Resolve the HMR-able RenownLogic singleton (sync). */
function logic(): RenownLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'RenownLogic'
      ) as typeof RenownLogic | null) ?? RenownLogic)()
  );
}

export class RenownApi {
  /**
   * Append one raw, scope-tagged signal row to the log. Stores the
   * pre-valence signal verbatim (no score); `at` defaults to the
   * game-time witness. No-op without an active connection.
   */
  public static async append(fields: RenownEventFields): Promise<void> {
    return logic().append(fields);
  }

  /**
   * The raw, scope-filtered log reader — the substrate read. Returns the
   * subject's signal rows within `scope` (default: Compact-wide).
   * Consumers should read the materialized aggregate (`renownOf`); this is
   * the unscored substrate seam. ⚠ Answers only the subject and the
   * system; anyone else is refused `standing-not-yours` (privacy-holes D6).
   */
  public static async eventsFor(
    subjectId: string,
    scope?: RenownScope
  ): Promise<RenownEvent[]> {
    return logic().eventsFor(subjectId, scope ?? null);
  }

  /**
   * Run a scoring pass now: re-score the subjects whose renown events
   * changed since the last pass (every subject on the first pass after a
   * start, or when the value function or an emote's valence changed) into
   * the materialized aggregate. `{ full: true }` re-scores every subject —
   * what a caller that wrote ledger rows directly needs. Applies the
   * value-function at recompute time, so re-legislating it re-scores
   * history; decay between passes is applied at read.
   */
  public static async recompute(opts?: { full?: boolean }): Promise<void> {
    return logic().recompute(opts);
  }

  /**
   * ⭐ **Seed an authored reputation** — append `reception` evidence for
   * `subjectId` until the current value function derives `band` within
   * `scope`, then schedule the fold. Returns how many rows were written
   * (`0` when the subject already reads at the band, or when no run
   * inside the cap reaches it).
   *
   * ⚠ It writes **events**, never a standing. The doctrine forbids
   * setting the figure, not authoring the evidence the figure derives
   * from — which is the dossier's founding move everywhere else.
   *
   * ⚠⚠ And it schedules a recompute, debounced. `renownOf` reads the
   * MATERIALIZED aggregate, so seeding the log alone moves nothing and a
   * bare restart re-warms from a collection the seeding never wrote.
   */
  public static async seedTo(
    subjectId: string,
    scope: RenownScope | null,
    band: BandName
  ): Promise<number> {
    return logic().seedTo(subjectId, scope ?? null, band);
  }

  /**
   * The sync cached read — the signed standing (esteem ↔ notoriety) of
   * `subject` within `scope` (default Compact-wide, the scope
   * governance reads). Returns the neutral 0 for a non-materialized scope.
   * The seam future consumers (governance / NPC / disguise) call.
   */
  public static renownOf(subjectId: string, scope?: RenownScope): number {
    return logic().renownOf(subjectId, scope ?? null);
  }

  /**
   * The measured standing, or `undefined` when the scope was never
   * materialized — the **absence-preserving companion** to
   * {@link RenownApi.renownOf}, whose `?? 0` is correct for scoring and
   * wrong for display.
   *
   * ⭐ Two different facts share one number in `renownOf`: a subject
   * measured and found neutral, and a subject never measured at all.
   * That is exactly right for a caller about to do arithmetic — a
   * missing scope contributes nothing, which is zero. It is exactly
   * wrong for a caller about to *show* the figure, which would print a
   * confident `0` for a standing nobody ever computed.
   *
   * So this is additive rather than a change to `renownOf`: every one
   * of that method's callers genuinely wants a number, and pushing the
   * `undefined` outward would only reproduce the same `?? 0` collapse
   * in each of them, further from the data. Display consumers call
   * this and render the absence honestly.
   */
  public static measuredRenownOf(
    subjectId: string,
    scope?: RenownScope
  ): number | undefined {
    return logic().measuredRenownOf(subjectId, scope ?? null);
  }
}

SecurityApi.decorateApiClass(RenownApi);
