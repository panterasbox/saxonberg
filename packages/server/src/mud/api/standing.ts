/**
 * StandingApi — standing, for every chamber (the owner, 2026-12-11: *"standing
 * is standing"*). Renamed from `InfluenceApi`; `ConsumerApi`, `ProducerApi`
 * and `CapitalApi` were folded in.
 *
 * Three things live here, and only here:
 *
 *  - **the reads** — a subject's standing in a stock (Play · Make · Fund =
 *    `consumer` · `producer` · `capital`), banded with one set of cutoffs,
 *    rolled up to the account, shown on the Compact character;
 *  - **the earning sources' doors** — Play's and Make's logs
 *    (`ConsumerLogic`, `LaborLogic`: internal; `append` / `recompute`
 *    / `eventsFor` are their staging and audit seams). ⭐ No tap writes
 *    either from play at go-live (floor D28): Play's one faucet is the
 *    grant (`grant` / `regrant`, floor D29), Make's the merit awards;
 *  - **the floor's reads** — `rollOf(stock)`, a house's roll, and the
 *    test world's staged figure (`stageStandingForTest`, floor D31);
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
import { LaborLogic } from '../platform/idea/api/LaborLogic';
import { StandingLogic } from '../platform/idea/api/StandingLogic';
import LedgerStandings from '../platform/idea/standings/LedgerStandings';
import type ParticipationEvent from '../lib/standing/ParticipationEvent';
import type { ParticipationEventFields } from '../lib/standing/ParticipationEvent';
import type LaborEvent from '../lib/standing/LaborEvent';
import type { LaborEventFields } from '../lib/standing/LaborEvent';
import type { BandName } from '../lib/standing/Band';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { fileURLToPath } from 'url';
import { EventApi } from './event';
import type { Subscription } from './event';
import { Events } from '../lib/events';
import { ExecutionContextApi } from './execution-context';
import type { ApiNeed } from './security';
import { CallSecurity, TestOnly } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import type { RefusalFacts } from '../lib/errors';
import type { CapitalSource } from '../lib/standing/StandingLine';
import { InfluenceStanding } from '../lib/standing/InfluenceStanding';
import type { Stock } from '../lib/standing/InfluenceStanding';
import { Band } from '../lib/standing/Band';
import type { Stuff } from '../lib/stuff/Stuff';
import type {
  AccountScoped,
  AccountSubjects,
} from '../lib/standing/AccountScoped';
import { SecurityApi } from './security';
import { AccessApi } from './access';
import { User } from '../lib/identity/User';
import { TemplatePathPrefixes } from '../lib/paths';
import type Avatar from '../lib/character/Avatar';

export type { Stock, ParticipationEventFields, LaborEventFields };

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
  labor: 'account',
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

/**
 * ⭐ One member of a stock's roll (floor D13): the account, the Compact
 * character's subject its standing is under, and that standing's scalar.
 */
export interface RollMember {
  /** The account, as a ballot keys it (`account:<userId>`). */
  readonly accountKey: string;
  /** The account's Compact character's identity path. */
  readonly subject: string;
  /** Its standing in the stock — never zero on the roll. */
  readonly scalar: number;
}

/**
 * Who may read a whole stock's roll: the vote substrate alone (bodies
 * plan W10 — `VoteApi.rollOf` is every roll's one door, the floor's
 * included). It holds every account's standing, read as the world
 * (privacy-holes D4), so it is no one else's.
 */
const RollReaders = SecurityPolicies.FromModule('/platform/idea/api/VoteLogic#VoteLogic');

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
    return own?.compact !== undefined && own.compact.subject === args?.[1] && own.subject === args?.[2];
  }, 'TheGrantIsItsOwnAccounts'),
);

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
/** Make's earning source (`/platform/idea/api/labor`). */
function make(): LaborLogic {
  return singleton('/platform/idea/api/labor', '../platform/idea/api/LaborLogic', 'LaborLogic', LaborLogic);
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
          ExecutionContextApi.runRoot(StandingApi, 'standing.login', () => StandingApi.#wrote(ledgerLogic().answerLogin(p)), {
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
   * ⭐ Staged standing (floor D31): `<stock>|<subject>` → the scalar a test
   * world set with {@link stageStandingForTest}. Memory only — lost at a
   * restart, so a drive restages after one.
   */
  static #staged = new Map<string, number>();

  /**
   * ⭐ Every standing write in this process, counted (floor D108): an
   * append, a grant or regrant, a scoring pass, a ledger line (a gift, an
   * award, a reversal, a refold, an account's holders re-answered) and a
   * staged figure. Read by {@link revision}; bumped after the write lands.
   */
  static #revision = 0;

  /** Count one standing write once it has landed (floor D108). */
  static async #wrote<T>(write: Promise<T>): Promise<T> {
    try {
      return await write;
    } finally {
      StandingApi.#revision += 1;
    }
  }

  /**
   * ⭐ How many standing writes this process has seen (floor D108) — a
   * counter, never a figure: the floor keeps it with what its last walk left
   * and walks again when it moves, so a standing change reaches the next
   * read of the floor. It says only *something* changed, so it is the
   * floor's alone. ⚠ Decay is not a write: a figure fading with time moves
   * no counter (the floor's deadlines and writes still walk it).
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/FloorLogic#FloorLogic'))
  public static revision(): number {
    return StandingApi.#revision;
  }

  /**
   * A subject's measured standing in `stock`, carrying the `stock` tag and
   * its band. A figure a test world staged answers first; otherwise
   * `'consumer'` reads Play's earning source (`ConsumerLogic`), `'labor'`
   * Make's (`LaborLogic`) plus the ledger's merit awards, `'capital'` the
   * standing ledger.
   */
  public static standingOf(subjectId: string, stock: Stock): InfluenceStanding {
    const staged = StandingApi.#staged.get(`${stock}|${subjectId}`);
    if (staged !== undefined) {
      return new InfluenceStanding(subjectId, stock, staged, Band.fromScalar(staged));
    }
    StandingApi.#armLoginListener();
    if (stock === 'consumer') return play().standingOf(subjectId);
    if (stock === 'labor') return ledgerLogic().withAwards(make().standingOf(subjectId), 'labor');
    return ledgerLogic().standingOf(subjectId);
  }

  /**
   * An **account's** standing in `stock` — the arithmetic, in one place.
   *
   * `subject` names what was measured; `members` are the per-character
   * subject keys the account owns. Only account-level stocks have a
   * roll-up: `'labor'` sums (see `LaborLogic`), `'capital'` answers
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
    if (stock === 'labor') {
      return ledgerLogic().withAwardsForAccount(make().standingForAccount(subject, members), members, 'labor');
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
   * surface reads through, so `standing`, `score` and the live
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

  /**
   * TEST-ONLY (floor D31, S9): stage `subject`'s standing in `stock` at
   * `scalar` — what {@link standingOf} answers for it until cleared with
   * `null`. Any stock: labor and play have no faucet at go-live, capital
   * none in a test world without a stream, and a drive needs all three
   * houses weighted. Held in memory only, so a restart drops it. The wire
   * harness reaches it as `stageStanding(handle, stock, scalar)`
   * (`POST /auth/test-standing`).
   */
  @TestOnly(
    'Standing is earned, never set: in a test world, stage it with the ' +
      "harness's `stageStanding(handle, stock, scalar)`.",
  )
  public static stageStandingForTest(subjectId: string, stock: Stock, scalar: number | null): void {
    const key = `${stock}|${subjectId}`;
    if (scalar === null) StandingApi.#staged.delete(key);
    else StandingApi.#staged.set(key, scalar);
    StandingApi.#revision += 1;
  }

  /**
   * ⭐ A stock's roll — a house of the legislature (floor D13): every
   * account whose Compact character has standing in `stock`, with that
   * standing's scalar, read as the world (`AccessApi.asWorld`: a private
   * standing still weighs). An account with no characters, or none in this
   * stock, is not on it. A scan of the accounts — they are the roll's
   * domain (floor C6) — so a caller that counts more than once in one turn
   * memoizes it.
   *
   * Gated to the vote substrate (`VoteLogic`), whose `rollOf` is the one
   * door every roll — a stock's, a seat's, a group's — is read through.
   */
  @CallSecurity(RollReaders)
  public static async rollOf(stock: Stock): Promise<RollMember[]> {
    const members: RollMember[] = [];
    for (const user of await User.find<User>({})) {
      const playerId = user.compactCharacterId();
      const id = String(user._id ?? '');
      if (playerId === null || id === '') continue;
      const subject = `${TemplatePathPrefixes.avatar}${playerId}`;
      const scalar = AccessApi.asWorld('roll', () => StandingApi.standingOf(subject, stock).scalar);
      if (scalar > 0) members.push({ accountKey: `account:${id}`, subject, scalar });
    }
    return members;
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

  /** Make's recency-decayed production scalar (the log's figure, before awards). */
  public static laborOf(authorId: string): number {
    return make().laborOf(authorId);
  }

  /**
   * Append one raw earning signal to Play's or Make's log (find-or-skip).
   * No tap calls it at go-live (floor D28); the test harness stages
   * history through it. ⭐ D220 (floor audit #5): a test seam — with the
   * faucets off, a line here would mint house weight from nothing.
   */
  public static async append(stock: 'consumer', fields: ParticipationEventFields): Promise<void>;
  public static async append(stock: 'labor', fields: LaborEventFields): Promise<void>;
  @TestOnly('Play and Make earn no standing from a log line at go-live: in a test world, stage history with the harness.')
  public static async append(
    stock: 'consumer' | 'labor',
    fields: ParticipationEventFields | LaborEventFields,
  ): Promise<void> {
    return StandingApi.#wrote(
      stock === 'consumer'
        ? play().append(fields as ParticipationEventFields)
        : make().append(fields as LaborEventFields),
    );
  }

  /**
   * ⭐ A stock's grant (floor D29) — Play's (`'consumer'`) is the only one:
   * one grant per ACCOUNT, written on `subject` — the account's Compact
   * character's identity path — when its first character first arrives in
   * the world, wherever that is. `account` is the account's key
   * (`account:<userId>`). `true` when this call wrote it; `false` when the
   * account already has one (its second character, a re-entry) or no store
   * is connected. It counts a constant 1 in Play's projection, never
   * decays, and is scored at once.
   *
   * Gated to the arriving body, for its own account
   * (`Avatar.recordFirstArrival`).
   */
  @CallSecurity(FromTheArrivingAccount)
  public static async grant(stock: 'consumer', subject: string, account: string): Promise<boolean> {
    return StandingApi.#wrote(play().grant(subject, account));
  }

  /**
   * ⭐ The grant follows the Compact character (floor G22): re-key
   * `account`'s `stock` grant to `subject`, the identity path of the
   * character it now takes part through. Nothing to move when the account
   * has no grant.
   *
   * Gated to `CompactLogic` — called only for the account it is
   * designating, as the designation is saved.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/CompactLogic#CompactLogic'))
  public static async regrant(stock: 'consumer', account: string, subject: string): Promise<void> {
    return StandingApi.#wrote(play().regrant(account, subject));
  }

  /**
   * Run Play's or Make's scoring pass now (`full` re-scores every subject).
   * A test seam (D220): the scoring pass runs on its own schedule (the
   * standings singletons), and nothing in the game asks it out of turn.
   */
  @TestOnly('The scoring pass runs on its own schedule; nothing in the game runs it out of turn.')
  public static async recompute(stock: 'consumer' | 'labor', opts?: { full?: boolean }): Promise<void> {
    return StandingApi.#wrote(stock === 'consumer' ? play().recompute(opts) : make().recompute(opts));
  }

  /** One subject's raw Play or Make log — theirs and the system's alone. */
  public static async eventsFor(stock: 'consumer', subjectId: string): Promise<ParticipationEvent[]>;
  public static async eventsFor(stock: 'labor', subjectId: string): Promise<LaborEvent[]>;
  public static async eventsFor(
    stock: 'consumer' | 'labor',
    subjectId: string,
  ): Promise<ParticipationEvent[] | LaborEvent[]> {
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
    return StandingApi.#wrote(ledgerLogic().recompute());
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
      SecurityPolicies.NetworkBoundary,
    ),
  )
  public static async accountChanged(userId: string): Promise<void> {
    StandingApi.#armLoginListener();
    return StandingApi.#wrote(ledgerLogic().accountChanged(userId));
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
    return StandingApi.#wrote(ledgerLogic().record(entry));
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
   * five-step bar and its alpha units (*Fund (capital): ▮▮▯▯▯ alpha — 37.50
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
    return StandingApi.#wrote(ledgerLogic().reverse(line, reference, reason));
  }

  /**
   * ⭐ An office's merit award (ruling 16): `units` of `chamber`'s standing
   * (`make`) to the character `who` names, citing `reason` — a line on the
   * standing ledger, reversible. Asked of the office that keeps the chamber
   * (Make: the Prime Minister), of whoever is acting.
   */
  public static async award(chamber: string, who: string, units: string, reason: string): Promise<StandingAnswer> {
    return StandingApi.#wrote(ledgerLogic().award(chamber, who, units, reason));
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
