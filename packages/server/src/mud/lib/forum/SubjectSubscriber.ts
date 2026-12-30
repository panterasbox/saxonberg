/**
 * SubjectSubscriberMixin — a person's own side of the forums and chat
 * (forums P2-a): their subscription per Subject (one entry per subscribed
 * Subject: a `follow` toggle plus a per-surface mute set; a stored follow
 * is also a follower record, written by the subject logic), their read
 * marks (place → ms, on the avatar), and the actor face for their inbox
 * and drafts — both kept under their home by their keepers (the social
 * and subject logic), not on the body.
 *
 * Storage is a typed keyed map (subject PATH → SubjectSubscription — the
 * floor build moved subjects to paths, D18),
 * persisted as a plain JSON object on the owner — the same structured-
 * value precedent as `ContactsMixin._contacts` / `AliasMixin.aliases`.
 * This replaces the earlier per-subject `PropertiedMixin` keys: the
 * subscription surface is expected to grow (notification prefs,
 * per-surface settings, digests), so it earns a typed home + method
 * contract now rather than an untyped property bag.
 *
 * The merge / default policy and the group-audience checks live on
 * `SubjectCatalogue`; this mixin is the raw keyed store it delegates to.
 */

import type { MixinConstructor, FieldMeta } from '../mixin';
import type { SubjectSurface } from './Subject';
import type Subject from './Subject';
import type { Stuff } from '../stuff/Stuff';
import type Entry from './Entry';
import type { VoteValue } from './Vote';
import type { ArgumentRelation } from '../../api/forums';
import type { BoardView, EntryHistory, EntryReactionSpec, ForumAnswer } from '../../api/forums';
import type { SubjectAnswer } from '../../api/subject';
import type { AdHocChannel } from '../social/AdHocChannel';
import type {
  ChannelSubscription,
  ChatLineAnswer,
  ChatLineRef,
  ChatPinsResult,
} from '../../platform/idea/catalogue/ChannelCatalogue';
import { StuffApi } from '../../api/stuff';
// eslint-disable-next-line no-restricted-imports -- the F2 actor face: a subscriber's subject/chat/forum verbs forward into the comms logic singletons exactly as the api facades do (the Combustible/Energized precedent)
import { SubjectLogic } from '../../platform/idea/api/SubjectLogic';
// eslint-disable-next-line no-restricted-imports -- same seam, the chat half
import { ChatLogic } from '../../platform/idea/api/ChatLogic';
// eslint-disable-next-line no-restricted-imports -- same seam, the forums half
import { ForumsLogic } from '../../platform/idea/api/ForumsLogic';
// eslint-disable-next-line no-restricted-imports -- same seam, the inbox half (forums P2-a)
import { SocialLogic, type InboxRead, type InboxReadAnswer } from '../../platform/idea/api/SocialLogic';
import type Interactive from '../../platform/idea/Interactive';
import type { NewsLevel } from '../social/NewsKind';
import type { CommandContributions } from '../../api/command';
import type { DraftRecord, InboxState, NotificationsAnswer } from '@saxonberg/types';
import type { MentionPick } from '../wiki/render';
import { CallSecurity } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';

/** Whose counts they are, and the subscription that shows them to that person's own client. */
const InboxCountReaders = SecurityPolicies.AnyOf(
  SecurityPolicies.TheirOwnAct,
  SecurityPolicies.FromModule('/platform/idea/source/InboxSource'),
);

/** Whose lists they are, and the subscription that keeps that person's own card current. */
const ListReaders = SecurityPolicies.AnyOf(
  SecurityPolicies.TheirOwnAct,
  SecurityPolicies.FromModule('/platform/idea/source/NotificationsSource'),
);

/** Who numbers the alerts in front of them: what prints the list, and the person, whose session ending forgets it. */
const AlertsPrinters = SecurityPolicies.AnyOf(
  SecurityPolicies.SelfOnly,
  SecurityPolicies.FromModule('/platform/idea/api/SocialLogic#SocialLogic'),
);

/** Resolve the HMR-able comms logic singletons (sync). */
function subjectLogic(): SubjectLogic {
  return StuffApi.singletonSync(
    '/platform/idea/api/subject',
    () => new SubjectLogic(),
  );
}
function chatLogic(): ChatLogic {
  return StuffApi.singletonSync('/platform/idea/api/chat', () => new ChatLogic());
}
function forumsLogic(): ForumsLogic {
  return StuffApi.singletonSync(
    '/platform/idea/api/forums',
    () => new ForumsLogic(),
  );
}
function socialLogic(): SocialLogic {
  return StuffApi.singletonSync('/platform/idea/api/social', () => new SocialLogic());
}

/** Per-subject subscription: one `follow` toggle + a per-surface mute set. */
export interface SubjectSubscription {
  followed: boolean;
  mutedSurfaces: SubjectSurface[];
  /** How a feed's line reaches them (`notify level <feed>`); absent, a line. */
  level?: NewsLevel;
  /** A feed whose lines also go to their inbox (`notify forward <feed> on`). */
  forward?: boolean;
}

/** Method contract a Subject-subscribing owner (Avatar) exposes. */
export interface SubjectSubscriber {
  /** This owner's stored subscription for `subjectPath`, or undefined. */
  getSubjectSubscription(subjectPath: string): SubjectSubscription | undefined;
  /** True if this owner has any stored subscription for `subjectPath`. */
  hasSubjectSubscription(subjectPath: string): boolean;
  /** Upsert the stored subscription for `subjectPath`. */
  setSubjectSubscription(subjectPath: string, sub: SubjectSubscription): void;
  /** Drop the stored subscription for `subjectPath`. True if one was removed. */
  removeSubjectSubscription(subjectPath: string): boolean;
  /** Every subjectPath this owner has a stored subscription for. */
  subscribedSubjectPaths(): string[];

  // The actor face (F2) — subject/chat/forum verbs, forwarding into the
  // comms logic singletons (policy + audience checks live there).
  /** Every subject this actor may read (its readers, D22). */
  visibleSubjects(): Promise<Subject[]>;
  /** The policy-merged subscription for `subjectPath` (defaults applied). */
  subjectSubscription(subjectPath: string): Promise<SubjectSubscription>;
  /** Policy update of the subscription for `subjectPath`. */
  updateSubjectSubscription(
    subjectPath: string,
    next: Partial<SubjectSubscription>,
  ): Promise<SubjectSubscription>;
  /** Follow / unfollow `subjectPath`. */
  followSubject(subjectPath: string, followed: boolean): Promise<SubjectSubscription>;
  /** Mute / unmute one surface of `subjectPath`. */
  muteSubjectSurface(
    subjectPath: string,
    surface: SubjectSurface,
    muted: boolean,
  ): Promise<SubjectSubscription>;

  /** Resolve an ad-hoc chat handle as this actor. */
  resolveChatHandle(handle: string): Promise<AdHocChannel | null>;
  /** Open an ad-hoc channel with `members` (this actor included). */
  openAdHocChat(members: Iterable<Stuff>): Promise<AdHocChannel>;
  /** Post to a channel as this actor (the audience-fanout chokepoint). */
  postToChannel(
    channel: Subject,
    body: string,
    opts?: { anonymous?: boolean; picks?: readonly MentionPick[] },
  ): Promise<void>;
  /** Every channel this actor may see. */
  /** `chat edit <#> <message>` — edit your own line (forums D18). */
  editChatLine(ref: ChatLineRef, text: string): Promise<ChatLineAnswer>;
  /** `chat delete <#>` — retract your own line (forums D18). */
  retractChatLine(ref: ChatLineRef): Promise<ChatLineAnswer>;
  /** `chat pin <#>` / `chat unpin <#>` — the channel's holder or its moderators (D19). */
  pinChatLine(ref: ChatLineRef, on: boolean): Promise<ChatLineAnswer>;
  /** `chat pins <channel>` — its pinned lines (D19). */
  chatPins(word: string): Promise<ChatPinsResult>;
  visibleChannels(): Promise<{ persistent: Subject[]; adHoc: AdHocChannel[] }>;
  /** The chat-facing subscription for `channel`. */
  channelSubscription(channel: Subject): Promise<ChannelSubscription>;
  /** Update the chat-facing subscription for `channel`. */
  updateChannelSubscription(
    channel: Subject,
    next: Partial<ChannelSubscription>,
  ): Promise<ChannelSubscription>;
  /**
   * ⭐ Coming online joins again every channel this person joined: the
   * both-way channel introductions a `chat join` makes, once per login.
   */
  introduceOnChannels(): Promise<void>;

  /** Every board this actor may see. */
  forumBoards(): Promise<BoardView[]>;
  /** Post a new thread on `board` as this actor, with one of its flairs. */
  postThread(
    board: BoardView,
    title: string,
    body: string,
    opts?: { flair?: string; picks?: readonly MentionPick[] },
  ): Promise<Entry>;
  /** Reply under `parent` as this actor, opening on a quote of `opts.quote`. */
  replyToEntry(parent: Entry, body: string, opts?: { quote?: Entry; picks?: readonly MentionPick[] }): Promise<Entry>;
  /** Retract your own post (forums D16). */
  retractEntry(entry: Entry): Promise<ForumAnswer>;
  /** Remove a post on a board you hold or a moderation seat reaches (ruling G4). */
  removeEntry(entry: Entry, reason: string): Promise<ForumAnswer>;
  /** An entry's versions, oldest first. */
  entryHistory(entry: Entry): Promise<EntryHistory>;
  /** Pin or unpin the thread `entry` is in (its board's holder). */
  pinThread(entry: Entry, on: boolean): Promise<ForumAnswer>;
  /** Lock or unlock the thread `entry` is in (its board's holder). */
  lockThread(entry: Entry, on: boolean): Promise<ForumAnswer>;
  /** Move the thread `entry` is in to the board `board` names (its holder, at both). */
  moveThread(entry: Entry, board: string): Promise<ForumAnswer>;
  /** A board's flairs — listed, or (its holder) one added or removed. */
  boardFlairs(board: string, change: { op: 'add' | 'remove'; flair: string } | null): Promise<ForumAnswer>;
  /** Save (or take back) a reaction on a post (ruling G3). */
  reactToEntry(entry: Entry, spec: EntryReactionSpec, remove: boolean): Promise<Entry>;
  /** Attach a typed claim (pro/con/question) on an argument board. */
  attachClaim(
    parent: Entry,
    relation: ArgumentRelation,
    body: string,
  ): Promise<Entry>;
  /** Edit a claim/post body in place (lossless edit trail). */
  editEntryBody(entry: Entry, body: string): Promise<Entry>;
  /** The markdown this actor may edit `entry` from — refused unless author or holder. */
  entrySourceToEdit(entry: Entry): Promise<string>;
  /** Cast / retract a vote on `entry`. */
  castVote(entry: Entry, direction: VoteValue): Promise<Entry>;
  /** Promote a thread into the child subject `<its subject>/<name>` (D23). */
  promoteThread(thread: Entry, threadName: string): Promise<SubjectAnswer>;
  /** Mark an argument deliberation matured. */
  matureArgument(board: BoardView): Promise<void>;

  // The inbox (forums W3, P2-a; the inbox build, D1) — what this person is
  // told: mentions, replies, followed threads, and their account's news.
  // Filed by the code that owns the writes (`SocialApi.notice`); read here,
  // by its owner only.
  /** What waits on you until it is done, then your notices, newest first, each worded (the `inbox` listing). */
  inbox(): Promise<InboxRead>;
  /** Mark read the entry the listing numbers `which` (from 1), or `all` the unread ones; refused when it shows no such number. */
  readInbox(which: string): Promise<InboxReadAnswer>;
  /**
   * ⭐ You have come in on `interactive`: be told what waited (the inbox build,
   * D10), on that connection and no other. What is in force, then one screen
   * of what waits on you and your news since `since` (`null`: all that is
   * unread). First your apps and your estate settle, so what those file is
   * counted. What is told in full is marked read; nothing to say prints
   * nothing. A connection already told (you crossed into another body) and
   * one an access token opened are told no screen. Answers what to pass as
   * `since` the next time.
   */
  tellArrival(interactive: Interactive, since: number | null): Promise<number | null>;
  /**
   * ⭐ The security alerts last printed to this person by number, by path: the
   * first is 1. An alert leaves the list as it is read, and the numbers in front
   * of them must not move for it, so a read one keeps its number until they list
   * their inbox again. In memory only: forgotten, the numbers are the list's.
   */
  getAlertsPrinted(): readonly string[];
  /** The alerts were printed to them again, in this order. */
  setAlertsPrinted(alerts: readonly string[]): void;
  /** Both lists, the inbox and the phone's, as the card shows them: `shows` is the one asked for. */
  notificationsCard(shows: 'inbox' | 'phone'): Promise<NotificationsAnswer>;
  /** Your inbox's counts — what the inbox subscription shows. */
  inboxState(): Promise<InboxState>;
  // Drafts (forums W6, D12, P2-a) — what this person is writing, per place,
  // kept on their account. Asked only at the network boundary, for the
  // socket's own body: a draft is read by its owner alone.
  /** Your draft for `place`, or null. */
  draftAt(place: string): Promise<DraftRecord | null>;
  /** Keep your draft for `place`, or drop it (`null`). */
  keepDraft(place: string, draft: { body: string; title?: string; flair?: string } | null): Promise<void>;
  // Read marks (forums D11, W7) — where this person has read to, per place
  // (`thread:<root id>`), kept on their account. Written and read only by
  // the forum source: a thread on screen is read.
  /** Mark `place` read as of `at` (ms); a mark never moves back. */
  markRead(place: string, at: number): void;
  /** The marks this person has for `places` — absent where they have never read. */
  readMarksOf(places: readonly string[]): Map<string, number>;
}

/** The most read marks a person keeps — the oldest go first (forums D11). */
const READ_MARKS_KEPT = 2000;

/** Who keeps and reads a person's read marks: the forum source alone (D11). */
const ReadMarkCallers = SecurityPolicies.FromModule('/platform/idea/registry/ForumSubscriptionRegistry');

export function SubjectSubscriberMixin<TBase extends MixinConstructor>(
  Base: TBase,
) {
  class SubjectSubscriberMixin extends Base implements SubjectSubscriber {
    static _mixinName = 'SubjectSubscriberMixin';

    /**
     * The hydrator round-trips `_subjectSubscriptions` by reflection.
     * Stored as a plain JSON object (subjectPath → {followed,
     * mutedSurfaces}); structured-value persistence per the
     * `ContactsMixin._contacts` precedent. Default `{}` hydrates legacy
     * avatar docs (no field) cleanly.
     */
    static fieldMeta: FieldMeta = {
      _subjectSubscriptions: { persistent: true, runtimeState: true },
      _readMarks: { persistent: true, runtimeState: true },
    };

    _subjectSubscriptions: Record<string, SubjectSubscription> = {};

    /** Where this person has read to (forums D11): place → ms. Rides the avatar's ordinary save. */
    _readMarks: Record<string, number> = {};

    /** The places they follow, and how, go with them to another body (a shade, a circle's): the same person reads there. */
    @CallSecurity(SecurityPolicies.SelfOnly)
    forkSlice_SubjectSubscriber(): unknown {
      return { subscriptions: structuredClone(this._subjectSubscriptions) };
    }

    /** Taken at the mint only: a choice made inside a circle goes with it. */
    @CallSecurity(SecurityPolicies.SelfOnly)
    mergeSlice_SubjectSubscriber(slice: unknown): void {
      this._subjectSubscriptions = { ...(slice as { subscriptions: Record<string, SubjectSubscription> }).subscriptions };
    }

    /** `inbox` is innate for every person (forums ruling 5): an inbox is an account's. */
    static commandContributions: CommandContributions = {
      self: ['platform/cmd/social/people/inbox.yaml'],
      peers: [],
      environment: [],
    };

    getSubjectSubscription(
      subjectPath: string,
    ): SubjectSubscription | undefined {
      return this._subjectSubscriptions[subjectPath];
    }

    hasSubjectSubscription(subjectPath: string): boolean {
      return Object.prototype.hasOwnProperty.call(
        this._subjectSubscriptions,
        subjectPath,
      );
    }

    setSubjectSubscription(
      subjectPath: string,
      sub: SubjectSubscription,
    ): void {
      this._subjectSubscriptions[subjectPath] = sub;
    }

    removeSubjectSubscription(subjectPath: string): boolean {
      if (!this.hasSubjectSubscription(subjectPath)) return false;
      delete this._subjectSubscriptions[subjectPath];
      return true;
    }

    subscribedSubjectPaths(): string[] {
      return Object.keys(this._subjectSubscriptions);
    }
    // -- the actor face (F2) — forwards into the comms logic singletons --

    public visibleSubjects(): Promise<Subject[]> {
      return subjectLogic().readableBy(this as unknown as Stuff);
    }

    public subjectSubscription(subjectPath: string): Promise<SubjectSubscription> {
      return subjectLogic().getSubscription(this as never, subjectPath);
    }

    public updateSubjectSubscription(
      subjectPath: string,
      next: Partial<SubjectSubscription>,
    ): Promise<SubjectSubscription> {
      return subjectLogic().setSubscription(this as never, subjectPath, next);
    }

    public followSubject(
      subjectPath: string,
      followed: boolean,
    ): Promise<SubjectSubscription> {
      return subjectLogic().follow(this as never, subjectPath, followed);
    }

    public muteSubjectSurface(
      subjectPath: string,
      surface: SubjectSurface,
      muted: boolean,
    ): Promise<SubjectSubscription> {
      return subjectLogic().mute(this as never, subjectPath, surface, muted);
    }

    public resolveChatHandle(handle: string): Promise<AdHocChannel | null> {
      return chatLogic().resolveHandleForActor(this as unknown as Stuff, handle);
    }

    public openAdHocChat(members: Iterable<Stuff>): Promise<AdHocChannel> {
      return chatLogic().openAdHoc(this as unknown as Stuff, members);
    }

    public postToChannel(
      channel: Subject,
      body: string,
      opts?: { anonymous?: boolean; picks?: readonly MentionPick[] },
    ): Promise<void> {
      return chatLogic().postToChannel(
        this as unknown as Stuff,
        channel,
        body,
        opts,
      );
    }

    /** `chat edit <#> <message>` — edit your own line (forums D18). */
    public editChatLine(ref: ChatLineRef, text: string): Promise<ChatLineAnswer> {
      return chatLogic().editLine(this as unknown as Stuff, ref, text);
    }

    /** `chat delete <#>` — retract your own line (forums D18). */
    public retractChatLine(ref: ChatLineRef): Promise<ChatLineAnswer> {
      return chatLogic().retractOwnLine(this as unknown as Stuff, ref);
    }

    /** `chat pin <#>` / `chat unpin <#>` (forums D19). */
    public pinChatLine(ref: ChatLineRef, on: boolean): Promise<ChatLineAnswer> {
      return chatLogic().pinLine(this as unknown as Stuff, ref, on);
    }

    /** `chat pins <channel>` (forums D19). */
    public chatPins(word: string): Promise<ChatPinsResult> {
      return chatLogic().pinsFor(this as unknown as Stuff, word);
    }

    public visibleChannels(): Promise<{
      persistent: Subject[];
      adHoc: AdHocChannel[];
    }> {
      return chatLogic().visibleChannels(this as unknown as Stuff);
    }

    public channelSubscription(channel: Subject): Promise<ChannelSubscription> {
      return chatLogic().getSubscription(this as never, channel);
    }

    public updateChannelSubscription(
      channel: Subject,
      next: Partial<ChannelSubscription>,
    ): Promise<ChannelSubscription> {
      return chatLogic().setSubscription(this as never, channel, next);
    }

    public introduceOnChannels(): Promise<void> {
      return chatLogic().introduceOnLogin(this as never);
    }

    public forumBoards(): Promise<BoardView[]> {
      return forumsLogic().listBoards(this as unknown as Stuff);
    }

    public postThread(
      board: BoardView,
      title: string,
      body: string,
      opts?: { flair?: string; picks?: readonly MentionPick[] },
    ): Promise<Entry> {
      return forumsLogic().postThread(this as unknown as Stuff, board, title, body, opts);
    }

    public replyToEntry(
      parent: Entry,
      body: string,
      opts?: { quote?: Entry; picks?: readonly MentionPick[] },
    ): Promise<Entry> {
      return forumsLogic().reply(this as unknown as Stuff, parent, body, opts);
    }

    public retractEntry(entry: Entry): Promise<ForumAnswer> {
      return forumsLogic().retract(this as unknown as Stuff, entry);
    }

    public removeEntry(entry: Entry, reason: string): Promise<ForumAnswer> {
      return forumsLogic().remove(this as unknown as Stuff, entry, reason);
    }

    public entryHistory(entry: Entry): Promise<EntryHistory> {
      return forumsLogic().history(this as unknown as Stuff, entry);
    }

    public pinThread(entry: Entry, on: boolean): Promise<ForumAnswer> {
      return forumsLogic().pinThread(this as unknown as Stuff, entry, on);
    }

    public lockThread(entry: Entry, on: boolean): Promise<ForumAnswer> {
      return forumsLogic().lockThread(this as unknown as Stuff, entry, on);
    }

    public moveThread(entry: Entry, board: string): Promise<ForumAnswer> {
      return forumsLogic().moveThread(this as unknown as Stuff, entry, board);
    }

    public boardFlairs(
      board: string,
      change: { op: 'add' | 'remove'; flair: string } | null,
    ): Promise<ForumAnswer> {
      return forumsLogic().flairs(this as unknown as Stuff, board, change);
    }

    public reactToEntry(entry: Entry, spec: EntryReactionSpec, remove: boolean): Promise<Entry> {
      return forumsLogic().react(this as unknown as Stuff, entry, spec, remove);
    }

    public attachClaim(
      parent: Entry,
      relation: ArgumentRelation,
      body: string,
    ): Promise<Entry> {
      return forumsLogic().attachClaim(
        this as unknown as Stuff,
        parent,
        relation,
        body,
      );
    }

    public editEntryBody(entry: Entry, body: string): Promise<Entry> {
      return forumsLogic().editBody(this as unknown as Stuff, entry, body);
    }

    public entrySourceToEdit(entry: Entry): Promise<string> {
      return forumsLogic().sourceToEdit(this as unknown as Stuff, entry);
    }

    public castVote(entry: Entry, direction: VoteValue): Promise<Entry> {
      return forumsLogic().castVote(this as unknown as Stuff, entry, direction);
    }

    public promoteThread(thread: Entry, threadName: string): Promise<SubjectAnswer> {
      return forumsLogic().promoteThread(
        this as unknown as Stuff,
        thread,
        threadName,
      );
    }

    public matureArgument(board: BoardView): Promise<void> {
      return forumsLogic().matureArgument(this as unknown as Stuff, board);
    }

    @CallSecurity(SecurityPolicies.TheirOwnAct)
    public inbox(): Promise<InboxRead> {
      return socialLogic().inboxOf(this as unknown as Stuff);
    }

    @CallSecurity(ListReaders)
    public notificationsCard(shows: 'inbox' | 'phone'): Promise<NotificationsAnswer> {
      return socialLogic().notificationsCard(this as unknown as Stuff, shows);
    }

    @CallSecurity(SecurityPolicies.TheirOwnAct)
    public readInbox(which: string): Promise<InboxReadAnswer> {
      return socialLogic().markInboxRead(this as unknown as Stuff, which);
    }

    /** See {@link SubjectSubscriber.getAlertsPrinted}. Runtime. */
    private _alertsPrinted: readonly string[] = [];

    public getAlertsPrinted(): readonly string[] {
      return this._alertsPrinted;
    }

    @CallSecurity(AlertsPrinters)
    public setAlertsPrinted(alerts: readonly string[]): void {
      this._alertsPrinted = alerts;
    }

    @CallSecurity(SecurityPolicies.SelfOnly)
    public tellArrival(interactive: Interactive, since: number | null): Promise<number | null> {
      return socialLogic().arrival(this as unknown as Stuff, interactive, since);
    }

    @CallSecurity(InboxCountReaders)
    public inboxState(): Promise<InboxState> {
      return socialLogic().inboxState(this as unknown as Stuff);
    }

    // ⭐ The network boundary alone (the composer's `draft-read` /
    // `draft-write`, for the socket's own holder): no world code reads or
    // writes a person's drafts — not even through their body.
    @CallSecurity(SecurityPolicies.NetworkBoundary)
    public draftAt(place: string): Promise<DraftRecord | null> {
      return subjectLogic().draftAt(this as unknown as Stuff, place);
    }

    @CallSecurity(SecurityPolicies.NetworkBoundary)
    public keepDraft(place: string, draft: { body: string; title?: string; flair?: string } | null): Promise<void> {
      return subjectLogic().keepDraft(this as unknown as Stuff, place, draft);
    }

    @CallSecurity(ReadMarkCallers)
    public markRead(place: string, at: number): void {
      if ((this._readMarks[place] ?? 0) >= at) return;
      // Re-inserted, so the key order is the order of reading.
      delete this._readMarks[place];
      this._readMarks[place] = at;
      const places = Object.keys(this._readMarks);
      for (const old of places.slice(0, Math.max(0, places.length - READ_MARKS_KEPT))) delete this._readMarks[old];
    }

    @CallSecurity(ReadMarkCallers)
    public readMarksOf(places: readonly string[]): Map<string, number> {
      const out = new Map<string, number>();
      for (const place of places) {
        const at = this._readMarks[place];
        if (at !== undefined) out.set(place, at);
      }
      return out;
    }
  }
  return SubjectSubscriberMixin;
}
