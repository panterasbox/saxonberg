/**
 * InfluenceApi — the common, cross-stock layer of the influence substrate:
 * a thin, stock-parameterized dispatcher over the per-stock Apis, plus the
 * shared `InfluenceStanding` / `Band` output shape.
 *
 * The three-stock contract made structural. `standingOf(subject, stock)`
 * delegates by stock to the stock's home — today only `'consumer'`
 * (→ {@link ConsumerApi}); `'capital'` and `'producer'` are reserved values
 * (their faucets are the Twitch and CMS/AOP builds) and return a defined
 * **zero standing** tagged with that stock, never a throw. The symmetry
 * lives here at the standing/band layer; the asymmetry (each stock's faucet
 * and formula) stays in the stock's own Api — capital is `concave($)`, not
 * `engagement × quality`, so no shared formula could fit.
 *
 * InfluenceApi owns no faucet and no logic singleton: the consumer
 * projection lives in `ConsumerLogic`; this is pure dispatch.
 */

import { ConsumerApi } from './consumer';
import { ProducerApi } from './producer';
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
import { CallSecurity, TestOnly } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import { User } from '../lib/identity/User';
import { TemplatePathPrefixes } from '../lib/paths';

export type { Stock };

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
 * {@link InfluenceApi.standingForHost}).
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
 * Who may read a whole stock's roll: the vote's count and the floor's —
 * it holds every account's standing, read as the world (privacy-holes
 * D4), so it is no one else's.
 */
const RollReaders = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/platform/idea/api/VoteLogic#VoteLogic'),
  SecurityPolicies.FromModule('/platform/idea/api/FloorLogic#FloorLogic'),
);

export class InfluenceApi {
  /**
   * ⭐ Staged standing (floor D31): `<stock>|<subject>` → the scalar a test
   * world set with {@link stageStandingForTest}. Memory only — lost at a
   * restart, so a drive restages after one.
   */
  static #staged = new Map<string, number>();

  /**
   * A subject's measured standing in `stock`, carrying the `stock` tag and
   * its band. A figure a test world staged answers first; otherwise
   * `'consumer'` delegates to {@link ConsumerApi}, `'producer'` to
   * {@link ProducerApi}; the still-reserved `'capital'` stock returns a
   * defined zero standing tagged with that stock.
   */
  public static standingOf(subjectId: string, stock: Stock): InfluenceStanding {
    const staged = InfluenceApi.#staged.get(`${stock}|${subjectId}`);
    if (staged !== undefined) {
      return new InfluenceStanding(subjectId, stock, staged, Band.fromScalar(staged));
    }
    if (stock === 'consumer') return ConsumerApi.standingOf(subjectId);
    if (stock === 'producer') return ProducerApi.standingOf(subjectId);
    return InfluenceStanding.zero(subjectId, stock);
  }

  /**
   * An **account's** standing in `stock` — the arithmetic, in one place.
   *
   * `subject` names what was measured; `members` are the per-character
   * subject keys the account owns. Only account-level stocks have a
   * roll-up: `'producer'` sums (see `ProducerLogic`), `'capital'` has no
   * faucet and returns a tagged zero, and `'consumer'` is character-level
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
    if (stock === 'producer') {
      return ProducerApi.standingForAccount(subject, members);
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
      return { at: 'here', standing: InfluenceApi.standingOf(subject, stock) };
    }

    const account = InfluenceApi.#accountOf(host);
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
      standing: InfluenceApi.standingForAccount(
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
   * `null`. Any stock: capital has no faucet on this branch and labor none
   * at go-live, and a drive needs all three houses weighted. Held in memory
   * only, so a restart drops it. The wire harness reaches it as
   * `stageStanding(handle, stock, scalar)` (`POST /auth/test-standing`).
   */
  @TestOnly(
    'Standing is earned, never set: in a test world, stage it with the ' +
      "harness's `stageStanding(handle, stock, scalar)`.",
  )
  public static stageStandingForTest(subjectId: string, stock: Stock, scalar: number | null): void {
    const key = `${stock}|${subjectId}`;
    if (scalar === null) InfluenceApi.#staged.delete(key);
    else InfluenceApi.#staged.set(key, scalar);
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
   * Gated to the counts that weigh a house (`VoteLogic`, `FloorLogic`).
   */
  @CallSecurity(RollReaders)
  public static async rollOf(stock: Stock): Promise<RollMember[]> {
    const members: RollMember[] = [];
    for (const user of await User.find<User>({})) {
      const playerId = user.compactCharacterId();
      const id = String(user._id ?? '');
      if (playerId === null || id === '') continue;
      const subject = `${TemplatePathPrefixes.avatar}${playerId}`;
      const scalar = AccessApi.asWorld('roll', () => InfluenceApi.standingOf(subject, stock).scalar);
      if (scalar > 0) members.push({ accountKey: `account:${id}`, subject, scalar });
    }
    return members;
  }

  /** The band a subject sits in for `stock` (the player-facing surface). */
  public static bandOf(subjectId: string, stock: Stock): Band {
    return InfluenceApi.standingOf(subjectId, stock).band;
  }
}

SecurityApi.decorateApiClass(InfluenceApi);
