/**
 * ConsumerApi — the consumer influence stock's home: the gated append/read
 * surface for the **participation** log (the quantity axis), the **consumer
 * grant** (floor D29), and the **consumer standing** projection
 * (`grant + max(0, renownOf) × participationOf`).
 *
 * ⭐ At go-live the grant is the consumer stock's one faucet (floor D28):
 * no tap turns play into a bucket, so the played term reads zero until a
 * deliberate faucet is built.
 *
 * One of three sibling stock Apis under the common {@link InfluenceApi}
 * dispatcher (capital and producer join later). ConsumerApi OWNS the
 * participation log + standing and computes the consumer standing; it
 * READS `RenownApi` (the shared, general social-standing substrate) for the
 * quality half, never owning it.
 *
 * **Dumb store, smart consumer** (the renown precedent). The substrate
 * stores raw {@link ParticipationEvent} active-bucket rows — no score, no
 * decay — and aggregates them on a schedule; the value-function is applied
 * only at recompute, so re-legislating decay re-scores history without
 * rewriting a row. The standing is **rebuildable**: drop the aggregate,
 * replay the log, get identical standings.
 *
 * This Api is a thin forwarding shell: the logic lives in the
 * hot-reloadable {@link ConsumerLogic} singleton at `/platform/idea/api/consumer`,
 * reached synchronously via `StuffApi.singletonSync`.
 */

import type ParticipationEvent from '../lib/standing/ParticipationEvent';
import type { ParticipationEventFields } from '../lib/standing/ParticipationEvent';
import type { InfluenceStanding } from '../lib/standing/InfluenceStanding';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { ConsumerLogic } from '../platform/idea/api/ConsumerLogic';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import type Avatar from '../lib/character/Avatar';

export type { ParticipationEventFields };

/**
 * ⭐ Who may grant (floor D29): an arriving body, for its OWN account only —
 * the account key and the Compact subject it passes must be its own. The
 * relational half sits behind the identity half (`AllOf` short-circuits),
 * so it may read the caller as the body the first half proved it is.
 */
const FromTheArrivingAccount = SecurityPolicies.AllOf(
  SecurityPolicies.FromModule('/lib/character/Avatar', { includeSubclasses: true }),
  SecurityPolicies.Custom((caller, _target, _method, args) => {
    const own = (caller as Avatar).getAccountSubjects();
    return own?.compact !== undefined && own.compact.subject === args?.[0] && own.subject === args?.[1];
  }, 'TheGrantIsItsOwnAccounts'),
);

const LOGIC_PATH = '/platform/idea/api/consumer';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/ConsumerLogic', import.meta.url)
);

/** Resolve the HMR-able ConsumerLogic singleton (sync). */
function logic(): ConsumerLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'ConsumerLogic'
      ) as typeof ConsumerLogic | null) ?? ConsumerLogic)()
  );
}

export class ConsumerApi {
  /**
   * Append one raw active-bucket signal (find-or-skip on `{subject,
   * bucket}`). No-op without an active connection. No faucet calls it at
   * go-live (floor D28); the test harness stages history through it.
   */
  public static async append(fields: ParticipationEventFields): Promise<void> {
    return logic().append(fields);
  }

  /**
   * ⭐ The consumer grant (floor D29): one grant per ACCOUNT, written on
   * `subject` — the account's Compact character's identity path — when its
   * first character first arrives in the world, wherever that is. `account`
   * is the account's key (`account:<userId>`). `true` when this call wrote
   * it; `false` when the account already has one (its second character, a
   * re-entry) or no store is connected. It counts a constant 1 in the
   * consumer projection, never decays, and is scored at once.
   *
   * Gated to the arriving body, for its own account
   * (`Avatar.recordFirstArrival`).
   */
  @CallSecurity(FromTheArrivingAccount)
  public static async grant(subject: string, account: string): Promise<boolean> {
    return logic().grant(subject, account);
  }

  /**
   * ⭐ The grant follows the Compact character (floor G22): re-key
   * `account`'s grant to `subject`, the identity path of the character it
   * now takes part through. Nothing to move when the account has no grant.
   *
   * Gated to `CompactLogic` — called only for the account it is
   * designating, as the designation is saved.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/CompactLogic#CompactLogic'))
  public static async regrant(account: string, subject: string): Promise<void> {
    return logic().regrant(account, subject);
  }

  /**
   * Run a scoring pass now: re-score the subjects whose participation rows
   * changed since the last pass (every subject on the first pass after a
   * start, or when the value function changed) into the materialized
   * aggregate. `{ full: true }` re-scores every subject — what a caller
   * that wrote ledger rows directly needs. Decay between passes is applied
   * at read, so an idle world's pass costs nothing.
   */
  public static async recompute(opts?: { full?: boolean }): Promise<void> {
    return logic().recompute(opts);
  }

  /**
   * The sync cached read — a subject's recency-decayed participation
   * (quantity axis). Neutral 0 for a non-materialized subject.
   */
  public static participationOf(subjectId: string): number {
    return logic().participationOf(subjectId);
  }

  /**
   * The consumer-stock projection: `grant + max(0, renownOf) ×
   * participationOf`, banded, tagged `'consumer'`. Sync derive-on-read. `InfluenceApi`
   * delegates here for the `'consumer'` stock.
   */
  public static standingOf(subjectId: string): InfluenceStanding {
    return logic().standingOf(subjectId);
  }

  /**
   * The raw, per-subject bucket-log reader — the unscored substrate seam.
   * ⚠ Answers only the subject and the system; anyone else is refused
   * `standing-not-yours` (privacy-holes D6).
   */
  public static async eventsFor(
    subjectId: string
  ): Promise<ParticipationEvent[]> {
    return logic().eventsFor(subjectId);
  }
}

SecurityApi.decorateApiClass(ConsumerApi);
