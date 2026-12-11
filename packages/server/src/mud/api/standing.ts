/**
 * StandingApi — standing, for every chamber (the owner, 2026-12-11: *"standing
 * is standing"*). Renamed from `StandingApi`; `StandingApi`, `StandingApi`
 * and `StandingApi` were folded in.
 *
 * Three things live here, and only here:
 *
 *  - **the reads** — a subject's standing in a stock (Play · Make · Fund =
 *    `consumer` · `producer` · `capital`), banded with one set of cutoffs,
 *    rolled up to the account, shown on the Compact character;
 *  - **the earning sources' doors** — Play's command tap and Make's engagement
 *    tap (`ConsumerLogic`, `ProducerLogic`: internal; `append` / `recompute`
 *    / `eventsFor` are their staging and audit seams);
 *  - **the standing ledger** — the append-only `standing_ledger` every
 *    chamber's awards are lines of: Fund's gifts (recorded by the stream
 *    intake), an office's merit awards, reversals; per-chamber posted terms;
 *    and each act asked of the office that keeps the chamber (Fund: the
 *    Receiver-General; Make: the Prime Minister). See
 *    docs/subsystems/standing-ledger.md.
 *
 * A stock's formula stays in its own logic: Play is `engagement × renown`,
 * Make attributed engagement (plus its merit awards), Fund linear in net US
 * dollars at the posted rate. Every read is synchronous, so the floor's count
 * and `standing` read the same figure.
 */

import { ConsumerLogic } from '../platform/idea/api/ConsumerLogic';
import { ProducerLogic } from '../platform/idea/api/ProducerLogic';
import { StandingLogic } from '../platform/idea/api/StandingLogic';
import LedgerStandings from '../platform/idea/standings/LedgerStandings';
import type ParticipationEvent from '../lib/standing/ParticipationEvent';
import type { ParticipationEventFields } from '../lib/standing/ParticipationEvent';
import type ProducerEvent from '../lib/standing/ProducerEvent';
import type { ProducerEventFields } from '../lib/standing/ProducerEvent';
import type { BandName } from '../lib/standing/Band';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { fileURLToPath } from 'url';
import { EventApi } from './event';
import type { Subscription } from './event';
import { Events } from '../lib/events';
import { ExecutionContextApi } from './execution-context';
import type { ApiNeed } from './security';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import type { RefusalFacts } from '../lib/errors';
import type { CapitalSource } from '../lib/standing/StandingLine';
import { InfluenceStanding } from '../lib/standing/InfluenceStanding';
import type { Stock } from '../lib/standing/InfluenceStanding';
import type { Band } from '../lib/standing/Band';
import type { Stuff } from '../lib/stuff/Stuff';
import type {
  AccountScoped,
  AccountSubjects,
} from '../lib/standing/AccountScoped';
import { SecurityApi } from './security';

export type { Stock, ParticipationEventFields, ProducerEventFields };

/**
 * Which *level* a stock measures at.
 *
 * From the seeding slate: **Make** (you build) and **Fund** (you pay)
 * are things the **person** does → account-level. **Play** accrues by
 * living in the world as one particular body → per-character, and is
 * the only standing that can legitimately diverge across an account's
 * characters.
 *
 * ⚠ This is **vocabulary, not arithmetic.** Declaring that producer is
 * account-level says nothing about how an account's figure is derived
 * from its characters' — that is an open design question (see
 * {@link StandingApi.standingForHost}).
 */
export type StandingLevel = 'account' | 'character';

/** The level each stock measures at. See {@link StandingLevel}. */
export const STOCK_LEVEL: Readonly<Record<Stock, StandingLevel>> = {
  consumer: 'character',
  producer: 'account',
  capital: 'account',
};

/**
 * ⭐ Where a host's standing in a stock is shown (front-page-sources D12):
 * `here` with the figure; `compact-character` — an account-level stock on
 * a body that is not its account's Compact character, where the figure is
 * shown instead (carrying no number, only where); or `unresolved` — no
 * account in hand. A character-level stock is always `here`.
 */
export type HostStanding =
  | { at: 'here'; standing: InfluenceStanding }
  | { at: 'compact-character'; subject: string; playerId: string }
  | { at: 'unresolved' };

/**
 * One gift to Fund, already VALUED by the intake that received it (one
 * standing, R4): the platform's money — what the split row says was paid,
 * kept and reached the project, or why it cannot be valued — and its words.
 * Payment integration (which channel receives, the split, the currency) is
 * the intake's; standing decides only what the gift earns.
 */
export interface FundGift {
  /** `<service>:<platform id>`, or `twitch:prime`; absent — anonymous. */
  holder?: string;
  display?: string;
  source: CapitalSource;
  value:
    | { ok: true; paid?: number; kept?: number; net: number; split: { path: string; from: string } }
    | { ok: false; outcome: 'not-usd' | 'unpriced'; currency: string; amount?: number };
  /** The gift named as a minted line names it, as a held line names it, and where its money went. */
  label: string;
  heldLabel: string;
  words?: string;
  /** When it arrived (real ms). */
  at: number;
  /** The broadcast on air on that channel, or null — off air. */
  onAir: { title: string; startedAt: number; zone: string } | null;
}

/** What a Receiver-General act answers: its reply lines, or a refusal its reason row words. */
export type StandingAnswer =
  | { ok: true; lines: string[] }
  | { ok: false; reason: string; facts: RefusalFacts };

/**
 * The terms as a reader sees them (`standing terms fund`, panterasbox.com/terms):
 * posted (with its version and the time it took effect), the draft (not in
 * effect), or withdrawn — the heading says which, the pages are the text.
 */
export interface TermsPage {
  ok: true;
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

/** One HMR-able logic singleton, resolved sync (the per-file `logic()` shape). */
function singleton<T extends object>(path: string, file: string, name: string, Fallback: new () => T): T {
  return StuffApi.singletonSync(path, () => {
    const Current = HotReloadApi.getCurrentExport(fileURLToPath(new URL(file, import.meta.url)), name) as (new () => T) | null;
    return new (Current ?? Fallback)() as never;
  }) as T;
}

/** The ledger's logic (`/platform/idea/api/standing`). */
function ledgerLogic(): StandingLogic {
  return singleton('/platform/idea/api/standing', '../platform/idea/api/StandingLogic', 'StandingLogic', StandingLogic);
}
/** Play's earning source (`/platform/idea/api/consumer`). */
function play(): ConsumerLogic {
  return singleton('/platform/idea/api/consumer', '../platform/idea/api/ConsumerLogic', 'ConsumerLogic', ConsumerLogic);
}
/** Make's earning source (`/platform/idea/api/producer`). */
function make(): ProducerLogic {
  return singleton('/platform/idea/api/producer', '../platform/idea/api/ProducerLogic', 'ProducerLogic', ProducerLogic);
}

export class StandingApi {
  /**
   * ⭐ The fold stands at boot (P7): every capital read is synchronous —
   * the Capital House count among them — so the ledger must be folded
   * before the first read, never on it. Without it every read is zero.
   */
  static readonly needs: readonly ApiNeed[] = [
    async () => {
      const fold = StuffApi.singletonSync('/platform/idea/standings/LedgerStandings', () => new LedgerStandings());
      if (!fold.isWarm()) await fold.warm();
      StandingApi.#armLoginListener();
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
    if (StandingApi.#loginSub) return;
    // Not before the event bus stands (an early boot read): the next capital call arms it.
    if (!StuffApi.findByTemplatePath('/platform/idea/registry/EventRegistry')) return;
    if (!StuffApi.findByTemplatePath('/platform/idea/EventSubscriptions')) return;
    try {
      StandingApi.#loginSub = EventApi.on<{ playerId: string; userId: string }>(Events.PlayerLoggedIn, (p) => {
        void Promise.resolve(
          ExecutionContextApi.runRoot(StandingApi, 'standing.login', () => ledgerLogic().answerLogin(p), {
            acting: { system: 'capital' },
          }),
        ).catch((err) => console.error('StandingApi: a login could not be answered', err));
      });
    } catch (err) {
      // @quiet only a world with no event bus (a unit test that boots none); logged loudly
      console.error('StandingApi: the login listener could not be armed', err);
    }
  }

  /**
   * A subject's measured standing in `stock`, carrying the `stock` tag and
   * its band. `'consumer'` delegates to {@link StandingApi}, `'producer'` to
   * {@link StandingApi}, `'capital'` to {@link StandingApi}.
   */
  public static standingOf(subjectId: string, stock: Stock): InfluenceStanding {
    StandingApi.#armLoginListener();
    if (stock === 'consumer') return play().standingOf(subjectId);
    if (stock === 'producer') return ledgerLogic().withAwards(make().standingOf(subjectId), 'producer');
    return ledgerLogic().standingOf(subjectId);
  }

  /**
   * An **account's** standing in `stock` — the arithmetic, in one place.
   *
   * `subject` names what was measured; `members` are the per-character
   * subject keys the account owns. Only account-level stocks have a
   * roll-up: `'producer'` sums (see `ProducerLogic`), `'capital'` answers
   * its Compact character's units (see `StandingLogic`), and `'consumer'` is character-level
   * so asking for an account roll-up of it is a caller error.
   *
   * ⭐ Two entry points, one formula. `standingForHost` resolves a host
   * to its account and delegates here; `Login` calls it directly, having
   * no host at all — at the character-select screen the player is not
   * embodied. Because both run this function, the roster and the
   * in-world figure **cannot** disagree, which is the structural answer
   * to the split-brain defect the previous attempt shipped.
   */
  public static standingForAccount(
    subject: string,
    members: readonly string[],
    stock: Stock
  ): InfluenceStanding {
    StandingApi.#armLoginListener();
    if (stock === 'producer') {
      return ledgerLogic().withAwardsForAccount(make().standingForAccount(subject, members), members, 'producer');
    }
    if (stock === 'capital') {
      return ledgerLogic().standingForAccount(subject, members);
    }
    // `consumer` is character-level; there is no account roll-up of it,
    // and inventing one here would contradict STOCK_LEVEL.
    return InfluenceStanding.zero(subject, stock);
  }

  /**
   * A **host's** standing in `stock` — the seam every player-facing
   * surface reads through, so `standing`, `profile` and the live
   * dashboard field cannot disagree.
   *
   * ⚠⚠ **Returns `undefined` when an account-level stock cannot resolve
   * its account**, and a caller may NOT substitute a per-character
   * figure for it.
   *
   * That is the whole point. The account is resolved through the host's
   * runtime `User`, which is unpersisted — so "no account in hand" is a
   * reachable state, and the previous attempt at this roll-up quietly
   * fell back to the per-character number when it hit that state, with
   * nothing saying so. A figure whose *level* is wrong is worse than an
   * absent one, because it is confidently wrong at the exact moment
   * nobody is looking.
   *
   * The `undefined` convention is not invented here: `measuredRenownOf`
   * already returns it for an unmaterialized scope, precisely so a
   * reader can tell *never measured* from *measured at zero*.
   *
   * Character-level stocks are always `here`.
   *
   * ⭐ And an account-level figure is shown on ONE body — the account's
   * Compact character. Asked of any other body it answers
   * `compact-character`, naming where (front-page-sources D12); the
   * arithmetic is untouched, every character still counts.
   */
  public static standingForHost(
    host: Stuff,
    stock: Stock
  ): HostStanding {
    // The durable subject the faucets re-key storage to; the live
    // stuffId is re-minted on re-clone. Matches the faucet's own
    // fallback so the key always agrees.
    const subject = host.getIdentityPath() ?? host.stuffId;

    if (STOCK_LEVEL[stock] === 'character') {
      return { at: 'here', standing: StandingApi.standingOf(subject, stock) };
    }

    const account = StandingApi.#accountOf(host);
    if (!account?.compact) return { at: 'unresolved' };
    if (account.compact.subject !== subject) {
      return {
        at: 'compact-character',
        subject: account.compact.subject,
        playerId: account.compact.playerId,
      };
    }
    return {
      at: 'here',
      standing: StandingApi.standingForAccount(
        account.subject,
        account.members,
        stock
      ),
    };
  }

  /**
   * The account a host belongs to, or `undefined`.
   *
   * ⚠ A `typeof` guard rather than `MixinApi.isX`, and confined to this
   * one private method. See `lib/standing/AccountScoped.ts` for why: no
   * mixin owns account ownership, and reaching `Avatar` — directly or
   * through `PlayerApi` — would close an import cycle, because `Avatar`
   * imports this module.
   */
  static #accountOf(host: Stuff): AccountSubjects | undefined {
    const scoped = host as unknown as Partial<AccountScoped>;
    if (typeof scoped.getAccountSubjects !== 'function') return undefined;
    return scoped.getAccountSubjects();
  }

  /** The band a subject sits in for `stock` (the player-facing surface). */
  public static bandOf(subjectId: string, stock: Stock): Band {
    return StandingApi.standingOf(subjectId, stock).band;
  }

  /* ─── the earning sources' seams (Play, Make) ─── */

  /** Play's participation scalar — the input `standing`'s Play words read. */
  public static participationOf(subjectId: string): number {
    return play().participationOf(subjectId);
  }

  /** Make's recency-decayed production scalar (the engagement tap's figure, before awards). */
  public static producerOf(authorId: string): number {
    return make().producerOf(authorId);
  }

  /**
   * Append one raw earning signal to Play's or Make's log (find-or-skip).
   * The taps are the callers; exposed for staging and tests.
   */
  public static async append(stock: 'consumer', fields: ParticipationEventFields): Promise<void>;
  public static async append(stock: 'producer', fields: ProducerEventFields): Promise<void>;
  public static async append(
    stock: 'consumer' | 'producer',
    fields: ParticipationEventFields | ProducerEventFields,
  ): Promise<void> {
    return stock === 'consumer'
      ? play().append(fields as ParticipationEventFields)
      : make().append(fields as ProducerEventFields);
  }

  /** Run Play's or Make's scoring pass now (`full` re-scores every subject). */
  public static async recompute(stock: 'consumer' | 'producer', opts?: { full?: boolean }): Promise<void> {
    return stock === 'consumer' ? play().recompute(opts) : make().recompute(opts);
  }

  /** One subject's raw Play or Make log — theirs and the system's alone. */
  public static async eventsFor(stock: 'consumer', subjectId: string): Promise<ParticipationEvent[]>;
  public static async eventsFor(stock: 'producer', subjectId: string): Promise<ProducerEvent[]>;
  public static async eventsFor(
    stock: 'consumer' | 'producer',
    subjectId: string,
  ): Promise<ParticipationEvent[] | ProducerEvent[]> {
    return stock === 'consumer' ? play().eventsFor(subjectId) : make().eventsFor(subjectId);
  }

  /* ─── the standing ledger ─── */

  /**
   * Fold the whole ledger again — at boot (`LedgerStandings`) and after
   * the nightly wipe re-provisions (`RecordApi.wipe`).
   */
  @CallSecurity(
    SecurityPolicies.AnyOf(
      SecurityPolicies.FromTemplate('/platform/idea/standings/LedgerStandings'),
      SecurityPolicies.FromModule('/api/record#RecordApi'),
    ),
  )
  public static async refoldLedger(): Promise<void> {
    return ledgerLogic().recompute();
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
      SecurityPolicies.FromModule('/platform/idea/api/StandingLogic#StandingLogic'),
      SecurityPolicies.NetworkBoundary,
    ),
  )
  public static async accountChanged(userId: string): Promise<void> {
    StandingApi.#armLoginListener();
    return ledgerLogic().accountChanged(userId);
  }

  /**
   * ⭐ Record one valued Fund gift (D6): exactly one gift line — minted at
   * the posted rate, or with why it earns nothing (off air, no terms, not US
   * dollars, unpriced, anonymous) — and, when it mints, the founder's match
   * (and, the first time, the plus one). A redelivered event is skipped. The
   * intake has already valued it and decided its channel receives.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/StreamLogic#StreamLogic'))
  public static async recordGift(entry: FundGift): Promise<void> {
    StandingApi.#armLoginListener();
    return ledgerLogic().record(entry);
  }

  /**
   * The acting person's own capital ledger (`standing --ledger`): every
   * counted line under the identities their account has linked, newest
   * first, in the terms' words — or (`'held'`, `standing --held`) the gifts
   * that earn nothing. Self-only by construction: it reads whoever is
   * acting, never a named subject.
   */
  public static async ledger(which: 'ledger' | 'held'): Promise<string[]> {
    return ledgerLogic().ledger(which);
  }

  /**
   * The Fund line `standing` prints for a capital standing: its band as a
   * five-step bar and its beta units (*Fund (capital): ▮▮▯▯▯ beta — 37.50
   * units …*). Pure wording; the figure is the caller's, read through
   * `StandingApi.standingForHost`.
   */
  public static fundLine(units: number, band: BandName): string {
    return ledgerLogic().fundLine(units, band);
  }

  /**
   * ⭐ File a reversal the platform did not send (D14): a reversing line
   * citing `line` (`#1031`), with the platform's own `reference` and the
   * `reason` — and its match's reversal. A line reverses once. The
   * Receiver-General's act, asked of whoever is acting.
   */
  public static async reverse(line: string, reference: string, reason: string): Promise<StandingAnswer> {
    return ledgerLogic().reverse(line, reference, reason);
  }

  /**
   * ⭐ An office's merit award (ruling 16): `units` of `chamber`'s standing
   * (`make`) to the character `who` names, citing `reason` — a line on the
   * standing ledger, reversible. Asked of the office that keeps the chamber
   * (Make: the Prime Minister), of whoever is acting.
   */
  public static async award(chamber: string, who: string, units: string, reason: string): Promise<StandingAnswer> {
    return ledgerLogic().award(chamber, who, units, reason);
  }

  /**
   * One holder's lines with their ids and the total (ruling 12): `who` an
   * online character's name (its account's linked identities), a platform
   * handle (`twitch:name`), or `twitch:prime`. The Receiver-General's read.
   */
  public static async lines(who: string): Promise<StandingAnswer> {
    return ledgerLogic().lines(who);
  }

  /**
   * A chamber's terms as anyone reads them — in game and on the web (D16).
   * Only Fund has terms; any other chamber is refused. Public.
   */
  public static async terms(chamber: string): Promise<TermsPage | Extract<StandingAnswer, { ok: false }>> {
    StandingApi.#armLoginListener();
    return ledgerLogic().terms(chamber);
  }

  /**
   * ⭐ Post the drafted terms as a new version, in effect from now — the
   * switch (D8). The Receiver-General's act: the logic asks the seat of
   * whoever is acting.
   */
  public static async post(chamber: string): Promise<StandingAnswer> {
    return ledgerLogic().post(chamber);
  }

  /**
   * Withdraw the posted terms; nothing mints until a version is posted
   * again. The Receiver-General's act, asked of whoever is acting.
   */
  public static async withdraw(chamber: string): Promise<StandingAnswer> {
    return ledgerLogic().withdraw(chamber);
  }

  /**
   * Fund's ticker line while its terms are posted, else null (D17). Whether
   * a host's channel receives — so may carry it — is the intake's to say.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/StreamLogic#StreamLogic'))
  public static async fundTickerLine(): Promise<string | null> {
    return ledgerLogic().fundTickerLine();
  }
}

SecurityApi.decorateApiClass(StandingApi);
