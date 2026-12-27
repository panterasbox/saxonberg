/**
 * ModerationApi — the realm's enforcement surface (moderation-go-live N7):
 * the acts (delete · mute · emote-only · eject · ban · inspect), the append-only
 * record they write, its three reads, the conduct code, and who a name
 * names.
 *
 * ⭐ **Out of the fiction.** No Api owned sanctions before this one:
 * `AccessApi` answers title, `SocialApi` attention, `CompactApi` seats and
 * `AccountabilityApi` harm *inside* the fiction. A sanction is a fact about
 * a person's conduct toward people, recorded against their account, and
 * nothing in the world reads it.
 *
 * ⭐ **Who may act is a seat's grant, inside its reach** (D5): a position
 * carrying `moderates`, reaching the realm when its organization is the one
 * the setting names and otherwise the extents that organization holds. The
 * acting seat comes from the execution context — no static takes a person.
 * Only a jury (the jury pool — today its founding pool of one) enters a
 * sentence; for
 * everyone else an act is a hold that ends itself inside two weeks.
 *
 * A thin forwarding shell: the logic lives in the hot-reloadable
 * {@link ModerationLogic} singleton at `/platform/idea/api/moderation`.
 * See docs/subsystems/moderation.md.
 */

import { fileURLToPath } from 'url';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { SecurityApi } from './security';
import { CallSecurity, TestOnly } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import { Mixins } from '../lib/mixin';
import { MixinApi } from './mixin';
import type { Stuff } from '../lib/stuff/Stuff';
import type { Refusal } from '../lib/errors';
import { ModerationLogic } from '../platform/idea/api/ModerationLogic';
import type {
  CourtOutcome,
  ModerationEvidence,
  ModerationSeatRef,
} from '../lib/moderation/ModerationEvent';
import type {
  BanLevel,
  ModerationAct,
  ModerationSubject,
  SanctionClass,
  Sanction,
} from '../lib/moderation/Sanction';

export type { ModerationSubject, ModerationAct, BanLevel, SanctionClass, CourtOutcome, ModerationEvidence };
export type { ModerationGrant } from '../lib/moderation/Sanction';

/** What `act` is asked to do. */
export interface ActRequest {
  /**
   * The act. `slow` is a node's mode only (one line each per
   * `slowSeconds`); with `everyone`, `emote-only` is too.
   */
  act: ModerationAct;
  /**
   * The node itself, for everyone there (`--everyone`): with `emote-only`
   * or `slow`, never a person. A line may still name the node.
   */
  everyone?: boolean;
  /** A slow mode's wait between one person's lines (1–3600 seconds). */
  slowSeconds?: number;
  /** Who, already resolved. One of `subject`, `who` or `line` names the person. */
  subject?: ModerationSubject;
  /** Who, as typed (`iffy`, `twitch:<login>`) — resolved off accounts, never belief (D4). */
  who?: string;
  /**
   * Where — a node key (`realm` · `place:<path>` · `channel:<id>` · `relay:…`).
   * Or name it: `channel` (a channel's name), `place` (a path, or `here`).
   * Absent all three, a line's own node; by name with none, refused —
   * never guessed (P15). Account and network bans are the realm's.
   */
  node?: string;
  /** The channel the act holds in, by its name (`--in help`). */
  channel?: string;
  /** The place the act holds at — a path, or `here` (`--at`). */
  place?: string;
  /** `10m` · `7d` · `permanent`; absent = the act's default. */
  duration?: string | null;
  /** The conduct code rule cited, or absent — *uncited*. */
  rule?: number | null;
  /** For a ban: the level (default `character`). */
  level?: BanLevel;
  note?: string | null;
  /** The line acted on, when the way in was a line. */
  line?: { commandId?: string; relayId?: string } | null;
  /**
   * ⭐ The way in by POST (`forum remove` by a seat, forums W5): a `delete`
   * of a forum post — the entry, and its author (a playerId) and the name
   * the post shows. The post is sealed by the forum, not here; the act is
   * the record a seat's removal answers to, as `mod delete`'s is.
   */
  post?: { entry: string; author: string; name: string };
  /** The entry this act answers (a report), when the way in was one. */
  refers?: number | null;
  /**
   * ⭐ The way in by REPORT (`--report <#>`): the person the report is
   * about, the line it names (a `delete` removes that line) and, absent a
   * named node, where it landed. The act refers to the report, which
   * leaves the queue.
   */
  report?: number;
  /**
   * ⭐ *Also on Twitch* (D10, `--twitch`): a mute or ban of a linked or
   * relayed person is ALSO entered in Twitch's own chat — a timeout or a
   * ban — with the acting seat's own Twitch token, so Twitch's mod log
   * names who did it. Refused unless {@link ModerationApi.twitchOffer}
   * would offer it.
   */
  twitch?: boolean;
  /**
   * ⭐ Ask the court for a sentence in the same act (court D4; `--propose
   * <duration>` on a mute or a ban): `10m` · `30d` · `permanent`. The act is
   * recorded as a HOLD — at the character, at the node named, clamped as any
   * hold — and a case is filed asking the court to make it this sentence;
   * `level` (`--account` / `--network`) rides the proposal, not the hold.
   * Absent: a hold is just a hold.
   */
  propose?: string;
}

/**
 * ⭐ *Also on Twitch*, offered (D10): the acting seat's linked Twitch
 * account moderates the Twitch channel the act concerns, and the person
 * has a Twitch id (a linked account or a relayed chatter). The act's node
 * names the channel when it is a relay chat; otherwise it is the featured
 * program's Twitch channel.
 */
export interface TwitchOffer {
  /** The channel's login, or its id when no login is known — for the question. */
  channel: string;
  /** What Twitch will be asked: a timeout or a ban. */
  as: 'timeout' | 'ban';
}

/**
 * ⭐ One relayed line from an external chatter, asked at the relay's intake
 * (D2 for a speaker with no body). `subjectKey` is the account a linked
 * chatter answers for, else `twitch:<id>` (`kick:<id>` …).
 */
export interface ExternalAsk {
  service: 'twitch' | 'youtube' | 'kick';
  externalId: string;
  /** Their login on the platform — how a seat names an unlinked chatter. */
  login: string;
  /** Their display name, for automod's flag. */
  display: string;
  subjectKey: string;
  /** `relay:<service>:<channel key>`. */
  node: string;
  /** The words for it (`bobalu's Twitch chat`), for a notice. */
  where: string;
  text: string;
}

/** A recorded act or amendment. */
export interface ActDone {
  ok: true;
  /** The entry just written. */
  entry: number;
  act: ModerationAct;
  class: SanctionClass;
  /** When it ends (moderation-clock ms), or null when permanent. */
  until: number | null;
  /** True when a non-judge's length was cut to the backstop. */
  clamped: boolean;
  /** The seat's words (`the High Constable`). */
  seat: string;
  node: string;
  /** Who it was aimed at, in the words typed or the line's — for the acting seat's own reply. */
  name: string | null;
  /** The line the public log shows for it. */
  publicLine: string;
  /** How long it was entered for, in words (`1 day`, `2 weeks`, `permanently`). */
  length: string;
  /** Whether the person was told at once — a body of theirs is in the world; otherwise at their next sign-in. */
  told: boolean;
  /** For a ban: what the seat is shown with it (D20). */
  evidence?: BanEvidence;
  /** *Also on Twitch*: whether it was asked, and whether Twitch took it (D10). */
  twitch?: { called: boolean; ok: boolean };
  /**
   * ⭐ With `propose`: the case filed on this act (court D4) — its number,
   * and the sentence asked for in the words the seat is told (`30 days`).
   */
  case?: { number: number; proposed: string };
}

/**
 * ⭐ What a seat sees of a person before (an account or network ban) or
 * with (a character or place ban) the act (D20). ⛔ Never an address and
 * never who reported them: an address is `account_addresses`', which no
 * Api returns.
 */
export interface BanEvidence {
  /** The words the seat typed for them. */
  name: string;
  /** How long ago the character was made, or null when there is no mark of it. */
  characterAge: string | null;
  /** How long ago the account was made, or null (an external chatter). */
  accountAge: string | null;
  /** Acts on the account already inside the seat's reach. */
  priorEntries: number;
  /** Those acts by kind (`mute ×2`). */
  priorActs: string[];
  /**
   * From {@link ModerationApi.evidence}: whether the seat must say yes
   * before the ban lands — an account or network ban (D20). Absent on an
   * act's answer.
   */
  confirm?: boolean;
}

export type ActAnswer = ActDone | Refusal;

/**
 * An amendment: lift the act, move its end (null = permanent), cite a rule,
 * add to its length (`extend: '1h'`) or give it a new length from when it
 * was recorded (`span: '30m'`).
 */
export interface AmendChange {
  lift?: true;
  until?: number | null;
  rule?: number;
  extend?: string;
  span?: string;
}

/** What `report` is asked to file. */
export interface FileRequest {
  /** Who, by name as typed (D4), or the line (`--msg`), resolved on the reporter's own screen. */
  who?: string;
  line?: { commandId: string } | null;
  /** The conduct code rule the report cites. */
  rule?: number | null;
  note?: string | null;
}

/** A report filed. */
export interface FileDone {
  ok: true;
  /** The entry just written. */
  entry: number;
  /** How many delivered lines were copied as its evidence. */
  evidence: number;
}

export type FileAnswer = FileDone | Refusal;

/**
 * How a seat handles a report or a flag (`resolve`): close it, call an
 * automod flag a false positive, or release the line an automod flood flag
 * held (it runs again as its speaker).
 */
export type Resolution = 'dismiss' | 'false-positive' | 'release';

/** A resolution recorded. */
export interface ResolveDone {
  ok: true;
  /** The entry just written. */
  entry: number;
  /** The report or flag it closes. */
  refers: number;
  resolution: Resolution;
  /** For a release: whether the line ran again (its speaker was in the world). */
  rerun?: boolean;
}

export type ResolveAnswer = ResolveDone | Refusal;

/**
 * ⭐ What automod is told about one expression (D16), by the body that is
 * making it — the parts it reads and nothing else.
 */
export interface AutomodAsk {
  /** The bytes typed, or null when every byte is authored (links and repeats read these). */
  text: string | null;
  /** When the account was made (real ms), or null when there is no account record. */
  accountCreatedAt: number | null;
  /** The producer's words for where it lands, for the refusal. */
  where?: string;
  /**
   * The host's filter refused this line: count it toward the
   * repeated-attempts flag, and ask nothing else.
   */
  filtered?: boolean;
}

/** A dial tuned (`tune`). */
export interface TuneDone {
  ok: true;
  /** The `tune` entry written. */
  entry: number;
  /** The dial, without its `moderation.automod.` prefix. */
  key: string;
  from: string;
  /** What it reads now. */
  to: string;
  /** True when it was handed back to its setting. */
  toSetting: boolean;
}

export type TuneAnswer = TuneDone | Refusal;

/**
 * ⭐ One row of the queue a seat works — a report or a flag inside its
 * reach. ⛔ It never names who filed a report.
 */
export interface QueueRow {
  entry: number;
  at: number;
  kind: 'report' | 'flag';
  /**
   * Who it is about, by the name their character carries (or `someone`) —
   * for a flag on a home, *a home (Wren's)*.
   */
  about: string;
  /** Where it landed, in words. */
  where: string;
  /**
   * Where it came from, as the queue's line says it: where it landed
   * (`in Help`) — or, for a flag on a home, which landed nowhere anyone
   * speaks, the check that filed it (`the host filter`).
   */
  whence: string;
  rule: number | null;
  /** The filer's note (a report) or the check's (a flag). */
  note: string | null;
  /** True until an act or a resolution refers to it. */
  open: boolean;
  /** For an automod flood flag: the command the person typed, held for a seat to release. */
  held: string | null;
  /** The lines its reporter was delivered, copied at filing. */
  evidence: Array<{ at: number; topic: string; body: string }>;
}

/** The three reads of the record. */
export type HistoryView = 'public' | 'mine' | 'reach';

/**
 * ⭐ One row of any read of the record — and the only shape a read
 * returns. It carries no subject, character, actor, note, evidence or
 * address, by construction.
 */
export interface LogRow {
  entry: number;
  at: number;
  /**
   * The act — or an override of automod: a release, a false positive, a
   * dismissal, a tune — or the court's entry on an act (`court`: a plea, a
   * verdict, a lapse).
   */
  act: ModerationAct | Resolution | 'tune' | 'court';
  seat: string;
  rule: number | null;
  node: string;
  until: number | null;
  class: SanctionClass;
  lifted: boolean;
  line: string;
  /** The day it was entered, as the log's sentence form says it (`5 Dec`, UTC). */
  day: string;
  /**
   * The court's entry (`act: 'court'`): the case and how it ended — a
   * number and a word, never the person (conduct rule 4); null on every
   * other row.
   */
  court: { case: number; outcome: CourtOutcome } | null;
}

/**
 * ⭐ One moderation act as the court reads it (court: `holdFacts`) — what a
 * case is about. Account-keyed, so gated to the court as the person-naming
 * reads are (D25).
 */
export interface HoldFacts {
  entry: number;
  /** The record row's kind: an `act`, or something a case cannot be about. */
  kind: string;
  act: ModerationAct | null;
  /** The node's key, and the words for it (`help`, `the plaza`). */
  node: string;
  where: string;
  rule: number | null;
  /** The seat's words (`a constable`), and the stored seat. */
  seat: string;
  seatRef: ModerationSeatRef | null;
  /** Who acted — the record's `actorPlayerId`. */
  moderator: string;
  /** The account the act fell on (`account:<userId>` …), the character, and what it is called. */
  subjectKey: string;
  playerId: string | null;
  handle: string;
  /** When it was recorded, and when it ends now (null: permanent) — moderation-clock ms. */
  at: number;
  until: number | null;
  /** A restriction, not lifted, not yet ended. */
  inForce: boolean;
  lifted: boolean;
  class: SanctionClass;
  level: BanLevel | null;
  /**
   * With `evidence`: the lines the act cited — its report's evidence, else
   * the lines ending at its cited line from the ACTING person's own
   * delivered frames (court G4). Empty when it cited none.
   */
  evidence: ModerationEvidence[];
  /** Is the acting person the one the act fell on (any character of the account, or at the sign-in screen)? */
  mine: boolean;
}

/** ⭐ What the court enters on an act (court D2): a plea, a verdict or a lapse. */
export interface CourtEntry {
  /** The case it decides, and the court's jurisdiction path (the entry's seat). */
  case: number;
  court: string;
  outcome: CourtOutcome;
  /** Who entered it — a juror's identity path; null for the clerk (a plea, a lapse). */
  by: string | null;
  /** The change to the act: a lift, a new end, and — the court only — a sentence's class and level. */
  change?: { lift?: true; until?: number | null; class?: SanctionClass; level?: BanLevel } | null;
}

/**
 * Whether a resolving entry has become final (standing D14): it `stands`,
 * it was `lifted`, or it is `pending` — a hold still in force.
 */
export type Finality = 'stands' | 'lifted' | 'pending';

/**
 * How a resolving entry stood (standing W9 — moderation pay's receipt):
 * a hold that ended with no case over it (`unchallenged`); the court's
 * outcome on a case (`pleaded` · `upheld` · `varied` · `lapsed`); a report
 * answered without an act (`dismissed` · `false-positive` · `released`), a
 * node's `mode`, or an act that stood `at-once` (a delete, an eject, a
 * sentence); else `lifted` or still `pending`. Never who, never why.
 */
export type HowStood =
  | 'unchallenged'
  | 'pleaded'
  | 'upheld'
  | 'varied'
  | 'lapsed'
  | 'dismissed'
  | 'false-positive'
  | 'released'
  | 'mode'
  | 'at-once'
  | 'lifted'
  | 'pending';

/** A court entry recorded: its entry number, and the act as it now stands. */
export interface CourtEntered {
  entry: number;
  until: number | null;
  class: SanctionClass;
}

/** One rule of the conduct code. Numbers are never reused. */
export interface ConductRule {
  number: number;
  title: string;
  text: string;
  added?: string;
  retired?: true;
}

/** The conduct code, as read from its document. */
export interface ConductCode {
  path: string;
  title: string;
  version: string;
  status: string;
  applies: string;
  preamble: string;
  rules: ConductRule[];
  notCovered: string;
  enforcement: string;
}

/** ⭐ The network boundary — see `SecurityPolicies.NetworkBoundary`. */
const FromNetworkBoundary = SecurityPolicies.NetworkBoundary;

/** The relay's intake (`StreamLogic`) asks about an external chatter's line (D10). */
const FromStreamLogic = SecurityPolicies.FromModule('/platform/idea/api/StreamLogic#StreamLogic');

/** The court reads and enters on the record (court D2) — its logic singleton only. */
const FromCourtLogic = SecurityPolicies.FromModule('/platform/idea/api/CourtLogic#CourtLogic');

/** The document read rule asks whether a home is under inspection (privacy-holes D12) — its logic singleton only. */
const FromAccessLogic = SecurityPolicies.FromModule('/platform/idea/api/AccessLogic#AccessLogic');

/** The document store's write files a screening flag (privacy-holes D13) — its logic singleton only. */
const FromDocumentLogic = SecurityPolicies.FromModule('/platform/idea/api/DocumentLogic#DocumentLogic');

/** The sign-in screen asks it of a guest's address (the guest door, D7). */
const FromLogin = SecurityPolicies.FromModule('/platform/idea/Login');

/** An access token's door asks the same question of the account it names (the MCP build, D3). */
const FromAccessTokenLogic = SecurityPolicies.FromModule('/platform/idea/api/AccessTokenLogic#AccessTokenLogic');

/**
 * A body asks about ITSELF: the caller composes `CitizenMixin` and the
 * id it names is its own (`Avatar.enter`, the `onMoved` witness).
 */
const FromTheBodyItself = SecurityPolicies.FromMixin(Mixins.Citizen, {
  where: (caller, _target, _method, args) => (caller as Stuff).stuffId === args[0],
});

/**
 * A body asks about ITS OWN line: the caller composes `CitizenMixin` and
 * the subject it names is the one it answers for — so nobody can run up
 * another person's flood count or filter flags.
 */
const FromTheSpeakerItself = SecurityPolicies.FromMixin(Mixins.Citizen, {
  where: (caller, _target, _method, args) =>
    MixinApi.isCitizen(caller as Stuff) &&
    (caller as Stuff & { moderationSubject(): ModerationSubject }).moderationSubject().key ===
      (args[1] as ModerationSubject | undefined)?.key,
});

/**
 * A body asks about the account IT answers for: the caller composes
 * `CitizenMixin` and the subject key it names is its own (the acts in
 * force it reads before a line leaves, a crossing, the notices it is owed;
 * the warm at `Avatar.enter`). ⛔ Never another person's acts.
 */
const FromTheSubjectItself = SecurityPolicies.FromMixin(Mixins.Citizen, {
  where: (caller, _target, _method, args) =>
    MixinApi.isCitizen(caller as Stuff) &&
    (caller as Stuff & { moderationSubject(): ModerationSubject }).moderationSubject().key === args[0],
});

/**
 * A player's own lists (`contacts ignore` · `contacts block`, D9/D25):
 * the only callers of the who-is-this reads, which answer as the acting
 * player knows the person.
 */
const FromPersonalLists = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/platform/idea/cmd/social/people/contacts/ContactsIgnoreController'),
  SecurityPolicies.FromModule('/platform/idea/cmd/social/people/contacts/ContactsBlockController'),
);

const LOGIC_PATH = '/platform/idea/api/moderation';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/ModerationLogic', import.meta.url),
);

/** Resolve the HMR-able ModerationLogic singleton (sync). */
function logic(): ModerationLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(LOGIC_CLASS_FILE, 'ModerationLogic') as
        | typeof ModerationLogic
        | null) ?? ModerationLogic)(),
  );
}

export class ModerationApi {
  /**
   * ⭐ Record an act by the seat that is acting: refused unless one of the
   * actor's grants lists the act (and the ban level) and reaches the node;
   * a sentence is refused unless the actor is the judge; a non-judge's
   * length is clamped to the two-week backstop and the answer says so.
   * A cited rule must exist in the conduct code.
   */
  public static act(request: ActRequest): Promise<ActAnswer> {
    return logic().act(request);
  }

  /**
   * Change an act by appending to the record — never an edit: lift it,
   * move its end, or cite its rule (inside the cite window only).
   */
  public static amend(entry: number, change: AmendChange): Promise<ActAnswer> {
    return logic().amend(entry, change);
  }

  /**
   * The record, read three ways: `public` (anyone — every act, never the
   * person), `mine` (the acts on the acting person's own account) and
   * `reach` (the acts inside the acting seat's reach). Newest first, fifty
   * to a page.
   */
  public static history(view: HistoryView, page = 0, before?: number): Promise<LogRow[]> {
    return logic().history(view, page, before);
  }

  /**
   * ⭐ File a report (D14): it copies, from the reporter's OWN delivered
   * frames, up to `moderation.report.evidenceLines` lines ending at the
   * reported line — their consent to disclose; nothing undelivered is ever
   * evidence — and records the reporter, whom no read returns. (An act on
   * you is contested in the court — `CourtApi.contest` — never appealed
   * here: the appeal retired into the court.)
   */
  public static report(request: FileRequest): Promise<FileAnswer> {
    return logic().report(request);
  }

  /**
   * The queue a seat works: the reports and flags inside its
   * reach that no act or resolution has answered, newest first. With
   * `entry`, that one entry — open or not — when it is in reach.
   */
  public static queue(opts: { entry?: number } = {}): Promise<QueueRow[] | Refusal> {
    return logic().queue(opts);
  }

  /**
   * Close a report or a flag without an act: `dismiss`, `false-positive`
   * (an automod flag that was wrong), or `release` (an automod flood flag's
   * held line runs again as its speaker, past automod once, if they are in
   * the world). Appended, never an edit.
   */
  public static resolve(entry: number, how: Resolution): Promise<ResolveAnswer> {
    return logic().resolve(entry, how);
  }

  /** The conduct code, read by path (`moderation.conductPath`), or null before it is installed. */
  public static conduct(): Promise<ConductCode | null> {
    return logic().conduct();
  }

  /**
   * Who a player's `words` name, for their own lists (D25): a character
   * name → that character's account, named back in the words typed (D4).
   * ⛔ A platform login (`twitch:` / `kick:`) is refused
   * (`list-no-platform-login`) — it would tell any player which character
   * a stream account is. Reads accounts, never belief — resolving someone
   * here makes no character recognize them.
   */
  @CallSecurity(FromPersonalLists)
  public static resolveSubject(words: string): Promise<ModerationSubject | Refusal> {
    return logic().resolveSubject(words);
  }

  /**
   * Who said the line a command composed (its `commandId`, read off the
   * gutter of the acting player's screen), for their own lists (D25): the
   * speaker's account, named as THIS player knows them. A line that did
   * not tell the player who spoke — signed anonymously, or a speaker they
   * do not recognize or who is disguised — is refused
   * (`list-speaker-unknown`); a line the act ring no longer holds, or an
   * NPC's, `list-no-such-line`.
   */
  @CallSecurity(FromPersonalLists)
  public static subjectOfLine(commandId: string): ModerationSubject | Refusal {
    return logic().subjectOfLine(commandId);
  }

  /**
   * ⭐ The evidence a ban is confirmed on (D20), BEFORE it lands: every
   * check `act` would refuse on — who, where, the grant, the judge — runs
   * first, so a seat that may not enter the ban is refused and never asked
   * to confirm. `confirm` says whether this ban asks for a yes at all.
   */
  public static evidence(request: ActRequest): Promise<BanEvidence | Refusal> {
    return logic().evidence(request);
  }

  /**
   * ⭐ The door (D8): may this account — and, at `play`, this character —
   * come in? An account or network ban at the realm refuses the account
   * (the notice, no roster, only the court — `court plead` / `court contest`); a character's realm ban
   * refuses that character. An access token's door asks it too: a banned
   * account's token admits nothing.
   *
   * @nothing no realm ban in force holds them.
   */
  @CallSecurity(SecurityPolicies.AnyOf(FromLogin, FromAccessTokenLogic))
  public static entryRefusal(subjectKey: string, playerId: string | null): Promise<Refusal | null> {
    return logic().entryRefusal(subjectKey, playerId);
  }

  /**
   * ⭐ Does the ACTING person's seat reach the node `nodeKey` (a channel's
   * `channel:<path>`) — the reach question every act asks, asked alone
   * (forums D19): who besides a channel's holder may pin a line in it or
   * call it whole (`@here`, `@channel`) — and who besides a board's holder
   * may remove a post on it (`forum remove`, ruling G4). False with no seat.
   */
  @CallSecurity(
    SecurityPolicies.AnyOf(
      SecurityPolicies.FromModule('/platform/idea/catalogue/ChannelCatalogue'),
      SecurityPolicies.FromModule('/platform/idea/api/ForumsLogic#ForumsLogic'),
    ),
  )
  public static reaches(nodeKey: string): Promise<boolean> {
    return logic().reaches(nodeKey);
  }

  /**
   * Does this body (by its own `stuffId`) hold any seat that may moderate —
   * an appointed seat whose position carries `moderates`, or a chair held
   * ex officio? What the line menu's **Moderate** item reads; every act is
   * gated on the seat again. The subject logic asks it too: only somebody
   * with a seat can be inspecting a home, so only they are asked about every
   * home (sweep-2 K18).
   */
  @CallSecurity(
    SecurityPolicies.AnyOf(
      FromTheBodyItself,
      SecurityPolicies.FromModule('/platform/idea/api/SubjectLogic#SubjectLogic'),
    ),
  )
  public static moderates(bodyId: string): Promise<boolean> {
    return logic().moderates(bodyId);
  }

  /**
   * ⭐ The arrival side of the place ban: a body (by its own `stuffId`) that
   * came to stand where a ban holds it — by any way but a walk, which its
   * own `beforeTraverse` refused — is put out again, told why.
   */
  @CallSecurity(FromTheBodyItself)
  public static enforcePlaceBan(bodyId: string): Promise<void> {
    return logic().enforcePlaceBan(bodyId);
  }

  /**
   * Note the address an account signed up from (once) or last signed in
   * from (D7) — the only write of `account_addresses`. ⛔ No read of it is
   * an Api: the operator's read is a script.
   */
  @CallSecurity(FromNetworkBoundary)
  public static noteAddress(userId: string, when: 'signup' | 'signin', address: string | undefined): Promise<void> {
    return logic().noteAddress(userId, when, address);
  }

  /**
   * ⭐ May a NEW account — or a guest — be made from this address? Refused
   * while a network ban holding it is in force; never asked of an account
   * that already exists (D7).
   *
   * @nothing no address, or no ban in force holds it.
   */
  @CallSecurity(SecurityPolicies.AnyOf(FromNetworkBoundary, FromLogin))
  public static signupRefusal(address: string | undefined): Promise<Refusal | null> {
    return logic().signupRefusal(address);
  }

  /**
   * ⭐ May the acting seat ALSO enter this act on Twitch (D10)? Every check
   * `act` would refuse on runs first; then: a mute or ban of a person with
   * a Twitch id, and the seat's own linked Twitch account moderates the
   * channel — Helix *Get Moderated Channels* with the seat's own token
   * (`user:read:moderated_channels`), cached `moderation.twitch.modCacheS`.
   * When Twitch will not say (no scope, an error) nothing is offered.
   *
   * @nothing it is not offered — the act lands in the game only.
   */
  public static twitchOffer(request: ActRequest): Promise<TwitchOffer | null> {
    return logic().twitchOffer(request);
  }

  /**
   * ⭐ The relay's intake asks for an external chatter (D2, D10): the
   * host's filter, then the acts in force on the chatter (their account
   * when linked, else their platform id) that cover the relay chat, the
   * chat's mode, and automod. A refused line is not relayed — nobody, the
   * overlay included, receives it. Also remembers an unlinked chatter's
   * login so a seat can name them.
   *
   * @nothing the line is admitted.
   */
  @CallSecurity(FromStreamLogic)
  public static admitExternal(ask: ExternalAsk): Promise<Refusal | null> {
    return logic().admitExternal(ask);
  }

  /**
   * ⭐ Relayed lines the PLATFORM removed (D10) — its delete, or its ban
   * clearing a chatter: each is replaced with *removed by a moderator* in
   * every tuned player's record (the relay tells the live screens and overlays). Written
   * to no moderation record (the act was the platform's).
   */
  @CallSecurity(FromStreamLogic)
  public static retractRelayed(relayIds: readonly string[]): Promise<number> {
    return logic().retractRelayed(relayIds);
  }

  /** Load a subject's acts from the record into the live cache (load on use) — a body, for its own account. */
  @CallSecurity(FromTheSubjectItself)
  public static warm(subjectKey: string): Promise<void> {
    return logic().warm(subjectKey);
  }

  /** A warmed subject's acts in force now, on the moderation clock — a body, for its own account. */
  @CallSecurity(FromTheSubjectItself)
  public static activeSanctions(subjectKey: string): readonly Sanction[] {
    return logic().activeSanctions(subjectKey);
  }

  /**
   * ⭐ The node's say on one expression (D2's third question): a node in
   * emote-only refuses `typed` words; a slowed node refuses a person's line
   * inside its wait — and starts the wait again for a line it admits.
   * `where` is the producer's words for the node, for the refusal.
   *
   * @nothing no node mode in force covers the node, or the line is admitted.
   */
  public static modeRefusal(subjectKey: string, nodeKey: string, typed: boolean, where?: string): Refusal | null {
    return logic().modeRefusal(subjectKey, nodeKey, typed, where);
  }

  /**
   * ⭐ The host's filter (D12; moderation-slate § 25): does `text` say one
   * of the host's words — whole words and their common evasions (spacing,
   * symbols, look-alike letters), never a word that merely contains one?
   * The plain refusal, else null. Pure: it counts nothing. The list is the
   * operator's file (`HOST_FILTER_FILE`); no verb reads or writes it and no
   * seat can change it.
   *
   * @nothing it says none of the host's words, or the operator set no list.
   */
  public static hostFilterRefusal(text: string): Refusal | null {
    return logic().hostFilterRefusal(text);
  }

  /**
   * ⭐ Is a seat the ACTING person sits in inspecting the home
   * `/home/<homeKey>` now (privacy-holes D12)? An `inspect` act in force on
   * that home, entered from a seat of an organization the actor holds a
   * moderating seat in. Asked by the document read rule only, after every
   * other leg has failed; the member may be signed out.
   */
  @CallSecurity(FromAccessLogic)
  public static inspecting(homeKey: string): Promise<boolean> {
    return logic().inspecting(homeKey);
  }

  /**
   * ⭐ Screening (privacy-holes D13): a person's save into `/home/<homeKey>`
   * said one of the host's words. Files one automod flag on the home —
   * unless one is still open — and never refuses the write, which has
   * already landed. The document store's write only.
   */
  @CallSecurity(FromDocumentLogic)
  public static flagHomeWrite(homeKey: string): Promise<void> {
    return logic().flagHomeWrite(homeKey);
  }

  /**
   * ⭐ Automod's say on one of the speaker's OWN lines at `nodeKey` (D2's fourth
   * question; D16): a slow hold in force, a first-hour account's link, a
   * burst or the same line again — slowed, the line kept for a seat to
   * release — and, for a line it admits, the node's circuit breaker.
   * Everything else automod notices is flagged, never hidden. With
   * `filtered`, the host's filter refused the line and it is only counted
   * (three inside the window write a flag).
   *
   * @nothing the line is admitted.
   */
  @CallSecurity(FromTheSpeakerItself)
  public static automodRefusal(nodeKey: string, subject: ModerationSubject, ask: AutomodAsk): Refusal | null {
    return logic().automodRefusal(nodeKey, subject, ask);
  }

  /**
   * ⭐ Move one of automod's numeric dials inside its bounds
   * (`moderation.automod.bounds`) — a logged `tune` entry the dial reads
   * from then on, over the setting; `setting` as the value hands it back. A
   * seat whose grant may mute and reaches the realm.
   */
  public static tune(key: string, value: string): Promise<TuneAnswer> {
    return logic().tune(key, value);
  }

  /**
   * ⭐ One act as the court reads it (court): what it was, where, under which
   * rule, by which seat, on whom, and whether it is in force now — and, with
   * `evidence`, the lines it cited (G4). Refused when the entry is not in
   * the record.
   */
  @CallSecurity(FromCourtLogic)
  public static holdFacts(entry: number, opts: { evidence?: boolean } = {}): Promise<HoldFacts | Refusal> {
    return logic().holdFacts(entry, opts);
  }

  /**
   * ⭐ The court's entry on an act (court D2): a `court` row that refers to
   * it, folded with it exactly as an amendment — and, unlike any seat's
   * amendment, it may make the hold a sentence at a wider level. Re-warms
   * the subject; a network level holds the addresses; the person is told
   * and the act enforced as when it was recorded.
   */
  @CallSecurity(FromCourtLogic)
  public static enterCourt(entry: number, outcome: CourtEntry): Promise<CourtEntered> {
    return logic().enterCourt(entry, outcome);
  }

  /**
   * ⭐ Whether each resolving entry has become final (standing D14) — a
   * derived read of the record and the court's outcomes at the moderation
   * clock: a hold that ended unchallenged, or a case pleaded, upheld,
   * varied or lapsed, `stands`; a lifted act is `lifted`; a hold still in
   * force is `pending`. The standing ledger's reconcile-on-read is its one
   * reader.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/StandingLogic#StandingLogic'))
  public static finalityOf(entries: readonly number[]): Promise<Record<number, Finality>> {
    return logic().finalityOf(entries);
  }

  /**
   * How each resolving entry stood (standing W9) — the same derived read
   * as {@link ModerationApi.finalityOf}, told by kind: a hold that ended
   * unchallenged, the court's outcome, a dismissal and the rest. Counts
   * are all a reader makes of it; moderation pay's receipt is its one
   * reader.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/StandingLogic#StandingLogic'))
  public static howStoodOf(entries: readonly number[]): Promise<Record<number, HowStood>> {
    return logic().howStoodOf(entries);
  }

  /** `10m` · `2h` · `7d` · `2w` → ms; `permanent`; null when it is not a length. */
  public static parseDuration(text: string): number | 'permanent' | null {
    return logic().parseDuration(text);
  }

  /** The moderation clock — real time (and the test world's offset). */
  public static now(): number {
    return logic().now();
  }

  /**
   * TEST-ONLY: run the moderation clock `ms` ahead of the wall clock, so a
   * ten-minute mute can be seen to end (the sanction clock). In a test
   * world the offset is also written to the setting
   * `moderation.testClockOffset` when the acting person may set it (the
   * Prime Minister), so it survives a restart;
   * the answer says whether it was. Outside a test world the setting is
   * never read.
   */
  @TestOnly('Wait for the act to end on the real clock.')
  public static setClockOffsetForTest(ms: number): Promise<{ persisted: boolean }> {
    return logic().setClockOffset(ms);
  }
}

SecurityApi.decorateApiClass(ModerationApi);
