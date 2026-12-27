/**
 * StandingApi — standing, for every chamber (the owner, 2026-12-11: *"standing
 * is standing"*). Renamed from `InfluenceApi`, with the producer and
 * capital Apis folded in.
 *
 * Three things live here, and only here:
 *
 *  - **the reads** — a subject's standing in a stock (Play · Make · Fund =
 *    `consumer` · `labor` · `capital`), each banded on its own chamber's
 *    ladder (Standing Act S.3), rolled up to the account, shown on the
 *    Compact character;
 *  - **the facts the law pays for** — `fact` (membership on first arrival;
 *    milestones and moderation pay as their waves land), one door for every
 *    statutory trigger;
 *  - **the floor's reads** — `rollOf(stock)`, a house's roll, and the
 *    test world's staged figure (`stageStandingForTest`, floor D31);
 *  - **the standing ledger** — the append-only `standing_ledger` every
 *    chamber's awards are lines of: Fund's gifts (recorded by the stream
 *    intake), an office's merit awards, reversals; per-chamber posted terms;
 *    and each act asked of the office that keeps the chamber (Fund: the
 *    Receiver-General; Make: the Prime Minister). See
 *    docs/subsystems/standing-ledger.md.
 *
 * ⭐ One ledger for three chambers (standing plan W1): every chamber's figure
 * is the fold of its lines — Make and Play fading at the Standing Act's
 * half-life, Fund never. Every read is synchronous, so the floor's count and
 * `standing` read the same figure.
 */

import { StandingLogic } from '../platform/idea/api/StandingLogic';
import { LaborLogic } from '../platform/idea/api/LaborLogic';
import { ScheduleApi } from './schedule';
import type { ScheduleHandle } from './schedule';
import LedgerStandings from '../platform/idea/standings/LedgerStandings';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { fileURLToPath } from 'url';
import { EventApi } from './event';
import type { Subscription } from './event';
import { Events } from '../lib/events';
import { ExecutionContextApi } from './execution-context';
import { CompactApi } from './compact';
import type { ApiNeed } from './security';
import { CallSecurity, TestOnly } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import type { RefusalFacts } from '../lib/errors';
import type { CapitalSource } from '../lib/standing/StandingLine';
import { InfluenceStanding } from '../lib/standing/InfluenceStanding';
import type { Chamber, Stock } from '../lib/standing/InfluenceStanding';
import type { BandName } from '../lib/standing/Band';
import { Band } from '../lib/standing/Band';
import { Stuff } from '../lib/stuff/Stuff';
import type {
  AccountScoped,
  AccountSubjects,
} from '../lib/standing/AccountScoped';
import { SecurityApi } from './security';
import { AccessApi } from './access';
import { User } from '../lib/identity/User';
import { TemplatePathPrefixes } from '../lib/paths';
import type Avatar from '../lib/character/Avatar';
import type { ReceiptFrame } from '@saxonberg/types';

export type { Stock, ReceiptFrame };

/**
 * Which *level* a stock measures at.
 *
 * ⭐ Every chamber is the ACCOUNT's (standing plan W1; Standing Act 1.6):
 * Make (you build), Fund (you pay) and Play (you take part) are things the
 * person does, shown on the account's Compact character. `character` stays
 * in the vocabulary for a stock that is one body's own — none today.
 *
 * An account's figure is never summed from its characters': each line is
 * written once, to the account (its holder answers to the account's
 * Compact character), and a body reads it there (see
 * {@link StandingApi.standingForHost}).
 */
export type StandingLevel = 'account' | 'character';

/** The level each stock measures at. See {@link StandingLevel}. */
export const STOCK_LEVEL: Readonly<Record<Stock, StandingLevel>> = {
  consumer: 'account',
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
 * One line opened (`standing receipt <#line>`, standing plan W9): the
 * receipt — what the transcript prints and the card shows — or a refusal
 * its reason row words.
 */
export type ReceiptAnswer =
  | { ok: true; receipt: ReceiptFrame }
  | { ok: false; reason: string; facts: RefusalFacts };

/**
 * The terms as a reader sees them (`standing terms fund`, panterasbox.com/terms):
 * posted (with its version and the time it took effect), the draft (not in
 * effect), or withdrawn — the heading says which, the pages are the text.
 */
export interface TermsPage {
  ok: true;
  /** `law` — Make's or Play's terms: the law's own provisions, one per page, each citing itself. */
  state: 'draft' | 'posted' | 'withdrawn' | 'law';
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
 * The facts the law pays for (D12) — the engine's own vocabulary, a closed
 * list: the engine must produce the fact. `first-arrival` is an account's
 * first character's first arrival in the world (Standing Act B.4);
 * `first-walk` a character's first walk into a place (the map's new
 * `walked` place claim — B.2's milestones, matched by path prefix);
 * `report-resolved` a report (or flag) resolved from a moderation seat
 * (B.1's moderation pay — pledged until the resolution stands, D14).
 */
export type StandingFactKind = 'first-arrival' | 'first-walk' | 'report-resolved';

/** How a pledged resolution came out (D14): it stands, or it was lifted. */
export type Settlement = 'stands' | 'lifted';

/**
 * What a week's close did (D10, D11): the weeks it closed (each by its
 * opening date), the merit awards it minted and the draw lines it wrote.
 * Nothing closed — every list empty: the week was closed already, or no
 * law names a week.
 */
export interface WeekClose {
  closed: string[];
  minted: number;
  drawn: number;
}

/**
 * One kept bucket as draw reads it: whose, each path's part of the bucket
 * (the parts sum to 1), and each act's bindings of law (`<clause>#<member>`)
 * — the acts that ran none are left out.
 */
export interface BucketUse {
  account: string;
  bucket: number;
  paths: Array<{ path: string; share: number }>;
  runs: string[][];
}

/**
 * ⭐ One fact the law pays for (D12): its kind and who it is about.
 *
 *  - `first-arrival` — `subject` is the account's Compact character and
 *    `account` the account (`account:<userId>`): the arriving body names its
 *    own;
 *  - `first-walk` — `subject` is the walker (an identity path) and `place`
 *    the place's path; the account is resolved here (an NPC has none — the
 *    fact pays nothing);
 *  - `report-resolved` — `subject` is the resolver, `seat` the organization
 *    of the seat they resolved from, `act` the resolving entry
 *    (`moderation:<entry>`) and `final` whether it stands at once (a
 *    dismissal, a release, an act with no hold) — else it is pledged.
 *
 * A clause that pays once pays once per account.
 */
export interface StandingFact {
  kind: StandingFactKind;
  subject: string;
  account?: string;
  place?: string;
  /** `report-resolved` — the act behind it (`moderation:<entry>`), the resolving seat's organization, and whether it stands already. */
  act?: string;
  seat?: string;
  final?: boolean;
}

/**
 * ⭐ One trope match the law's schedule may pay (D18) — the fourth write of
 * the matcher's `fire`, handed over as plain data: the trope, its digest
 * (the version the schedule must have adopted), its closing beat, who filled
 * each cast role, the closing beat's params, the repetition factor, the act
 * and when (game seconds).
 */
export interface TropeMatch {
  key: string;
  title: string;
  digest: string;
  beat: string;
  binding: Readonly<Record<string, string>>;
  params: Readonly<Record<string, string | number | boolean>>;
  factor: number;
  actId: string;
  at: number;
}

/**
 * What an account's Play is made of, now, in whole units: its membership,
 * what its milestones still count, and its outstanding debt (D19).
 */
export interface PlayParts {
  membership: number;
  places: number;
  debt: number;
}

/** One chamber's figure, as `standing` prints it — `figures` its laid-out columns (`Play   emerging  12`). */
export interface ChamberFigure {
  chamber: Chamber;
  band: BandName;
  units: number;
  figures: string;
}

/**
 * What bare `standing` reads (the requirements' transcript): on the
 * account's Compact character, the three chambers with Play's parts; on any
 * other body, only where they are shown; with no account in hand, nothing.
 */
export type StandingReadout =
  | { at: 'here'; chambers: ChamberFigure[]; play: PlayParts; shownOn: string }
  | { at: 'compact-character'; shownOn: string }
  | { at: 'unresolved' };

/**
 * ⭐ Who reports a first arrival (floor D29): an arriving body, for its OWN
 * account only — the account key and the Compact subject the fact names
 * must be its own. The relational half sits behind the identity half
 * (`AllOf` short-circuits), so it may read the caller as the body the first
 * half proved it is.
 */
const FromTheArrivingAccount = SecurityPolicies.AllOf(
  SecurityPolicies.FromModule('/lib/character/Avatar', { includeSubclasses: true }),
  SecurityPolicies.Custom((caller, _target, _method, args) => {
    const own = (caller as Avatar).getAccountSubjects();
    const fact = args?.[0] as StandingFact | undefined;
    return (
      fact?.kind === 'first-arrival' &&
      own?.compact !== undefined &&
      own.compact.subject === fact.subject &&
      own.subject === fact.account
    );
  }, 'TheFactIsItsOwnAccounts'),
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

/** The play log's logic (`/platform/idea/api/labor`): the open buckets and the week's raw facts. */
function playLog(): LaborLogic {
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
      // Straight to the logic: going through the Api here would wait on this
      // need. ⚠ In a root of this Api's own — the boot readies needs from
      // `StuffApi.ready`'s frame, which the logic's `StandingApi` gate refuses
      // (the W13 drive's first boot died on it).
      if (!fold.isWarm()) {
        await ExecutionContextApi.runRoot(StandingApi, 'standing.boot', () => ledgerLogic().recompute(), {
          acting: { system: 'capital' },
        });
      }
      StandingApi.#installPlaySink();
      StandingApi.#armLoginListener();
    },
  ];

  /**
   * ⭐ The root sink (standing plan D6): a genuine player command's noted
   * play goes to its account's open bucket. Installed by this Api's need —
   * the sink runs as this Api, so the play log's gate sees its own door.
   */
  static #installPlaySink(): void {
    ExecutionContextApi.installRootSink(StandingApi, (play) => playLog().played(play));
  }

  /** The login subscription (D4, D12) — held so arming twice is a no-op. */
  static #loginSub: Subscription<{ playerId: string; userId: string }> | null = null;
  /** The sign-out subscription (D8: a sign-out keeps the account's bucket). */
  static #logoutSub: Subscription<{ playerId: string }> | null = null;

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
    if (StandingApi.#logoutSub) return;
    try {
      StandingApi.#logoutSub = EventApi.on<{ playerId: string }>(Events.PlayerLoggedOut, (p) => {
        void Promise.resolve(
          ExecutionContextApi.runRoot(StandingApi, 'standing.signout', () => playLog().signedOut(`${TemplatePathPrefixes.avatar}${p.playerId}`), {
            acting: { system: 'standing' },
          }),
        ).catch((err) => console.error('StandingApi: a signed-out bucket was not kept', err));
      });
    } catch (err) {
      // @quiet only a world with no event bus (a unit test that boots none); logged loudly
      console.error('StandingApi: the sign-out listener could not be armed', err);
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
   * ⭐ **Unclaimed Capital standing** (front-page D20): the Fund standing
   * held on platform identities no account has linked — a gift from
   * somebody who has not signed in yet — in whole units. One number and no
   * holder, so it is Public: the front page shows it to anyone (B6). Prime
   * subs are not in it (nobody can ever claim them), nor the founder's match.
   * `null` while the ledger is not read yet: never a claimed zero.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static unclaimedFund(): number | null {
    return ledgerLogic().unclaimedFund();
  }

  /**
   * A subject's measured standing in `stock`, carrying the `stock` tag and
   * its band on that chamber's ladder. A figure a test world staged answers
   * first; otherwise the fold of the lines held by that subject.
   */
  public static standingOf(subjectId: string, stock: Stock): InfluenceStanding {
    const staged = StandingApi.#staged.get(`${stock}|${subjectId}`);
    if (staged !== undefined) {
      return new InfluenceStanding(subjectId, stock, staged, ledgerLogic().bandFor(stock, staged));
    }
    StandingApi.#armLoginListener();
    return ledgerLogic().standingOf(subjectId, stock);
  }

  /**
   * An **account's** standing in `stock` — the arithmetic, in one place.
   *
   * `subject` names what was measured; `members` are the per-character
   * subject keys the account owns. Every chamber sums its members' lines:
   * the account is the subject, so how a person spreads their play across
   * bodies cannot change their figure.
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
    return ledgerLogic().standingForAccount(subject, members, stock);
  }

  /**
   * ⭐ What bare `standing` reads, for whoever is acting (the requirements'
   * transcript): on the account's Compact character its three chambers —
   * band and units — and what its Play is made of; on another body, only
   * which character they are shown on. Through {@link standingForHost}, so
   * `standing`, `score` and the shelf cannot disagree. Self-only by
   * construction.
   */
  public static async readout(): Promise<StandingReadout> {
    const actor = ExecutionContextApi.getActor();
    if (!(actor instanceof Stuff)) return { at: 'unresolved' };
    const shownOn = async (): Promise<string> =>
      (await CompactApi.compactCharacterOf(actor))?.name ?? actor.getPresentation();
    const figures: Array<{ chamber: Chamber; band: BandName; units: number }> = [];
    for (const [chamber, stock] of [['play', 'consumer'], ['make', 'labor'], ['fund', 'capital']] as const) {
      const host = StandingApi.standingForHost(actor, stock);
      if (host.at === 'unresolved') return { at: 'unresolved' };
      if (host.at === 'compact-character') return { at: 'compact-character', shownOn: await shownOn() };
      figures.push({ chamber, band: host.standing.band.name, units: host.standing.scalar });
    }
    const account = StandingApi.#accountOf(actor);
    const play = await ledgerLogic().playParts(account?.members ?? []);
    return { at: 'here', chambers: ledgerLogic().laidOut(figures), play, shownOn: await shownOn() };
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
   * A character-level stock (none today) is always `here`.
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
      // A staged figure answers first (floor D31); else the account's roll-up.
      const staged = StandingApi.#staged.get(`${stock}|${subject}`);
      const characters = (user.playerIds ?? []).map((p) => `${TemplatePathPrefixes.avatar}${p}`);
      const scalar =
        staged ??
        AccessApi.asWorld('roll', () => StandingApi.standingForAccount(`account:${id}`, characters, stock).scalar);
      if (scalar > 0) members.push({ accountKey: `account:${id}`, subject, scalar });
    }
    return members;
  }

  /** The band a subject sits in for `stock` (the player-facing surface). */
  public static bandOf(subjectId: string, stock: Stock): Band {
    return StandingApi.standingOf(subjectId, stock).band;
  }

  /* ─── the facts the law pays for (D12) ─── */

  /**
   * ⭐ A fact the law pays for: every award clause of the Compact's law whose
   * trigger is `fact.kind` writes one line — membership (10 Play, once per
   * account, never fading) on an account's first arrival. Answers how many
   * lines it wrote (0 — paid already, or no law pays it).
   *
   * Gated to the arriving body, for its own account (`Avatar.recordFirstArrival`),
   * and to the map's one writer for a first walk (`NavigationLogic`).
   */
  @CallSecurity(
    SecurityPolicies.AnyOf(
      FromTheArrivingAccount,
      SecurityPolicies.FromModule('/platform/idea/api/NavigationLogic#NavigationLogic'),
      SecurityPolicies.FromModule('/platform/idea/api/ModerationLogic#ModerationLogic'),
    ),
  )
  public static async fact(fact: StandingFact): Promise<number> {
    return StandingApi.#wrote(ledgerLogic().fact(fact));
  }

  /**
   * ⭐ A pledged resolution came out (D14): `stands` mints its pledge (under
   * the weekly cap of the week it mints in); `lifted` releases it — and
   * reverses any Play line the act's beat paid (`beatAct`, D17). Called by
   * the moderation record as the court writes its outcome; a hold that
   * simply ends is found on the next read of the pledge book, the holder's
   * ledger or the week's close — never by a timer.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/ModerationLogic#ModerationLogic'))
  public static async settled(act: string, outcome: Settlement, beatAct?: string): Promise<void> {
    return StandingApi.#wrote(ledgerLogic().settled(act, outcome, beatAct));
  }

  /**
   * ⭐ The pledge book (`standing pledges [<body>]`, D13): outstanding Make
   * pledged, by body, beside its ceiling and this week's mint. Public — the
   * government's promises are on the record before they are kept. Settles
   * first whatever has become final since the last read.
   */
  public static async pledges(body?: string): Promise<StandingAnswer> {
    return StandingApi.#wrote(ledgerLogic().pledges(body));
  }

  /**
   * ⭐ The measured stake (standing W10, D39; the Votes Act 4.3): each
   * subject's share, 0 to 1, of the units paid under these provisions in
   * the last closed week — what a bill that changes what pays someone shows
   * beside a recused ballot. The floor's alone.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/FloorLogic#FloorLogic'))
  public static async stakes(citations: readonly string[], subjects: readonly string[]): Promise<Record<string, number>> {
    return ledgerLogic().stakes(citations, subjects);
  }

  /**
   * ⭐ The week's close (D10, D11): keep the week's open buckets, settle what
   * has become final, mint every merit award pledged before the close, write
   * each author's draw line (Standing Act A.2, the provisional meter) and the
   * week's `close` line — once per week, ever. `week` (an opening date)
   * closes that week now, ended or not; with none, every ended week a close
   * still owes, oldest first. The test world's `testharness close-week` and
   * the world clock's boot reconcile; the week's own schedule is
   * {@link armWeekly}'s.
   */
  @CallSecurity(
    SecurityPolicies.AnyOf(
      SecurityPolicies.FromModule('/platform/idea/api/TestHarnessLogic#TestHarnessLogic'),
      SecurityPolicies.FromModule('/platform/idea/registry/WorldClockRegistry'),
    ),
  )
  public static async closeWeek(week?: string): Promise<WeekClose> {
    return StandingApi.#wrote(ledgerLogic().closeWeek(week));
  }

  /**
   * ⭐ Arm the week's close (D10): first close every ended week a close
   * still owes (a missed Saturday closes at boot), then arm the next one
   * for a second past the week's end — each close re-arms the next. Absent
   * the law's week, look again in an hour. The world clock's system
   * schedules' alone (after the packs install, so the law is read).
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/registry/WorldClockRegistry'))
  public static async armWeekly(): Promise<void> {
    await StandingApi.#wrote(ledgerLogic().closeWeek());
    StandingApi.#arm();
  }

  /** The armed close — on the Api, which is never hot-reloaded, so a logic reload never leaves two. */
  static #weekly: ScheduleHandle | null = null;

  static #arm(): void {
    if (StandingApi.#weekly) ScheduleApi.cancel(StandingApi.#weekly);
    const ms = ledgerLogic().msToClose() ?? 3_600_000;
    StandingApi.#weekly = ScheduleApi.schedule(ms, () => {
      StandingApi.#weekly = null;
      StandingApi.#wrote(ledgerLogic().closeWeek())
        .catch((err: unknown) => console.error('[standing] the week did not close', err))
        .finally(() => StandingApi.#arm());
    });
  }

  /**
   * Keep every open play bucket now (D8) — a graceful shutdown's, so the
   * last minutes of play are not lost. Changes no bucket's span. Gated to
   * the shutdown root: the one caller is `AppBootstrap.shutdown`.
   */
  @CallSecurity(SecurityPolicies.SystemRootOf('shutdown'))
  public static async flushPlay(): Promise<number> {
    return playLog().flush();
  }

  /**
   * Roll every open play bucket now: keep it, and end it where it stands —
   * the next act opens a fresh bucket. The test world's `testharness
   * bucket-roll` (a drive cannot wait ten minutes for a bucket to end).
   */
  @CallSecurity(
    SecurityPolicies.AnyOf(
      SecurityPolicies.FromModule('/platform/idea/api/TestHarnessLogic#TestHarnessLogic'),
      // The week's close ends the buckets that opened in the week (D11).
      SecurityPolicies.FromModule('/platform/idea/api/StandingLogic#StandingLogic'),
    ),
  )
  public static async rollPlay(end?: number): Promise<number> {
    return playLog().flush(end ?? Date.now());
  }

  /**
   * One week's kept play through the provisional meter (D9): every bucket
   * that opened in `[startMs, endMs)`, each as its paths' parts — what the
   * week's close draws on, read from the raw facts alone.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/StandingLogic#StandingLogic'))
  public static async playUses(startMs: number, endMs: number): Promise<BucketUse[]> {
    return playLog().weekUses(startMs, endMs);
  }

  /** The earliest bucket kept (epoch ms), or null — the oldest week a missed close could owe (D10). */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/StandingLogic#StandingLogic'))
  public static async earliestPlay(): Promise<number | null> {
    return playLog().earliestBucket();
  }

  /**
   * ⭐ A trope matched (D18): the law's Schedule C pays its chooser for it,
   * or records a debt — only an entry whose pinned version is the trope's
   * digest; only between two accounts (one account's characters pay each
   * other nothing, and an NPC counterparty pays nothing); cut to the
   * entry's and the schedule's weekly caps. A debt is told once; a payment
   * never is. Answers how many lines it wrote.
   *
   * Gated to the matcher (`NarrativeLogic.fire`).
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/NarrativeLogic#NarrativeLogic'))
  public static async tropeMatched(match: TropeMatch): Promise<number> {
    return StandingApi.#wrote(ledgerLogic().tropeMatched(match));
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
   * The acting person's own lines (`standing --ledger [--chamber]`): every
   * line its account holds, newest first, every chamber or the one named —
   * or (`'held'`, `standing --held`) Fund's gifts that earn nothing.
   * Self-only by construction: it reads whoever is acting, never a named
   * subject.
   */
  public static async ledger(which: 'ledger' | 'held', chamber?: string): Promise<StandingAnswer> {
    return ledgerLogic().ledger(which, chamber);
  }

  /**
   * ⭐ One line opened as a receipt (`standing receipt <#line>`, standing
   * plan W9): its parts, the acts behind them as counts, and its
   * arithmetic — decay, caps, debt, reversals, the meter — and the commits
   * its git credit was read at. A Make award line is public (the award
   * log's); any other line opens only for the account that holds it — a
   * Play line never for anyone else. Never names another player; carries no
   * identity path. Asked of whoever is acting.
   */
  public static async receipt(line: string): Promise<ReceiptAnswer> {
    return ledgerLogic().receipt(line);
  }

  /**
   * ⭐ The award log (`standing awards [--week <date>]`, standing plan W9):
   * every Make award line minted in a standing week — provision, act,
   * recipient, amount — the current week, or the one `week` (a date) falls
   * in. Public: the government spending.
   */
  public static async awards(week?: string): Promise<StandingAnswer> {
    return ledgerLogic().awards(week);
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
   * ⭐ An office's merit award (ruling 16, D15): `units` of `chamber`'s
   * standing (`make`) to the character `who` names, citing `reason` —
   * pledged by the body the law names (the executive) and minted at the
   * week's close; refused past that body's ceiling, saying what is left.
   * Asked of the office that keeps the chamber (Make: the Prime Minister),
   * of whoever is acting. `reverse` on an unminted pledge releases it.
   */
  public static async award(chamber: string, who: string, units: string, reason: string): Promise<StandingAnswer> {
    return StandingApi.#wrote(ledgerLogic().award(chamber, who, units, reason));
  }

  /**
   * One holder's lines with their ids and the total (ruling 12): `who` an
   * online character's name (its account's linked identities), a platform
   * handle (`twitch:name`), or `twitch:prime`. The Receiver-General's read.
   */
  public static async lines(who: string, chamber?: string): Promise<StandingAnswer> {
    return ledgerLogic().lines(who, chamber);
  }

  /**
   * A chamber's terms as anyone reads them — in game and on the web (D16):
   * Fund's the posted capital terms; Make's and Play's (`state: 'law'`)
   * the law's own provisions, one per page, each citing itself. Public.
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
