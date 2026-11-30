/**
 * ModerationApi — the realm's enforcement surface (moderation-go-live N7):
 * the acts (delete · mute · emote-only · eject · ban), the append-only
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
 * The operator, as judge, is the only one who enters a sentence; for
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
import { TestOnly } from '../lib/security/decorators';
import type { Refusal } from '../lib/errors';
import { ModerationLogic } from '../platform/idea/api/ModerationLogic';
import type {
  BanLevel,
  ModerationAct,
  ModerationSubject,
  SanctionClass,
  Sanction,
} from '../lib/moderation/Sanction';

export type { ModerationSubject, ModerationAct, BanLevel, SanctionClass };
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
  /** The entry this act answers (a report), when the way in was one. */
  refers?: number | null;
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
  /** For a ban: what the seat is shown with it (D20). */
  evidence?: BanEvidence;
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
  act: ModerationAct;
  seat: string;
  rule: number | null;
  node: string;
  until: number | null;
  class: SanctionClass;
  lifted: boolean;
  line: string;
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
  public static history(view: HistoryView, page = 0): Promise<LogRow[]> {
    return logic().history(view, page);
  }

  /** The conduct code, read by path (`moderation.conductPath`), or null before it is installed. */
  public static conduct(): Promise<ConductCode | null> {
    return logic().conduct();
  }

  /**
   * Who `words` names: `twitch:<login>` / `kick:<login>` → the linked
   * account; a character name → that character's account. Reads accounts,
   * never belief — resolving someone here makes no character recognize them.
   */
  public static resolveSubject(words: string): Promise<ModerationSubject | Refusal> {
    return logic().resolveSubject(words);
  }

  /**
   * ⭐ The evidence a ban is confirmed on (D20), BEFORE it lands: every
   * check `act` would refuse on — who, where, the grant, the judge — runs
   * first, so a seat that may not enter the ban is refused and never asked
   * to confirm.
   */
  public static evidence(request: ActRequest): Promise<BanEvidence | Refusal> {
    return logic().evidence(request);
  }

  /**
   * ⭐ The door (D8): may this account — and, at `play`, this character —
   * come in? An account or network ban at the realm refuses the account
   * (the notice, no roster, only `appeal`); a character's realm ban
   * refuses that character.
   *
   * @nothing no realm ban in force holds them.
   */
  public static entryRefusal(subjectKey: string, playerId: string | null): Promise<Refusal | null> {
    return logic().entryRefusal(subjectKey, playerId);
  }

  /**
   * ⭐ The arrival side of the place ban: a body (by its own `stuffId`) that
   * came to stand where a ban holds it — by any way but a walk, which its
   * own `beforeTraverse` refused — is put out again, told why.
   */
  public static enforcePlaceBan(bodyId: string): Promise<void> {
    return logic().enforcePlaceBan(bodyId);
  }

  /**
   * Note the address an account signed up from (once) or last signed in
   * from (D7) — the only write of `account_addresses`. ⛔ No read of it is
   * an Api: the operator's read is a script.
   */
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
  public static signupRefusal(address: string | undefined): Promise<Refusal | null> {
    return logic().signupRefusal(address);
  }

  /** Load a subject's acts from the record into the live cache (load on use). */
  public static warm(subjectKey: string): Promise<void> {
    return logic().warm(subjectKey);
  }

  /** A warmed subject's acts in force now, on the moderation clock. */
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
   * Prime Minister — the founder by default), so it survives a restart;
   * the answer says whether it was. Outside a test world the setting is
   * never read.
   */
  @TestOnly('Wait for the act to end on the real clock.')
  public static setClockOffsetForTest(ms: number): Promise<{ persisted: boolean }> {
    return logic().setClockOffset(ms);
  }
}

SecurityApi.decorateApiClass(ModerationApi);
