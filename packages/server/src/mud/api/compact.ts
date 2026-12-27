/**
 * CompactApi — the single facade for the **Compact**, the real
 * meta-institution (never a fiction concept; the diegetic governments
 * live on `GovernmentApi`). New meta-institutional surface lands HERE —
 * membership, franchise, and their kin as they build — instead of
 * minting per-feature Apis.
 *
 * Two faces today: the **office face** (the Compact's seats — absorbed
 * from the retired `OfficeApi`; durable state on `/platform/idea/registry/OfficeRegistry`,
 * the vacancy rule, the narrow-entry assign/vacate) and the
 * **committee** reads. A committee is *the group
 * holding parcel title over a subdivision* — a relationship derived on
 * read from `ParcelApi.ownerOf`, never a stored kind: all committees
 * are groups structurally, not all groups are committees, and a
 * player-held subdivision has none. Membership management is the
 * existing `group` verb suite (a committee IS a group at a path);
 * authority is exactly title (the access substrate, unchanged).
 * Committee chat channels ride the existing Subject binding
 * (a subject at `/compact/committees/<name>`) — the audience walk resolves through
 * `GroupApi.membersOf` like any channel.
 *
 * Thin forwarding shell: the logic lives in the hot-reloadable
 * {@link CompactLogic} singleton at `/platform/idea/api/compact`.
 * `dest /platform/idea/api/compact` reloads it.
 */

import type { Stuff } from "../lib/stuff/Stuff";
import type { GroupRef } from "../lib/social/GroupProvider";
import type {
  OfficeHolderResult,
  OfficeRosterRow,
  OfficeAssignResult,
  OfficeVacateResult,
  Office,
  BodyOfficeRoster,
} from "../lib/governance/Office";
import { StuffApi } from "./stuff";
import { ExecutionContextApi } from "./execution-context";
import { HotReloadApi } from "./hot-reload";
import { CallSecurity, TestOnly } from "../lib/security/decorators";
import { SecurityPolicies } from "../lib/security/SecurityPolicies";
import { CompactLogic } from "../platform/idea/api/CompactLogic";
import { fileURLToPath } from "url";
import { SecurityApi } from "./security";
import { AccessApi } from "./access";
import type { Refusal } from "../lib/errors";

export type { OfficeHolderResult, OfficeRosterRow, OfficeAssignResult, OfficeVacateResult, BodyOfficeRoster };

/**
 * A committee resolved from title: the administering body. A **group**
 * holder is the committee (all group committees are groups,
 * structurally); an **organization** holder (wave 3, D2) resolves to the
 * organization itself — its staff and appointing authority are the
 * members, and its channel is its own concern (none through this face).
 */
export type CommitteeView =
  | {
      kind: "group";
      /** The group's name — its path's leaf. */
      name: string;
      /** The committee group's ref — its path (paths D5), the chat/audience join. */
      groupRef: GroupRef;
      /** The covering parcel's extent (`''` for the state default). */
      subdivisionPath: string;
    }
  | {
      kind: "organization";
      /** The organization's label (its presentation, else its path). */
      name: string;
      /** The organization's templatePath. */
      templatePath: string;
      subdivisionPath: string;
    };

/**
 * An account's Compact character (front-page-sources D1): the one
 * character the account takes part in the Compact through.
 */
export interface CompactCharacterView {
  playerId: string;
  /** The character's name — its body's while here, else its record's. */
  name: string;
}

/**
 * A public face (D11): a Compact character's name — all an account's face
 * ({@link CompactApi.publicFaceOf}) carries — and, for a seat's holder
 * ({@link CompactApi.publicFaceOfOffice}), the seat and the avatar.
 */
export interface CompactPublicFace {
  name: string;
  /** The seat's display name (a seat holder's face only). */
  seat?: string;
  /** The character's avatar image (`PersonaMixin`), a media key. */
  avatar?: string;
  /** True while the seat rests on the founder default, no hand-off — the masthead's *Acting*. */
  acting?: true;
}

/** A committee's chat channel: `name` is its subject's path (`/compact/committees/<name>`). */
export interface CommitteeChannelView {
  name: string;
}

const LOGIC_PATH = "/platform/idea/api/compact";
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL("../platform/idea/api/CompactLogic", import.meta.url)
);

/** Resolve the HMR-able CompactLogic singleton (sync). */
function logic(): CompactLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        "CompactLogic"
      ) as typeof CompactLogic | null) ?? CompactLogic)()
  );
}

/**
 * The head of the executive. The one seat that answers
 * {@link CompactApi.readWorldAs} today — named once, here, so the
 * executive's rule is a line in this file rather than a string in the
 * query engine.
 */
const PRIME_MINISTER = "prime-minister";

export class CompactApi {
  // ───────────────── the office face (the Compact's seats) ─────────────────
  // Absorbed from the retired OfficeApi: the government-office substrate's
  // caller surface. Public reads are ungated (governance is transparent by
  // constitutional design, Art. VII); the two mutations keep their
  // narrow-entry gates (`OfficeAssignController`,
  // `OfficeVacateController`). Subject-taking predicates accept
  // `Stuff | null` and fail closed; the appointer is never a parameter
  // (the Compact reads the acting character from context).
  //
  // ⭐ An office is named by a REFERENCE (paths D10): its row's path
  // (`/guild/moderators/offices/clerk`), or a key, which names the
  // Compact's (`archivist` → `/compact/offices/archivist`). Results name
  // it by path.

  /**
   * Who holds an office — `seated` (its holder), `vacant` (with the office
   * whose holder carries its duties, null for an elected seat) or
   * `unknown`. The Prime Minister's seat is held by rule until an election
   * certifies a holder. Public read.
   */
  public static async officeHolderOf(
    officeRef: string
  ): Promise<OfficeHolderResult> {
    return logic().officeHolderOf(officeRef);
  }

  /**
   * May `subject` (an Avatar) exercise the office? Its holder may; while
   * the seat is vacant, whoever may exercise what seats it within its body
   * (a vacant executive seat's duties are the Prime Minister's — under
   * /compact alone); a vacant elected seat's, nobody. Public read;
   * non-Avatar / null subjects fail closed.
   */
  public static async holdsOffice(
    subject: Stuff | null,
    officeRef: string
  ): Promise<boolean> {
    return logic().holdsOffice(subject, officeRef);
  }

  /**
   * ⭐ Everybody who may exercise the office now, by identity path: its
   * holder, or while it is vacant whoever carries its duties — the same rule
   * as {@link holdsOffice}, asked from the office's side, so nobody has to
   * ask everyone. For telling them.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/EmploymentLogic#EmploymentLogic'))
  public static async officeExercisers(officeRef: string): Promise<string[]> {
    return logic().officeExercisers(officeRef);
  }

  /**
   * ⭐⭐ **May `subject` read the whole world at once — and if so, do
   * it.** The single seam through which a person's query is allowed to
   * walk the registry.
   *
   * Asking and granting are ONE act on purpose. A grant primitive that
   * could be planted without the question is a permission anybody in
   * the engine could hand themselves; here the environment can only
   * carry the grant on the far side of a real authority answering about
   * a real person.
   *
   * **The executive decides.** Today that is its head — the Prime
   * Minister's seat, derived on every call so authority follows a
   * handoff in both directions with no restart. When the executive
   * wants to carve this up further — a standing group, a per-shape
   * allowance, a delegate who may scan but not act — it is carved up
   * *here*, and nothing else in the engine moves: the resolver reads
   * only {@link ExecutionContextApi.getWorldReadGrant}.
   *
   * Returns `null` when the subject is not entitled — the caller then
   * lets the ordinary refusal stand.
   */
  public static async readWorldAs<T>(
    subject: Stuff | null,
    fn: () => T
  ): Promise<T | null> {
    // who is acting must be who is named (call-security pass D5)
    AccessApi.requireActor(subject);
    if (!(await CompactApi.holdsOffice(subject, PRIME_MINISTER))) return null;
    return ExecutionContextApi.run(
      CompactApi,
      CompactApi,
      "compact.readWorld",
      { metadata: { worldRead: `office:${PRIME_MINISTER}` } },
      fn
    );
  }

  /**
   * ⭐ Who RECEIVES the founder's matched-plus-one (founding charter term 3):
   * the founder account's id, or null. A read of who receives, never a
   * permission — the capital ledger answers its `charter:match` lines to
   * this account (capital-faucet D11). Gated to the capital logic.
   */
  @CallSecurity(
    SecurityPolicies.FromModule("/platform/idea/api/StandingLogic#StandingLogic")
  )
  public static async charterBeneficiary(): Promise<{ userId: string } | null> {
    return logic().charterBeneficiary();
  }

  /**
   * Every office `subject` is seated in, by path, under every body (not the
   * vacant seats whose duties fall to it). Public read.
   */
  public static async officesOf(subject: Stuff | null): Promise<string[]> {
    return logic().officesOf(subject);
  }

  /**
   * Is `subject` in the jury pool — may it sit as judge? The judge is the
   * POOL, never a seat (courts-slate: the anti-office, a panel drawn by lot
   * at the moment of need). Its rule is account tenure (the Court Act's
   * Schedule, `court.juryTenure`). Public read.
   */
  public static async inJuryPool(subject: Stuff | null): Promise<boolean> {
    return logic().inJuryPool(subject);
  }

  /**
   * ⭐ The office a reference names — its row (archive D50: offices are
   * rows that cite law, at `<body>/offices/<key>`), or null when no row is
   * there. Publicly readable.
   */
  public static async office(officeRef: string): Promise<Office | null> {
    return logic().office(officeRef);
  }

  /**
   * Every office under a body (paths D10), in the roster's order (elected
   * seats first, the Prime Minister leading). `inBody` is what `--in` typed
   * — a body's or the Compact's name or path; absent, the Compact's.
   * Refuses (throws the floor's `floor-no-such-body` / `floor-body-ambiguous`)
   * a word that names no body or several.
   */
  public static async offices(inBody?: string): Promise<Office[]> {
    return logic().offices(inBody);
  }

  /**
   * The public transparency roster of a body (paths D10) — the seats its
   * houses keep, then every office at its `offices/` folder with its branch,
   * origin, who seats it, and current holder, or vacant with the office
   * carrying its duties. `inBody` as {@link offices}; absent, the Compact.
   * Publicly readable (Art. VII).
   */
  public static async officeRoster(inBody?: string): Promise<BodyOfficeRoster> {
    return logic().officeRoster(inBody);
  }

  /**
   * ⭐ A seat in words, for any line that names it (the archive's
   * dashboard, a document's holder, a group's owner): *the Archivist
   * (Wren)*, *the Archivist (vacant — duties with the Prime Minister)*,
   * *the Speaker of the Capital House (vacant)*; an unknown key is
   * returned as given. Public read.
   */
  public static async seatWords(officeRef: string): Promise<string> {
    return logic().seatWords(officeRef);
  }

  /**
   * ⭐ The public face of the account behind `playerId` (D11): its Compact
   * character's NAME, and nothing else. `null` when the account has no
   * character. The show's host line reads this; nothing in it can carry an
   * email or a handle. A seat's holder is {@link publicFaceOfOffice}.
   */
  public static async publicFaceOf(
    playerId: string
  ): Promise<Pick<CompactPublicFace, "name"> | null> {
    return logic().publicFaceOf(playerId);
  }

  /**
   * ⭐ The public face of whoever holds `officeRef` — the front page's
   * masthead (*Bobalu Smallberries, Prime Minister*): the seat holder's
   * character name and the seat's display name. `null` when nobody can be
   * named (an unknown office, or a vacant seat).
   * Public read; nothing in it can carry an email or a handle.
   */
  public static async publicFaceOfOffice(
    officeRef: string
  ): Promise<CompactPublicFace | null> {
    return logic().publicFaceOfOffice(officeRef);
  }

  /**
   * Narrow-entry mutation: seat a character in an office (replacing any
   * prior — auditable). The Compact decides, of the acting character:
   * an elected seat is refused (`office-elected`), so is anyone who does
   * not hold the appointing office (`office-not-appointer`), the Prime
   * Minister for the Archivist's seat (`office-two-hands`) and a character
   * that is not its account's Compact character
   * (`office-needs-compact-character`). Gated to the
   * `OfficeAssignController` (the `office assign` verb). Structurally the
   * single entry to the handoff write.
   */
  @CallSecurity(
    SecurityPolicies.FromModule("/platform/idea/cmd/governance/OfficeAssignController")
  )
  public static async assignOffice(
    playerId: string,
    officeRef: string
  ): Promise<OfficeAssignResult> {
    return logic().assignOffice(playerId, officeRef);
  }

  /**
   * ⭐ Narrow-entry act (floor S11, D27; paths D9): a house seats the
   * winner of its election — every seat is the body's own, kept by its
   * election's record, which the floor writes once this answers ok. Refused,
   * as every seating is, by the polity declared over the body's path (under
   * /compact: a character that is not its account's Compact character,
   * `office-needs-compact-character`). Announced on the world-wide bus with
   * the elected-seating row — the one emitter of every office change —
   * naming the body that elected (`electedBy`, *the Capital House*), the
   * seat by its title (`seatTitle`, *Speaker* — the body's word) and in full
   * (`seatName`). Gated to the floor's logic: the house elects, nobody
   * appoints.
   */
  @CallSecurity(SecurityPolicies.FromModule("/platform/idea/api/FloorLogic#FloorLogic"))
  public static async seatElected(
    bodyPath: string,
    houseKey: string,
    playerId: string,
    electedBy: string,
    seatTitle: string,
    seatName: string
  ): Promise<OfficeAssignResult> {
    return logic().seatElected(bodyPath, houseKey, playerId, electedBy, seatTitle, seatName);
  }

  /**
   * TEST-ONLY: seat `playerId` in `officeRef` — the same write
   * `assignOffice` makes, for the wire harness's `offices:` login option
   * (wizard-axis D13). It exists because `office assign` binds its target
   * through the `online` scope, which cannot resolve a second session yet
   * (governance.md § Open); the harness still TRIES the verb in a drive.
   */
  @TestOnly(
    "Seat a player with `office assign <player> <office>` as the appointing office's holder."
  )
  public static async assignOfficeForTest(
    playerId: string,
    officeRef: string
  ): Promise<OfficeAssignResult> {
    return logic().assignOfficeForTest(playerId, officeRef);
  }

  /**
   * Narrow-entry mutation: empty an office (its duties return to the
   * office that seats it). Refused for an elected seat, for anyone who
   * does not hold the appointing office, and for a seat already vacant
   * (`office-already-vacant`). Gated to the `OfficeVacateController` (the
   * `office vacate` verb), as `assignOffice` is to its own.
   */
  @CallSecurity(
    SecurityPolicies.FromModule("/platform/idea/cmd/governance/OfficeVacateController")
  )
  public static async vacateOffice(officeRef: string): Promise<OfficeVacateResult> {
    return logic().vacateOffice(officeRef);
  }

  /**
   * ⭐ Empty every Compact seat a closed account's characters held
   * (front-page D15): the one seat write `vacateOffice` makes, for each seat
   * whose holder is one of `playerIds` — read off the roster, so a seat held
   * by rule (no row) is left alone. Only the account closing calls it.
   * Returns how many seats went vacant.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/PlayerLogic#PlayerLogic'))
  public static async vacateSeatsOf(playerIds: readonly string[]): Promise<number> {
    return logic().vacateSeatsOf(playerIds);
  }

  /**
   * TEST-ONLY: empty an office — the same write `vacateOffice` makes, for
   * the wire purge (test-world-lifecycle D4), which returns the seats a
   * run's characters were given with `offices:`. The mirror of
   * {@link assignOfficeForTest}.
   */
  @TestOnly("Vacate a seat with `office vacate <office>` as the appointing office's holder.")
  public static async vacateOfficeForTest(officeRef: string): Promise<boolean> {
    return logic().vacateOfficeForTest(officeRef);
  }

  /**
   * HMR seam: drop the cached OfficeRegistry pointer so the next call
   * re-resolves. Registry state itself is unaffected.
   * @internal
   */
  public static _resetOfficeRegistryRefForReload(): void {
    logic()._resetOfficeRegistryRefForReload();
  }

  // ──────────────────── the Compact character (D1–D6) ────────────────────
  // Every account takes part in the Compact through ONE character: it
  // shows the account's labor and capital standing, casts the account's
  // vote, and alone may hold a Compact office. The first character by
  // default; `player compact` (or `play <id> --compact` at character
  // select) chooses another.

  /**
   * The Compact character of `subject`'s account — `subject` being a body
   * or a pre-world `Login`. `null` for a guest, an NPC, or an account with
   * no character. Public read: the Compact character is the account's
   * public face.
   */
  public static async compactCharacterOf(
    subject: Stuff | null
  ): Promise<CompactCharacterView | null> {
    return logic().compactCharacterOf(subject);
  }

  /**
   * Narrow-entry mutation: make `playerId` the Compact character of the
   * acting account. Refuses a guest (`compact-no-account`), a character
   * not on the account (`compact-not-yours`), no change
   * (`compact-unchanged`), and — the lock — a current Compact character
   * that holds a handed-off Compact seat (`compact-seated`) or an open vote
   * (`compact-vote-open`). Gated to the two verbs that choose it:
   * `player compact` in the game and `play <id> --compact` at character
   * select (front-page-sources D3b).
   */
  @CallSecurity(
    SecurityPolicies.AnyOf(
      SecurityPolicies.FromModule(
        "/platform/idea/cmd/author/player/PlayerCompactController"
      ),
      SecurityPolicies.FromModule("/platform/idea/cmd/charactergen/PlayController")
    )
  )
  public static async designateCompactCharacter(
    subject: Stuff,
    playerId: string
  ): Promise<CompactCharacterView | Refusal> {
    AccessApi.requireActor(subject);
    return logic().designateCompactCharacter(subject, playerId);
  }

  // ─────────────────────── the committee reads ───────────────────────

  /**
   * The committee over `path` — the group holding title (the state
   * default `core` included), or `null` for a player-held subdivision.
   * Derived on read; never throws.
   */
  public static async committeeOf(path: string): Promise<CommitteeView | null> {
    return logic().committeeOf(path);
  }

  /**
   * Whether `player` sits on the committee over `path` — a member of the
   * title-holding group, or (an organization-held extent) on its chart.
   * ⛔ Nobody sits on every committee — not the Prime Minister
   * (wizard-axis D18).
   */
  public static async isCommitteeMember(
    player: Stuff,
    path: string
  ): Promise<boolean> {
    return logic().isCommitteeMember(player, path);
  }

  /** The committee's materialized members (the grouping online filter). */
  public static async committeeMembersOf(path: string): Promise<Stuff[]> {
    return logic().committeeMembersOf(path);
  }

  /** The committee's chat channel, or `null` when none is minted yet. */
  public static async committeeChannelOf(
    path: string
  ): Promise<CommitteeChannelView | null> {
    return logic().committeeChannelOf(path);
  }

  /**
   * Ensure the committee's channel exists (idempotent): the subject at
   * `/compact/committees/<name>`, else make it — chat lit, private, read by
   * the committee's group (the committee group pre-exists; chat owns
   * nothing new). With no acting command this only resolves.
   */
  public static async ensureCommitteeChannel(
    path: string
  ): Promise<CommitteeChannelView | null> {
    return logic().ensureCommitteeChannel(path);
  }
}

SecurityApi.decorateApiClass(CompactApi);
