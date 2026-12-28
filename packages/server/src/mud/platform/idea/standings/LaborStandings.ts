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
 *
 * ⭐ And, for the same reason, it holds the standing engine's two session
 * subscriptions (sweep-2 G8 — they were statics on the Api): a login
 * re-answers its account's holders ({@link StandingApi.signedIn}), a sign-out
 * keeps its open play bucket ({@link StandingApi.signedOut}).
 */

import { Idea } from '../../../lib/stuff/Idea';
import { LaborLogic } from '../api/LaborLogic';
import { EventApi, type Subscription } from '../../../api/event';
import { Events } from '../../../lib/events';
import { StuffApi } from '../../../api/stuff';
import type { VetoResult } from '../../../lib/errors';
import type { EvictionContext } from '../../../lib/stuff/Stuff';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';

const LaborStandingsBase = Idea;

export default class LaborStandings extends LaborStandingsBase {
  /** Holds the play log's session subscriptions; nothing asks it anything. */
  static boundaryRole: BoundaryRole = 'place';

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

  /** The login and sign-out subscriptions, held so arming twice is a no-op. */
  private subs: Subscription<{ playerId: string; userId: string }>[] = [];

  /** Claim the dispatch event's lock and listen for the session events (idempotent). Public so a pack go-live can re-warm. */
  public async warm(): Promise<void> {
    // The Api's own logic() factory (with its HMR getCurrentExport
    // wrapper) is authoritative; at boot the statically-imported class
    // is identical, and singletonSync returns any already-live one.
    StuffApi.singletonSync('/platform/idea/api/labor', () => new LaborLogic()).lockDispatchEvent();
    if (this.subs.length > 0) return;
    this.subs = [
      EventApi.on<{ playerId: string; userId: string }>(Events.PlayerLoggedIn, (p) => this.tell(p, 'in')),
      EventApi.on<{ playerId: string; userId: string }>(Events.PlayerLoggedOut, (p) => this.tell(p, 'out')),
    ];
  }

  /**
   * ⚠ An event is delivered in its bus's frame; told from this method, the
   * Api's gate sees this singleton asking.
   */
  private tell(p: { playerId: string; userId: string }, gone: 'in' | 'out'): void {
    void (async () => {
      // Dynamic: the Api module's own graph reaches the standings (LedgerStandings' precedent).
      const { StandingApi } = await import('../../../api/standing');
      await (gone === 'in' ? StandingApi.signedIn(p) : StandingApi.signedOut(p.playerId));
    })().catch((err: unknown) => console.error(`LaborStandings: a sign-${gone} could not be answered`, err));
  }

  /** @hook The subscriptions go with it. Chains `super`. */
  public override onDestruct(): void {
    for (const sub of this.subs) sub.unsubscribe();
    this.subs = [];
    super.onDestruct();
  }
}
