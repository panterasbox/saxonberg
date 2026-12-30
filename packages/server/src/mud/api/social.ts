/**
 * SocialApi — the gated dev-facing surface for the attention-management
 * (social-graph Wave 3) layer: the per-character notify-rule store and the
 * one shared `ruleFor` first-match resolution primitive that **both** the
 * display-lensing formatter (Phase 2) and the login-notification fan-out
 * (Phase 3) call. Policy attaches to any `GroupRef`; conflicts resolve by a
 * strict ordered first-match down the viewer's list.
 *
 * Phase 1 ships the store + `ruleFor` + the `notify` verb (the floor). The
 * occupant formatter and the presence consumer extend the same
 * `SocialLogic` singleton later; `boot()` is the (currently empty) seam the
 * Phase-3 presence tap installs into.
 *
 * Thin forwarding shell: the logic lives in the hot-reloadable
 * {@link SocialLogic} singleton at `/platform/idea/api/social`, reached synchronously
 * via `StuffApi.singletonSync`. `dest /platform/idea/api/social` reloads it.
 */

import type { Stuff } from "../lib/stuff/Stuff";
import type { Money } from "../lib/banking/Money";
import type { BurdenBand } from "../lib/encumbrance/LoadBearing";
import type { Mml } from "./mml";
import type { GroupRef } from "../lib/social/GroupProvider";
import type {
  NotifyRule,
  ResolvedRule,
  RuleForOptions,
  SetResult,
} from "../lib/social/NotifyRule";
import { StuffApi } from "./stuff";
import { HotReloadApi } from "./hot-reload";
import type Avatar from "../lib/character/Avatar";
import type { PresenceStatus, RosterRow } from "@saxonberg/types";
import { SocialLogic, type NoticeSpec, type PresenceEvent } from "../platform/idea/api/SocialLogic";
import { CallSecurity } from "../lib/security/decorators";
import { SecurityPolicies } from "../lib/security/SecurityPolicies";
import { PresenceLogic } from "../platform/idea/api/PresenceLogic";
import { ProfileLogic } from "../platform/idea/api/ProfileLogic";
import { fileURLToPath } from "url";
import { SecurityApi } from './security';

export type { NotifyRule, ResolvedRule, RuleForOptions, SetResult, NoticeSpec, PresenceEvent };

/**
 * ⭐ Who files a notice (forums D8): the surfaces that own a write a person
 * can be named in — a post or a reply (`ForumsLogic`), a channel line
 * (`ChannelCatalogue`). Each calls after its own gates have passed.
 */
const NoticeCallers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule("/platform/idea/api/ForumsLogic#ForumsLogic"),
  SecurityPolicies.FromModule("/platform/idea/catalogue/ChannelCatalogue"),
  // ⭐ A DM's sender, for a mention in their own DM (forums, after W3): only
  // as themselves, and only a mention — a person cannot file a notice in
  // somebody else's name.
  SecurityPolicies.FromMixin("CommsMixin", {
    where: (caller, _target, _method, args) => {
      const spec = args[1] as { kind?: unknown; sender?: unknown } | undefined;
      // FromMixin admitted it: the caller composes CommsMixin, so it is a Stuff.
      const self = (caller as Stuff).getIdentityPath();
      return spec?.kind === "mention" && self !== null && spec.sender === self;
    },
  }),
);

// Wire types crossing to the client live in @saxonberg/types (single
// source of truth); re-exported from this — the social-graph read face —
// since `composeRow`/`composeCard` speak them.
export type { PresenceStatus, RosterRow, RosterFrame } from "@saxonberg/types";

/** The proper-name surface (recognition-gated). */
export interface ProfileNameSurface {
  honorific?: string;
  name: string;
  surname?: string;
  suffix?: string;
  alternates?: string[];
}

/** The self-only standing digest (empty lines hidden). */
export interface ProfileDigest {
  renown?: string;
  /**
   * ⚠ `play` and `make` are OPTIONAL: account-level (standing plan W1),
   * so an account that cannot be resolved — or a body that is not its
   * Compact character — yields no figure rather than a per-character one.
   * See `StandingApi.standingForHost`.
   */
  influence?: { play?: string; make?: string };
  /**
   * The name of the account's Compact character, when this body is not
   * it: the account's Play, Make and Fund are shown there (front-page-sources
   * D13). Self-only, like the whole digest.
   */
  accountShownOn?: string;
  competence?: { discipline: string; band: string }[];
  traits?: { axis: string; band: string }[];
}

/**
 * ⭐ The glance (first-hour W1): what a character's sheet says at a glance —
 * Body · Carrying · Money · Work — composed for yourself, and for an author
 * reading the character standing in their extent. Words and counts, never a
 * gauge. `possessive` is *your* on your own sheet, else the subject's
 * pronoun (*his*, *her*, *their*); `them` likewise (*you*, *him*).
 */
export interface ProfileGlance {
  body: string[];
  hands: { slot: string; holds: string | null }[];
  holders: { holder: string; count: number }[];
  load: BurdenBand;
  /** The coin carried, or null when there is none. */
  coin: Money | null;
  accounts: { bank: string; balance: Money }[];
  work: ({ kind: "job"; position: string; at: string } | { kind: "office"; title: string })[];
  possessive: string;
  /** *you* on your own sheet, else the subject's object pronoun (*him*). */
  them: string;
}

/** The full viewer-redacted inspection card (`composeCard`). */
export interface ProfileCard {
  handle: string;
  header: string;
  isSelf: boolean;
  recognized: boolean;
  /** `@<id>` — what to type to address this player (absent when masked). */
  address?: string;
  // account / world facts — always shown
  country?: string;
  newness?: "new-arrival";
  status?: PresenceStatus;
  // physical / observable (disguise-aware)
  species?: string;
  sex?: string;
  pronouns?: string;
  ageStage?: string;
  flavor?: string;
  // persona — recognition-gated
  nameSurface?: ProfileNameSurface;
  bio?: string;
  chronicle?: { prologue?: string; deeds: string[] };
  // always-outward standing
  renownBand?: string;
  competenceBands?: { discipline: string; band: string }[];
  // self-only digest
  digest?: ProfileDigest;
  /**
   * ⭐ On your own sheet (first-hour W1): whether this body is your
   * account's Compact character, and when not, which one is.
   */
  compact?: { isCompact: true } | { isCompact: false; name: string };
  /** ⭐ The extent the viewer authors that this character stands in (D5). */
  authored?: { extent: string };
  /** ⭐ Body · Carrying · Money · Work — yours, or an author's of their NPC. */
  glance?: ProfileGlance;
  // observer-owned annotations (your read, never the target's disclosure)
  yourLabel?: string;
  yourRegard?: string;
}

const LOGIC_PATH = "/platform/idea/api/social";
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL("../platform/idea/api/SocialLogic", import.meta.url),
);
const PRESENCE_LOGIC_PATH = "/platform/idea/api/presence";
const PRESENCE_LOGIC_FILE = fileURLToPath(
  new URL("../platform/idea/api/PresenceLogic", import.meta.url),
);
const PROFILE_LOGIC_PATH = "/platform/idea/api/profile";
const PROFILE_LOGIC_FILE = fileURLToPath(
  new URL("../platform/idea/api/ProfileLogic", import.meta.url),
);

/** Resolve the HMR-able SocialLogic singleton (sync). */
function logic(): SocialLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        "SocialLogic",
      ) as typeof SocialLogic | null) ?? SocialLogic)(),
  );
}

/**
 * The presence/profile reads live in their own logic singletons (kept
 * separate for file size + HMR granularity) but behind this one facade —
 * so the author navigates a single `SocialApi`, not three. Both are
 * `@internal`; only `SocialApi` is the surface.
 */
function presenceLogic(): PresenceLogic {
  return StuffApi.singletonSync(
    PRESENCE_LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        PRESENCE_LOGIC_FILE,
        "PresenceLogic",
      ) as typeof PresenceLogic | null) ?? PresenceLogic)(),
  );
}

function profileLogic(): ProfileLogic {
  return StuffApi.singletonSync(
    PROFILE_LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        PROFILE_LOGIC_FILE,
        "ProfileLogic",
      ) as typeof ProfileLogic | null) ?? ProfileLogic)(),
  );
}

export class SocialApi {
  // --- Inspection reads (the `who` / `score` surface) ---

  /**
   * Every currently-connected player avatar (linkdead / destroyed excluded).
   * The roster source for `who` and the live card — a tracked answer
   * ({@link PlayerApi.connectedAvatars}).
   */
  public static online(): Avatar[] {
    return presenceLogic().online();
  }

  // --- The inbox (forums W3) ---

  /**
   * ⭐ Tell the person at `recipient` (an identity path) about a line that
   * named them, answered them, or moved a thread they follow (forums D8).
   * Called by the surface that owns the write, AFTER its own gates pass —
   * a refused line notices nobody. Skips an NPC, the sender themself, and a
   * recipient who blocks the sender; files the notice under the recipient's
   * home (private, online or not; `spec.keep: false` files nothing); tells
   * an online recipient at once with a toast, unless it is a followed
   * thread. An anonymous line's notice carries no `from`.
   */
  @CallSecurity(NoticeCallers)
  public static notice(recipient: string, spec: NoticeSpec): Promise<void> {
    return logic().notice(recipient, spec);
  }

}

SecurityApi.decorateApiClass(SocialApi);
