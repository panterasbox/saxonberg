/**
 * Login — per-connection Idea that bootstraps a connected user into a
 * character (or into char-gen to create one).
 *
 * Login owns the Interactive for the pre-world window. On `enter()` it
 * branches on how many characters the user has:
 *   - **0** → char-gen: Login hosts the `embody` flow (it's a real
 *     `CommandGiver`), accumulating picks in an `CharacterDraft` until
 *     `embody confirm` commits a fresh Avatar. Login then destructs.
 *   - **≥1** → the character-select roster: Login emits the roster and
 *     stays alive; the `play <playerId>` verb hands off to the chosen
 *     Avatar and destructs Login.
 *
 * Login is a real `CommandGiver` (so char-gen runs on the genuine
 * command pipeline — the player meets our CLI from keystroke one) with
 * a tight verb allowlist (`embody`/`play`, and `court`), and a `Sensor` (so the
 * de-emphasized char-gen terminal shows system/narration frames). It is
 * locationless by design; the dispatch location-guard was relaxed to
 * allow incorporeal givers (see CommandGiver.executeCommand).
 *
 * Lifetime: constructed once per login; destructed at handoff (play) or
 * char-gen commit. As a transient Idea it's the natural zero-cleanup
 * home for the in-progress `CharacterDraft`.
 */

import { SEXES_BY_SYSTEM } from "../../lib/species/SexDetermination";
import { TemplatePaths, TemplatePathPrefixes } from "../../lib/paths";
import { Idea } from "../../lib/stuff/Idea";
import { StuffApi } from "../../api/stuff";
import { AppApi } from "../../api/app";
import { AppSettingKeys } from "../../lib/config/AppSettings";
import { ConnectionApi } from "../../api/connection";
import { ConditionApi } from "../../api/condition";
import { PlayerApi } from "../../api/player";
import { SandboxApi } from "../../api/sandbox";
import { MessageApi } from "../../api/message";
import { Mml } from "../../api/mml";
import { MixinApi } from "../../api/mixin";
import { StandingApi } from "../../api/standing";
import { Template } from "../../lib/stuff/Template";
import { HasInteractiveMixin } from "../../lib/connection/HasInteractive";
import { ClientStateMixin } from "../../lib/connection/ClientState";
import { SaxonbergClientMixin } from "../../lib/connection/SaxonbergClient";
import { SensorMixin } from "../../lib/message/Sensor";
import { CommandGiverMixin } from "../../lib/command/CommandGiver";
import { AccountLink } from "../../lib/identity/AccountLink";
import Avatar, { type ArrivalWatching } from "../../lib/character/Avatar";
import { Refusal } from "../../lib/errors";
import type { CommandContributions } from "../../api/command";
import type {
  MessageFrame,
  EnvelopeTemplate,
  CharGenRosterEntry,
  AccountStandingPayload,
  CharGenRosterPayload,
} from "@saxonberg/types";
import type Interactive from "./Interactive";
import type Species from "../../lib/species/Species";
import { User } from "../../lib/identity/User";
import { SpeciesApi } from '../../api/species';
import { ModerationApi } from '../../api/moderation';
import { CourtApi } from '../../api/court';
import { CommandApi } from '../../api/command';
import { GrammarApi } from '../../api/grammar';
import type { StoredRosterBody } from '../../api/player';
import type { HostPlacement } from '../../lib/persistence/PersistenceSlice';

/** One roster card's source (#303): a resident body, or a record. */
type RosterBody = { live: Avatar } | { stored: StoredRosterBody };

/** Random element of an array (undefined when empty). */
function pickRandom<T>(arr: readonly T[]): T | undefined {
  return arr.length > 0
    ? arr[Math.floor(Math.random() * arr.length)]
    : undefined;
}

/**
 * In-progress char-gen picks. Held on the transient Login (GC'd at
 * commit → no draft persistence, no completion flag). Mutated by
 * `EmbodyController`; read by its commit.
 */
export interface CharacterDraft {
  /** The player's real (Google) given name — seeds the name suggester. */
  realName?: string;
  /** The player's account display name (Google `displayName`) — shown on
   * the name step for reference. */
  accountName?: string;
  /** Chosen species roster key (e.g. `'elf'`). */
  speciesKey?: string;
  /** Resolved species template path. */
  speciesPath?: string;
  /** Species common name, for display. */
  speciesCommonName?: string;
  /** Cached species sex-determination system (drives the sex sub-pick). */
  sexSystem?: string;
  /** Chosen biological sex (species-constrained). */
  sex?: string;
  /** Chosen given name. */
  name?: string;
  /** Chosen surname. */
  surname?: string;
  /** Chosen pronoun key. */
  pronouns?: string;
  /** Current name suggestion (drives the name fields' pre-fill). */
  suggestion?: { name: string; surname?: string };
}

/*
 * ⭐ Login composes the whole client tower, and the claim it makes is
 * true: our client draws character-select and char-gen with a command
 * bar and pushes client state at them.
 *
 * ⚠ It is also mechanically required. `CommandGiver` reads
 * `cockpit.inputModes` for any giver whose command carries a `barId`,
 * the char-gen bar carries one, and `getClientState` THROWS on a key
 * no schema declares — a Login without the client mixin would fail
 * every char-gen command. The `cockpit` verb tree rides the client
 * mixin's `commandContributions` now, so composing it is also what
 * keeps Login's verb set identical (pinned by Login.verbs.test.ts).
 */
const LoginBase = CommandGiverMixin(
  SensorMixin(
    SaxonbergClientMixin(ClientStateMixin(HasInteractiveMixin(Idea))),
  ),
);

export default class Login extends LoginBase {
  /**
   * The bodies this screen stood up to describe. ⭐ Whichever are not chosen go
   * back when the screen ends: only a linkdead body stays in the world (D30).
   */
  private rosterBodies: Avatar[] = [];

  public override onDestruct(): void {
    for (const body of this.rosterBodies) body.retireIfSessionless();
    this.rosterBodies = [];
    super.onDestruct();
  }

  /**
   * Verb allowlist for the pre-world phase. The recency stack IS the
   * sandbox — no world verbs (go/say/take) leak because Login composes
   * none of the mixins that contribute them. (`cockpit` rides along
   * from `SaxonbergClientMixin` — deliberately: the character-select
   * and char-gen screens are drawn by our client and are configurable
   * from them.)
   */
  static commandContributions: CommandContributions = {
    self: [
      "platform/cmd/charactergen/embody.yaml",
      // ⭐ `play <id> --compact` also chooses the Compact character at
      // character select; in the game it is `player compact` (D3b).
      "platform/cmd/charactergen/play.yaml",
      // ⭐ An account ban leaves its person here, with the notice and only
      // the court (moderation-go-live D8; the court build): `court plead` /
      // `court contest` are filed from the sign-in screen, as the account
      // (`court` carries no `requiresAvatar`). `conduct` rides along for the
      // bare read of the public code; its subcommands carry
      // `requiresAvatar`, which a Login is not.
      "platform/cmd/civics/court.yaml",
      "platform/cmd/system/conduct.yaml",
    ],
    peers: [],
    environment: [],
  };

  /**
   * Reserved first word of every guest name (e.g. "Guest Mallow"). Two
   * jobs: it makes guest-ness legible in plain text wherever the Named
   * name appears (speech/emote attribution, look, logs — a UI badge
   * can't reach those), and it is withheld from real character naming
   * (the char-gen `embody` denylist imports it) so a real player can't
   * impersonate a guest. Lives here on the guest-mint site. Exact-word
   * only; fuzzy/homoglyph near-misses are out of scope.
   */
  static readonly GUEST_RESERVED_WORD = "Guest";
  /** The name bank a guest's surname is drawn from. */
  static readonly GUEST_NAME_BANK = "/species-and-names/name-banks/common";

  private readonly interactive: Interactive;
  private characterDraft: CharacterDraft | null = null;

  constructor(interactive: Interactive) {
    super();
    this.interactive = interactive;
    this.addInteractive(interactive);
  }

  /** The in-progress char-gen draft (null outside char-gen). */
  public getCharacterDraft(): CharacterDraft | null {
    return this.characterDraft;
  }

  public setCharacterDraft(draft: CharacterDraft): void {
    this.characterDraft = draft;
  }

  /**
   * Run the entry procedure: take ownership of the connection, then
   * branch on character count (0 → char-gen, ≥1 → roster).
   */
  public async enter(): Promise<void> {
    const { interactive } = this;
    interactive.transferTo(this);

    // Anonymous session → mint a throwaway guest avatar and drop straight
    // into the lounge (no roster, no char-gen). This is the ONE place the
    // "anonymous session → guest character" policy lives; the auth axis
    // (user.anonymous) and the character axis (avatar.isGuest) meet here.
    if (interactive.getUser().anonymous) {
      // ⭐ A network ban refuses a guest from the banned address as it
      // refuses a new account (D7): the guest door is the other way in.
      const refused = await ModerationApi.signupRefusal(interactive.getOrigin()?.ip);
      if (refused) {
        await ConnectionApi.endSessions(String(interactive.getUser()._id ?? ''), await this.words(refused));
        return;
      }
      await this.enterAsGuest();
      return;
    }

    // ⭐ A token connection plays the token's one character (the MCP build,
    // D6): no roster, no char-gen, straight in — a resident body gains a
    // second connection, an absent one is stood up and arrives. A ban that
    // holds the account or that character (admission asked it at the door;
    // this asks again, as `play` does) is the notice and the close.
    const grant = interactive.getGrant();
    if (grant !== null) {
      const refused = await this.entryRefusal(grant.getPlayerId());
      if (refused === null && (await this.playCharacter(grant.getPlayerId()))) return;
      if (refused !== null) {
        MessageApi.scene(this).topic("session.notice").toSelf(await this.words(refused)).send();
      }
      ConnectionApi.endTokenSessions(grant.getId());
      return;
    }

    // ⭐ An account or network ban holds the account at the door (D8): the
    // notice, no roster, no char-gen — only the court. The session is NOT
    // ended, so the hold can be pleaded or contested from here.
    const barred = await this.entryRefusal(null);
    if (barred) {
      MessageApi.scene(this).topic("session.notice").toSelf(await this.words(barred)).send();
      // ⭐ The court's notices owed to the account (court D7), told once —
      // here, because a barred account reaches no body that would tell
      // them. A record that cannot be read is logged; the notices wait.
      const owed = await CourtApi.owedNotices(
        `account:${String(interactive.getUser()._id ?? "")}`,
        null,
      ).catch((err: unknown) => {
        console.warn("Login.enter: could not read the court's notices", err);
        return [];
      });
      for (const notice of owed) MessageApi.scene(this).topic("session.notice").toSelf(notice).send();
      return;
    }

    const user = interactive.getUser();
    if (user.playerIds.length === 0) {
      // New user (empty roster) → create a character via char-gen.
      await this.enterCharGen();
      return;
    }

    // Returning user → character-select roster. Login stays alive; the
    // `play <playerId>` verb performs the handoff + destruct. ⭐ Nothing is
    // stood up to describe it (#303): a resident body is read live, every
    // other off its record; only the pick materializes.
    await this.presentRoster(await this.rosterBodiesFor(user));
  }

  /**
   * ⭐ May this account — and, with a `playerId`, that character — come in
   * now? A realm ban in force on the account (or on that character) is the
   * refusal, worded as its notice; `play` and `embody` ask it before
   * anything is stood up (D8).
   *
   * @nothing no realm ban holds the account or the character.
   */
  public async entryRefusal(playerId: string | null): Promise<Refusal | null> {
    const userId = String(this.interactive.getUser()._id ?? '');
    if (userId === '' || this.interactive.getUser().anonymous) return null;
    return ModerationApi.entryRefusal(`account:${userId}`, playerId);
  }

  /** A refusal in its row's words, for a screen that is not a command reply. */
  private async words(refusal: Refusal): Promise<Mml> {
    const w = await CommandApi.wordReason(refusal.reason, refusal.facts);
    return w ? w.line : Mml.text("You cannot come in.");
  }

  /**
   * Mint a throwaway guest avatar from the seed and hand off to it. The
   * guest gets a generated reserved-word name ("Guest Mallow"), spawns
   * in the lounge (the seed's `startLocation`), persists nothing, and is
   * reaped when its connection drops (`Avatar.onLinkdead`). Mirrors
   * `playCharacter`'s handoff shape, minus all the per-character
   * template / roster / ownership machinery.
   */
  public async enterAsGuest(): Promise<void> {
    const { interactive } = this;
    const user = interactive.getUser();
    // ⭐ One session, one guest: the identity is the session's, so a second
    // connection from it (another tab) joins the guest it already has, as a
    // player's second connection joins their character — two live bodies
    // with one identity would split every read that expects one.
    const live = StuffApi.findByIdentityPath(Login.guestIdentityOf(user)).find(
      (b) => !b.isDestroyed() && PlayerApi.isAvatarStuff(b),
    );
    if (live && PlayerApi.isAvatarStuff(live)) {
      live.claimForLogin();
      interactive.transferTo(live);
      console.info(`Login: Guest reconnected - ${live.getFullName()}`);
      await live.enter(interactive, { watching: interactive.getArrivalWatching() });
      StuffApi.destruct(this);
      return;
    }
    const avatar = await Login.mintRandomGuestAvatar(user);
    interactive.transferTo(avatar);
    console.info(`Login: Guest connected - ${avatar.getFullName()}`);
    // ⭐ The guest's two words, off the socket (stream arrival D4).
    await avatar.enter(interactive, {
      firstArrival: true,
      watching: interactive.getArrivalWatching(),
    });
    StuffApi.destruct(this);
  }

  /**
   * Generate a recognizable guest name: the reserved word plus a
   * surname drawn from the real `common` `NameBank` ("Guest Mallow").
   * No parallel name list — when the bank is unseeded (a content gap,
   * or no DB in a unit test) the guest is simply "Guest", with no
   * fabricated surname. Pure read; safe to call before mint.
   *
   * @internal login internals — one caller, in this file, plus the test that
   * white-boxes it.
   */
  static async generateGuestName(): Promise<{
    name: string;
    surname?: string;
  }> {
    let surnames: string[] = [];
    try {
      surnames = (await SpeciesApi.resolveNamePools([Login.GUEST_NAME_BANK])).surname;
    } catch {
      /* NameBank unavailable (e.g. no DB) — degrade to a bare "Guest" */
    }
    const surname = pickRandom(surnames);
    return surname
      ? { name: Login.GUEST_RESERVED_WORD, surname }
      : { name: Login.GUEST_RESERVED_WORD };
  }

  /**
   * ⭐ A guest's identity, derived from its session principal (the
   * instance-addressing slate's guest mint): `anon:<id>` →
   * `/platform/agent/Avatar/guest-<id>`. The principal is what the
   * moderation record and the sign-in address row name, so the identity
   * is re-derivable from inputs that outlive the body — not a random
   * uuid recorded nowhere. The `guest-` leaf keeps it in the Avatar
   * family's namespace and tells it from a player's (a guest has no
   * home). Throws for a session that is not anonymous: only a guest's
   * login mints one.
   */
  static guestIdentityOf(user: User): string {
    const principal = String(user._id ?? "");
    const id = principal.startsWith(User.ANONYMOUS_PREFIX)
      ? principal.slice(User.ANONYMOUS_PREFIX.length)
      : "";
    if (!user.anonymous || id === "") {
      throw new Error("Login.guestIdentityOf: only an anonymous session has a guest identity");
    }
    return `${TemplatePathPrefixes.guestAvatar}${id}`;
  }

  /**
   * Mint a randomized guest avatar — the no-char-gen fast path. Mirrors
   * `EmbodyController.commit`'s avatar build, but: every pick is random
   * (species, a non-intersex sex), every guest wears the one plain outfit,
   * pronouns are always they/them, and the name is the reserved-word
   * guest name. The rosters are read from `EmbodyController`
   * (`loadConfig`) and the sex set from `SEXES_BY_SYSTEM`
   * (`lib/species/SexDetermination`), so the two paths stay in agreement; the build itself lives here, at the guest-mint
   * site.
   *
   * The template is **transient** — guests persist nothing, so it's
   * deleted immediately after the clone (the live avatar is independent
   * of it, and its guarded `save()` never writes back). The unique
   * per-guest template path also means no two guests clone the same
   * path, so there's no seed-clone concurrency hazard.
   */
  private static async mintRandomGuestAvatar(user: User): Promise<Avatar> {
    // Read the char-gen rosters from EmbodyController via a
    // lazy import (it dynamic-imports nothing back, so no static cycle).
    const { default: EmbodyController } = await import(
      "./cmd/charactergen/EmbodyController"
    );
    const cfg = EmbodyController.loadConfig();
    const seed = await Template.findByPath(TemplatePaths.primaryAvatar);
    if (!seed) {
      throw new Error("Login.mintRandomGuestAvatar: no Avatar seed template.");
    }

    const speciesEntry = pickRandom(cfg.species);
    const species = speciesEntry
      ? await StuffApi.singleton<Species>(speciesEntry.path)
      : null;

    // Random biological sex, NEVER intersex. A sexless species → unset.
    let sex: string | undefined;
    if (species) {
      const choices = (
        SEXES_BY_SYSTEM[species.getSexDeterminationSystem()] ?? []
      ).filter((s) => s !== "intersex");
      sex = pickRandom(choices);
    }

    const guestName = await Login.generateGuestName();

    // The guest's identity, derived from its session principal. Pronouns
    // are NOT overridden — the seed's `they` carries through (always
    // they/them).
    const path = Login.guestIdentityOf(user);
    const data: Record<string, unknown> = {
      ...seed.data,
      // Guests spawn at the same app-config default as enrolled avatars
      // (the seed YAML no longer carries a startLocation literal).
      startLocation: AppApi.setting(AppSettingKeys.defaultStartLocation),
      name: guestName.name,
      _speciesPath: speciesEntry?.path,
      bio: "",
      longDescription:
        species?.getLongDescription() ||
        (seed.data as Record<string, unknown>).longDescription,
    };
    if (guestName.surname) data.surname = guestName.surname;

    // No playerId → not registered with PlayerApi; `isGuest` marks it.
    // The guest data rides the clone's `dataOverlay` and the random
    // guest path is minted via `asIdentityPath` — no transient template
    // row to write and delete (the identity doctrine: rows are for
    // authored content; a throwaway guest gets none).
    const avatar = await StuffApi.clone<Avatar>(
      TemplatePaths.primaryAvatar,
      { user, isGuest: true },
      // identity-keyed-by: referenced — a guest's identity is derived from
      // its session principal (`Login.guestIdentityOf`), which the
      // moderation record (`account:anon:<id>`) and the sign-in address
      // row already name: a guest's acts resolve to the login that made
      // them, and a reconnect in the same session is the same guest.
      { dataOverlay: data, asIdentityPath: path },
    );

    // Sex is species-constrained, so set it post-clone (as `commit` does).
    if (sex) {
      try {
        avatar.setSex(sex);
      } catch {
        /* species rejected the value — leave unset */
      }
    }

    // Dress in the one plain outfit — the body's own recipe
    // (`Character.wearGarments`), tolerant of content gaps.
    if (species) await avatar.wearGarments(cfg.startingOutfit ?? []);

    return avatar;
  }

  /**
   * Begin char-gen: seed the draft with the player's real name (for the
   * name suggester) and emit the initial state frame by dispatching the
   * bare `embody` verb through the real command pipeline.
   */
  public async enterCharGen(): Promise<void> {
    const { realName, accountName } = await this.resolveNames();
    this.characterDraft = {
      ...(realName ? { realName } : {}),
      ...(accountName ? { accountName } : {}),
    };
    MessageApi.scene(this)
      .topic("session.identity")
      .toSelf(
        Mml.compose`Welcome. Let's get you a body and a name.`,
      )
      .send();
    // Dispatch the bare verb to emit the first char-gen-state frame via
    // EmbodyController — same pipeline the player will use.
    await this.executeCommand("embody", { interactive: this.interactive });
  }

  /**
   * Hand off to a chosen character. Validates ownership, transfers the
   * Interactive, starts the avatar's session, and destructs Login.
   * Invoked by `PlayController` for `play <playerId>`.
   */
  /**
   * ⭐ Read `--watch <program>` and its carrier flag (stream arrival D4) —
   * the one parse `play` and `embody confirm` share. Nothing asked → null;
   * a name with no carrier, two carriers, a name that is not a short name,
   * or a program nobody filed → a refusal, and the player stays at the
   * roster (the client never sends those; a typist is told). Whether the
   * program is ON THE AIR is the entry's to decide — off air, you arrive as
   * usual and are told why.
   *
   * @nothing neither `--watch` nor a carrier flag was given: nothing was
   * asked, so there is nothing to read. Every malformed ask is a Refusal.
   */
  public async readWatching(opts: {
    watch?: string;
    twitch?: boolean;
    youtube?: boolean;
    kick?: boolean;
  }): Promise<ArrivalWatching | null | Refusal> {
    const program = (opts.watch ?? '').trim().toLowerCase();
    const carriers = (['twitch', 'youtube', 'kick'] as const).filter((c) => opts[c] === true);
    if (program === '' && carriers.length === 0) return null;
    if (program === '' || carriers.length !== 1) return new Refusal('watch-needs-carrier', {});
    if (!/^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])$/.test(program)) {
      return new Refusal('no-such-program', { name: program });
    }
    const { StreamApi } = await import('../../api/stream');
    if ((await StreamApi.programListing(program)) === null) {
      return new Refusal('no-such-program', { name: program });
    }
    return { program, carrier: carriers[0]! };
  }

  public async playCharacter(
    playerId: string,
    opts: { watching?: ArrivalWatching | null } = {},
  ): Promise<boolean> {
    const user = this.interactive.getUser();
    if (!user.playerIds.includes(playerId)) return false;

    // Sandbox reconnect (Decision P): a live circle session inside its
    // grace window means the player dropped mid-visit — re-attach to
    // the WIRE BODY, back in the circle where they were, exactly like
    // ordinary linkdead-reconnect. The parked field avatar keeps its
    // registry slot and stays frozen. The choreography (transfer +
    // ceremony under the right roots) lives in SandboxLogic.
    if (await SandboxApi.reconnect(this.interactive, playerId)) {
      console.info(`Login: reconnected into a live circle - ${playerId}`);
      StuffApi.destruct(this);
      return true;
    }

    // ⭐ Only the chosen body is stood up (#303).
    const restored = await PlayerApi.loadAvatarForUser(user, playerId);
    if (!restored) return false;
    // An identity between bodies comes back as a shade, not as a fresh
    // body — logging out is not an escape hatch from death. Returns the
    // restored avatar untouched for the living.
    const avatar = (await ConditionApi.embodyForSession(
      restored,
    )) as typeof restored;
    this.interactive.transferTo(avatar);
    console.info(`Login: User connected - ${avatar.getFullName()}`);
    // ⭐ An explicit entry: arriving watching, or plainly (which clears any
    // visit mode) — never the reconnect shape (D4).
    await avatar.enter(this.interactive, { watching: opts.watching ?? null });
    StuffApi.destruct(this);
    return true;
  }

  /**
   * ⭐ The roster's bodies, in `user.playerIds` order, with NOTHING stood up
   * (#303): a resident body (multiplexing, a linkdead return, a sign-out
   * still settling) is claimed and read live, exactly as before; every other
   * is read off its last record. A cold restore stands the body's whole
   * surroundings up first — a minute at character select, measured — so the
   * pick is the one materialize.
   */
  private async rosterBodiesFor(user: User): Promise<RosterBody[]> {
    const out: RosterBody[] = [];
    for (const playerId of user.playerIds) {
      const live = PlayerApi.findAvatarByPlayerId(playerId);
      if (live && !live.isDestroyed()) {
        // A body on its way out comes back: this login has it now (D30).
        live.claimForLogin();
        this.rosterBodies.push(live);
        out.push({ live });
        continue;
      }
      const stored = await PlayerApi.storedRosterBodyOf(playerId);
      // A character with no record has never been captured: it logs in on
      // the seed's defaults, so the roster names it by nothing but its id.
      out.push({
        stored: stored ?? {
          playerId,
          fullName: '',
          speciesPath: null,
          shortDescription: '',
          lastSeen: undefined,
          place: null,
        },
      });
    }
    return out;
  }

  /**
   * Emit the character-select roster frame. Login stays alive awaiting
   * a `play <playerId>` (or `embody` to create a new character).
   */
  private async presentRoster(bodies: RosterBody[]): Promise<void> {
    const characters: CharGenRosterEntry[] = [];
    for (const body of bodies) {
      characters.push('live' in body ? this.liveEntry(body.live) : await this.storedEntry(body.stored));
    }
    const payload: CharGenRosterPayload = { characters };
    // ⭐ Which card is the account's face in the Compact (front-page-sources D13).
    const compactPlayerId = this.interactive.getUser().compactCharacterId();
    if (compactPlayerId) payload.compactPlayerId = compactPlayerId;
    const account = this.accountFigures();
    if (account) payload.account = account;
    // The roster header names the PERSON — this screen's subject is the
    // account, not any one character on it.
    const { accountName } = await this.resolveNames();
    if (accountName) payload.accountName = accountName;
    MessageApi.scene(this)
      .topic("session.identity")
      .toSelf(Mml.compose`Choose a character, or create a new one.`)
      .payload(payload)
      .send();
  }

  /** A resident body's roster entry, read live (unchanged by #303). */
  private liveEntry(a: Avatar): CharGenRosterEntry {
    return {
      playerId: a.getPlayerId(),
      name: a.getFullName(),
      species: a.getSpecies()?.getCommonNames()[0] ?? "unknown",
      description: a.getShortDescription(),
      ...this.rosterFigures(a),
    };
  }

  /**
   * ⭐ A body that is not resident, off its record (#303) — the same fields
   * `liveEntry` reads, from where the live body would have read them. The
   * practice digest is the one figure omitted: it is a fold over the live
   * owner, and a body just restored had not folded it either.
   */
  private async storedEntry(b: StoredRosterBody): Promise<CharGenRosterEntry> {
    let species: Species | null = null;
    if (b.speciesPath) {
      try {
        species = await StuffApi.singleton<Species>(b.speciesPath);
      } catch (err) {
        // @quiet the roster line degrades to no species; the sign-in must still complete (logged).
        console.warn(`Login.storedEntry: species '${b.speciesPath}' did not stand`, err);
      }
    }
    const entry: CharGenRosterEntry = {
      playerId: b.playerId,
      name: b.fullName,
      species: species?.getCommonNames()[0] ?? "unknown",
      description: b.shortDescription,
    };
    try {
      if (b.lastSeen !== undefined) entry.lastSeen = b.lastSeen;
      const play = this.accountPlayBand(b.playerId);
      if (play) entry.playStanding = play;
      if (species) {
        const binomial = species.getBinomial();
        if (binomial) entry.binomial = binomial;
        const plate = species.getIllustration();
        if (plate) entry.portrait = plate;
      }
      const where = await this.storedPlaceName(b.place);
      if (where) entry.lastLocation = where;
    } catch (err) {
      // Same rule as `rosterFigures`: a roster that throws is a login the
      // player cannot complete. Degrade to the four base fields.
      // @quiet a roster that throws is a login the player cannot complete (logged).
      console.warn(`Login.storedEntry: figures for ${b.playerId} degraded`, err);
    }
    return entry;
  }

  /**
   * Where a record says the body stands, as the live place presents itself:
   * the place itself when it is standing, else its row's identity — a
   * proper name, else its authored description in its register (the
   * `presentationPhrase` ladder's rungs 2 and 3, the ones a place has).
   * Nothing is stood up to answer.
   *
   * @nothing no place is recorded, or its row is gone.
   */
  private async storedPlaceName(place: HostPlacement | null): Promise<string | null> {
    const path = place?.container ?? place?.startLocation;
    if (!path) return null;
    const live = StuffApi.findByTemplatePath(path);
    if (live && !live.isDestroyed()) return live.getPresentation();
    const row = await Template.findByPath(path);
    if (!row) return null;
    const data = row.data as Record<string, unknown>;
    if (typeof data.name === "string" && data.name.trim() !== "") {
      return GrammarApi.properPhrase(data.name).render();
    }
    if (typeof data.shortDescription === "string" && data.shortDescription.trim() !== "") {
      const register = GrammarApi.isRegister(data.register) ? data.register : "indefinite";
      return GrammarApi.phrase(data.shortDescription, register).render();
    }
    return null;
  }

  /**
   * ⭐ The figures the character-select screen needs and could not
   * otherwise get.
   *
   * **At Login you are not embodied.** Every one of these is readable
   * in session through a live subscription on the Avatar — and none of
   * those subscriptions is available here, because the reader has no
   * character yet. So this is not "add a field": the roster is the one
   * payload that must CARRY what is elsewhere subscribed to.
   *
   * Best-effort by construction. A figure that cannot be derived is
   * omitted rather than faked — the screen hatches a missing row, which
   * is what the unbuilt-state convention is for, and an invented zero
   * would read as a real one.
   */
  /**
   * ⭐ The **account's** figures — the second entry point to the one
   * roll-up, and the reason character select cannot disagree with the
   * in-world shelf.
   *
   * At Login there is no host to hand `standingForHost`, because the
   * player is not embodied. So this calls `standingForAccount` directly
   * with the account's own subject keys — the same function
   * `standingForHost` delegates to once it has resolved a host. One
   * formula, two entry points; the split-brain defect the previous
   * attempt shipped is not merely avoided here but unreachable.
   *
   * ⭐ Fund is the capital ledger's figure for the account (capital-faucet
   * W3): the same roll-up the Capital House count reads, sent for every
   * account — dormant until it has given.
   */
  private accountFigures(): AccountStandingPayload | undefined {
    try {
      const subjects = this.interactive.getUser().accountSubjects();
      if (!subjects) return undefined;
      const make = StandingApi.standingForAccount(
        subjects.subject,
        subjects.members,
        "labor",
      );
      const fund = StandingApi.standingForAccount(subjects.subject, subjects.members, "capital");
      return { make: make.band.name, fund: fund.band.name };
    } catch {
      // Same rule as the per-character figures: a roster that throws is
      // a login the player cannot complete. Omit rather than block.
      return undefined;
    }
  }

  /**
   * The account's Play band when `playerId` is its Compact character, else
   * undefined — Play is the account's, shown on that one character
   * (standing plan W1). The same roll-up `standing` and the shelf read.
   */
  private accountPlayBand(playerId: string): string | undefined {
    const user = this.interactive.getUser();
    if (user.compactCharacterId() !== playerId) return undefined;
    const subjects = user.accountSubjects();
    if (!subjects) return undefined;
    return StandingApi.standingForAccount(subjects.subject, subjects.members, "consumer").band.name;
  }

  private rosterFigures(a: Avatar): Partial<CharGenRosterEntry> {
    const out: Partial<CharGenRosterEntry> = {};
    try {
      const lastSeen = a.getLastSeen();
      if (lastSeen !== undefined) out.lastSeen = lastSeen;

      // ⭐ Play is the account's (standing plan W1): carried on the
      // account's Compact character's entry only.
      const play = this.accountPlayBand(a.getPlayerId());
      if (play) out.playStanding = play;

      // Species presentation: the binomial the dossier prints, and the
      // species plate. ⚠ The plate is a bucket-relative key (the
      // `CharGenOption.image` contract), never a resolved URL — the
      // client owns MEDIA_BASE_URL.
      const species = a.getSpecies();
      if (species) {
        const binomial = species.getBinomial();
        if (binomial) out.binomial = binomial;
        const plate = species.getIllustration();
        if (plate) out.portrait = plate;
      }

      // Where you left them. The Avatar's container persists, so this
      // is readable without embodying anything.
      const where = MixinApi.isContainable(a) ? a.getContainer() : null;
      if (where) out.lastLocation = where.getPresentation();

      // The practice record — the same derive-on-read digest the
      // in-session `competenceDigest` field ships.
      const bands = a.competenceDigestCached();
      if (bands !== undefined && bands.length > 0) {
        out.practice = bands.map((b) => ({
          discipline: b.discipline,
          band: b.band,
        }));
      }

    } catch {
      // A roster that throws is a login the player cannot complete.
      // Degrade to the four base fields rather than block the screen.
    }
    return out;
  }

  /**
   * Best-effort lookup of the player's real names from their account
   * profile: the given name seeds the suggester, the display name is
   * shown on the name step for reference.
   */
  private async resolveNames(): Promise<{
    realName?: string;
    accountName?: string;
  }> {
    try {
      const userId = this.interactive.getUser()._id;
      if (!userId) return {};
      const [profile] = await AccountLink.forUser(userId, "google");
      const given = profile?.givenName;
      const display = profile?.displayName;
      return {
        realName: given && given.length > 0 ? given : undefined,
        accountName: display && display.length > 0 ? display : undefined,
      };
    } catch {
      return {};
    }
  }

  /** SensorMixin delivery — multiplex frames to the connected Interactive(s). */
  protected override handleMessage(frame: MessageFrame): void {
    for (const interactive of this.interactives) {
      interactive.sendMessage(frame);
    }
  }

  protected override handleEnvelope(envelope: EnvelopeTemplate): void {
    for (const interactive of this.interactives) {
      interactive.sendEnvelope(envelope);
    }
  }
}
