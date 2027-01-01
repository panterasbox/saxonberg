/** Synthetic carrier accounts `test-login` may link (stream arrival A-12). */
export interface TestLinkedAccounts {
  /** A Twitch login. */
  twitch?: string;
  /** A Kick channel slug. */
  kick?: string;
  /** A YouTube channel id (`UC…`), as the step-up writes it. */
  youtube?: string;
  /**
   * A GitLab identity's VERIFIED email (standing plan drive step 14, the
   * OAuth staged): a contribution link holding it, as GitLab's link would.
   */
  gitlab?: string;
}

/**
 * How many characters a test account has, and which one a login plays
 * (front-page-sources W7). `characters` provisions up to that many (the
 * second and later named `<handle> Second`, `<handle> Third`…);
 * `character` is the index the login's options apply to — its start
 * place, seats, offices, program — and the one the session plays.
 */
export interface TestCast {
  characters?: number;
  character?: number;
  /**
   * ⭐ How old the account is, in seconds (moderation-go-live W6): automod
   * limits an account for its first hour, and a drive needs an older one
   * beside a new one. Absent: the account is as old as it is.
   */
  accountAgeS?: number;
  /**
   * ⭐ Offices to empty at sign-in (archive D36), before any `offices:` are
   * seated — how a drive hands back a seat no verb can vacate (an elected
   * one: the Prime Minister's returns to its holder by rule).
   */
  vacate?: readonly string[];
  /**
   * ⭐ The age mark (front-page D13): a test sign-in answers the age
   * question 13 or older unless this is `false`, which stages an account
   * made before the question existed — minted, then left unmarked, so the
   * page asks it once (step 8). Absent: marked.
   */
  over13?: boolean;
  /**
   * ⭐ This sign-in carries no answer to the age question (front-page D85), as
   * a provider's first one does: an account that exists signs in, and a new
   * handle mints nothing — `done` hears no user.
   */
  unanswered?: boolean;
  /**
   * ⭐ The first character's given name and surname (forums W12): a demo
   * person has a full name. Absent: the handle, and no surname.
   */
  name?: string;
  surname?: string;
}

/**
 * TestHooks — every backend seam that exists ONLY to support tests, in
 * one module, out of the business logic.
 *
 * The suites need four things production never does: log in without
 * Google (`authenticate`), start with a ready-to-play character instead
 * of walking char-gen (`provisionCharacter`), put that character in a
 * known room (`rehomeCharacter`), and ⭐ **move world-time**
 * (`advanceClock` / `clockNow`). Each used to live on the class it
 * borrowed from (`Backend`, `Application`); they live here so
 * `backend/` reads as the product and this file reads as the harness.
 *
 * ⭐⭐ **Why the clock is here and not in the game.** A game day is about
 * five real hours and forty minutes, so nothing a seasonal system does
 * is observable to a test that finishes — and the taps build first solved that by putting
 * `WorldClockApi` on the `eval` sandbox's allowlist. That was a category
 * error: it dressed *scaffolding* as an in-world authoring act, and the
 * fiction then had to explain a player who can skip a month. ⛔ Nothing
 * in the game moves the realm's clock. A test harness does, from
 * outside the fiction, through this module — which is also why the old
 * route could not work: an in-world `eval` runs inside a sandbox
 * boundary (a quarantined circle, or a parcel-bound jurisdiction), and a
 * GLOBAL clock jump is the one thing a bounded context must not do.
 *
 * SAFETY — these are auth and authority bypasses, defended in depth:
 *   1. `TestAuthRoutes` (the only caller) is mounted ONLY when
 *      `AUTH_MODE === 'test'` (see `Server`).
 *   2. Every entry point here independently refuses unless
 *      `AUTH_MODE === 'test'`.
 *   3. `Server` throws on boot if `AUTH_MODE === 'test'` while
 *      `NODE_ENV === 'production'` — except for the bench hour
 *      (data-capacity D9): a 32+-character `TEST_AUTH_TOKEN` and a
 *      `BENCH_LOGIN_UNTIL` within three hours mount `/auth/test-login`
 *      ALONE (token required, ordinary players only, closing by itself).
 *      So in production only `authenticate` is reachable, and only for an
 *      ordinary player; every other hook's route does not exist there.
 *
 * Authority is a GRANT, NOT A BYPASS — deliberately. Nothing in
 * `AccessApi` learns about test mode: the test character is simply a
 * member of the groups that already hold title, and every downstream
 * check runs the same walk a player's does. A `if (testMode) return
 * true` short-circuit inside the access spine would be smaller and much
 * worse, because tests would then exercise a DIFFERENT authorization
 * path than players do — and access regressions would become invisible
 * to exactly the suite meant to catch them. Here, if the rules break,
 * the tests break.
 */

import type { PassportGoogleProfile } from '@saxonberg/types';
import { Application } from './Application';
import { ExecutionContextApi } from '../mud/api/execution-context';
import { WorldClockApi } from '../mud/api/worldclock';
import type { EvictionReport } from '../mud/api/residency';
import { User } from '../mud/lib/identity/User';
import { ConnectionApi } from '../mud/api/connection';
import { AccountLink } from '../mud/lib/identity/AccountLink';
import { TwitchStaging } from './TwitchStaging';
import { PlatformStaging } from './PlatformStaging';
import { PlayerApi } from '../mud/api/player';
import { AppApi } from '../mud/api/app';
import { RecordApi, type WipeReport } from '../mud/api/record';
import { StandingApi } from '../mud/api/standing';
import { ProvenanceApi } from '../mud/api/provenance';
import type { CreditShare } from '../mud/api/provenance';
import { AppSettingKeys } from '../mud/lib/config/AppSettings';
import Avatar from '../mud/lib/character/Avatar';
import PrimaryAvatar from '../mud/platform/agent/PrimaryAvatar';
import { Template } from '../mud/lib/stuff/Template';
import { SecurityApi } from '../mud/api/security';
import {
  TestHarnessApi,
  type ClockJump,
  type WallJump,
  type RecountReport,
  type StageReport,
  type WeatherPinReport,
  type TireReport,
  type ShipStageSpec,
  type ShipStageReport,
  type PurgeReport,
} from '../mud/api/test-harness';
import type { WeatherPinMode } from '../mud/lib/weather/WeatherType';
import { ParcelApi } from '../mud/api/parcel';
import { AccessApi } from '../mud/api/access';
import { CompactApi } from '../mud/api/compact';
import { StuffApi } from '../mud/api/stuff';
import { MixinApi } from '../mud/api/mixin';
import { BankingApi } from '../mud/api/banking';
import { Currency } from '../mud/lib/banking/Currency';
import { Money } from '../mud/lib/banking/Money';
import type { Stuff } from '../mud/lib/stuff/Stuff';
import { ContainmentApi } from '../mud/api/containment';
import { ContractApi } from '../mud/api/contract';
import type { IssueNoteResult } from '../mud/api/contract';
import { VoteApi } from '../mud/api/vote';
import type { Stock } from '../mud/lib/standing/InfluenceStanding';
import type { VoteSecrecy } from '../mud/lib/vote/Vote';
import { TRAUMA_BEHAVIOR } from '../mud/platform/idea/Condition';
import { Quantity } from '../mud/lib/quantity';
import { TemplatePaths } from '../mud/lib/paths';

export class TestHooks {
  /** The one gate every hook runs first. */
  static #assertTestMode(where: string): void {
    if (process.env.AUTH_MODE !== 'test') {
      throw new Error(`TestHooks.${where}: test-only`);
    }
  }

  /**
   * Build a deterministic synthetic Google profile for test-mode login.
   * The fixed `id` (`e2e:<handle>`) makes user/avatar creation
   * idempotent across runs.
   */
  public static syntheticProfile(handle: string): PassportGoogleProfile {
    const safe =
      handle.replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'default';
    return {
      id: `e2e:${safe}`,
      displayName: handle,
      emails: [{ value: `${safe}@e2e.local`, verified: true }],
      provider: 'google',
      _raw: '',
      _json: {},
    };
  }

  /**
   * TEST-ONLY authentication. Mints a session user for a deterministic
   * synthetic profile, bypassing Google OAuth. Mirrors
   * `Backend.handleProviderAuth('google', …)` exactly — same `runRoot`
   * root frame, same provider-parameterized creation path, same
   * `done(null, { id })` shape — so the resulting session and Avatar
   * are indistinguishable from a real login.
   *
   * `runRoot` is called from here because `backend/**` may push call
   * frames and `services/` may not.
   *
   * @param handle - stable label → deterministic user/avatar (idempotent)
   * @param done - same callback shape as the OAuth verify path
   */
  public static async authenticate(
    app: Application,
    handle: string,
    done: (error: unknown, user?: { id: string; playerId?: string }) => void,
    withCharacter = false,
    startLocation?: string,
    wizard = false,
    parcels: readonly string[] = [],
    committees: readonly string[] = [],
    offices: readonly string[] = [],
    streamer = false,
    linked: TestLinkedAccounts = {},
    cast: TestCast = {},
    clientIp?: string
  ): Promise<void> {
    if (process.env.AUTH_MODE !== 'test') {
      done(new Error('TestHooks: test authentication is disabled'));
      return;
    }
    try {
      const profile = TestHooks.syntheticProfile(handle);
      const userId = await ExecutionContextApi.runRoot(
        TestHooks,
        'authenticate',
        async () => {
          // The seam stays Google-shaped — passes provider: 'google'
          // through the same provider-parameterized creation path.
          // The address rides through as an OAuth callback's would
          // (moderation D7): a network ban refuses a new account from it.
          // ⭐ A test sign-in answered the age question (D13); a refused
          // sign-up (a network ban) still throws before anything is minted.
          const id = await app.findOrCreateUserFromProvider('google', profile, clientIp, cast.unanswered !== true);
          if (id === null && cast.unanswered === true) return null;
          if (id === null) throw new Error('TestHooks: the sign-in minted no account');
          if (cast.over13 === false) await TestHooks.#unmarkAccount(id);
          // ⭐ Synthetic linked accounts (stream arrival A-12): the fields a
          // program's feed proof reads, on THIS user — a state nothing else
          // can stage, since a real Twitch / Kick / YouTube grant is a
          // provider round trip.
          await TestHooks.#linkAccounts(id, handle, linked);
          if (cast.accountAgeS !== undefined) await TestHooks.#ageAccount(id, cast.accountAgeS);
          for (const office of cast.vacate ?? []) await CompactApi.vacateOfficeForTest(office);
          // Optionally provision a ready character so in-world E2E tests
          // skip char-gen. char-gen specs omit this (0 chars → intake).
          if (withCharacter) {
            await TestHooks.provisionCharacter(
              id,
              cast.name ?? handle,
              startLocation,
              wizard,
              parcels,
              committees,
              offices,
              streamer,
              cast
            );
          }
          return id;
        }, { acting: { system: 'test-harness' } }
      );
      if (userId === null) {
        done(null);
        return;
      }
      const user = await User.findById(userId);
      const playerId = user?.playerIds[cast.character ?? 0] ?? user?.playerIds[0];
      done(null, playerId ? { id: userId, playerId } : { id: userId });
    } catch (error) {
      console.error('TestHooks: error in authenticate:', error);
      done(error);
    }
  }

  /**
   * TEST-ONLY: stage an account made before the age question (front-page
   * D13, step 8) — the mark taken off, so the page asks it once.
   */
  static async #unmarkAccount(userId: string): Promise<void> {
    const user = await User.findById<User>(userId);
    if (!user) return;
    user.over13 = false;
    await user.save();
  }

  /**
   * TEST-ONLY: make the account `ageS` seconds old (moderation-go-live W6) —
   * its `createdAt`, the one stamp automod's first hour and a ban's evidence
   * read. Real time: the sanction clock moves acts, not birthdays.
   */
  static async #ageAccount(userId: string, ageS: number): Promise<void> {
    const user = await User.findById<User>(userId);
    if (!user) return;
    user.createdAt = new Date(Date.now() - ageS * 1000);
    await user.save();
    // A body still resident from an earlier sign-in holds its own copy of the
    // account, and the jury pool reads that copy first: age it too, or a
    // re-aged account reads young until the body leaves memory.
    for (const playerId of user.playerIds ?? []) {
      const live = PlayerApi.findAvatarByPlayerId(playerId)?.getUser();
      if (live && String(live._id) === userId) live.createdAt = user.createdAt;
    }
  }

  /**
   * TEST-ONLY: give a user a ready-to-play default character so in-world
   * E2E tests don't have to walk char-gen first. Mirrors the retired
   * signup auto-mint (human, lobby, seed defaults), named from the test
   * handle. Idempotent (no-op if the user already owns a character).
   *
   * ⭐ **The harness tells the truth** (wizard-axis D13). `wizard` joins
   * the `wizards` group and NOTHING else — the axis is authoring
   * TypeScript and confers no title. Authority comes from a SEAT, exactly
   * as it does for a content author:
   *
   * - `committees: ['<extent>[:owner]', …]` seats the character on the
   *   committee over each extent (the group `committeeOf` names), as a
   *   member — and with `:owner` also the holder of the pen at the group's
   *   own path (what `canMutateZone` asks; paths D5). An extent held by an ORGANIZATION (the executive,
   *   `/compact/executive/organization/trade`, a business) is refused, naming that its staff and
   *   appointing authority hold it: seat the office instead.
   * - `offices: ['minister-of-trade', …]` seats the character in each
   *   office (`CompactApi.assignOfficeForTest`, `@TestOnly`). One holder
   *   per office: the seat MOVES.
   *
   * ⛔ There is no every-group mode under any name. It used to be what
   * `wizard: true` meant — a credential that sat on every committee — and
   * nobody sits on every committee (wizard-axis D18).
   */
  public static async provisionCharacter(
    userId: string,
    name = 'Tester',
    startLocation?: string,
    wizard = false,
    parcels: readonly string[] = [],
    committees: readonly string[] = [],
    offices: readonly string[] = [],
    streamer = false,
    cast: TestCast = {}
  ): Promise<void> {
    TestHooks.#assertTestMode('provisionCharacter');
    const user = await User.findById(userId);
    if (!user) {
      throw new Error(`TestHooks.provisionCharacter: no user ${userId}`);
    }
    const index = cast.character ?? 0;
    const wanted = Math.max(cast.characters ?? 1, index + 1);
    const fresh = new Set<number>();
    while (user.playerIds.length < wanted) {
      const n = user.playerIds.length;
      const playerId = await TestHooks.#createDefaultCharacter(
        user,
        name,
        n === 0 ? cast.surname : (TestHooks.#ORDINALS[n] ?? `No${n + 1}`),
        n === index ? startLocation : undefined
      );
      user.playerIds.push(playerId);
      await user.save();
      fresh.add(n);
    }
    if (startLocation && !fresh.has(index)) {
      await TestHooks.rehomeCharacter(user, startLocation, index);
    }
    const playerId = user.playerIds[index];
    if (playerId === undefined) return;
    if (wizard) await TestHooks.#joinGroup(playerId, '/platform/groups/wizards', 'member');
    if (streamer) await TestHooks.#stageProgram(user, playerId, name);
    if (committees.length > 0) await TestHooks.#seatOnCommittees(playerId, committees);
    for (const office of offices) {
      const r = await CompactApi.assignOfficeForTest(playerId, office);
      if (!r.ok) throw new Error(`TestHooks: '${office}' refused: ${r.reason}`);
    }
    if (parcels.length > 0) await TestHooks.#grantParcels(playerId, parcels);
  }

  /**
   * TEST-ONLY: link synthetic outside accounts to the user — a Twitch login,
   * a Kick slug, a stepped-up YouTube channel id, a GitLab verified email —
   * as `AccountLink` rows holding exactly the stored fields their readers
   * read (stream arrival D13; standing plan D31). Idempotent per handle: a
   * link is keyed `e2e:<handle>` (YouTube by its channel), as a real one is
   * keyed by the site's id.
   */
  static async #linkAccounts(
    userId: string,
    handle: string,
    linked: TestLinkedAccounts
  ): Promise<void> {
    if (!linked.twitch && !linked.kick && !linked.youtube && !linked.gitlab) return;
    const safe = handle.replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'default';
    const stage = async (
      provider: string,
      externalId: string,
      fields: Partial<Pick<AccountLink, 'handle' | 'displayName' | 'emails' | 'refreshToken' | 'scopes'>>,
    ): Promise<void> => {
      const link = (await AccountLink.of(provider, externalId)) ?? new AccountLink();
      const row = await ConnectionApi.provider(provider);
      if (!row) throw new Error(`TestHooks: no provider document names '${provider}'`);
      link.userId = userId;
      link.provider = provider;
      link.externalId = externalId;
      link.purposes = [...row.getPurposes()];
      Object.assign(link, fields);
      await link.save();
    };
    if (linked.twitch) {
      await stage('twitch', `e2e:${safe}`, { handle: linked.twitch.toLowerCase(), displayName: linked.twitch });
    }
    if (linked.kick) {
      await stage('kick', `e2e:${safe}`, { handle: linked.kick.toLowerCase(), displayName: linked.kick });
    }
    if (linked.youtube) {
      await stage('youtube', linked.youtube, {
        handle: linked.youtube,
        displayName: handle,
        refreshToken: 'e2e-stepped-up',
        scopes: ['https://www.googleapis.com/auth/youtube.readonly'],
      });
    }
    if (linked.gitlab) {
      const email = linked.gitlab.trim().toLowerCase();
      await stage('gitlab', `e2e:${safe}`, {
        handle: email.slice(0, email.indexOf('@')),
        displayName: handle,
        emails: [email],
      });
    }
    // As a real link does (capital-faucet D4): the ledger re-answers the account.
    await StandingApi.accountChanged(userId);
  }

  /**
   * TEST-ONLY: make the test character a broadcaster the way a player
   * becomes one (stream arrival A2, C2) — by PLAYING: `apps install
   * broadcast` on the phone they carry, then `program create <name>`
   * (taken by an earlier login of the same handle is fine) and `program run
   * <name>`, typed as the character through the ordinary dispatcher. The
   * program is named for the handle. Nobody is *the* streamer any more;
   * this is the state `streamer: true` stands for.
   */
  static async #stageProgram(user: User, playerId: string, handle: string): Promise<void> {
    let avatar = PlayerApi.findAvatarByPlayerId(playerId);
    if (!avatar) {
      avatar = (await PlayerApi.loadAvatarForUser(user, playerId)) ?? undefined;
    }
    if (!avatar) throw new Error(`TestHooks: no body for ${playerId} to run a program`);
    avatar.claimForLogin();
    const name = TestHooks.programNameFor(handle);
    const body = avatar;
    const run = async (line: string): Promise<string | null> => {
      let status: string | null = null;
      await ExecutionContextApi.runRoot(body, 'executeCommand', () =>
        body.executeCommand(line, {
          onOutcome: (s) => {
            status = s;
          },
        }), { acting: { actor: body } }
      );
      return status;
    };
    // ⭐ First an instrument (stream arrival D17): the Rodney app on the
    // phone the character already carries, installed from the store.
    const installed = await run('apps install rodney');
    if (installed !== 'ok') {
      throw new Error(`TestHooks: 'apps install rodney' answered ${String(installed)} for ${playerId}`);
    }
    await run(`program create ${name}`);
    const ran = await run(`program run ${name}`);
    if (ran !== 'ok') {
      throw new Error(`TestHooks: 'program run ${name}' answered ${String(ran)} for ${playerId}`);
    }
  }

  /** The surname a test account's second and later characters carry. */
  static readonly #ORDINALS: readonly string[] = ['', 'Second', 'Third', 'Fourth'];

  /** The program a test handle's broadcaster runs: the handle, as a short name. */
  public static programNameFor(handle: string): string {
    const slug = handle
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32)
      .replace(/-+$/, '');
    return slug.length >= 2 ? slug : `show-${slug || 'x'}`;
  }

  /** Put the character on one group by its path (the `group add` write). */
  static async #joinGroup(
    playerId: string,
    groupPath: string,
    role: 'member' | 'admin'
  ): Promise<void> {
    const { GroupApi } = await import('../mud/api/group');
    await GroupApi.ensureMemberForTest(groupPath, Avatar.getTemplatePath(playerId), role);
  }

  /**
   * Make the character the holder of the pen at a group's path — title over
   * the GROUP's own path (paths D5: the owner role is retired; the pen is
   * the owner), what `canMutateZone` asks of a group-held extent.
   */
  static async #holdGroupPen(playerId: string, groupPath: string): Promise<void> {
    const holder = { kind: 'player' as const, templatePath: Avatar.getTemplatePath(playerId) };
    if (ParcelApi.coveringParcelOfSync(groupPath)?.getExtent() === groupPath) {
      await ParcelApi.transfer(groupPath, holder);
    } else {
      await ParcelApi.grant({ extent: groupPath, holder });
    }
  }

  /**
   * TEST-ONLY: seat the character on the committee over each extent —
   * `<extent>` as member, `<extent>:owner` holding the group's pen too. ⭐ A
   * SEAT, NOT A BYPASS: the roll written is the group's, the one the
   * installer's enrollment and the `group` verb write.
   */
  static async #seatOnCommittees(
    playerId: string,
    committees: readonly string[]
  ): Promise<void> {
    for (const entry of committees) {
      const owner = entry.endsWith(':owner');
      const extent = owner ? entry.slice(0, -':owner'.length) : entry;
      const committee = await CompactApi.committeeOf(extent);
      if (!committee) {
        throw new Error(`TestHooks: no committee covers '${extent}'`);
      }
      if (committee.kind !== 'group') {
        throw new Error(
          `TestHooks: '${extent}' is held by the organization '${committee.name}' — ` +
            'its staff and appointing authority hold it; seat the office (`offices:`) instead'
        );
      }
      await TestHooks.#joinGroup(playerId, committee.groupRef, 'member');
      if (owner) await TestHooks.#holdGroupPen(playerId, committee.groupRef);
    }
  }

  /**
   * TEST-ONLY: make the test character the TITLE HOLDER of each parcel
   * named, so it can stage inside it — `eval --parcel <it>` — exactly as
   * the parcel's real holder could.
   *
   * ⭐ A GRANT, NOT A BYPASS, like the committee seats above: the title
   * moves through `ParcelApi.transfer` (an appended `transfer` event, the
   * owner index re-pointed), so every authority check downstream runs the
   * same walk a player's does. Nothing in `AccessApi` learns about test
   * mode.
   *
   * - The path must be an EXACT parcel extent; anything else fails the
   *   login, naming the covering parcel (a wrong path should fail here,
   *   not at the first `eval` an hour later).
   * - A parcel the character already holds (a committee it sits on, or a
   *   title it already has) is `kept`.
   * - ⚠ A transferred title is a SOLD parcel to the pack that claimed it:
   *   its next reconcile records a `conflict` and skips its rows under
   *   that extent (parcel.md § grant). A test world is reset per run.
   */
  static async #grantParcels(
    playerId: string,
    parcels: readonly string[]
  ): Promise<void> {
    const identity = Avatar.getTemplatePath(playerId);
    const [avatar] = StuffApi.findByIdentityPath(identity);
    const held = avatar ? await AccessApi.heldExtents(avatar) : [];
    for (const path of parcels) {
      const cover = ParcelApi.coveringParcelOfSync(path);
      if (!cover || cover.getExtent() !== path) {
        throw new Error(
          `TestHooks: '${path}' is not a parcel` +
            (cover
              ? `; the covering parcel is '${cover.getExtent()}' — name that`
              : ' and nothing covers it')
        );
      }
      const owner = cover.getOwner();
      const mine = owner?.kind === 'player' && owner.templatePath === identity;
      // ⚠ An EXACT held extent, never a parent's: a nested parcel with an
      // owner of its own (the scaffold's annex, under a testbed committee
      // seat) is not held through its parent — the prefix test kept the grant
      // and the character then held no authority over it (test-world-
      // lifecycle drive).
      if (mine || held.includes(path)) {
        console.info(`TestHooks: ${identity} already holds ${path} (kept)`);
        continue;
      }
      await ParcelApi.transfer(path, { kind: 'player', templatePath: identity });
      console.info(
        `TestHooks: granted ${path} to ${identity} ` +
          `(was ${owner ? JSON.stringify(owner) : 'untitled'})`
      );
    }
  }

  /**
   * TEST-ONLY: move an EXISTING test character to `startLocation`.
   *
   * `startLocation` used to apply only when the character was created,
   * which quietly made every spec that passes one order-dependent. A
   * fixed handle (`founder`, `boss`) keeps the character the previous
   * spec left behind — and the room it left it in — so two sessions that
   * both asked for the same start room were NOT co-located, and anything
   * `reachable`-scoped between them failed. The suite saw this as two
   * tests that pass alone and fail together.
   *
   * Rewriting the template row does NOT fix it: an Avatar is
   * snapshot-backed, so a returning login restores its recorded `place`
   * and the row is never consulted. Verified directly — a second login
   * asking for a different room stayed exactly where it was. The live
   * object is the only thing that decides where `enter` finds you, so
   * the live object is what moves.
   *
   * `applyStartLocation` is the same Phase-2 applier the clone pipeline
   * uses, so a Warren ref lands in its host and a room ref is
   * singleton-or-cloned — one landing rule, not a second one for tests.
   */
  public static async rehomeCharacter(
    user: User,
    startLocation: string,
    index = 0
  ): Promise<void> {
    TestHooks.#assertTestMode('rehomeCharacter');
    const playerId = user.playerIds[index];
    if (!playerId) return;
    let avatar = PlayerApi.findAvatarByPlayerId(playerId);
    if (avatar) {
      // ⚠ This login has it now, or a sign-out's save landing during the move
      // destructs the body under the move (the dairy drive's `goTo`).
      avatar.claimForLogin();
    } else {
      // Not resident (evicted, or a cold server). Materializing here is
      // safe and idempotent: the avatar is keyed by its identity path,
      // so the `play` that follows finds this same instance.
      avatar = (await PlayerApi.loadAvatarForUser(user, playerId)) ?? undefined;
    }
    if (!avatar) return;
    await avatar.applyStartLocation(startLocation);
    console.info(
      `TestHooks: re-homed test character ${playerId} to ${startLocation}`
    );
  }

  /* ──────────────────────── the clock ──────────────────────── */

  /**
   * TEST-ONLY: move world-time forward by `duration`, draining every
   * schedule the skipped interval contains.
   *
   * ⭐ **Three independent gates, and they ask three different
   * questions:**
   *
   *   1. `AUTH_MODE === 'test'` — this process is a test fixture
   *      (`#assertTestMode`, below), and `Server` refuses to boot if
   *      that is ever true while `NODE_ENV === 'production'`, except
   *      for the bench hour (D9), which mounts the sign-in alone.
   *   2. the ROUTE is mounted only outside production, so in an
   *      ordinary server — and in the bench hour — the endpoint does
   *      not exist.
   *   3. `TestHarnessApi.advanceClock` (and `WorldClockApi.advance` under
   *      it) carries `@TestOnly`, so outside a test environment the
   *      method refuses with its own message whatever calls it.
   *
   * ⛔ And a fourth rule, not a gate: a jump past ONE GAME DAY is a span
   * step and is refused before it moves anything unless `opts.soak`
   * (sent by the wire harness under `pnpm wire:soak`).
   *
   * ⭐ `runRoot` for the same reason `authenticate` uses it —
   * `backend/**` may push call frames and `services/` may not — and it
   * matters twice here: a root frame carries **no sandbox scope and no
   * jurisdiction bound**, which is exactly what a global clock jump
   * needs and exactly what an in-world `eval` can never give it.
   *
   * @param duration game-time to skip (`'3 days'`, `'20 days'`) — the
   *   grammar `WorldClockApi.after()` takes.
   * @param opts.soak the soak lane's run — lets a jump past a day through.
   * @returns game-seconds before and after, so the caller can assert the
   *   jump landed rather than trusting a 200.
   */
  public static async advanceClock(
    duration: string,
    opts?: { soak?: boolean }
  ): Promise<ClockJump> {
    TestHooks.#assertTestMode('advanceClock');
    // ⭐ The cap (a jump past one game day is a SPAN step, refused
    // unless `soak`), the jump and the settle all live in
    // `TestHarnessApi` — the one implementation the in-world `testharness`
    // command calls too, so both doors meet the same rule once.
    return ExecutionContextApi.runRoot(TestHooks, 'advanceClock', () =>
      TestHarnessApi.advanceClock(duration, opts), { acting: { system: 'test-harness' } }
    );
  }

  /**
   * TEST-ONLY: move the WALL clock forward by `seconds` (front-page D7) —
   * what a real deadline reads. Same three gates as {@link advanceClock};
   * no cap (nothing fires, nothing is replayed). Returns the real instant
   * either side, epoch ms.
   */
  public static advanceWallClock(seconds: number): WallJump {
    TestHooks.#assertTestMode('advanceWallClock');
    return ExecutionContextApi.runRoot(TestHooks, 'advanceWallClock', () =>
      TestHarnessApi.advanceWallClock(seconds), { acting: { system: 'test-harness' } }
    );
  }

  /** TEST-ONLY: the trackers named recounted, and what stands (sweep-2 PG4). Same three gates as {@link advanceClock}. */
  public static recount(names: readonly string[]): Promise<RecountReport> {
    TestHooks.#assertTestMode('recount');
    return ExecutionContextApi.runRoot(TestHooks, 'recount', () => TestHarnessApi.recount(names), {
      acting: { system: 'test-harness' },
    });
  }

  /** TEST-ONLY: the real instant now, epoch ms — the read half of {@link advanceWallClock}. */
  public static wallNow(): number {
    TestHooks.#assertTestMode('wallNow');
    return WorldClockApi.wallNowMs();
  }

  /**
   * TEST-ONLY: hold (or, with `type` null, release) the weather of the
   * Locality covering `scope` — a place's or a Locality's template path.
   * Same three gates as the clock; the pin itself is
   * `TestHarnessApi.pinWeather`'s, the one implementation the
   * `testharness weather` command calls too.
   */
  public static async pinWeather(
    scope: string,
    type: string | null,
    mode: WeatherPinMode = 'frozen'
  ): Promise<WeatherPinReport> {
    TestHooks.#assertTestMode('pinWeather');
    return ExecutionContextApi.runRoot(TestHooks, 'pinWeather', () =>
      type === null
        ? TestHarnessApi.unpinWeather(scope)
        : TestHarnessApi.pinWeather(scope, type, mode), { acting: { system: 'test-harness' } }
    );
  }

  /**
   * TEST-ONLY: call one authored mutator on the Stuff at `path` — the
   * staging a drive needs for a state its players cannot make in time (an
   * aquifer drawn low, an outfall loaded, a ditch lined), or with no method
   * only stand it. Same gates as
   * the clock; the call is `TestHarnessApi.stage`'s.
   */
  public static async stage(path: string, method: string | null, args: readonly unknown[]): Promise<StageReport> {
    TestHooks.#assertTestMode('stage');
    return ExecutionContextApi.runRoot(TestHooks, 'stage', () => TestHarnessApi.stage(path, method, args), { acting: { system: 'test-harness' } });
  }

  /** TEST-ONLY: let one place go through the residency sweep's own vetoes, and say which held it. */
  public static async evict(path: string): Promise<EvictionReport> {
    TestHooks.#assertTestMode('evict');
    return TestHarnessApi.evict(path);
  }

  /**
   * TEST-ONLY: stage a ship — put her lying somewhere the
   * drive needs her, never sailed there. Same three gates as the clock;
   * the staging itself is `TestHarnessApi.stageShip`'s, the one
   * implementation the `testharness ship` command calls too.
   */
  public static async stageShip(handle: string, spec: ShipStageSpec): Promise<ShipStageReport> {
    TestHooks.#assertTestMode('stageShip');
    return ExecutionContextApi.runRoot(TestHooks, 'stageShip', () =>
      TestHarnessApi.stageShip(handle, spec), { acting: { system: 'test-harness' } }
    );
  }

  /**
   * ⭐ TEST-ONLY: drive the staged Kick or YouTube (broadcast W5) — the
   * fakes the running readers talk to once installed
   * (`PlatformStaging`). Ops:
   *
   *   - `install` — swap the `service`'s client transport in (do it before
   *     the streamer's channel is read, or re-attach the feed after);
   *   - `event` — Kick: one verified webhook event (`{channel: <slug>,
   *     type, payload}`); YouTube: one live-chat item (`{item}`) down the
   *     staged broadcast's open read;
   *   - `state` — Kick's subscriptions and YouTube's open reads.
   *
   * Same gates as the clock.
   */
  public static async stageSupport(
    service: string,
    op: string,
    spec: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    TestHooks.#assertTestMode('stageSupport');
    if (service !== 'kick' && service !== 'youtube') {
      throw new Error(`TestHooks.stageSupport: no service '${service}' (kick | youtube)`);
    }
    const staged = PlatformStaging.get();
    const obj = (v: unknown): Record<string, unknown> =>
      typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
    switch (op) {
      case 'install':
        return staged.install(service);
      case 'event':
        return ExecutionContextApi.runRoot(
          TestHooks,
          'stageSupport',
          async () =>
            service === 'kick'
              ? staged.kickEvent(String(spec.channel ?? ''), String(spec.type ?? ''), obj(spec.payload))
              : staged.youtubeItem(obj(spec.item)),
          { acting: { system: 'test-harness' } },
        );
      case 'state':
        return staged.state();
      default:
        throw new Error(`TestHooks.stageSupport: no op '${op}'`);
    }
  }

  /**
   * ⭐ TEST-ONLY: drive the staged Twitch (moderation-go-live N19) — the
   * fake the running relay's `TwitchClient` talks to once installed. Ops:
   *
   *   - `install` — swap the transport in, stand up the reader account;
   *   - `say` — a chatter's line in `channel` (`{chatter: {id, login,
   *     name}, text, messageId}`), as a `channel.chat.message` notification;
   *   - `delete` — Twitch removed one line (`messageId`, `chatterId`);
   *   - `clear` — Twitch banned or timed out `chatterId`, clearing their lines;
   *   - `support` — a sub, resub, gift, community gift or raid notice, or a
   *     cheer (`{notice, chatter, months?, total?, viewers?, bits?,
   *     communityGiftId?}`) (broadcast W5);
   *   - `followers` — new follows of `channel` (`followers: [{id, login,
   *     name}]`), and with `grant` a Twitch user's staged follower consent;
   *   - `mods` — `twitchUserId` moderates these `channels` (logins);
   *   - `calls` — the bans and timeouts the game asked Twitch for;
   *   - `state` — open sockets and the subscriptions created.
   *
   * Same gates as the clock. A channel's broadcaster id is
   * `e2e-chan:<login>`.
   */
  public static async stageTwitch(op: string, spec: Record<string, unknown>): Promise<Record<string, unknown>> {
    TestHooks.#assertTestMode('stageTwitch');
    const staged = TwitchStaging.get();
    const str = (v: unknown): string => (typeof v === 'string' ? v : '');
    const channelId = TwitchStaging.channelId(str(spec.channel));
    switch (op) {
      case 'install':
        return ExecutionContextApi.runRoot(TestHooks, 'stageTwitch', () => staged.install(), {
          acting: { system: 'test-harness' },
        });
      case 'say': {
        const chatter = (spec.chatter ?? {}) as Record<string, unknown>;
        return staged.notify('channel.chat.message', {
          broadcaster_user_id: channelId,
          broadcaster_user_login: str(spec.channel).toLowerCase(),
          chatter_user_id: str(chatter.id),
          chatter_user_login: str(chatter.login),
          chatter_user_name: str(chatter.name) || str(chatter.login),
          message_id: str(spec.messageId),
          message: { text: str(spec.text) },
        });
      }
      case 'delete':
        return staged.notify('channel.chat.message_delete', {
          broadcaster_user_id: channelId,
          target_user_id: str(spec.chatterId),
          message_id: str(spec.messageId),
        });
      case 'clear':
        return staged.notify('channel.chat.clear_user_messages', {
          broadcaster_user_id: channelId,
          target_user_id: str(spec.chatterId),
        });
      case 'support': {
        // ⭐ A support notice (broadcast W5): `notice` is Twitch's
        // `notice_type` (`sub`, `resub`, `sub_gift`, `community_sub_gift`,
        // `raid`) as a `channel.chat.notification`, or `cheer` — a line
        // carrying `bits`, as a `channel.chat.message`.
        const chatter = (spec.chatter ?? {}) as Record<string, unknown>;
        const num = (v: unknown): number | undefined => (typeof v === 'number' ? v : undefined);
        const who = {
          broadcaster_user_id: channelId,
          broadcaster_user_login: str(spec.channel).toLowerCase(),
          chatter_user_id: str(chatter.id),
          chatter_user_login: str(chatter.login),
          chatter_user_name: str(chatter.name) || str(chatter.login),
          chatter_is_anonymous: false,
        };
        const notice = str(spec.notice);
        if (notice === 'cheer') {
          return staged.notify('channel.chat.message', {
            ...who,
            message_id: str(spec.messageId) || `e2e-cheer-${Math.random().toString(36).slice(2, 10)}`,
            message: { text: str(spec.text) || `Cheer${num(spec.bits) ?? 1}` },
            cheer: { bits: num(spec.bits) ?? 1 },
          });
        }
        // ⭐ The tier and Prime (capital-faucet W2): `tier` ('1000' · '2000' ·
        // '3000', default tier 1) and `prime` stage what the capital ledger
        // values; `messageId` names the event (a redelivery sends it again).
        const tier = str(spec.tier) || '1000';
        const prime = spec.prime === true;
        const bodies: Record<string, Record<string, unknown>> = {
          sub: { sub_tier: tier, is_prime: prime, duration_months: 1 },
          resub: { cumulative_months: num(spec.months) ?? 2, duration_months: 1, sub_tier: tier, is_prime: prime, is_gift: false },
          sub_gift: { duration_months: 1, sub_tier: tier, recipient_user_id: `e2e:giftee-${Math.random().toString(36).slice(2, 8)}`, community_gift_id: str(spec.communityGiftId) || null },
          community_sub_gift: { id: str(spec.communityGiftId) || 'e2e-cg', total: num(spec.total) ?? 1, sub_tier: tier },
          raid: { user_id: str(chatter.id), user_login: str(chatter.login), user_name: str(chatter.name) || str(chatter.login), viewer_count: num(spec.viewers) ?? 0 },
        };
        const body = bodies[notice];
        if (!body) throw new Error(`TestHooks.stageTwitch: no support notice '${notice}'`);
        const messageId = str(spec.messageId) || `e2e-notice-${Math.random().toString(36).slice(2, 10)}`;
        return staged.notify('channel.chat.notification', { ...who, message_id: messageId, notice_type: notice, [notice]: body });
      }
      case 'followers': {
        // ⭐ New follows of `channel` (broadcast W5), and — with `grant` — the
        // streamer's staged consent to the follower read.
        const followers = (Array.isArray(spec.followers) ? spec.followers : []).map((f) => {
          const o = (f ?? {}) as Record<string, unknown>;
          return { id: str(o.id), login: str(o.login), name: str(o.name) || str(o.login) };
        });
        return ExecutionContextApi.runRoot(
          TestHooks,
          'stageTwitch',
          () => staged.follow(str(spec.channel), followers, str(spec.grant) || undefined),
          { acting: { system: 'test-harness' } },
        );
      }
      case 'mods': {
        const channels = Array.isArray(spec.channels) ? spec.channels.map(str) : [];
        staged.setModerated(str(spec.twitchUserId), channels);
        return { ok: true };
      }
      case 'calls':
        return { calls: staged.calls(spec.kind === 'ban' || spec.kind === 'chat' ? spec.kind : undefined) };
      case 'state':
        return staged.state();
      default:
        throw new Error(`TestHooks.stageTwitch: no op '${op}'`);
    }
  }

  /** TEST-ONLY: purge what wire runs left (test-world-lifecycle D4) — `TestHarnessApi.purgeTestLitter`. */
  public static async purgeLitter(): Promise<PurgeReport> {
    TestHooks.#assertTestMode('purgeLitter');
    return ExecutionContextApi.runRoot(TestHooks, 'purgeLitter', () => TestHarnessApi.purgeTestLitter(), { acting: { system: 'test-harness' } });
  }

  /**
   * TEST-ONLY: the Capital House count's staged twin (capital-faucet W5,
   * D18): each named test account's Compact character's capital standing,
   * read as the world exactly as the house's roll reads it
   * (`StandingApi.rollOf` → `standingOf(subject, 'capital')` — the one
   * seam), and their total. The conviction store this first held a scratch
   * position in is gone (floor W1); the count weighs the roll's figure.
   */
  public static async capitalCount(handles: string[]): Promise<{ total: number; each: Record<string, number> }> {
    TestHooks.#assertTestMode('capitalCount');
    const app = Application.get();
    return ExecutionContextApi.runRoot(
      TestHooks,
      'capitalCount',
      async () => {
        const each: Record<string, number> = {};
        for (const handle of handles) {
          const userId = await app.findOrCreateUserFromProvider('google', TestHooks.syntheticProfile(handle), undefined, true);
          const playerId = userId === null ? null : (await User.findById(userId))?.compactCharacterId();
          if (!playerId) throw new Error(`capitalCount: ${handle} has no Compact character`);
          const subject = `/platform/agent/Avatar/${playerId}`;
          // The root acts as the harness's system, which reads anybody's standing.
          each[handle] = StandingApi.standingOf(subject, 'capital').scalar;
        }
        const total = Object.values(each).reduce((a, b) => a + b, 0);
        return { total, each };
      },
      { acting: { system: 'test-harness' } },
    );
  }

  /**
   * TEST-ONLY: run the nightly reset NOW, enforced (capital-faucet W5) —
   * the staged twin of the night: every collection its policy marks is
   * wiped and the world re-provisioned, exactly as `ResetWarden` runs it.
   */
  public static async forceReset(): Promise<WipeReport> {
    TestHooks.#assertTestMode('forceReset');
    return ExecutionContextApi.runRoot(TestHooks, 'forceReset', () => RecordApi.wipe({ dryRun: false }), {
      acting: { system: 'reset' },
    });
  }

  /** TEST-ONLY: stage an outage — the next `calls` record reads/writes fail (failure-model D8). */
  public static failDatastore(calls: number): { failing: number } {
    TestHooks.#assertTestMode('failDatastore');
    return TestHarnessApi.failDatastore(calls);
  }

  /** TEST-ONLY: refuse a character's saves (persistence-model D10). */
  public static async failSavesOf(handle: string, on: boolean): Promise<{ scope: string; refusing: boolean }> {
    TestHooks.#assertTestMode('failSavesOf');
    return TestHarnessApi.failSavesOf(handle, on);
  }

  /** TEST-ONLY: save characters' records as one batch (persistence-model D10). */
  public static async saveBatch(handles: string[]): Promise<{ captured: number; failed: number; refused: string[] }> {
    TestHooks.#assertTestMode('saveBatch');
    return TestHarnessApi.captureBatch(handles);
  }

  /** TEST-ONLY: write a document past its validator (failure-model D6). */
  public static async forceDocument(
    path: string,
    kind: string,
    data: Record<string, unknown>,
  ): Promise<{ path: string; kind: string }> {
    TestHooks.#assertTestMode('forceDocument');
    return ExecutionContextApi.runRoot(TestHooks, 'forceDocument', () => TestHarnessApi.forceDocument(path, kind, data), { acting: { system: 'test-harness' } });
  }

  /** TEST-ONLY: write a holder-snapshot record as given — a doubled or an unreadable one (money-sweep D9). */
  public static async forceSnapshot(scope: string, owner: string, state: unknown): Promise<{ scope: string; owner: string }> {
    TestHooks.#assertTestMode('forceSnapshot');
    return TestHarnessApi.forceSnapshot(scope, owner, state);
  }

  /** TEST-ONLY: game-seconds now. The read half of {@link advanceClock}. */
  public static clockNow(): number {
    TestHooks.#assertTestMode('clockNow');
    return ExecutionContextApi.runRoot(TestHooks, 'clockNow', () =>
      TestHarnessApi.clockNow(), { acting: { system: 'test-harness' } }
    );
  }

  /**
   * TEST-ONLY: the clock's scale — the game seconds one real second
   * holds. A wire drive that must WAIT in real time for a game span
   * (a fishing tick, a watch) reads it, so no drive assumes a scale.
   */
  public static clockScale(): number {
    TestHooks.#assertTestMode('clockScale');
    return WorldClockApi.toGameSeconds(1);
  }

  /**
   * TEST-ONLY: tire a body (organism-sleep D19) — `TestHarnessApi.tire`,
   * the one implementation. `body` is a handle as `testharness body` takes
   * it: `#<stuffId>`, a template path, or a resident character's name.
   */
  public static async tireBody(body: string, pct: number): Promise<TireReport> {
    TestHooks.#assertTestMode('tireBody');
    return ExecutionContextApi.runRoot(TestHooks, 'tireBody', () =>
      TestHarnessApi.tire(body, pct), { acting: { system: 'test-harness' } }
    );
  }

  /**
   * TEST-ONLY: top a test character's `satiation`, `hydration` and
   * `vitamin-c` up to capacity — the meals a person eats between a drive's
   * checkpoints — and empty its bladder and bowel (sanitation).
   *
   * ⭐ A ROUTE for the clock's reason. A clock jump integrates a body's
   * whole gap, and a drive that jumps weeks starved and dehydrated its
   * people (the ceramics drives, run 16). The first answer was the
   * character's own `eval`, and it could not work: topping a reserve up
   * reconciles the body first, the reconcile reads the place's biome, and
   * a parcel-bound `eval` may not (run 18: `getDefaultHumidity()` denied).
   * A root frame carries no sandbox scope, which is what scaffolding needs
   * and what an in-world act never gets.
   *
   * ⭐ **`floorPct` — the soak harness's keep-alive (#296).** Given, only a
   * reserve BELOW that share of its capacity is topped up, and nothing else
   * is touched (no warming, drying or tending): the meals a person living
   * through a jumped week would have taken, and no more, so a drive that
   * keeps a body hungry on purpose (the mind soak's field rations) keeps
   * its subject. A soak jump of days outran dehydration's 61 hours and
   * every later step ran as a shade. A floor may be given PER RESERVE
   * (`{ hydration: 81, satiation: 20 }`): the harness asks for what would
   * not last the jump it is about to make, and a reserve it names no floor
   * for is only read.
   *
   * ⭐ **Reports whether the body lives**, and of what it died: a dead
   * body (a shade between death and re-embodiment, or a dead NPC) is
   * answered — `alive: false` and the cause — rather than fed, so the
   * harness can fail the jump that killed it by name instead of letting
   * every later step fail as a mystery.
   *
   * @throws when no resident character answers to `handle` (a name, or a
   *   live NPC's template path).
   */
  public static nourishCharacter(
    handle: string,
    opts: { floorPct?: number | Partial<Record<'satiation' | 'hydration' | 'vitamin-c', number>> } = {},
  ): { satiation: number; hydration: number; 'vitamin-c': number; alive: boolean; cause: string | null } {
    TestHooks.#assertTestMode('nourishCharacter');
    return ExecutionContextApi.runRoot(TestHooks, 'nourishCharacter', () => {
      // ⭐ A template path names a live NPC (organism-sleep): a drive that
      // jumps a fortnight to watch the cast sleep feeds the cast it watches,
      // as it feeds its players — a jump outruns any body's own meals.
      const avatar = handle.startsWith('/') ? StuffApi.findByTemplatePath(handle) : PlayerApi.findAvatarByName(handle);
      if (!avatar) throw new Error(`no resident character named '${handle}'`);
      const body = avatar as unknown as Stuff;
      // A player between death and re-embodiment walks as a shade (the
      // arc names the cause); an NPC that died is a dead organism.
      // ⚠ The shade is minted from the body and may not carry the arc:
      // incorporeal is dead for this question (river-a: a swimmer dead of
      // the cold walked on as a shade and the jump said nothing).
      const dead = (): { satiation: 0; hydration: 0; 'vitamin-c': 0; alive: false; cause: string | null } | null => {
        const arc = avatar instanceof Avatar ? avatar.getMortalArc() : null;
        if (arc === null && !MixinApi.isIncorporeal(body) && !(MixinApi.isOrganism(body) && body.isDead())) return null;
        return {
          satiation: 0,
          hydration: 0,
          'vitamin-c': 0,
          alive: false,
          cause: arc?.cause ?? (MixinApi.isVitals(body) ? body.getCauseOfDeath() : null),
        };
      };
      const before = dead();
      if (before) return before;
      if (!MixinApi.isReserved(body)) throw new Error(`'${handle}' keeps no reserves`);
      if (opts.floorPct !== undefined) {
        // ⭐ One floor for every reserve, or one per reserve: a soak jump
        // tops up what would not last ITS length, and a hydration bar
        // empties three times faster than a satiation bar.
        const floors = opts.floorPct;
        const kept = { satiation: 0, hydration: 0, 'vitamin-c': 0, alive: true, cause: null };
        for (const key of ['satiation', 'hydration', 'vitamin-c'] as const) {
          const floor = typeof floors === 'number' ? floors : floors[key];
          const r = body.getReserve(key);
          if (!r) continue;
          const cap = r.capacity.rawValue();
          if (floor !== undefined && cap > 0 && (r.current.rawValue() / cap) * 100 < floor) {
            body.adjustReserve(key, r.capacity);
          }
          kept[key] = body.getReserve(key)?.current.rawValue() ?? 0;
        }
        // ⭐ Asked AGAIN after the read: reading a reserve brings the body
        // current, and a body brought current through a jump can die IN
        // this read (sweep-1: the field-population hand died of thirst in
        // the read after a jump, answered `alive`, and the NEXT jump was
        // blamed — with no cause, because by then it was a shade).
        return dead() ?? kept;
      }
      // ⭐ Bring the body's heat CURRENT first, on the water it had: the
      // regulation once skipped a long gap as absence (a guard retired by
      // sleep D14) while a hyperthermia it carried kept counting, so a drive
      // character who rested eight hours after digging died of the work's
      // unshed heat (the ceramics drive B, runs 16 and 22).
      if (MixinApi.isThermalRegulation(body)) body.reconcileThermalRegulation();
      // ⭐ A balanced diet, not bread and water: a drive fed only those two
      // through a game year bled its brickmaker AND the founder to death —
      // scurvy (`vitamin-c`'s floor), the ceramics drives, run 20.
      const out = { satiation: 0, hydration: 0, 'vitamin-c': 0, alive: true, cause: null as string | null };
      for (const key of ['satiation', 'hydration', 'vitamin-c'] as const) {
        const r = body.getReserve(key);
        if (!r) continue;
        body.adjustReserve(key, r.capacity);
        out[key] = body.getReserve(key)?.current.rawValue() ?? 0;
      }
      // ⭐ …and a wound tended, as anyone living through those days would:
      // an untreated burn weeps plasma and mends only where the body is
      // SAFE, so a drive's people, standing out in the yards through weeks
      // of jumped clock, bled out of a scalded hand (the ceramics drives,
      // run 27: the founder, the brickmaker). Each open wound gets its own
      // resolution, cleanly — the same primitive `treat` calls.
      // ⭐ …and dry, body and what it wears, as anyone would change into dry
      // things between days: drive A stands the brickmaker in the rain to
      // watch test bricks get rained on, and in a damp spring fog nothing
      // dries — sodden clothes multiplied the cold until the knead killed
      // them of hypothermia (runs 26 and 28, coat or no coat). What they
      // CARRY keeps its water: a clay lump's wetness is the drive's subject.
      // ⭐ …and empty (sanitation N1): between the checkpoints anyone would
      // have been to the restroom, so a jump past them starts from nothing —
      // the drives that jump with a logged-in body meet the urge only when
      // they stage it.
      if (MixinApi.isElimination(body)) body.emptyUnseen();
      if (MixinApi.isWet(body)) body.wet(-1);
      if (MixinApi.isAttired(body)) {
        for (const g of body.wornStack()) if (MixinApi.isWet(g)) g.wet(-1);
      }
      // ⭐ …and WARM, as anyone would have been, indoors by a fire between
      // the checkpoints. Drive A stands the brickmaker out on the weathering
      // ground in early winter, waiting for rain onto a green brick, and a
      // greatcoat on an open yard through days of jumped clock killed them of
      // hypothermia (run 35). The cold of the hours under test still bites;
      // only the hours off camera are spent by a fire. A body ABOVE its normal
      // core is left alone — the heat it carries is the work's.
      if (MixinApi.isVitals(body)) {
        const band = body.getVitalBand('coreTemperature');
        const core = body.getVitalSign('coreTemperature').rawValue();
        if (core < band.baseline) body.setVitalSign('coreTemperature', Quantity.of(band.baseline, 'K'));
        for (const c of body.getConditions()) {
          if (c.kind === 'affliction' && c.templatePath === TemplatePaths.thermalHypothermia) body.relieve(c);
        }
      }
      if (MixinApi.isVitals(body)) {
        for (const c of body.getConditions()) {
          if (c.kind !== 'trauma' || c.dressed === true) continue;
          const by = TRAUMA_BEHAVIOR[c.type]?.resolution;
          if (by === undefined || by === 'surgery' || by === 'extraction') {
            // ⚠ SAID, never treated: a wound no meal mends is the drive's
            // finding, not scaffolding's to hide (the finalize drives,
            // 2026-10-30: two drive bodies bled out with no harm event).
            console.warn(
              `TestHooks: ${handle} carries an untreatable ${c.type} of ${c.site}` +
                ` (severity ${c.severity}${c.bleeding ? ', bleeding' : ''}${c.foreignBody ? `, ${c.foreignBody} in it` : ''})`,
            );
            continue;
          }
          body.applyTreatment(c, { by, efficacy: 1 });
        }
        if (body.hasVitalSign('bloodVolume')) {
          const band = body.getVitalBand('bloodVolume');
          const bv = body.getVitalSign('bloodVolume').rawValue();
          if (bv < band.baseline * 0.8) {
            const named = body
              .getConditions()
              .map((c) => (c.kind === 'trauma' ? `${c.type}@${c.site}` : c.kind === 'affliction' ? c.templatePath : c.kind))
              .join(', ');
            console.warn(
              `TestHooks: ${handle}'s blood is low — ${bv.toFixed(2)} L of ${band.baseline} (conditions: ${named || 'none'})`,
            );
          }
        }
      }
      return dead() ?? out;
    }, { acting: { system: 'test-harness' } });
  }

  /**
   * ⭐ A test character ARRIVES as a newcomer does: the Arrival Note issued
   * to the Treasury, its principal as coin in hand (economic bootstrap
   * D10). `embody confirm` issues it; a test-login character skips char-gen
   * and so arrived with nothing, and a walk staged money by `reserve
   * override` — ledger money with no coin behind it, the one case the till
   * is DESIGNED to refuse (AC#13). The water-supply walk read that as a dead
   * till. Idempotent per member, refused as a value, like the real thing.
   */
  public static async arriveCharacter(
    handle: string
  ): Promise<IssueNoteResult> {
    TestHooks.#assertTestMode('arriveCharacter');
    return ExecutionContextApi.runRoot(TestHooks, 'arriveCharacter', async () => {
      const avatar = PlayerApi.findAvatarByName(handle);
      if (!avatar) throw new Error(`no resident character named '${handle}'`);
      return ContractApi.issueNote(avatar.getIdentityPath() ?? '');
    }, { acting: { system: 'test-harness' } });
  }

  /**
   * ⭐ TEST-ONLY: has the body worn under `identityPath` left the world? What
   * the harness's `Session.signOut` waits on (#190): a closed socket is only
   * the asking, and a drive that jumps the clock or signs in again before the
   * body has gone races its save.
   */
  public static async hasLeftWorld(identityPath: string): Promise<boolean> {
    TestHooks.#assertTestMode('hasLeftWorld');
    return ExecutionContextApi.runRoot(TestHooks, 'hasLeftWorld', async () =>
      StuffApi.findByIdentityPath(identityPath).every((body) => body.isDestroyed()),
    { acting: { system: 'test-harness' } });
  }

  /**
   * ⭐ TEST-ONLY: open a poll in a named secrecy mode, asked by the named
   * character acting (its opener, so its `poll end` closes it) — the
   * privacy-holes drive's staging of the modes no command offers yet.
   * `VoteApi.askForTest` is a `@TestOnly` static, which `eval` (rightly)
   * never binds; this is the harness's door to it. Its number under the
   * show (what `poll vote <#>` types) and its path (what the ballot read
   * takes — paths D8: ballots are keyed by the vote's path).
   */
  public static async askVoteForTest(
    handle: string,
    question: string,
    answers: readonly string[],
    secrecy: VoteSecrecy,
  ): Promise<{ vote: number; path: string }> {
    TestHooks.#assertTestMode('askVoteForTest');
    const avatar = PlayerApi.findAvatarByName(handle);
    if (!avatar) throw new Error(`no resident character named '${handle}'`);
    return ExecutionContextApi.runRoot(avatar, 'askVoteForTest', async () => {
      ExecutionContextApi.tagActingAuthor(avatar);
      const path = await VoteApi.askForTest(question, answers, secrecy);
      return { vote: Number(path.split('/').pop()), path };
    }, { acting: { actor: avatar } });
  }

  /**
   * ⭐ TEST-ONLY: stage a character's standing in one stock (floor D31) —
   * `StandingApi.stageStandingForTest`, which `eval` (rightly) never binds.
   * `handle` names a resident character; its identity path is the subject
   * every standing read asks about. `null` clears what was staged. Memory
   * only: a restart drops it, and a drive restages.
   *
   * @throws when no resident character answers to `handle`.
   */
  public static stageStanding(
    handle: string,
    stock: Stock,
    scalar: number | null,
  ): { subject: string; stock: Stock; scalar: number | null } {
    TestHooks.#assertTestMode('stageStanding');
    return ExecutionContextApi.runRoot(TestHooks, 'stageStanding', () => {
      const avatar = PlayerApi.findAvatarByName(handle);
      if (!avatar) throw new Error(`no resident character named '${handle}'`);
      const subject = avatar.getIdentityPath() ?? '';
      if (subject === '') throw new Error(`'${handle}' has no identity to stage standing on`);
      StandingApi.stageStandingForTest(subject, stock, scalar);
      return { subject, stock, scalar };
    }, { acting: { system: 'test-harness' } });
  }

  /**
   * ⭐ TEST-ONLY: stage who is credited for a content path (standing plan
   * D30) — `ProvenanceApi.stageSharesForTest`, the drive's stand-in for git
   * authorship. Each share names its holder by a resident character's
   * `handle` (its identity) or as given (`git:<email>` — a git author no
   * account has linked). `[]` clears the stage. Memory only: a restart
   * drops it, and a drive restages.
   *
   * @throws when a `handle` names no resident character.
   */
  public static stageShares(
    path: string,
    shares: ReadonlyArray<{ handle?: string; holder?: string; weight: number }>,
  ): { path: string; shares: CreditShare[] } {
    TestHooks.#assertTestMode('stageShares');
    return ExecutionContextApi.runRoot(TestHooks, 'stageShares', () => {
      const staged: CreditShare[] = shares.map((s) => {
        if (s.handle !== undefined) {
          const subject = PlayerApi.findAvatarByName(s.handle)?.getIdentityPath() ?? '';
          if (subject === '') throw new Error(`no resident character named '${s.handle}'`);
          return { holder: subject, weight: s.weight };
        }
        return { holder: s.holder ?? '', weight: s.weight };
      });
      ProvenanceApi.stageSharesForTest(path, staged);
      return { path, shares: staged };
    }, { acting: { system: 'test-harness' } });
  }

  /**
   * ⭐ TEST-ONLY: every row the ballot store holds for one vote, exactly as
   * stored (`VoteApi.storedBallotsForTest`) — the drive's read that each
   * secrecy mode keeps its promise where it is stored. Read as the harness.
   */
  public static async storedBallotsForTest(vote: string): Promise<{ rows: Record<string, unknown>[] }> {
    TestHooks.#assertTestMode('storedBallotsForTest');
    return ExecutionContextApi.runRoot(TestHooks, 'storedBallotsForTest', async () => ({
      rows: await VoteApi.storedBallotsForTest(vote),
    }), { acting: { system: 'test-harness' } });
  }

  /**
   * ⭐ A test character handed a thing — a drive's SETUP, by the character's
   * name rather than the founder's hands. The founder is not moved by a
   * session's start location when it is resident elsewhere, so a thing it
   * cloned and dropped landed wherever it was (the ceramics drive B's ore,
   * run 26); and a drive's people need a winter coat a test-login character
   * never finds in the dorm footlocker (run 26 lost the brickmaker and the
   * founder to one night at the brickfield). The thing lands in the
   * character's hands; what they do with it — `wear`, `put`, `stoke` — is
   * their own act, so every rule still decides.
   *
   * `data` rides the clone as a per-instance overlay (the embody path's
   * `dataOverlay`): a lump of ore whose grade the face stamps at `hew`
   * is handed with one, or the smelt finds no metal in it (run 31).
   *
   * ⭐ **Coin is issued, never cloned** (money-sweep D6): a currency's coin
   * row is handed through the reserve's issuance — `data` names the
   * `currency` (default: the Compact's) and the `quantity` of pieces, and
   * nothing else — so the supply line moves by what was handed, exactly as
   * any other issue would.
   *
   * @returns the thing's stuff id
   */
  public static async handCharacter(
    handle: string,
    templatePath: string,
    data?: Record<string, unknown>
  ): Promise<string> {
    TestHooks.#assertTestMode('handCharacter');
    return ExecutionContextApi.runRoot(TestHooks, 'handCharacter', async () => {
      // ⭐ A template path names a live NPC (organism-sleep): a drive hands a
      // thing to a member of the cast it watches, by its row, exactly as it
      // hands one to a player by name.
      const avatar = handle.startsWith('/') ? StuffApi.findByTemplatePath(handle) : PlayerApi.findAvatarByName(handle);
      if (!avatar) throw new Error(`no resident character named '${handle}'`);
      const body = avatar as unknown as Stuff;
      if (!MixinApi.isContainer(body)) throw new Error(`'${handle}' cannot hold anything`);
      const issued = Currency.all().find((c) => c.coinRow === templatePath);
      if (issued) {
        const { currency = BankingApi.compactCurrency(), quantity = 1, ...rest } = (data ?? {}) as {
          currency?: string;
          quantity?: number;
        } & Record<string, unknown>;
        if (Object.keys(rest).length > 0) {
          throw new Error(
            `coin is handed by currency and quantity only — not ${Object.keys(rest).join(', ')}`
          );
        }
        const minor = quantity * Currency.soleDenomination(currency).valueMinor;
        const coin = await BankingApi.issueCash(body, Money.of(minor, currency), 'float');
        return coin.stuffId;
      }
      const thing = await StuffApi.clone<Stuff>(
        templatePath,
        undefined,
        data ? { dataOverlay: data } : undefined
      );
      if (!MixinApi.isContainable(thing)) {
        await StuffApi.destruct(thing);
        throw new Error(`'${templatePath}' is not a thing that can be held`);
      }
      // ⭐ A thing you get into (a boat, a vessel with a way in) is never
      // carried — it is handed where the character stands (a
      // holed rowboat for the bail step).
      const into =
        MixinApi.isExitable(thing) && MixinApi.isContainable(body)
          ? body.getContainer()
          : body;
      if (!into || !MixinApi.isContainer(into)) {
        await StuffApi.destruct(thing);
        throw new Error(`'${handle}' stands nowhere to put '${templatePath}' down`);
      }
      // ⭐ The harness hands it as play does (size and carrying W8): the
      // body places it, or the move throws — a hand that cannot take it is
      // the test's finding, never a silent drop at the feet.
      ContainmentApi.move(thing, into);
      // ⭐ Return once the good is the holder's. A fresh good's title is
      // derived fire-and-forget after the move (ContainmentLogic's custody
      // step), so a drive that acted at once — `shelf consign` — read "isn't
      // yours to sell" whenever the world was busy (test-world-lifecycle
      // drive). Bounded: a good the move does not title stays untitled.
      if (MixinApi.isChattel(thing)) {
        const until = Date.now() + 5_000;
        while (thing.stampedOwner() === null && Date.now() < until) {
          await new Promise((r) => setTimeout(r, 25));
        }
      }
      return thing.stuffId;
    }, { acting: { system: 'test-harness' } });
  }

  /**
   * Mint a default character on the IDENTITY AXIS (residences D17 — the
   * legacy per-player-row fallback is gone): clone the SHARED seed with
   * the overlay riding `dataOverlay` and the identity minted via
   * `asIdentityPath` — exactly the embody path — and leave the avatar
   * RESIDENT. `Avatar.onCreate` installs the loadout and captures
   * the first snapshot; the `play` that follows multiplexes onto the
   * live instance, so nothing is torn down and nothing can re-capture a
   * mid-teardown avatar (the failure the old headless
   * clone-capture-destruct shape had).
   *
   * @returns the generated playerId (identity path:
   * `/platform/agent/Avatar/<playerId>`)
   */
  static async #createDefaultCharacter(
    user: User,
    name: string,
    surname?: string,
    startLocation?: string
  ): Promise<string> {
    const seed = await Template.findByPath(PrimaryAvatar.ROW_TEMPLATE_PATH);
    if (!seed) {
      throw new Error(
        `TestHooks: no seed at '${PrimaryAvatar.ROW_TEMPLATE_PATH}'. Did the ` +
          `platform pack install?`
      );
    }
    const playerId = SecurityApi.uuid();
    const path = Avatar.getTemplatePath(playerId);
    const data: Record<string, unknown> = {
      ...seed.data,
      // Initial spawn home: an explicit override (co-location E2E avatars
      // land in a stable singleton room, bypassing the elastic lounge
      // Warren) else the app-config default.
      startLocation:
        startLocation ?? AppApi.setting(AppSettingKeys.defaultStartLocation),
      name,
    };
    if (surname) data.surname = surname;
    const { StuffApi } = await import('../mud/api/stuff');
    const avatar = await StuffApi.clone<Avatar>(
      PrimaryAvatar.ROW_TEMPLATE_PATH,
      { user, playerId },
      // identity-keyed-by: own-record — the avatar family identity, the
      // same formula `PlayerLogic.materializeAvatar` uses, so a wire
      // test's body is a person like any other. ⚠ This file is in
      // `src/backend/`, outside `lint:identity-mints`'s scan root (the
      // mudlib + pack `source/`); the marker is here for the reader.
      { dataOverlay: data, asIdentityPath: path }
    );
    await TestHooks.#dress(avatar);
    // Belt to onCreate's first capture — a second capture of a live,
    // fully-formed avatar is a cheap no-op-shaped write.
    await avatar.save();
    console.info(
      `TestHooks: provisioned test character ${path} (snapshot-backed, resident)`
    );
    return playerId;
  }

  /**
   * ⭐ Dress the test character as `embody` dresses a real one — the
   * one plain outfit from `char-gen.yaml` (`startingOutfit`), worn, and the
   * starting kit (a bound phone in a pocket) handed over. A naked body
   * spends food on cold at room temperature (`ThermalRegulation`'s
   * cold branch), starves in ~4.5 game hours and then loses its core
   * temperature: the fishing drive's angler collapsed at the seventh
   * hour, and no player is naked. Tolerant of missing garments, as
   * `embody` is.
   *
   * ⭐ The cold branch was retuned in the envelope build (W1) and the
   * old 4.5-hour figure no longer holds — but dressing a test character
   * is still right, because a real one arrives dressed and a harness
   * that differs from the game on a body-physics input is measuring the
   * wrong world.
   */
  static async #dress(avatar: Avatar): Promise<void> {
    const { default: EmbodyController } = await import(
      '../mud/platform/idea/cmd/charactergen/EmbodyController'
    );
    const outfit = EmbodyController.loadConfig().startingOutfit ?? [];
    // ⭐ The recipe itself is `Character.wearGarments` since the
    // envelope build (W1), where authored NPCs needed the same thing
    // and a second copy would have been the third. This hook still
    // decides WHICH outfit a test character gets; putting it on is the
    // mudlib's.
    await avatar.wearGarments(outfit);
    // ⭐ …and handed the starting kit, as `embody` hands a real one
    // (aether-devices D11): a test character with no phone could not
    // `dm` — the free implant is a guest's now.
    if (avatar instanceof PrimaryAvatar) {
      await avatar.receiveStartingKit(EmbodyController.loadConfig().startingKit ?? []);
    }
  }
}
