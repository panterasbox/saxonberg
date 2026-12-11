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
import type { BandName } from '../lib/standing/Band';
import CapitalStandings from '../platform/idea/standings/CapitalStandings';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { CapitalLogic } from '../platform/idea/api/CapitalLogic';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';
import { EventApi } from './event';
import type { Subscription } from './event';
import { Events } from '../lib/events';
import { ExecutionContextApi } from './execution-context';
import type { ApiNeed } from './security';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import type { RefusalFacts } from '../lib/errors';
import type { SupportMoney } from './stream';

/**
 * One money fact from a source (capital-faucet D6): the stream's support
 * intake today. Raw: the source never values it — the split row does.
 */
export interface CapitalEntry {
  service: string;
  /** The channel's handle it came in on. */
  channel: string;
  /** The support kind (`sub`, `gift`, `bits`, `member`, `superchat`). */
  kind: string;
  /** The giver's platform id; '' when anonymous. */
  supporterId: string;
  supporterDisplay: string;
  count?: number;
  money: SupportMoney;
  eventId?: string;
  /** When it arrived (real ms). */
  at: number;
  /** The broadcast on air on that channel, or null — off air. */
  onAir: { title: string; startedAt: number; zone: string } | null;
}

/** What a Receiver-General act answers: its reply lines, or a refusal its reason row words. */
export type CapitalAnswer =
  | { ok: true; lines: string[] }
  | { ok: false; reason: string; facts: RefusalFacts };

/**
 * The terms as a reader sees them (`capital terms`, panterasbox.com/terms):
 * posted (with its version and the time it took effect), the draft (not in
 * effect), or withdrawn — the heading says which, the pages are the text.
 */
export interface CapitalTermsPage {
  state: 'draft' | 'posted' | 'withdrawn';
  version?: number;
  /** When it took effect, or was withdrawn (real ms). */
  at?: number;
  rate?: number;
  heading: string;
  /** The crawl's line while posted; empty otherwise. */
  tickerLine: string;
  pages: string[];
}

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
   * ⭐ The fold stands at boot (P7): every capital read is synchronous —
   * the Capital House count among them — so the ledger must be folded
   * before the first read, never on it. Without it every read is zero.
   */
  static readonly needs: readonly ApiNeed[] = [
    async () => {
      await StuffApi.singletonSync('/platform/idea/standings/CapitalStandings', () => new CapitalStandings()).warm();
      CapitalApi.#armLoginListener();
    },
  ];

  /** The login subscription (D4, D12) — held so arming twice is a no-op. */
  static #loginSub: Subscription<{ playerId: string; userId: string }> | null = null;

  /**
   * Arm the login listener: every login re-answers the account's holders and
   * grants a pending founding-supporter deed. ⚠ An event runs in its
   * emitter's frame, where every gated capital read would refuse it — so the
   * answer runs under THIS Api's root (only the Api tier may open one), and
   * the logic's gated `answerLogin` does the work in the logic's own frame.
   */
  static #armLoginListener(): void {
    if (CapitalApi.#loginSub) return;
    // Not before the event bus stands (an early boot read): the next capital call arms it.
    if (!StuffApi.findByTemplatePath('/platform/idea/registry/EventRegistry')) return;
    if (!StuffApi.findByTemplatePath('/platform/idea/EventSubscriptions')) return;
    try {
      CapitalApi.#loginSub = EventApi.on<{ playerId: string; userId: string }>(Events.PlayerLoggedIn, (p) => {
        void Promise.resolve(
          ExecutionContextApi.runRoot(CapitalApi, 'capital.login', () => logic().answerLogin(p), {
            acting: { system: 'capital' },
          }),
        ).catch((err) => console.error('CapitalApi: a login could not be answered', err));
      });
    } catch (err) {
      // @quiet only a world with no event bus (a unit test that boots none); logged loudly
      console.error('CapitalApi: the login listener could not be armed', err);
    }
  }

  /**
   * A subject's capital standing — the weighted units of every platform
   * identity that answers to it, banded. Sync, from the fold. Only an
   * account's Compact subject holds any.
   */
  public static standingOf(subject: string): InfluenceStanding {
    CapitalApi.#armLoginListener();
    return logic().standingOf(subject);
  }

  /**
   * An account's capital standing: its members' figures summed (only the
   * Compact character's subject is non-zero), banded with the shared
   * cutoffs. Sync. `InfluenceApi` delegates here for `'capital'`.
   */
  public static standingForAccount(subject: string, members: readonly string[]): InfluenceStanding {
    CapitalApi.#armLoginListener();
    return logic().standingForAccount(subject, members);
  }

  /**
   * Fold the whole ledger again — at boot (`CapitalStandings`) and after
   * the nightly wipe re-provisions (`RecordApi.wipe`).
   */
  @CallSecurity(
    SecurityPolicies.AnyOf(
      SecurityPolicies.FromTemplate('/platform/idea/standings/CapitalStandings'),
      SecurityPolicies.FromModule('/api/record#RecordApi'),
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
    CapitalApi.#armLoginListener();
    return logic().accountChanged(userId);
  }

  /**
   * ⭐ Record one money fact (D6): exactly one gift line — minted at the
   * posted rate, or with why it earns nothing (off air, no terms, not US
   * dollars, unpriced, anonymous) — and, when it mints, the founder's match
   * (and, the first time, the plus one). An event on a channel no split row
   * names as receiving is not a capital fact; a redelivered event is skipped.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/StreamLogic#StreamLogic'))
  public static async record(entry: CapitalEntry): Promise<void> {
    CapitalApi.#armLoginListener();
    return logic().record(entry);
  }

  /**
   * The acting person's own capital ledger (`standing --ledger`): every
   * counted line under the identities their account has linked, newest
   * first, in the terms' words — or (`'held'`, `standing --held`) the gifts
   * that earn nothing. Self-only by construction: it reads whoever is
   * acting, never a named subject.
   */
  public static async ledger(which: 'ledger' | 'held'): Promise<string[]> {
    return logic().ledger(which);
  }

  /**
   * The Fund line `standing` prints for a capital standing: its band as a
   * five-step bar and its beta units (*Fund (capital): ▮▮▯▯▯ beta — 37.50
   * units …*). Pure wording; the figure is the caller's, read through
   * `InfluenceApi.standingForHost`.
   */
  public static fundLine(units: number, band: BandName): string {
    return logic().fundLine(units, band);
  }

  /**
   * ⭐ File a reversal the platform did not send (D14): a reversing line
   * citing `line` (`#1031`), with the platform's own `reference` and the
   * `reason` — and its match's reversal. A line reverses once. The
   * Receiver-General's act, asked of whoever is acting.
   */
  public static async reverse(line: string, reference: string, reason: string): Promise<CapitalAnswer> {
    return logic().reverse(line, reference, reason);
  }

  /**
   * One holder's lines with their ids and the total (ruling 12): `who` an
   * online character's name (its account's linked identities), a platform
   * handle (`twitch:name`), or `twitch:prime`. The Receiver-General's read.
   */
  public static async lines(who: string): Promise<CapitalAnswer> {
    return logic().lines(who);
  }

  /**
   * The terms as anyone reads them — in game and on the web (D16). Public.
   */
  public static async terms(): Promise<CapitalTermsPage> {
    CapitalApi.#armLoginListener();
    return logic().terms();
  }

  /**
   * ⭐ Post the drafted terms as a new version, in effect from now — the
   * switch (D8). The Receiver-General's act: the logic asks the seat of
   * whoever is acting.
   */
  public static async post(): Promise<CapitalAnswer> {
    return logic().post();
  }

  /**
   * Withdraw the posted terms; nothing mints until a version is posted
   * again. The Receiver-General's act, asked of whoever is acting.
   */
  public static async withdraw(): Promise<CapitalAnswer> {
    return logic().withdraw();
  }

  /**
   * The crawl's standing line for a host whose own channels are `channels`
   * (service → handle) — only while terms are posted, and only for a host
   * on a receiving channel: another streamer's ticker never promises
   * standing for their own channel (D17). Null otherwise.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/StreamLogic#StreamLogic'))
  public static async crawlLineFor(channels: Partial<Record<string, string>>): Promise<string | null> {
    return logic().crawlLineFor(channels);
  }
}

SecurityApi.decorateApiClass(CapitalApi);
