/**
 * CapitalApi — the capital influence stock's home (capital-faucet): the
 * append-only capital ledger of real-dollar support, the standing it folds
 * into, and the Receiver-General's acts on the beta capital terms.
 *
 * One of three sibling stock Apis under {@link InfluenceApi} (consumer,
 * producer, capital). A stock's faucet and formula stay in its own Api: the
 * capital formula is linear — units = net US dollars × the posted rate ×
 * the era's weight — read from a fold of the whole ledger that
 * `CapitalStandings` holds in memory, so the read is synchronous and the
 * Capital House count and `standing` read the same map.
 *
 * ⭐ A ledger line is keyed on the giver's PLATFORM identity, never an
 * account: an account answers for the identities it has linked, derived at
 * read. A held gift, a wipe and a fresh start are the same case.
 *
 * This Api is a thin forwarding shell: the logic lives in the hot-reloadable
 * {@link CapitalLogic} singleton at `/platform/idea/api/capital`. See
 * docs/subsystems/capital.md.
 */

import type { InfluenceStanding } from '../lib/standing/InfluenceStanding';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { CapitalLogic } from '../platform/idea/api/CapitalLogic';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';

const LOGIC_PATH = '/platform/idea/api/capital';
const LOGIC_CLASS_FILE = fileURLToPath(new URL('../platform/idea/api/CapitalLogic', import.meta.url));

/** Resolve the HMR-able CapitalLogic singleton (sync). */
function logic(): CapitalLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(LOGIC_CLASS_FILE, 'CapitalLogic') as typeof CapitalLogic | null) ??
        CapitalLogic)(),
  );
}

export class CapitalApi {
  /**
   * A subject's capital standing — the weighted units of every platform
   * identity that answers to it, banded. Sync, from the fold. Only an
   * account's Compact subject holds any.
   */
  public static standingOf(subject: string): InfluenceStanding {
    return logic().standingOf(subject);
  }

  /**
   * An account's capital standing: its members' figures summed (only the
   * Compact character's subject is non-zero), banded with the shared
   * cutoffs. Sync. `InfluenceApi` delegates here for `'capital'`.
   */
  public static standingForAccount(subject: string, members: readonly string[]): InfluenceStanding {
    return logic().standingForAccount(subject, members);
  }

  /**
   * Fold the whole ledger again — at boot (`CapitalStandings`) and after
   * the nightly wipe re-provisions (`RecordLogic`).
   */
  @CallSecurity(
    SecurityPolicies.AnyOf(
      SecurityPolicies.FromTemplate('/platform/idea/standings/CapitalStandings'),
      SecurityPolicies.FromModule('/platform/idea/api/RecordLogic#RecordLogic'),
    ),
  )
  public static async recompute(): Promise<void> {
    return logic().recompute();
  }

  /**
   * One account's links or Compact character changed: re-answer the
   * holders it names (and the ones that answered to it before). Writes
   * nothing stored (P24). Called by the link routes (the network boundary),
   * the Compact character's designation, and the capital logic's own login
   * listener.
   */
  @CallSecurity(
    SecurityPolicies.AnyOf(
      SecurityPolicies.FromModule('/platform/idea/api/CompactLogic#CompactLogic'),
      SecurityPolicies.FromModule('/platform/idea/api/CapitalLogic#CapitalLogic'),
      SecurityPolicies.NetworkBoundary,
    ),
  )
  public static async accountChanged(userId: string): Promise<void> {
    return logic().accountChanged(userId);
  }
}

SecurityApi.decorateApiClass(CapitalApi);
