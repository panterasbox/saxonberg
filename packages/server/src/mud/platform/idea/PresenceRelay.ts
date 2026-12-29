/**
 * PresenceRelay — the self-warming home of the two social-graph presence
 * consumers (the boot()-retirement direction: an operator-shaped install does
 * not belong on a consumer Api).
 *
 * It HOLDS the four presence subscriptions and, at each, hands the transition
 * to both: the notify-gated login/logout **notification** relay
 * ({@link SocialLogic.relayPresence}) and the presence-PUBLIC **roster** delta
 * ({@link PresenceLogic.relayRoster}, feeding the "Who's Online" card). The
 * subscriptions and the notification's rate limiter live here, not on the
 * logics (sweep-2 G8), so a hot reload of either keeps being told and never
 * hears a transition twice.
 *
 * Eager via the platform pack's `boot:` manifest (role `producer`),
 * NOT an AppBootstrap sequencer line.
 */

import { Idea } from '../../lib/stuff/Idea';
import { SocialLogic } from './api/SocialLogic';
import type { PresenceEvent } from './api/SocialLogic';
import { PresenceLogic } from './api/PresenceLogic';
import { StuffApi } from '../../api/stuff';
import { EventApi, type Subscription } from '../../api/event';
import { Events } from '../../lib/events';
import type { VetoResult } from '../../lib/errors';
import type { EvictionContext } from '../../lib/stuff/Stuff';

const PresenceRelayBase = Idea;

export default class PresenceRelay extends PresenceRelayBase {
  /** Residency veto — the armed taps; a culled singleton re-arms nothing. */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }

  public canDestruct(): VetoResult {
    return {
      ok: false,
      reason: 'PresenceRelay is a system singleton; never destructed',
    };
  }

  public override async onCreate(_context?: unknown): Promise<void> {
    await this.warm();
  }

  /** The four presence subscriptions, held so arming twice is a no-op. */
  private subs: Subscription<{ playerId: string }>[] = [];

  /**
   * The notification relay's cadence cap — `(actor, viewer, event)` → the last
   * told, real ms. Transient: nothing persisted.
   */
  private readonly presenceSeen = new Map<string, number>();

  /** Listen (idempotent). Public so a go-live can re-arm. */
  public async warm(): Promise<void> {
    if (this.subs.length > 0) return;
    const hear = (name: string, event: PresenceEvent): Subscription<{ playerId: string }> =>
      EventApi.on<{ playerId: string; returned?: boolean }>(name, (p) => this.tell(p.playerId, event, p.returned !== false));
    this.subs = [
      hear(Events.PlayerLoggedIn, 'loggedIn'),
      hear(Events.PlayerReconnected, 'reconnected'),
      hear(Events.PlayerLoggedOut, 'loggedOut'),
      hear(Events.PlayerDisconnected, 'disconnected'),
    ];
  }

  /**
   * One transition, to both consumers — each on its own, so one failing stops
   * nothing. `news`: false for a second window on somebody already here, which
   * nobody is told of (sweep-2 D186, D210); its screen still gets the roster.
   */
  private tell(playerId: string, event: PresenceEvent, news: boolean): void {
    // The Apis' own logic() factories (HMR getCurrentExport wrappers)
    // are authoritative; at boot the statically-imported classes are
    // identical, and singletonSync returns any already-live one.
    const social = StuffApi.singletonSync('/platform/idea/api/social', () => new SocialLogic());
    const presence = StuffApi.singletonSync('/platform/idea/api/presence', () => new PresenceLogic());
    if (news) {
      void social
        .relayPresence(playerId, event, this.presenceSeen)
        .catch((err: unknown) => console.error(`PresenceRelay: the ${event} notice failed`, err));
    }
    void presence
      .relayRoster(playerId, event)
      .catch((err: unknown) => console.error(`PresenceRelay: the ${event} roster delta failed`, err));
  }

  /** @hook The subscriptions go with it. Chains `super`. */
  public override onDestruct(): void {
    for (const sub of this.subs) sub.unsubscribe();
    this.subs = [];
    super.onDestruct();
  }
}
