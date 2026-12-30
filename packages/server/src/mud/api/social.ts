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

import type { Money } from "../lib/banking/Money";
import type { BurdenBand } from "../lib/encumbrance/LoadBearing";
import type { Mml } from "./mml";
import type { GroupRef } from "../lib/social/GroupProvider";
import type { Notice } from "../lib/social/Notice";
import type { Stuff } from "../lib/stuff/Stuff";
import { Mixins } from "../lib/mixin";
import { TemplatePaths } from "../lib/paths";
import type {
  NotifyRule,
  ResolvedRule,
  RuleForOptions,
  SetResult,
} from "../lib/social/NotifyRule";
import { StuffApi } from "./stuff";
import { HotReloadApi } from "./hot-reload";
import type Avatar from "../lib/character/Avatar";
import type { PresenceStatus, ReachSetting, ReachSettings, RosterRow } from "@saxonberg/types";
import {
  SocialLogic,
  type NoticeSpec,
  type PresenceEvent,
  type ForwardedLine,
  type SignInSpec,
  type MessageSpec,
  type NotificationSpec,
  type PhoneReadAnswer,
  type ReachAnswer,
} from "../platform/idea/api/SocialLogic";
import { CallSecurity } from "../lib/security/decorators";
import { SecurityPolicies } from "../lib/security/SecurityPolicies";
import { PresenceLogic } from "../platform/idea/api/PresenceLogic";
import { ProfileLogic } from "../platform/idea/api/ProfileLogic";
import { fileURLToPath } from "url";
import { SecurityApi } from './security';
import { ExecutionContextApi } from './execution-context';

export type { NotifyRule, ResolvedRule, RuleForOptions, SetResult, NoticeSpec, PresenceEvent, ForwardedLine, MessageSpec, NotificationSpec, PhoneReadAnswer, SignInSpec };
export type { ReachAnswer, ReachSetting, ReachSettings };

/**
 * ⭐ Who may file news at all (the inbox build, D6, check 1): a **module**,
 * code somebody shipped. Never an eval or a player's script, and never a
 * command's controller: what a person typed is not news about them. Which
 * module may file which kind is the kind's own row's to say (`producers`),
 * asked in the logic of the caller this face names.
 */
const NoticeCallers = SecurityPolicies.AllOf(
  SecurityPolicies.FromModule("/**"),
  SecurityPolicies.Not(
    SecurityPolicies.AnyOf(
      SecurityPolicies.FromModule("/platform/idea/EvalScript", { includeSubclasses: true }),
      SecurityPolicies.FromModule("/platform/idea/api/ScriptLogic#ScriptLogic"),
      SecurityPolicies.FromModule("/lib/script/**", { includeSubclasses: true }),
      SecurityPolicies.FromModule("/lib/command/CommandController#CommandController", { includeSubclasses: true }),
    ),
  ),
);

/** The person at `args[0]` (an identity path), asking for themself through their own line. */
const TheirOwnLine = SecurityPolicies.FromMixin(Mixins.HasLine, {
  where: (caller, _target, _method, args) => {
    const own = (caller as Stuff).getIdentityPath();
    return own !== null && args[0] === own;
  },
});

/** `args[1]` names the Messages app: what a message's sender may file, and nothing else. */
const OnMessages = SecurityPolicies.Custom(
  (_caller, _target, _method, args) => (args?.[1] as NotificationSpec | undefined)?.app === TemplatePaths.messagesApp,
  'OnMessages',
);

/**
 * ⭐ Who may put an entry on a phone's list (the inbox build, D7), each
 * bounded by its arguments:
 *   (a) the person's own line, for an app on it: reached only through
 *       `HasLine.takeNotification`, which admits only the app itself;
 *   (b) a message's sender, on Messages alone and in their own name.
 */
const NotificationCallers = SecurityPolicies.AnyOf(
  TheirOwnLine,
  SecurityPolicies.AllOf(
    SecurityPolicies.FromMixin(Mixins.Comms, {
      where: (caller, _target, _method, args) => {
        const own = (caller as Stuff).getIdentityPath();
        return own !== null && (args[1] as NotificationSpec | undefined)?.from === own;
      },
    }),
    OnMessages,
  ),
);

/** The kernel's own message producers: a decided application, a vacated seat and an unpaid wage; a lapsed run. */
const MessageCallers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/platform/idea/api/EmploymentLogic#EmploymentLogic'),
  SecurityPolicies.FromModule('/platform/idea/api/ContractLogic#ContractLogic'),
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
   * ⭐ File one piece of news for `recipient`: an avatar's identity path for
   * a character's kind, a user id for an account's (the inbox build, D3, D5).
   * Called by the code that owns the write, AFTER its own gates pass: a
   * refused line notices nobody. The entry names its kind (`spec.kind`, a
   * `news` row a pack ships), the reason row that words it and the facts that
   * row needs, never a sentence.
   *
   * ⭐ Refused with a `SecurityError` unless a pack ships the kind, its row
   * names the caller among its `producers`, the reason is one of its `words`
   * and the recipient is of its scope (D6).
   *
   * An NPC, the sender themself, a recipient who blocks the sender and one
   * who may not read `spec.place` are told nothing. Filed under a home,
   * private, online or not (`spec.keep: false` files nothing); whoever is
   * playing is told at once, as the kind says. An anonymous line's entry
   * carries no `from`.
   */
  @CallSecurity(NoticeCallers)
  public static notice(recipient: string, spec: NoticeSpec): Promise<void> {
    // The caller is named HERE, from the frame, and handed on: past this
    // face every caller is this Api, and a producer never says who it is.
    return logic().notice(recipient, spec, ExecutionContextApi.getCaller());
  }

  /**
   * ⭐ File one entry on the phone's list of the person at `identity` (the
   * inbox build, D7, D8), online or not: `spec.app` tells them `spec.key`, one
   * of the notifications that app's row declares and words. An undeclared key
   * throws. Whoever is playing is shown it at once as they set that app, when
   * their line can show it; else it waits, unread. Nothing is filed for an
   * NPC, a guest, the sender themself, somebody who blocks or ignores the
   * sender, or a person at play without the app.
   */
  @CallSecurity(NotificationCallers)
  public static notification(identity: string, spec: NotificationSpec): Promise<void> {
    return logic().notification(identity, spec);
  }

  /**
   * ⭐ A message to the person at `identity` that nobody typed, away or not:
   * from a house, or whoever posted a run (`spec.who`), in the words of the
   * reason row it names. On their phone's list like any other, and it cannot be
   * answered. An NPC keeps no list and is sent nothing. The act it tells of is
   * done: what goes wrong in telling it is kept as a diagnostic, never thrown.
   */
  @CallSecurity(MessageCallers)
  public static message(identity: string, spec: MessageSpec): Promise<void> {
    return logic().message(identity, spec);
  }

  /**
   * ⭐ File a feed's line in the inbox of a follower who forwards it there (the
   * inbox build, D2), away or not: `line.via` is the channel. Asked by the
   * channels alone, of the followers whose own records say so.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/catalogue/ChannelCatalogue'))
  public static forwarded(identity: string, line: ForwardedLine): Promise<void> {
    return logic().forwarded(identity, line);
  }

  /**
   * ⭐ The channel line composed by the command `line` was taken out: each inbox
   * entry that quotes it (a forwarded copy, a mention's excerpt) reads `body` in
   * its place, read or not. Found by the entry's own key. Asked by the two who
   * take a line out: a moderator's record, and the channels for its author.
   */
  @CallSecurity(
    SecurityPolicies.AnyOf(
      SecurityPolicies.FromModule('/platform/idea/api/ModerationLogic#ModerationLogic'),
      SecurityPolicies.FromModule('/platform/idea/catalogue/ChannelCatalogue'),
    ),
  )
  public static retractLine(line: string, body: string): Promise<void> {
    return logic().retractLine(line, body);
  }

  /** What the apps told the person at `identity`, newest first: all of them, or `app`'s alone. Asked by their own line. */
  @CallSecurity(TheirOwnLine)
  public static phoneList(identity: string, app: string | null): Promise<Notice[]> {
    return logic().phoneList(identity, app);
  }

  /** Mark read the entry that list numbers `which` (from 1), or `all` the unread ones; null for a number it does not show. */
  @CallSecurity(TheirOwnLine)
  public static readPhone(identity: string, which: string, app: string | null): Promise<PhoneReadAnswer> {
    return logic().readPhone(identity, which, app);
  }

  /**
   * ⭐ What is on the sign-in screen changed (the inbox build, D4). `added`,
   * newly put there, is told at once to whoever is playing, as each keeps that
   * kind; when the alerts moved, their unread counts follow. Its audience is
   * everybody playing, as the news ticker's is. Nothing is filed: somebody
   * away is told from the releases themselves when they arrive.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/PressLogic#PressLogic'))
  public static onSignInChanged(added: SignInSpec | null, alertsMoved: boolean): Promise<void> {
    return logic().onSignInChanged(added, alertsMoved);
  }

  /** What an account held at the door is still told, which has no body to tell: its court's notices. */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/Login'))
  public static doorNotices(userId: string): Promise<Mml[]> {
    return logic().doorNotices(userId);
  }

  /** `app` was uninstalled from the line of the person at `identity`: what it told them goes with it. */
  @CallSecurity(TheirOwnLine)
  public static clearApp(identity: string, app: string): Promise<void> {
    return logic().clearApp(identity, app);
  }

}

SecurityApi.decorateApiClass(SocialApi);
