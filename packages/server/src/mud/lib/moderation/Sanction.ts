/**
 * Sanction — **one moderation act folded with its amendments**, and the
 * vocabularies the moderation record speaks.
 *
 * The record (`moderation_events`) is append-only: an act is one row and
 * every later change to it — a lift, a new end, a citation — is another row
 * that `refers` to it. A `Sanction` is the read of the two together: what
 * the act is NOW. It is derived, never stored, and it is evaluated against
 * a clock at every read — nothing is scheduled to lift anything
 * (moderation-go-live D3): a mute ends because its `until` passed.
 *
 * ⭐ **A node's mode is a sanction on everyone there** (moderation-go-live
 * W2): a `mode` row — a place or channel put in emote-only, or slowed — is
 * folded the same way, has no subject, and covers every speaker at its
 * node. `isMode()` tells the two apart.
 *
 * ⭐ **Holds and sentences** (moderation-slate § 14a). Every act is classed
 * when it is recorded: a *hold* ends itself and never outlives the
 * backstop; a *sentence* is entered only by a jury. The
 * class is a fact of the row, read here.
 *
 * Module category: a named value object (with the subsystem's closed
 * vocabularies). Built by `ModerationLogic` from record rows.
 */

import { Refusal } from '../errors';
import { ModerationNode } from './ModerationNode';
import type { ModerationEventFields, ModerationSeatRef } from './ModerationEvent';

/**
 * ⛔ What a moderation act can be. Closed by design: every word is a
 * mechanism the kernel implements (the mute is the speaker's own refusal,
 * the eject is a walk, the ban is the mover's refusal, the inspection is a
 * home's read opened to a seat), so a word a pack added would do nothing.
 * `emote-only` is the lightest mute and `slow` is the automod's self-ending
 * hold; neither is granted separately.
 *
 * ⭐ `inspect` (privacy-holes D12) opens one member's home to the acting
 * seat's organization for a time, with a cause: it restricts nothing the
 * person does, and stands like a hold — so every enforcement switch passes
 * it through, and the document read asks `ModerationApi.inspecting`.
 */
export const MODERATION_ACTS = ['delete', 'mute', 'emote-only', 'eject', 'ban', 'slow', 'inspect'] as const;
export type ModerationAct = (typeof MODERATION_ACTS)[number];

/**
 * ⛔ The acts a seat may be granted (`Position.moderates.acts`). `mute`
 * grants `emote-only` too — the lighter hold of the same act.
 */
export const GRANTABLE_ACTS = ['delete', 'mute', 'eject', 'ban', 'inspect'] as const;
export type GrantableAct = (typeof GRANTABLE_ACTS)[number];

/**
 * ⛔ The levels a ban acts at, chosen by what it costs the offender
 * (moderation-slate § 8): one character, the whole account, or the
 * account and any new account from its address.
 */
export const BAN_LEVELS = ['character', 'account', 'network'] as const;
export type BanLevel = (typeof BAN_LEVELS)[number];

/** A hold ends itself; a sentence is entered only by a jury. */
export type SanctionClass = 'hold' | 'sentence';

/**
 * Who an act is about: an account (`account:<userId>`), a guest principal
 * (`guest:<playerId>`) or an external chatter (`twitch:<id>` …), plus the
 * character it was aimed at, and the words the actor typed for them.
 */
export interface ModerationSubject {
  key: string;
  playerId: string | null;
  /** The name as typed or as the line showed it — never a belief read. */
  name: string;
}

/** One seat's moderation grant, as `ModerationLogic` reads it off a person's employments. */
export interface ModerationGrant {
  /** The organization's path. */
  organization: string;
  /** The position's key. */
  position: string;
  /** What the log calls the seat: the position's noun, else its label. */
  label: string;
  acts: readonly GrantableAct[];
  levels: readonly BanLevel[];
  /** True when held by virtue of the organization's appointing authority. */
  exOfficio: boolean;
}

/**
 * The acts that STAND — in force until they end — rather than happening
 * once. An inspection stands without restricting what the person does: it
 * opens their home's read (D12).
 */
const RESTRICTIONS: ReadonlySet<ModerationAct> = new Set(['mute', 'emote-only', 'ban', 'slow', 'inspect']);

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;

/** "10 minutes", "1 day", "2 weeks" — the largest whole unit that fits. */
function spanWords(ms: number): string {
  const units: Array<[number, string]> = [
    [WEEK, 'week'],
    [DAY, 'day'],
    [HOUR, 'hour'],
    [MINUTE, 'minute'],
    [1000, 'second'],
  ];
  for (const [size, word] of units) {
    if (ms >= size && ms % size === 0) {
      const n = ms / size;
      return `${n} ${word}${n === 1 ? '' : 's'}`;
    }
  }
  for (const [size, word] of units) {
    if (ms >= size) {
      const n = Math.round(ms / size);
      return `${n} ${word}${n === 1 ? '' : 's'}`;
    }
  }
  return 'a moment';
}

/**
 * When an act ends, as a notice says it to the person (UTC, the queue's
 * clock): *until 14:20* today, *until tomorrow 14:20*, else *until 7 Dec
 * 14:20*; *permanently* when it never ends.
 */
function untilWords(until: number | null, now: number): string {
  if (until === null) return 'permanently';
  const end = new Date(until);
  const clock = end.toISOString().slice(11, 16);
  const dayOf = (d: Date): number => Math.floor(d.getTime() / DAY);
  const days = dayOf(end) - dayOf(new Date(now));
  if (days <= 0) return `until ${clock}`;
  if (days === 1) return `until tomorrow ${clock}`;
  const month = end.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
  return `until ${end.getUTCDate()} ${month} ${clock}`;
}

/** A rule as the log and the notice say it. */
function ruleWords(rule: number | null): string {
  return rule === null ? 'uncited' : `rule ${rule}`;
}

/** The past tense the public log uses. */
const DID: Record<ModerationAct, string> = {
  delete: 'removed a line',
  mute: 'muted',
  'emote-only': 'held to emotes',
  eject: 'ejected',
  ban: 'banned',
  slow: 'slowed',
  inspect: 'opened to inspection',
};

/** The notice's reason row per act (the place ban vs the realm ban differ). */
function noticeReason(act: ModerationAct, node: ModerationNode, mode: boolean): string {
  if (mode) return act === 'slow' ? 'moderation-node-slow' : 'moderation-node-emote-only';
  switch (act) {
    case 'mute':
      return 'moderation-muted';
    case 'emote-only':
      return 'moderation-emote-only';
    case 'slow':
      return 'automod-slow';
    case 'ban':
      return node.kind() === 'realm' ? 'moderation-banned' : 'moderation-banned-here';
    case 'inspect':
      return 'moderation-inspected';
    default:
      return 'moderation-muted';
  }
}

export class Sanction {
  private readonly _entry: number;
  private readonly _act: ModerationAct;
  private readonly _subjectKey: string;
  private readonly _playerId: string | null;
  private _level: BanLevel | null;
  private _node: ModerationNode;
  private readonly _at: number;
  private _class: SanctionClass;
  private readonly _seat: ModerationSeatRef | null;
  private readonly _mode: boolean;
  private readonly _slowSeconds: number | null;
  private _until: number | null;
  private _rule: number | null;
  private _lifted = false;
  /** The act's stored note — an inspection's cause, told to the person (never in the public log). */
  private readonly _note: string | null;
  /** Whether the act removed a forum post rather than a chat line (forums, after W5). */
  private readonly _onPost: boolean;

  /**
   * Fold an act row with the amendment rows that refer to it, in entry
   * order — a seat's `amend` rows and the court's `court` rows alike (court
   * D2: one record, one fold, two writers). ⚠ Throws when `act` is not an
   * `act` or `mode` row — folding anything else is a defect in the caller.
   *
   * ⭐ Only a `court` row may move the class or the level: a verdict or a
   * plea makes a hold the sentence. A change to an account or network level
   * moves the node to the realm — *an account or network ban is realm-wide
   * by what it is*, the rule `act` applies when one is recorded.
   */
  constructor(act: ModerationEventFields, amendments: readonly ModerationEventFields[] = []) {
    if ((act.kind !== 'act' && act.kind !== 'mode') || !act.act) {
      throw new Error(`Sanction: entry ${act.n} is a '${act.kind}' row, not an act`);
    }
    this._mode = act.kind === 'mode';
    this._slowSeconds = act.slowSeconds ?? null;
    this._entry = act.n;
    this._act = act.act;
    this._subjectKey = act.subjectKey ?? '';
    this._playerId = act.playerId ?? null;
    this._level = act.level ?? null;
    this._node = new ModerationNode(act.node ?? 'realm');
    this._at = act.at;
    this._class = act.class ?? 'hold';
    this._seat = act.seat ?? null;
    this._until = act.until ?? null;
    this._rule = act.rule ?? null;
    this._note = act.note ?? null;
    this._onPost = typeof act.line?.entry === 'string' && act.line.entry !== '';
    const own = amendments
      .filter((a) => (a.kind === 'amend' || a.kind === 'court') && a.refers === act.n)
      .slice()
      .sort((a, b) => a.n - b.n);
    for (const a of own) {
      const change = a.change ?? {};
      if (change.lift) this._lifted = true;
      if (change.until !== undefined) this._until = change.until;
      if (change.rule !== undefined) this._rule = change.rule;
      if (a.kind !== 'court') continue;
      if (change.class !== undefined) this._class = change.class;
      if (change.level !== undefined) {
        this._level = change.level;
        if (change.level === 'account' || change.level === 'network') this._node = new ModerationNode('realm');
      }
    }
  }

  entry(): number {
    return this._entry;
  }

  act(): ModerationAct {
    return this._act;
  }

  subjectKey(): string {
    return this._subjectKey;
  }

  /** The character the act was aimed at, or null for an external chatter. */
  playerId(): string | null {
    return this._playerId;
  }

  level(): BanLevel | null {
    return this._level;
  }

  node(): ModerationNode {
    return this._node;
  }

  /** When it was recorded (real ms). */
  at(): number {
    return this._at;
  }

  /** When it ends (real ms), or null when permanent. */
  until(): number | null {
    return this._until;
  }

  isPermanent(): boolean {
    return this._until === null;
  }

  /** How long it was entered for, in words from when it was recorded (`1 day`), or `permanently`. */
  lengthWords(): string {
    return this._until === null ? 'permanently' : spanWords(Math.max(0, this._until - this._at));
  }

  isLifted(): boolean {
    return this._lifted;
  }

  /** The rule it cites, or null — *uncited*. */
  rule(): number | null {
    return this._rule;
  }

  /** A node's mode (everyone there), not an act on one person. */
  isMode(): boolean {
    return this._mode;
  }

  /** A slow mode's wait between one person's lines, in seconds; null for anything else. */
  slowSeconds(): number | null {
    return this._slowSeconds;
  }

  seat(): ModerationSeatRef | null {
    return this._seat;
  }

  /** The organization of the person's seat that took it; null for an automod's or the court's (D100). */
  seatOrganization(): string | null {
    const seat = this._seat;
    // The union's person arm is the one that carries `organization`.
    return seat !== null && 'organization' in seat ? seat.organization : null;
  }

  /** What the seat is called in a notice and the log. */
  seatLabel(): string {
    const seat = this._seat;
    if (seat === null) return 'a moderator';
    // An automod seat names its check, not a position.
    // A stored union, read by its discriminating field: an automod seat
    // names its check, the court's entry names the court, a person's seat
    // its label.
    if ((seat as { automod?: string }).automod !== undefined) return 'automod';
    if ((seat as { court?: string }).court !== undefined) return 'the court';
    return (seat as { label: string }).label;
  }

  /**
   * Hold or sentence — fixed when the act was recorded, and moved only by
   * the court (a plea or a verdict makes a hold the sentence).
   */
  classOf(): SanctionClass {
    return this._class;
  }

  /**
   * Does this act stand — in force until it ends? A mute, an emote-only
   * hold, a ban, a slow hold and an inspection do; a delete and an eject
   * happen once and are done. ⚠ An inspection stands without refusing
   * anything the person does: each reader of the acts in force asks which
   * act it is.
   */
  isRestriction(): boolean {
    return RESTRICTIONS.has(this._act);
  }

  /** ⭐ In force at `now` (real ms): a restriction, not lifted, not yet ended. */
  isActiveAt(now: number): boolean {
    if (!this.isRestriction() || this._lifted) return false;
    return this._until === null || now < this._until;
  }

  /** Does this act's node cover `node`? */
  covers(node: ModerationNode): boolean {
    return this._node.covers(node);
  }

  /**
   * ⭐ Does this act hold the character `playerId`? A character-level ban
   * holds only the character it was aimed at (moderation-slate § 8: the
   * level is what it costs the offender); every other act — a mute, an
   * account or network ban — holds every character of the account.
   */
  holdsCharacter(playerId: string | null): boolean {
    if (this._act !== 'ban' || this._level !== 'character' || this._playerId === null) return true;
    return playerId === this._playerId;
  }

  /**
   * ⭐ What the person is told — on the spot, and at the next login: what
   * was done, which rule, which seat, until when, and the entry to contest
   * in the court.
   * A refusal, because that is what it is when they next try.
   */
  noticeFor(now: number, where: string = this._node.label()): Refusal {
    const until = this._until;
    // A node's mode tells the speaker about the place, not about them.
    if (this._mode) {
      return this._act === 'slow'
        ? new Refusal(noticeReason(this._act, this._node, true), {
            where,
            seconds: this._slowSeconds ?? 1,
          })
        : new Refusal(noticeReason(this._act, this._node, true), { where });
    }
    // ⭐ An inspection tells its cause and when it ends by the clock (D12).
    if (this._act === 'inspect') {
      return new Refusal(noticeReason(this._act, this._node, false), {
        entry: this._entry,
        seat: this.seatLabel(),
        until: untilWords(until, now),
        cause: this._note ?? '',
      });
    }
    const left =
      until === null ? 'permanently' : `for ${spanWords(Math.max(1000, until - now))} more`;
    return new Refusal(noticeReason(this._act, this._node, false), {
      entry: this._entry,
      seat: this.seatLabel(),
      rule: ruleWords(this._rule),
      until: left,
      where,
      seconds: until === null ? 0 : Math.max(1, Math.ceil((until - now) / 1000)),
    });
  }

  /**
   * ⭐ The public log's line — seat, act, node, rule and duration, and
   * never the person: *the High Constable muted someone in Help under rule
   * 2 for 10 minutes*.
   */
  publicLine(where: string = this._node.label()): string {
    const span =
      this._until === null ? 'permanently' : `for ${spanWords(Math.max(0, this._until - this._at))}`;
    const once = !this.isRestriction();
    const cite = `under ${ruleWords(this._rule)}`.replace('under uncited', 'uncited');
    if (this._mode) {
      const lifted = this._lifted ? ' (lifted)' : '';
      const what =
        this._act === 'slow'
          ? `slowed ${where} to one line each per ${spanWords((this._slowSeconds ?? 1) * 1000)}`
          : `put ${where} in emote-only`;
      return `${this.seatLabel()} ${what} ${cite} ${span}${lifted}`;
    }
    // An inspection opens a place (a home, worded by its node), never "someone in" it.
    if (this._act === 'inspect') {
      const lifted = this._lifted ? ' (lifted)' : '';
      return `${this.seatLabel()} opened ${where} to inspection, ${cite} ${span}${lifted}`;
    }
    const object = this._act === 'delete' ? '' : ' someone';
    const head =
      this._act === 'emote-only'
        ? `${this.seatLabel()} held someone to emotes in ${where}`
        : `${this.seatLabel()} ${this._onPost ? 'removed a post' : DID[this._act]}${object} in ${where}`;
    const cited = `under ${ruleWords(this._rule)}`.replace('under uncited', 'uncited');
    const tail = this._lifted ? ' (lifted)' : '';
    return once ? `${head}, ${cited}${tail}` : `${head} ${cited} ${span}${tail}`;
  }
}
