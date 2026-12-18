/**
 * LaborStandings — the boot home of the play log's side of the engine
 * (the self-warming shape; eager via the platform pack's `boot:` list, NOT
 * an AppBootstrap sequencer line).
 *
 * ⭐ One ledger for three chambers (standing plan W1): the labor and
 * consumer aggregates this singleton and its sibling once warmed are
 * retired — every chamber is the standing ledger's fold. What it still
 * does is claim `CommandDispatchedEvent`'s receive lock at boot (floor
 * D35), through {@link LaborLogic}: the lock needs the event registry,
 * which stands in the boot list, after the Apis' declared needs — so it
 * cannot ride `StandingApi`'s need.
 */

import { Idea } from '../../../lib/stuff/Idea';
import { LaborLogic } from '../api/LaborLogic';
import { StuffApi } from '../../../api/stuff';
import type { VetoResult } from '../../../lib/errors';
import type { EvictionContext } from '../../../lib/stuff/Stuff';

const LaborStandingsBase = Idea;

export default class LaborStandings extends LaborStandingsBase {
  /** Residency veto — it holds the lock's claim; a culled singleton re-arms nothing. */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }

  public canDestruct(): VetoResult {
    return {
      ok: false,
      reason: 'LaborStandings is a system singleton; never destructed',
    };
  }

  public override async onCreate(_context?: unknown): Promise<void> {
    await this.warm();
  }

  /** Claim the dispatch event's lock (idempotent). Public so a pack go-live can re-warm. */
  public async warm(): Promise<void> {
    // The Api's own logic() factory (with its HMR getCurrentExport
    // wrapper) is authoritative; at boot the statically-imported class
    // is identical, and singletonSync returns any already-live one.
    StuffApi.singletonSync('/platform/idea/api/labor', () => new LaborLogic()).lockDispatchEvent();
  }
}
