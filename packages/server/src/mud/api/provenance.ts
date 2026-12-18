/**
 * ProvenanceApi — the authorship-ledger surface: who authored a content
 * path, derived from an append-only ledger rather than read from a mutable
 * stamp.
 *
 * The **first concrete brick of the provenance substrate** (see
 * docs/slates/platform/provenance-slate.md). Its immediate consumer is the
 * producer influence stock: `resolveCredit` asks `authorOf(zonePath)` to
 * route attributed-engagement credit. Authorship as a ledger (not a
 * `createdByPlayerId` field) is deliberate — a mutable field is not an
 * authority (the author owns the `data` blob), is re-stampable on every
 * save, and is audit-gapped. The ledger answers all three: append-only, one
 * row per authoring act, `authorOf` **derives** the original author as the
 * earliest row.
 *
 * **Dumb store, smart consumer** (the renown / chronicle precedent). The
 * author on each row is **derived from the dispatched execution context**
 * (`ExecutionContextApi.getActingAuthor`) — never a caller-supplied value,
 * never read from the author-controlled `data` blob — so it cannot be
 * spoofed. The write is **centralized**: `recordAuthoring` is gated to the
 * single `TemplateApi.saveTemplate` chokepoint that every authoring
 * transport (the in-world verbs and the REST CMS) funnels through. The
 * operator-trust residue (a developer forging rows) is the *same*
 * irreducible boundary as `renown_events`, answered by tamper-evidence +
 * transparency + exit later — it meets the existing bar, doesn't lower it.
 *
 * This Api is a thin forwarding shell: the logic lives in the hot-reloadable
 * {@link ProvenanceLogic} singleton at `/platform/idea/api/provenance`, reached
 * synchronously via `StuffApi.singletonSync`.
 */

import type AuthoringEvent from '../lib/standing/AuthoringEvent';
import type { AuthoringEventFields } from '../lib/standing/AuthoringEvent';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { CallSecurity, TestOnly } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import { ProvenanceLogic } from '../platform/idea/api/ProvenanceLogic';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';

export type { AuthoringEventFields };

/**
 * One holder's share of a path's credit (standing plan D30): `holder` is a
 * durable identity (a character's `/platform/agent/Avatar/<playerId>`, or
 * `git:<email>` for a git author no account has linked), `weight` its part
 * — shares are read in proportion to their weights.
 */
export interface CreditShare {
  holder: string;
  weight: number;
  /** The commit git's credit was read at, when the share came from git (a receipt's card names it). */
  commit?: string;
}

/**
 * ⭐ One binding of a clause of law (standing plan D24–D30): the code bound
 * to it (`@law`), whether a passing test of its clause ran it at its
 * current code and test (`verified` — an unverified binding earns
 * nothing), the commit that verification stands at, and who wrote the
 * bound member, as shares resolved like a row's.
 */
export interface ClauseBinding {
  /** The key the gate notes: `<clause>#<member>`. */
  binding: string;
  /** `<Class>.<member>`. */
  member: string;
  /** Its part of the clause beside the clause's other bindings (null: equal). */
  coverage: number | null;
  verified: boolean;
  /** The last commit to touch the binding or its clause test, when verified. */
  verifiedAt: string | null;
  /** The clause test that verified it. */
  test: string | null;
  shares: CreditShare[];
}

const LOGIC_PATH = '/platform/idea/api/provenance';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/ProvenanceLogic', import.meta.url)
);

/** Resolve the HMR-able ProvenanceLogic singleton (sync). */
function logic(): ProvenanceLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'ProvenanceLogic'
      ) as typeof ProvenanceLogic | null) ?? ProvenanceLogic)()
  );
}

export class ProvenanceApi {
  /**
   * Record one authoring act for `path` (append-only). The author is NOT a
   * parameter — it is derived from the dispatched execution context inside
   * the logic (`ExecutionContextApi.getActingAuthor`), so it cannot be
   * spoofed. The **write is gated to the template save chokepoint**
   * (`TemplateLogic`): every legitimate authoring path — the in-world
   * authoring verbs and the REST CMS — funnels through
   * `TemplateApi.saveTemplate`, so that is the single, centralized writer of
   * provenance; nothing else may append a row. No-op without an active
   * connection or an attributable context.
   *
   * Gated to the authoring-transport singletons: `TemplateLogic`
   * (`/platform/idea/api/template`) — the template chokepoint every template
   * authoring path (in-world verbs + the REST CMS) funnels through — and
   * `DocumentLogic` (`/platform/idea/api/document`) — the path-addressed document
   * store (scripts and any other owned-JSON kind), a legitimately separate
   * authoring transport (stored documents aren't templates). Each records
   * authoring for *its own* paths (template paths vs `/home/…`/`/world/…`
   * document paths); the chokepoint guarantee per kind is preserved.
   *
   * `SourceTreeLogic` (`/platform/idea/api/source-tree`) is the third: the
   * source tree's one write records every code-file write — the shell's,
   * the CMS's, the Studio's — against the file's sandbox display path
   * (`/server/src/mud/…`). A governed `eval` is the fourth (below).
   * Nothing else may append a row.
   */
  @CallSecurity(
    SecurityPolicies.AnyOf(
      SecurityPolicies.FromTemplate('/platform/idea/api/template'),
      SecurityPolicies.FromTemplate('/platform/idea/api/document'),
      // The source tree's one write (the MCP build): every code-file write
      // — the shell, the CMS, the Studio's scaffold — records here.
      SecurityPolicies.FromTemplate('/platform/idea/api/source-tree'),
      // Governed eval (sandbox build): a field-parcel eval is a real,
      // receipted authoring act against the minted `_eval` template —
      // the governed channel made concrete for code.
      SecurityPolicies.FromTemplate('/platform/idea/cmd/author/EvalController')
    )
  )
  public static async recordAuthoring(
    fields: AuthoringEventFields
  ): Promise<void> {
    return logic().recordAuthoring(fields);
  }

  /**
   * Derive the author of a content path — the original author (the earliest
   * authoring row). `null` for engine / unauthored paths. The producer
   * credit router's routing seam.
   */
  public static async authorOf(path: string): Promise<string | null> {
    return logic().authorOf(path);
  }

  /**
   * ⭐ Who is credited for a path, and in what parts (standing plan D30) —
   * the shares draw splits a path's units by. A staged set (a test
   * world's); else, for a pack row, git's: each identity's surviving lines
   * in the row (`pnpm gen:authorship`'s projection), an identity held by the
   * Compact character of the account whose GitLab link verifies its email,
   * an in-game commit by its player, and an unlinked email as
   * `git:<email>`; else the path's author of record (`authorOf`) at weight
   * 1; else none. A path under `/home/` is unreleased and credits nobody.
   * ⚠ Gated to the standing ledger: a share names its holder raw (an
   * identity path, `git:<email>`), and the ledger alone words it for a
   * reader (`nameOfHolder`).
   */
  @CallSecurity(SecurityPolicies.FromTemplate('/platform/idea/api/standing'))
  public static async sharesOf(path: string): Promise<CreditShare[]> {
    return logic().sharesOf(path);
  }

  /**
   * ⭐ The code bound to a clause of law (`money-act/2.1`), and who wrote
   * it (standing plan D28–D30): each binding from `pnpm gen:authorship`'s
   * projection, its git identities resolved as {@link sharesOf} resolves a
   * row's. Empty when the clause is bound nowhere or the box has no
   * projection. ⚠ Gated to the standing ledger, as {@link sharesOf} is.
   */
  @CallSecurity(SecurityPolicies.FromTemplate('/platform/idea/api/standing'))
  public static async bindingsOf(clause: string): Promise<ClauseBinding[]> {
    return logic().bindingsOf(clause);
  }

  /**
   * TEST-ONLY: stage the shares {@link sharesOf} answers for `path` (`[]`
   * clears the stage) — the drive's stand-in for git authorship and for a
   * second author. Memory only; a restart drops it.
   */
  @TestOnly('Credit is read from authorship: in a test world, stage shares with `ProvenanceApi.stageSharesForTest`.')
  public static stageSharesForTest(path: string, shares: CreditShare[]): void {
    logic().stageShares(path, shares);
  }

  /**
   * The raw, per-path authoring-log reader — the unscored substrate seam.
   * ⚠ Read with the document: refused `document-read-denied` when whoever
   * is acting may not read `path` (privacy-holes D6).
   */
  public static async eventsFor(path: string): Promise<AuthoringEvent[]> {
    return logic().eventsFor(path);
  }
}

SecurityApi.decorateApiClass(ProvenanceApi);
