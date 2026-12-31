/**
 * ChannelCatalogue — singleton Idea owning chat's runtime state.
 *
 * ⭐ A persistent channel is a SUBJECT with its chat lit (the floor build,
 * D21): its identity is the subject's path, its holder the path's, its
 * audience the path's readers asked per person (D22). There is no channel
 * record any more — this catalogue builds nothing persistent, it holds:
 *   - `byHandle: Map<string, AdHocChannel>` — the runtime-only ad-hoc
 *     (group-DM) registry;
 *   - `history: Map<channelId, MessageFrame[]>` — per-channel history rings
 *     (FIFO, `chat.historyCap`), keyed by a subject's path or an ad-hoc
 *     handle.
 *
 * Subscription state is per subject, keyed by path (`SubjectSubscriberMixin`
 * via `SubjectApi`); `getSubscription`/`setSubscription` here map the
 * chat-facing `{tunedIn, muted}` shape onto `{followed, mutedSurfaces}`.
 *
 * `postToChannel` is the single audience-fanout chokepoint: the readers'
 * question and a closed subject first, then the moderation question, then
 * the frames, then the history ring.
 *
 * Not persisted itself; seed YAML is `{ class: /platform/idea/catalogue/ChannelCatalogue,
 * data: {} }`.
 */

import { SecurityApi } from '../../../api/security';
import { Idea } from '../../../lib/stuff/Idea';
import type { ChannelAnonymity, ChannelPosting, SubjectSurface } from '../../../lib/forum/Subject';
import type Subject from '../../../lib/forum/Subject';
import { AdHocChannel } from '../../../lib/social/AdHocChannel';
import { ModerationNode } from '../../../lib/moderation/ModerationNode';
import type { Stuff } from '../../../lib/stuff/Stuff';
import { MixinApi } from '../../../api/mixin';
import { MessageApi } from '../../../api/message';
import { ReactionApi } from '../../../api/reaction';
import { ExecutionContextApi } from '../../../api/execution-context';
import { Mml } from '../../../api/mml';
import { WikiApi } from '../../../api/wiki';
import type { PresentationForm } from '../../../lib/description/NounPhrase';
import { PlayerApi } from '../../../api/player';
import { AppApi } from '../../../api/app';
import { CommandApi } from '../../../api/command';
import { DiagnosticApi } from '../../../api/diagnostics';
import { SubjectApi, type SubjectAnswer } from '../../../api/subject';
import { AppSettingKeys } from '../../../lib/config/AppSettings';
import type Avatar from '../../../lib/character/Avatar';
import type { MessageFrame } from '@saxonberg/types';
import { Refusal, type VetoResult } from '../../../lib/errors';
import type { EvictionContext } from '../../../lib/stuff/Stuff';

import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import { AccessApi } from '../../../api/access';
import { DocumentApi } from '../../../api/document';
import { ModerationApi } from '../../../api/moderation';
import { StuffApi } from '../../../api/stuff';
import { SocialApi } from '../../../api/social';
import { RecordApi } from '../../../api/record';
import { CallSecurity } from '../../../lib/security/decorators';
import { SubscriptionApi } from '../../../api/subscription';
import { SUBSCRIPTION_SOURCES } from '@saxonberg/types';
import type { MentionPick } from '../../../lib/wiki/render';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { EventApi, type Subscription } from '../../../api/event';
import { Events } from '../../../lib/events';
/** Fallback when app-settings is unread (pre-warm / tests); the seeded
 * `chat.historyCap` is authoritative at runtime. */
const DEFAULT_HISTORY_CAP = 200;

/** The per-channel history ring cap (operator-tunable via `chat.historyCap`). */
function historyCap(): number {
  try {
    const n = Number(AppApi.setting(AppSettingKeys.chatHistoryCap));
    return Number.isFinite(n) && n > 0 ? n : DEFAULT_HISTORY_CAP;
  } catch {
    return DEFAULT_HISTORY_CAP;
  }
}

/**
 * ⭐ A channel line is stamped under the `spoiler` policy: `<spoiler>` is
 * the one piece of markup a channel admits — chat is where a spoiler gets
 * blurted — so nothing that ACTS or CLAIMS (`<link>`, `<mention>`,
 * `<speech>`, `<name>`) may be written. The table is `tags.ts`'s.
 */
const CHAT_SPOILERS = { policy: 'spoiler' } as const;

/** A channel named in a command: the subject whose chat it is, or why none. */
export type ChannelNamed =
  | { ok: true; channel: Subject }
  | { ok: false; reason: string; facts: Record<string, unknown> };

/** A history read's answer: the ring, or the refusal. */
export type ChannelHistoryResult =
  | { ok: true; frames: readonly MessageFrame[] }
  | { ok: false; reason: string; facts: Record<string, unknown> };

/**
 * A line a chat command names (forums D17): the gutter number the person
 * typed and the command it resolved to on their screen (null when that
 * screen shows no such line).
 */
export interface ChatLineRef {
  number: number;
  commandId: string | null;
}

/**
 * The answer to `chat edit` / `delete` / `pin` / `unpin`: done, worded by
 * its reason row — with, for an edit, the editor's own line as it now
 * reads — or refused.
 */
export type ChatLineAnswer =
  | { ok: true; reason: string; facts: Record<string, unknown> }
  | { ok: false; reason: string; facts: Record<string, unknown> };

/** One pinned line as a reader is shown it (`chat pins`, D19). */
export interface ChatPinView {
  commandId: string;
  /** How the line signs its writer to this reader: `Remy`, `A weaver`. */
  speaker: string;
  /** The line's text, flattened. */
  text: string;
  pinnedBy: string;
  /** How long ago it was pinned, in the inbox's short words: `0m`, `2h`, `1d`. */
  age: string;
}

/** `chat pins <channel>`: the channel's title and its pins, newest pin first — or the refusal. */
export type ChatPinsResult =
  | { ok: true; channel: string; pins: ChatPinView[] }
  | { ok: false; reason: string; facts: Record<string, unknown> };

/** Chat-facing subscription shape, mapped from the per-subject store. */
export interface ChannelSubscription {
  tunedIn: boolean;
  muted: boolean;
}

const ChannelCatalogueBase = Idea;

/**
 * How many sign-ins the channels' live records may fall behind by: a record
 * further behind than this is built again from who is in the world, which is
 * always right, and seldom needed.
 */
const ARRIVALS_KEPT = 500;

/** One channel's live record: who is tuned in, and the last sign-in it has taken account of. */
interface LiveRecord {
  channel: Subject;
  members: Map<string, Avatar>;
  seen: number;
}

/** Whose feed a line goes out on, as its lines are signed: the institution's path and its name. */
export interface Announcer {
  path: string;
  name: string;
}

/** A person's own act on a line reaches the catalogue only through the chat logic's actor face. */
const FromChatLogic = SecurityPolicies.FromModule('/platform/idea/api/ChatLogic#ChatLogic');
/** Chat mode's member list reads a channel's members through the forum source (forums W8). */
const FromForumSource = SecurityPolicies.FromModule('/platform/idea/registry/ForumSubscriptionRegistry');

export default class ChannelCatalogue extends ChannelCatalogueBase {
  /**
   * A seeded reference catalogue the engine reads to answer *what exists in
   * the world* — readable from inside a circle like every catalogue.
   */
  static boundaryRole: BoundaryRole = 'commons';

  /**
   * Residency veto - a load-bearing process-lifetime singleton is
   * never culled by the self-eviction sweep.
   */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }
  private byHandle: Map<string, AdHocChannel> = new Map();
  private history: Map<string, MessageFrame[]> = new Map();
  /**
   * ⭐ Who wrote each line still in a ring (forums D17): `commandId` →
   * identity path, and whether they signed it anonymously; trimmed with the
   * ring. The ring's own frame says neither of a line signed by a handle
   * (sweep-2 D231), and its author must still be able to edit it — so both
   * are kept HERE, where no client ever reads them.
   */
  private lineAuthors: Map<string, LineAuthor> = new Map();
  /**
   * The rings each line still in one sits in: `commandId` → channel ids,
   * kept beside {@link lineAuthors} as a line is appended and trimmed — so
   * naming, editing or retracting one line reads its own ring, never every
   * ring.
   */
  private lineRings: Map<string, Set<string>> = new Map();
  /** An edited line's earlier texts, oldest first, for the ring's life (forums D18, C5). */
  private priorTexts: Map<string, string[]> = new Map();
  /**
   * ⭐ Who is in the world now, by player id — signed in, a dropped line
   * included until it signs out. Kept by the presence events
   * ({@link armPresence}); the catalogue is warmed at boot, before anybody
   * signs in, so it starts empty and true.
   */
  private present: Map<string, Avatar> = new Map();
  /**
   * ⭐⭐ **Who is tuned in to each channel, of those in the world** (forums
   * audit fix wave) — path → player id → body. A channel's live members are
   * this record, kept current by the events that change it: signing out
   * ({@link armPresence}), and a join, a leave or a mute
   * ({@link setSubscription}). A channel's entry is built once, the first
   * time it is read, from {@link present}; every read after is the record,
   * caught up with whoever signed in since ({@link caughtUp}).
   * The read rule is still asked per reader — of these members only.
   */
  private tunedIn: Map<string, LiveRecord> = new Map();
  /**
   * ⭐⭐ Who has signed in, newest last, each with its number (#399). Signing
   * in writes one entry here and asks nothing of any channel, so it costs the
   * same however many channels there are; each record takes account of the
   * entries it has not seen when it is next read.
   */
  private arrivals: string[] = [];
  /** The last sign-in's number. */
  private arrived = 0;
  /** The channels each person in the world is listed on — what signing out strikes. */
  private listedOn: Map<string, Set<string>> = new Map();
  /** The presence taps, kept so a second arm is a no-op and a destruct lets go. */
  private presenceTaps: Subscription<unknown>[] = [];

  /** Warmed at boot (the platform pack's `boot:`): arm the presence taps. */
  public override async onCreate(context?: unknown): Promise<void> {
    await super.onCreate(context);
    this.armPresence();
  }

  public override onDestruct(): void {
    for (const tap of this.presenceTaps) tap.unsubscribe();
    this.presenceTaps = [];
    super.onDestruct();
  }

  /**
   * ⭐ The presence events keep {@link present} and {@link tunedIn}: a
   * person signing in (or back in) is noted, and joins each live channel
   * record they are tuned in to and may read when that record is next read
   * (#399); signing out strikes them from every one.
   * A dropped line is still in the world — the body stands until it signs
   * out — so `PlayerDisconnected` moves nothing here (`@here` asks who is
   * connected of the members). ⭐ A readers setting filed or cleared, and a
   * subject written or deleted (a title, a close), drop the live records
   * they stale; the next read builds them again (the /finalize audit, P35).
   */
  private armPresence(): void {
    if (this.presenceTaps.length > 0) return;
    this.presenceTaps = [
      EventApi.on<{ playerId?: string }>(Events.PlayerLoggedIn, (p) => this.comeIn(p?.playerId)),
      EventApi.on<{ playerId?: string }>(Events.PlayerReconnected, (p) => this.comeIn(p?.playerId)),
      EventApi.on<{ playerId?: string }>(Events.PlayerLoggedOut, (p) => this.goOut(p?.playerId)),
      EventApi.on<{ path?: string }>(Events.ReadersChanged, (p) => this.forgetUnder(p?.path)),
      EventApi.on<{ paths?: string[] }>(Events.SubjectChanged, (p) => {
        for (const path of p?.paths ?? [...this.tunedIn.keys()]) this.forgetMembers(path);
      }),
    ];
  }

  /** `playerId` signed in: noted, for each channel's record to take account of when it is next read. */
  private comeIn(playerId: string | undefined): void {
    if (!playerId) return;
    const body = PlayerApi.findAvatarByPlayerId(playerId);
    if (body === undefined) return;
    this.present.set(playerId, body);
    this.arrived += 1;
    this.arrivals.push(playerId);
    if (this.arrivals.length > ARRIVALS_KEPT) this.arrivals.shift();
  }

  /**
   * ⭐ `path`'s live record, caught up: of those who signed in since it was
   * last read, the ones tuned in who may read it are listed. Undefined when
   * there is none, or it has fallen behind what is kept of the sign-ins, and
   * is to be built. Two reads at once may both catch it up; listing is the same twice.
   */
  private async caughtUp(path: string): Promise<LiveRecord | undefined> {
    const entry = this.tunedIn.get(path);
    if (entry === undefined || entry.seen === this.arrived) return entry;
    if (entry.seen < this.arrived - this.arrivals.length) {
      this.forgetMembers(path);
      return undefined;
    }
    const upTo = this.arrived;
    const since = new Set(this.arrivals.slice(entry.seen - this.arrived));
    await this.listNew(path, entry, since);
    entry.seen = Math.max(entry.seen, upTo);
    return entry;
  }

  /** List on `path`'s record those of `playerIds` in the world now who are tuned in and may read it. */
  private async listNew(path: string, entry: LiveRecord, playerIds: Iterable<string>): Promise<void> {
    const fresh: Avatar[] = [];
    for (const id of playerIds) {
      const body = this.present.get(id);
      if (body === undefined || body.isDestroyed() || entry.members.get(id) === body) continue;
      if (subscriptionsOf(body, entry.channel).followed) fresh.push(body);
    }
    if (fresh.length === 0) return;
    for (const r of await SubjectApi.audienceOf(entry.channel, fresh)) {
      // Gone, or tuned out, or the record dropped, while the read rule was asked.
      if (!PlayerApi.isAvatarStuff(r) || this.present.get(r.getPlayerId()) !== r) continue;
      if (this.tunedIn.get(path) !== entry || !subscriptionsOf(r, entry.channel).followed) continue;
      entry.members.set(r.getPlayerId(), r);
      this.noteListed(path, r.getPlayerId());
    }
  }

  /** `playerId` is on `path`'s record: what signing out strikes. */
  private noteListed(path: string, playerId: string): void {
    let paths = this.listedOn.get(playerId);
    if (!paths) {
      paths = new Set();
      this.listedOn.set(playerId, paths);
    }
    paths.add(path);
  }

  /** `playerId` signed out: struck from every channel record they were on. */
  private goOut(playerId: string | undefined): void {
    if (!playerId) return;
    const body = this.present.get(playerId);
    this.present.delete(playerId);
    for (const path of this.listedOn.get(playerId) ?? []) {
      this.tunedIn.get(path)?.members.delete(playerId);
      if (body !== undefined) SubscriptionApi.poke(SUBSCRIPTION_SOURCES.forum, body, { channel: path });
    }
    this.listedOn.delete(playerId);
  }

  /** Put `body` on `path`'s live record, and wake that channel's member lists (P17). */
  private list(path: string, playerId: string, body: Avatar): void {
    this.tunedIn.get(path)?.members.set(playerId, body);
    this.noteListed(path, playerId);
    SubscriptionApi.poke(SUBSCRIPTION_SOURCES.forum, body, { channel: path });
  }

  /** Take `body` off `path`'s live record. */
  private unlist(path: string, playerId: string): void {
    this.tunedIn.get(path)?.members.delete(playerId);
    this.listedOn.get(playerId)?.delete(path);
  }

  /** Drop `path`'s live record (its readers changed): the next read builds it from {@link present}. */
  private forgetMembers(path: string): void {
    for (const playerId of this.tunedIn.get(path)?.members.keys() ?? []) this.listedOn.get(playerId)?.delete(path);
    this.tunedIn.delete(path);
  }

  /**
   * ⭐ Are the people `a` and `b` both on some channel's live record — could
   * one have seen the other's line there? Their OWN listings, the smaller
   * walked (P36): the bound on `#<id>` person tips (the forums /finalize
   * audit). A record behind on either of them takes account of those two
   * first, and of nobody else: the cost of a sign-in is met here, on a rare
   * question about two people (#399). Gated to the profile logic, which asks
   * it of the asker alone.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/ProfileLogic#ProfileLogic'))
  public async sharesChannel(a: string, b: string): Promise<boolean> {
    for (const [path, entry] of [...this.tunedIn]) {
      if (entry.seen !== this.arrived) await this.listNew(path, entry, [a, b]);
    }
    const mine = this.listedOn.get(a);
    const theirs = this.listedOn.get(b);
    if (!mine || !theirs) return false;
    const [small, big] = mine.size <= theirs.size ? [mine, theirs] : [theirs, mine];
    for (const path of small) if (big.has(path)) return true;
    return false;
  }

  /** Drop every live record at or under `path` — whose readers a setting there decides. */
  private forgetUnder(path: string | undefined): void {
    if (!path) return;
    const under = `${path.endsWith('/') ? path.slice(0, -1) : path}/`;
    for (const at of [...this.tunedIn.keys()]) {
      if (at === path || at.startsWith(under)) this.forgetMembers(at);
    }
  }

  /**
   * ⭐ The people in the world tuned in to `channel` who may read it now —
   * its live record ({@link tunedIn}), built from {@link present} the first
   * time it is asked and kept by the events after; the read rule asked of
   * its members alone.
   */
  private async tunedInMembers(channel: Subject): Promise<Avatar[]> {
    const path = channel.getPath();
    let entry = await this.caughtUp(path);
    // ⭐ A body destroyed without signing out (its account closed) is struck
    // here: asked anything, it answers nothing, and one line's fan-out broke
    // for every reader on it (found by the inbox drive).
    for (const [id, body] of entry?.members ?? this.present) {
      if (!body.isDestroyed()) continue;
      this.unlist(path, id);
      if (this.present.get(id) === body) this.present.delete(id);
    }
    if (entry === undefined) {
      const built: LiveRecord = { channel, members: new Map(), seen: this.arrived };
      const tuned = [...this.present.values()].filter((b) => subscriptionsOf(b, channel).followed);
      for (const r of await SubjectApi.audienceOf(channel, tuned)) {
        if (!PlayerApi.isAvatarStuff(r) || this.present.get(r.getPlayerId()) !== r) continue;
        built.members.set(r.getPlayerId(), r);
        this.noteListed(path, r.getPlayerId());
      }
      // A concurrent first read may have built it already: keep the first.
      entry = this.tunedIn.get(path) ?? built;
      this.tunedIn.set(path, entry);
      return [...entry.members.values()];
    }
    // ⭐ The read rule, asked again of the record's members only — a reader
    // shut out since they were listed is not told.
    const readers = await SubjectApi.audienceOf(channel, [...entry.members.values()]);
    return readers.filter((r): r is Avatar => PlayerApi.isAvatarStuff(r));
  }

  // --- Channel resolution -------------------------------------------

  /**
   * ⭐ The channel a player's words name (G3): the subject named by its path
   * or its last word among those `actor` may read, with its chat lit.
   */
  public async resolveFor(actor: Stuff, word: string): Promise<ChannelNamed> {
    const named = await SubjectApi.resolve(actor, word);
    if (!named.ok) return named;
    if (!named.subject.hasChat()) return { ok: false, reason: 'no-such-channel', facts: { name: word } };
    return { ok: true, channel: named.subject };
  }

  public resolveHandle(handle: string): AdHocChannel | null {
    return this.byHandle.get(handle) ?? null;
  }

  public resolveHandleForActor(actor: Stuff, handle: string): AdHocChannel | null {
    const ad = this.byHandle.get(handle);
    if (!ad) return null;
    if (!ad.members.has(actor)) return null;
    return ad;
  }

  public openAdHoc(creator: Stuff, members: Iterable<Stuff>): AdHocChannel {
    // ⭐ A group DM is an invitation: nobody who blocks its maker is put in
    // it (moderation-go-live D9) — asked of each person, and never said.
    const invited = [...members].filter(
      (m) => m === creator || !MixinApi.isContacts(m) || !m.blocks(creator),
    );
    const ad = new AdHocChannel({
      createdBy: avatarPlayerIdOf(creator),
      members: invited,
    });
    this.byHandle.set(ad.handle, ad);
    return ad;
  }

  public disbandAdHoc(handle: string): boolean {
    const ok = this.byHandle.delete(handle);
    this.moveRing(handle, null);
    return ok;
  }

  /** A ring leaves `from` — for `to` (a promoted conversation), or gone — and its lines' ring index with it. */
  private moveRing(from: string, to: string | null): void {
    const ring = this.history.get(from) ?? [];
    this.history.delete(from);
    if (to !== null) this.history.set(to, [...ring]);
    for (const f of ring) {
      const id = f.meta?.commandId;
      const rings = id === undefined ? undefined : this.lineRings.get(id);
      if (id === undefined || rings === undefined) continue;
      rings.delete(from);
      if (to !== null) rings.add(to);
      if (rings.size === 0) this.lineRings.delete(id);
    }
  }

  /**
   * Every channel visible to `actor`: the subjects they may read with a chat
   * lit, plus the ad-hoc handles they are a member of.
   */
  public async visibleChannels(actor: Stuff): Promise<{
    persistent: Subject[];
    adHoc: AdHocChannel[];
  }> {
    AccessApi.requireActor(actor);
    const persistent = (await SubjectApi.readableBy(actor)).filter((s) => s.hasChat());
    const adHoc: AdHocChannel[] = [];
    for (const ad of this.byHandle.values()) {
      if (this.isAdHocMember(actor, ad)) adHoc.push(ad);
    }
    return { persistent, adHoc };
  }

  /**
   * The live audience for a subject's chat — everyone in the world who may
   * read its path (D22) and is tuned in and not muted.
   *
   * The audience is always the REGISTRY (field) avatar, even for a player
   * who is currently inside a circle. Comms are seamless across the
   * boundary (Decision N), but the redirect belongs at the delivery seam —
   * `Avatar.handleMessage` forwards a parked body's frames to whatever
   * sockets the live vessel holds — not here.
   */
  public async audienceFor(channel: Subject): Promise<Stuff[]> {
    return (await this.tunedInMembers(channel)).filter((r) => !this.getSubscription(r, channel).muted);
  }

  /**
   * ⭐ A channel's members as Chat mode lists them (forums W8) — the `chat
   * who` read, muted members included: everyone loaded in the world who may
   * read its path (D22) and is tuned in. Whether each is connected now is
   * the reader's to ask. ⚠ Loaded only: an offline person is the person
   * handle's build, never a scan of stored characters.
   */
  @CallSecurity(FromForumSource)
  public async membersFor(channel: Subject): Promise<Avatar[]> {
    return this.tunedInMembers(channel);
  }

  /**
   * Post a chat frame to a subject's chat. Composes the Scene (toSelf +
   * toAudience), stamps `meta.channelId`, and pushes the frame into the
   * channel's history ring.
   *
   * ⭐ The readers and a closed subject first (D22–D23), then the admission
   * question (moderation-go-live D2): the speaker is asked of itself, at
   * the channel's node, before the fan-out — so a refused line reaches no
   * member and no history ring. The refusal is thrown; the command's root
   * words it.
   */
  public async postToChannel(
    speaker: Stuff,
    channel: Subject,
    body: string,
    opts?: { anonymous?: boolean; picks?: readonly MentionPick[] },
  ): Promise<void> {
    const refused = await SubjectApi.mayPost(speaker, channel, 'open-chat');
    if (refused !== null) throw refused;
    if (MixinApi.isCitizen(speaker)) {
      const moderated = speaker.expressionRefusal({
        kind: 'speech',
        node: new ModerationNode(`channel:${channel.getPath()}`),
        where: channel.getTitle(),
        text: body,
        freeSlots: [],
        private: false,
      });
      if (moderated) throw moderated;
    }
    await this.fanOutPost(speaker, channel, body, opts);
  }

  /**
   * ⭐ An ad-hoc (group-DM) post: every other member, the speaker's own
   * frame, and the handle's history ring — the fan-out and its gate in one
   * place (moderation-go-live D2; it was composed inline in the
   * controller). A group DM lands at no place and no channel, so only a
   * realm-wide act covers it; two people alone are a one-to-one DM.
   */
  public postAdHoc(speaker: Stuff, ad: AdHocChannel, body: string): void {
    if (MixinApi.isCitizen(speaker)) {
      const refused = speaker.expressionRefusal({
        kind: 'speech',
        node: new ModerationNode('realm'),
        text: body,
        freeSlots: [],
        private: ad.members.size <= 2,
      });
      if (refused) throw refused;
    }
    // ⭐ The line is an act on every member's screen (forums D17): its gutter
    // number resolves, so its author can edit or retract it.
    const commandId = ExecutionContextApi.getCurrentCommandContext()?.commandId;
    if (commandId) {
      ReactionApi.noteReactableAct({ commandId, subject: speaker, scope: `channel:${ad.handle}` });
      const author = speaker.getIdentityPath();
      if (author) this.lineAuthors.set(commandId, { who: author, anonymous: false });
    }
    const span = Mml.msg(body);
    for (const m of ad.members) {
      if (m === speaker) continue;
      MessageApi.scene(speaker)
        .topic('speech.channel')
        .modality('verbal-esp')
        .meta({ channelId: ad.handle })
        // ⭐ The channel in a field the record layer keeps (D6): a
        // backfilled frame filters into its channel's terminal too.
        .tags([`channel:${ad.handle}`, MessageApi.Tags.Privacy.Private])
        .toTarget(m, Mml.compose`[${ad.handle}] ${Mml.actor(speaker)}: ${span}`)
        .payload({
          channelId: ad.handle,
          channelName: ad.handle,
          speaker: MessageApi.refOf(speaker),
          text: body,
        })
        .send();
    }
    MessageApi.scene(speaker)
      .topic('speech.channel')
      .modality('verbal-esp')
      .meta({ channelId: ad.handle })
      .tags([`channel:${ad.handle}`, MessageApi.Tags.Privacy.Private])
      .toSelf(Mml.compose`[${ad.handle}] You: ${span}`)
      .payload({
        channelId: ad.handle,
        channelName: ad.handle,
        speaker: MessageApi.refOf(speaker),
        text: body,
      })
      .send();
    this.appendToHistory(ad.handle, {
      id: SecurityApi.uuid(),
      topic: 'speech.channel',
      tags: ['audience:witness', MessageApi.Tags.Privacy.Private],
      body: Mml.compose`[${ad.handle}] ${speaker.getPresentation()}: ${span}`.toString(),
      meta: {
        timestamp: Date.now(),
        modality: 'verbal-esp',
        channelId: ad.handle,
        ...(commandId ? { commandId } : {}),
      },
      payload: {
        channelId: ad.handle,
        channelName: ad.handle,
        speaker: MessageApi.refOf(speaker),
        text: body,
      },
    });
  }

  /** The persistent channel's fan-out, after the gate. */
  private async fanOutPost(
    speaker: Stuff,
    channel: Subject,
    body: string,
    opts?: { anonymous?: boolean; picks?: readonly MentionPick[] },
  ): Promise<void> {
    if (!MixinApi.isSensor(speaker)) {
      throw new Error('ChannelCatalogue.postToChannel: speaker must be a Sensor');
    }
    // ⭐⭐ Which FORM signs the line — the whole of the anonymity design,
    // and it costs one word at the call site rather than a parallel path.
    //
    //   forbidden + plain  → `bare`: the NAME, for everyone. ⭐ Hood or
    //                        no hood: a channel is not LOOKING at you, so
    //                        a disguise never reaches it.
    //   forbidden + --anon → `bare` TOO. ⭐⭐ The flag is a REQUEST the
    //                        channel may decline, not a precondition
    //                        that fails: you always get to speak, and
    //                        the channel decides whether your name
    //                        shows. The controller says so out loud.
    //   permitted + plain  → `acquainted` (species W6, D15): your NAME to
    //                        a reader who knows you, your handle (job,
    //                        else *someone* — never your species) to one
    //                        who does not. A channel sees no body, so a
    //                        hood does not reach it either way (G11).
    //   permitted + --anon → `handle`: "a weaver". No `stuff-id` on the
    //                        tag, and no speaker ref on the payload.
    // ⚠ The channel's setting is checked FIRST: a forbidding channel
    // names you whether or not you asked not to be named.
    const anonymous = opts?.anonymous === true && channel.permitsAnonymity();
    const form: PresentationForm = anonymous
      ? 'handle'
      : channel.permitsAnonymity()
        ? 'acquainted'
        : 'bare';
    // ⭐ A subject's chat is named by its PATH on the wire (D21): the
    // channel id, its tag and its reaction scope; its title is what a line
    // shows.
    const channelId = channel.getPath();
    const channelName = channel.getTitle();
    // ⭐ Stamped through the one pipeline under the chat policy (forums D4),
    // FIRST — a line it refuses reaches nobody and introduces nobody. A
    // `[[…]]` naming two kinds or an `@name` naming two people asks which
    // (G1, D7); `@here`/`@channel` from anyone but the holder or a seat
    // reaching here is refused (G6, D19). The command's root words it.
    // The composer's picks (D7, D22) ride along; the stamp validates each.
    const stamped = await WikiApi.stamp(body, { ...CHAT_SPOILERS, picks: opts?.picks ?? [] });
    if (!stamped.ok) throw new Refusal(stamped.reason, stamped.facts);
    if (stamped.mass !== null && !(await this.mayCallWhole(speaker, channel))) {
      throw new Refusal('mention-mass-not-held', { channel: inSentence(channelName), mass: stamped.mass });
    }
    const audience = await this.audienceFor(channel);
    // ⭐ A plain post introduces its speaker to the readers who TAKE the
    // line (D15): the audience is past the mute filter already, and a
    // reader who ignores or blocks the speaker learns nothing (the
    // requirements: *a muted or blocking reader learns nothing*). Done
    // before each reader's render, so the first line already names them.
    // `--anon` never introduces, and delivery is untouched here either
    // way: dropping a line by omission would unmask an anonymous author.
    if (opts?.anonymous !== true) this.introduceTo(speaker, audience);
    // ⭐ A line signed with the name shows it on this channel: from now on
    // a join or a login here may introduce the speaker (the owner's
    // 2026-12-17 ruling; {@link introduceJoiner}).
    if (!anonymous && MixinApi.isAcquaintance(speaker)) speaker.notePostedPlainly(channelId);
    const commandId = ExecutionContextApi.getCurrentCommandContext()?.commandId;
    const reactionScope = `channel:${channelId}`;
    // The speaker opens the line, so a handle reads with its capital
    // (*[lounge] Someone: …*, *[lounge] A weaver: …*) — taken after the
    // name resolves per reader; a name is unchanged.
    const speakerName = Mml.actor(speaker, { form }).capitalized();
    // ⭐ The message is a `<msg>` span (forums D18): an edit replaces the
    // span in every copy and each reader keeps their own prefix.
    const safeBody = Mml.msg(Mml.fromMarkup(stamped.body));
    const selfBody = Mml.compose`[${channelName}] You: ${safeBody}`;
    const peerBody = Mml.compose`[${channelName}] ${speakerName}: ${safeBody}`;

    // ⭐ The channel rides a TAG as well as meta/payload (client-surface
    // D6): the record layer stores tags verbatim and nothing else of the
    // frame's shape, so a backfilled line can only find its channel's
    // terminal by this.
    const channelTag = `channel:${channelId}`;
    // ⭐ A subject only its readers read is a private frequency (chat.md);
    // a public one is a common band and stays in the clear (broadcast-ready
    // D8 — the server says which, the client never guesses).
    const privacyTags =
      (await SubjectApi.readersWord(channelId)) === 'private' ? [MessageApi.Tags.Privacy.Private] : [];
    // ⭐ The act is noted BEFORE the line fans out (moderation-go-live W10,
    // found by its drive): a witness's gutter ring maps a delivered frame to
    // its act only when the act is already known at delivery
    // (`Application.sendMessageToInteractive`), so a line noted after fan-out
    // had a gutter number on screen that `react`/`conduct report`/`mod mute`/`mod delete
    // --msg` could never resolve. An anonymous line stays anonymous: the
    // ignore check reads a channel line's speaker off its payload only.
    // ⭐ Who wrote the line, kept where no client reads it (D17).
    const author = speaker.getIdentityPath();
    if (commandId && author) this.lineAuthors.set(commandId, { who: author, anonymous });
    if (commandId) {
      ReactionApi.noteReactableAct({
        commandId,
        subject: speaker,
        scope: reactionScope,
        // The channel says how it signed the line: a personal list may
        // name an anonymous speaker by line only when the line named them
        // (moderation-go-live D25).
        form,
      });
    }

    MessageApi.scene(speaker)
      .topic('speech.channel')
      .modality('verbal-esp')
      .meta({ channelId })
      .tags([channelTag, ...privacyTags])
      .toSelf(selfBody)
      .payload({
        channelId,
        channelName,
        ...(anonymous ? {} : { speaker: MessageApi.refOf(speaker) }),
        text: body,
      })
      .send();

    const baseMeta: MessageFrame['meta'] = {
      timestamp: Date.now(),
      modality: 'verbal-esp',
      channelId,
      ...(commandId !== undefined ? { commandId } : {}),
    };
    const basePayload = {
      channelId,
      channelName,
      // ⚠ No speaker REF here, and none added for an anonymous post — omitted,
      // not blanked: a `StuffRef` carries a `stuffId`, and a client that has
      // one can ask the world about it. The rendered line is not the only
      // place a name can leak. `chatTemplate` already tolerates an absent
      // speaker (`App.tsx:67`).
      text: body,
    };

    // Self-exclusion by IDENTITY, not by object. The audience is always
    // the registry (field) avatar, but the speaker may be the vessel
    // that person is currently wearing — two different Stuff for one
    // human being. An `===` compare misses that, so a player posting
    // from inside their own circle received their own message twice:
    // once as "You", once as a stranger ("a human").
    const speakerIdentity = speaker.getIdentityPath();
    const readers = audience.filter(
      (a) => a !== speaker && (speakerIdentity === null || a.getIdentityPath() !== speakerIdentity),
    );
    const shown = await this.sendLine(channel, readers, peerBody, {
      tags: ['audience:witness', channelTag, ...privacyTags],
      meta: baseMeta,
      // ⭐ Named to each reader as their line signs it (sweep-2 D211).
      payload: (reader) => (anonymous ? basePayload : { ...basePayload, speaker: MessageApi.refOf(speaker, reader, form) }),
    });

    // ⭐ The ring is READ BY OTHERS (Chat mode opens a channel on it — forums
    // W12b), so it keeps a line as a reader who is not its speaker sees it,
    // rendered for no viewer: a plain line by the name in full (`bare`), and
    // a line on a channel that permits anonymity by its handle — the ring
    // never names someone a reader may not know (`acquainted` resolves per
    // reader, and a ring has no reader). It held the speaker's own "You:"
    // copy, so `chat history` called every line "You".
    const ringForm: PresentationForm = form === 'bare' ? 'bare' : 'handle';
    const ringName = Mml.actor(speaker, { form: ringForm }).capitalized();
    const ringBody = Mml.compose`[${channelName}] ${ringName}: ${safeBody}`;
    this.appendToHistory(channelId, {
      id: SecurityApi.uuid(),
      topic: 'speech.channel',
      tags: ['audience:witness', channelTag, ...privacyTags],
      body: ringBody.toString(),
      meta: { ...baseMeta },
      // ⭐ A handle's line has no speaker beside it (sweep-2 D231): `Mml` puts no
      // id in a handle's tag, and the id here said whose handle it was.
      payload:
        ringForm === 'handle'
          ? basePayload
          : { ...basePayload, speaker: { stuffId: speaker.stuffId, displayName: Mml.flatten(ringName.toString()) } },
    });

    await this.forwardLine(channel, Mml.flatten(stamped.body, 'folded'), shown, { from: anonymous ? null : speakerIdentity, line: commandId });

    // ⭐ Who the line names is told — after it landed (forums D8): each
    // person mentioned, and on `@here` / `@channel` the members (G6).
    await this.noticeNamed(speaker, channel, stamped, { form, anonymous, line: commandId });
  }

  /**
   * A channel's line to each of `readers`, as they see it; and who of them
   * was shown it, by identity: somebody at play, whose line could show it
   * (asked before it goes, by the rule that delivers it), and who does not
   * keep this feed quiet.
   */
  private async sendLine(
    channel: Subject,
    readers: readonly Stuff[],
    body: Mml,
    frame: { tags: readonly string[]; meta: MessageFrame['meta']; payload: (reader: Stuff) => Record<string, unknown> },
  ): Promise<Set<string>> {
    const shown = new Set<string>();
    for (const a of readers) {
      if (!MixinApi.isSensor(a)) continue;
      const who = a.getIdentityPath();
      try {
        // Theirs to answer, whichever side of a circle the speaker stands on.
        const { own, canShow } = await SecurityApi.projectAcross(a, undefined, async () => ({
          own: await feedTags(a, channel),
          canShow: MixinApi.isHasLine(a) && a.canBeShown('speech.channel'),
        }));
        a.onMessage({
          id: SecurityApi.uuid(),
          topic: 'speech.channel',
          tags: [...frame.tags, ...own],
          body: body.toString(a),
          meta: { ...frame.meta } as MessageFrame['meta'],
          payload: frame.payload(a),
        });
        if (who !== null && canShow && !own.includes(MessageApi.Tags.Attention.Quiet)) shown.add(who);
      } catch (err) {
        // ⭐ One reader who cannot be asked, or sent it, never keeps the line from the rest.
        void DiagnosticApi.record(DiagnosticApi.failure(`a line of ${channel.getPath()} did not reach them`, who, err)).catch((lost: unknown) =>
          console.warn(`ChannelCatalogue: a line of ${channel.getPath()} did not reach ${who}, and that was not kept`, lost),
        );
      }
    }
    return shown;
  }

  /**
   * ⭐ A feed's line, in the inbox of each follower who forwards it there (the
   * inbox build, D2), away or not: found by the channel's follow records, all of
   * them read once and those who forward it kept. `from` is who said it, when
   * the line names them; they are not sent their own. `line` is the act that
   * said it, by which a moderator's delete finds the copies.
   */
  private async forwardLine(
    channel: Subject,
    text: string,
    shown: ReadonlySet<string>,
    { from, line, once }: { from: string | null; line?: string | undefined; once?: string },
  ): Promise<void> {
    if (!channel.isReadOnly()) return;
    const path = channel.getPath();
    for (const who of await SubjectApi.followersOf(path, true)) {
      if (who === from) continue;
      await SocialApi.forwarded(who, {
        via: path,
        channel: channel.getLeaf(),
        text,
        shown: shown.has(who),
        ...(from !== null ? { from } : {}),
        ...(line !== undefined ? { line } : {}),
        ...(once !== undefined ? { once } : {}),
      });
    }
  }

  /**
   * ⭐ An institution speaks on its own feed (the inbox build, D20): the
   * sentence `reason` words, signed with the institution's name and with
   * nobody's else: the frame names no speaker, and carries no command a
   * reader could ask about. To whoever is tuned in, to the ring, and to the
   * inbox of whoever forwards it.
   *
   * ⚠ A row anybody may write names the feed, so it is asked here (P38): the
   * channel lies under the institution's own path and is one only its holder
   * posts on. One that is not is a defect of that row, kept as a diagnostic:
   * the act it tells of is done, and is not undone for it.
   *
   * ⭐ `key` names what is told, and is told once: a line the ring holds is not
   * said again, and an inbox that has the entry is not sent another. The ring
   * goes with the server, so after a crash the line is said again, to whoever is
   * in the world as the floors catch up, which is nobody.
   */
  @CallSecurity(FromChatLogic)
  public async announce(by: Announcer, at: string, key: string, reason: string, facts: Readonly<Record<string, unknown>>): Promise<void> {
    try {
      const channel = at.startsWith(`${by.path}/`) ? await SubjectApi.subjectAt(at) : null;
      if (channel === null || !channel.isReadOnly()) {
        throw new Error(`the feed ${at} of ${by.path} is not a read-only channel under its own path; nothing was posted`);
      }
      const said = await CommandApi.wordReason(reason, facts);
      if (said === null) throw new Error(`no reason row '${reason}' words a line for ${at}; nothing was posted`);
      const text = Mml.flatten(said.line.toString());
      const title = channel.getTitle();
      const body = Mml.compose`[${title}] ${`${by.name.charAt(0).toUpperCase()}${by.name.slice(1)}`}: ${Mml.msg(said.line)}`;
      const channelTag = `channel:${at}`;
      const tags = [
        'audience:witness',
        channelTag,
        ...((await SubjectApi.readersWord(at)) === 'private' ? [MessageApi.Tags.Privacy.Private] : []),
      ];
      const meta: MessageFrame['meta'] = { timestamp: Date.now(), modality: 'verbal-esp', channelId: at };
      const payload = { channelId: at, channelName: title, text };
      const once = `${at}#${key}`;
      const isFirst = !(this.history.get(at) ?? []).some((f) => f.id === once);
      const shown = isFirst
        ? await this.sendLine(channel, await this.audienceFor(channel), body, { tags, meta, payload: () => payload })
        : new Set<string>();
      if (isFirst) this.appendToHistory(at, { id: once, topic: 'speech.channel', tags, body: body.toString(), meta, payload });
      await this.forwardLine(channel, text, shown, { from: null, once });
    } catch (err) {
      void DiagnosticApi.record(DiagnosticApi.failure(`a line for ${at} was not posted`, by.path, err)).catch((lost: unknown) =>
        console.warn(`ChannelCatalogue: a line for ${at} was not posted, and that was not kept`, lost),
      );
    }
  }

  /**
   * ⭐ Tell the people a delivered line names (forums D8, G6) through
   * `SocialApi.notice`, which skips an NPC, the speaker and a blocking
   * reader, and files the inbox entry. `@here`: the members online and
   * tuned in, told at once only. `@channel`: every member the channel
   * reaches, told and filed. A person both named and called is told once.
   * Mute is not asked — a mention always notifies.
   */
  private async noticeNamed(
    speaker: Stuff,
    channel: Subject,
    stamped: { body: string; mentions: readonly string[]; mass: 'here' | 'channel' | null },
    how: { form: PresentationForm; anonymous: boolean; line?: string | undefined },
  ): Promise<void> {
    const sender = speaker.getIdentityPath();
    if (sender === null) return;
    const text = Mml.flatten(stamped.body, 'folded');
    const place = channel.getPath();
    const placeWords = `#${channel.getLeaf()}`;
    const told = new Set<string>();
    const tell = async (who: string, keep: boolean): Promise<void> => {
      if (told.has(who)) return;
      told.add(who);
      await SocialApi.notice(who, {
        kind: '/platform/news/mentions',
        reason: 'notify-mentioned',
        facts: { who: signatureFor(speaker, how.form, who), where: placeWords },
        from: sender,
        anonymous: how.anonymous,
        place,
        excerpt: text,
        ...(how.line !== undefined ? { line: how.line } : {}),
        opens: { runs: `chat history ${place}`, channel: place },
        keep,
      });
    };
    for (const who of stamped.mentions) await tell(who, true);
    if (stamped.mass === null) return;
    // The members in the world (the channel's live record) — told at once.
    for (const r of await this.tunedInMembers(channel)) {
      if (stamped.mass === 'here' && !r.isConnected()) continue;
      const who = r.getIdentityPath();
      if (who !== null) await tell(who, stamped.mass === 'channel');
    }
    if (stamped.mass !== 'channel') return;
    // ⭐ `@channel` reaches every member (G6): those who chose to follow it
    // and are away too — the follower record, filed to their inbox.
    for (const who of await SubjectApi.followersOf(place)) await tell(who, true);
  }

  /**
   * ⭐ May `speaker` call the whole channel (`@here`, `@channel`; G6, D19)?
   * Whoever holds the pen at its path, or a moderation seat whose reach
   * covers it — the reach question `mod` asks, asked alone.
   */
  private async mayCallWhole(speaker: Stuff, channel: Subject): Promise<boolean> {
    if (await DocumentApi.mayWrite(speaker, channel.getPath())) return true;
    return ModerationApi.reaches(`channel:${channel.getPath()}`);
  }

  public appendToHistory(channelId: string, frame: MessageFrame): void {
    let ring = this.history.get(channelId);
    if (!ring) {
      ring = [];
      this.history.set(channelId, ring);
    }
    ring.push(frame);
    const added = frame.meta?.commandId;
    if (added !== undefined) this.ringsOf(added).add(channelId);
    while (ring.length > historyCap()) {
      // A line out of the ring is out of reach (D17): its author and its
      // earlier texts go with it.
      const gone = ring.shift()?.meta?.commandId;
      if (gone !== undefined && !ring.some((f) => f.meta?.commandId === gone)) {
        const rings = this.lineRings.get(gone);
        rings?.delete(channelId);
        if (rings === undefined || rings.size === 0) {
          this.lineRings.delete(gone);
          this.lineAuthors.delete(gone);
          this.priorTexts.delete(gone);
        }
      }
    }
  }

  /**
   * ⭐ Retract a line from every history ring (moderation-go-live D13):
   * each frame the command composed reads `body` from now on, so a reader
   * opening the channel's history sees *removed by a moderator* in its
   * place — replaced, never removed. Returns how many frames changed.
   * Only the moderation record calls it (a `delete` is recorded first).
   */
  @CallSecurity(
    SecurityPolicies.FromModule('/platform/idea/api/ModerationLogic#ModerationLogic'),
  )
  public retractLine(commandId: string, body: string): number {
    return retractInRings(this.history, this.lineRings.get(commandId) ?? [], commandId, body);
  }

  /** The rings `commandId` sits in — made on first use. */
  private ringsOf(commandId: string): Set<string> {
    let rings = this.lineRings.get(commandId);
    if (!rings) {
      rings = new Set();
      this.lineRings.set(commandId, rings);
    }
    return rings;
  }

  // --- A line's author and holders: edit, retract, pin (forums D17–D19) ---

  /**
   * ⭐ `chat edit <#> <message>` (D18): the line's author replaces its
   * message. The new text is stamped and admitted as a new line would be;
   * every stored copy, the ring and the screens of exactly those who hold
   * the line read the new span with *(edited)*; the earlier text is kept
   * for the ring's life. A NEW mention notifies; one taken out is not
   * recalled. No time window (owner) — the reach is the ring's.
   */
  @CallSecurity(FromChatLogic)
  public async editLine(editor: Stuff, ref: ChatLineRef, text: string): Promise<ChatLineAnswer> {
    AccessApi.requireActor(editor);
    const found = await this.lineFor(editor, ref);
    if (found instanceof Refusal) return refusedBy(found);
    if (!this.wrote(editor, found.commandId)) return { ok: false, reason: 'chat-not-your-line', facts: {} };
    const { channel } = found;
    let inner: string;
    let stamped: { body: string; mentions: readonly string[]; mass: 'here' | 'channel' | null } | null = null;
    if (channel !== null) {
      const refused = await SubjectApi.mayPost(editor, channel, 'open-chat');
      if (refused !== null) return refusedBy(refused);
      const moderated = this.moderated(editor, `channel:${channel.getPath()}`, text, false, channel.getTitle());
      if (moderated !== null) return refusedBy(moderated);
      const s = await WikiApi.stamp(text, CHAT_SPOILERS);
      if (!s.ok) return { ok: false, reason: s.reason, facts: s.facts };
      if (s.mass !== null && !(await this.mayCallWhole(editor, channel))) {
        return { ok: false, reason: 'mention-mass-not-held', facts: { channel: inSentence(channel.getTitle()), mass: s.mass } };
      }
      stamped = s;
      inner = s.body;
    } else {
      const ad = this.byHandle.get(found.channelId);
      const moderated = this.moderated(editor, 'realm', text, (ad?.members.size ?? 0) <= 2);
      if (moderated !== null) return refusedBy(moderated);
      inner = Mml.escape(text);
    }
    const oldSpan = msgSpanOf(found.frame.body) ?? '';
    const pinned = PINNED_ATTR.test(oldSpan);
    const span = spanOf(`${inner} (edited)`, pinned);
    const prior = textOf(found.frame);
    if (prior !== null) {
      this.priorTexts.set(found.commandId, [...(this.priorTexts.get(found.commandId) ?? []), prior]);
    }
    amendInRings(this.history, this.lineRings.get(found.commandId) ?? [], found.commandId, span, text);
    await this.tellHolders(found.commandId, await RecordApi.amend({ commandId: found.commandId }, span));
    if (channel !== null && pinned) {
      await SubjectApi.setChatPins(
        channel.getPath(),
        channel.chatPins().map((p) => (p.commandId === found.commandId ? { ...p, text: inner } : p)),
      );
    }
    if (channel !== null && stamped !== null) {
      const before = mentionsIn(oldSpan);
      const anonymous = this.lineAuthors.get(found.commandId)?.anonymous === true;
      const form: PresentationForm = anonymous ? 'handle' : channel.permitsAnonymity() ? 'acquainted' : 'bare';
      await this.noticeNamed(
        editor,
        channel,
        { body: stamped.body, mentions: stamped.mentions.filter((m) => !before.has(m)), mass: null },
        { form, anonymous, line: found.commandId },
      );
    }
    return { ok: true, reason: 'chat-edited', facts: { channel: found.name, text: Mml.flatten(inner) } };
  }

  /**
   * ⭐ `chat delete <#>` (D18): the line's author retracts it — every copy,
   * the ring and its holders' screens read *retracted by its author*, as a
   * moderator's delete reads *removed by a moderator*. A pin of it goes.
   */
  @CallSecurity(FromChatLogic)
  public async retractOwnLine(author: Stuff, ref: ChatLineRef): Promise<ChatLineAnswer> {
    AccessApi.requireActor(author);
    const found = await this.lineFor(author, ref);
    if (found instanceof Refusal) return refusedBy(found);
    if (!this.wrote(author, found.commandId)) return { ok: false, reason: 'chat-not-your-line', facts: {} };
    const body = Mml.em('retracted by its author').toString();
    retractInRings(this.history, this.lineRings.get(found.commandId) ?? [], found.commandId, body);
    this.priorTexts.delete(found.commandId);
    const { owners } = await RecordApi.retract({ commandId: found.commandId }, body);
    await this.tellHolders(found.commandId, { amended: owners.map((owner) => ({ owner, body })) });
    await SocialApi.retractLine(found.commandId, body);
    const channel = found.channel;
    if (channel !== null && channel.chatPins().some((p) => p.commandId === found.commandId)) {
      await SubjectApi.setChatPins(
        channel.getPath(),
        channel.chatPins().filter((p) => p.commandId !== found.commandId),
      );
    }
    return { ok: true, reason: 'chat-retracted', facts: { channel: inSentence(found.name) } };
  }

  /**
   * ⭐ `chat pin <#>` / `chat unpin <#>` (D19): the channel's holder — the
   * pen at its path — or a moderation seat whose reach covers it (the
   * question `mod` asks, asked once in {@link mayCallWhole}). The pin is
   * kept on the subject; every copy of the line carries the pin mark.
   */
  @CallSecurity(FromChatLogic)
  public async pinLine(actor: Stuff, ref: ChatLineRef, on: boolean): Promise<ChatLineAnswer> {
    AccessApi.requireActor(actor);
    const found = await this.lineFor(actor, ref);
    if (found instanceof Refusal) return refusedBy(found);
    const channel = found.channel;
    // A group DM has no path, and so no pins (D19).
    if (channel === null) return { ok: false, reason: 'chat-no-pins-here', facts: {} };
    if (!(await this.mayCallWhole(actor, channel))) {
      return { ok: false, reason: 'subject-no-pen', facts: { path: channel.getPath() } };
    }
    const facts = { line: ref.number, channel: inSentence(found.name) };
    const oldSpan = msgSpanOf(found.frame.body) ?? '';
    const pins = channel.chatPins().filter((p) => p.commandId !== found.commandId);
    if (on) {
      const author = this.lineAuthors.get(found.commandId);
      const by = author !== undefined && !author.anonymous ? author.who : undefined;
      const pinner = actor.getIdentityPath() ?? '';
      pins.push({
        commandId: found.commandId,
        text: innerOf(oldSpan).replace(/ \(edited\)$/, ''),
        ...(by !== undefined ? { by } : {}),
        handle: awaySignature(author, channel),
        at: Date.now(),
        pinnedBy: pinner,
        pinnedByName: nameOf(actor),
      });
    }
    await SubjectApi.setChatPins(channel.getPath(), pins);
    const span = spanOf(innerOf(oldSpan), on);
    if (span !== oldSpan) {
      amendInRings(this.history, this.lineRings.get(found.commandId) ?? [], found.commandId, span, null);
      await this.tellHolders(found.commandId, await RecordApi.amend({ commandId: found.commandId }, span));
    }
    return { ok: true, reason: on ? 'chat-pinned' : 'chat-unpinned', facts };
  }

  /** ⭐ `chat pins <channel>` (D19): its pinned lines as `reader` is shown them, newest pin first. */
  @CallSecurity(FromChatLogic)
  public async pinsFor(reader: Stuff, word: string): Promise<ChatPinsResult> {
    AccessApi.requireActor(reader);
    const ad = this.byHandle.get(word);
    if (ad) {
      if (!this.isAdHocMember(reader, ad)) return { ok: false, reason: 'not-channel-member', facts: { name: word } };
      return { ok: true, channel: ad.handle, pins: [] };
    }
    const named = await this.resolveFor(reader, word);
    if (!named.ok) return named;
    const channel = named.channel;
    const form: PresentationForm = channel.permitsAnonymity() ? 'acquainted' : 'bare';
    const pins = [...channel.chatPins()].reverse().map((p): ChatPinView => {
      const body = p.by !== undefined ? (StuffApi.findByIdentityPath(p.by)[0] ?? null) : null;
      const speaker =
        body !== null && MixinApi.isSensor(reader)
          ? Mml.flatten(Mml.actor(body, { form }).capitalized().toString(reader))
          : p.handle;
      return { commandId: p.commandId, speaker, text: Mml.flatten(p.text), pinnedBy: p.pinnedByName, age: ageOf(Date.now() - p.at) };
    });
    return { ok: true, channel: inSentence(channel.getTitle()), pins };
  }

  /**
   * The line `ref` names for `actor`, in a ring of a channel they may
   * read: its channel (null for a group DM), its frame and its name — or
   * why not. ⚠ A line out of the ring (older than its last 200, or from
   * before a restart) is out of reach (D17).
   */
  private async lineFor(
    actor: Stuff,
    ref: ChatLineRef,
  ): Promise<
    | { commandId: string; channelId: string; frame: MessageFrame; channel: Subject | null; name: string }
    | Refusal
  > {
    AccessApi.requireActor(actor);
    const commandId = ref.commandId;
    if (commandId === null) return new Refusal('chat-no-such-line', { line: ref.number });
    for (const channelId of [...(this.lineRings.get(commandId) ?? [])]) {
      const frame = this.history.get(channelId)?.find((f) => f.meta?.commandId === commandId);
      if (frame === undefined) continue;
      const ad = this.byHandle.get(channelId);
      if (ad) {
        if (!this.isAdHocMember(actor, ad)) break;
        if (msgSpanOf(frame.body) === null) return new Refusal('chat-line-gone', { line: ref.number, channel: ad.handle });
        return { commandId, channelId, frame, channel: null, name: ad.handle };
      }
      const named = await this.resolveFor(actor, channelId);
      if (!named.ok) break;
      const name = named.channel.getTitle();
      // A retracted line is no longer one to edit or pin.
      if (msgSpanOf(frame.body) === null) return new Refusal('chat-line-gone', { line: ref.number, channel: name });
      return { commandId, channelId, frame, channel: named.channel, name };
    }
    // Gone from the ring: name the channel when the act still says where it landed.
    const scope = ReactionApi.actInfo(commandId)?.scope ?? '';
    const where = scope.startsWith('channel:') ? scope.slice('channel:'.length) : '';
    if (where !== '') {
      const ad = this.byHandle.get(where);
      const channel = ad ? null : await SubjectApi.subjectAt(where);
      const name = ad ? ad.handle : channel?.getTitle();
      if (name !== undefined) return new Refusal('chat-line-gone', { line: ref.number, channel: name });
    }
    return new Refusal('chat-no-such-line', { line: ref.number });
  }

  /** Did `who` write the line `commandId` (D17's side map, by identity)? */
  private wrote(who: Stuff, commandId: string): boolean {
    const author = this.lineAuthors.get(commandId);
    return author !== undefined && author.who === who.getIdentityPath();
  }

  /** The admission question a line is asked (moderation-go-live D2), for an edit's new text. */
  private moderated(speaker: Stuff, node: string, text: string, isPrivate: boolean, where?: string): Refusal | null {
    if (!MixinApi.isCitizen(speaker)) return null;
    return speaker.expressionRefusal({
      kind: 'speech',
      node: new ModerationNode(node),
      ...(where !== undefined ? { where } : {}),
      text,
      freeSlots: [],
      private: isPrivate,
    });
  }

  /**
   * ⭐ Tell exactly the people who hold a line what it reads now (D18, P17):
   * each owner's sessions get the `line-retracted` envelope with THEIR
   * copy's body — the envelope that means *this line's body changed*.
   */
  private async tellHolders(
    commandId: string,
    changed: { amended: ReadonlyArray<{ owner: string; body: string }> },
  ): Promise<void> {
    for (const { owner, body } of changed.amended) {
      const holder = PlayerApi.findAvatarByPlayerId(owner);
      // getInteractives() is undefined on an avatar mid-teardown.
      for (const interactive of holder?.getInteractives() ?? []) {
        interactive.sendEnvelope({ type: 'line-retracted', commandId, body });
      }
    }
  }

  /**
   * ⭐ The history ring of a channel, for a READER (controller-liquidity
   * D9): an ad-hoc handle's members, a subject's readers. `word` is an
   * ad-hoc handle, or a subject named by its path or last word.
   */
  public async historyFor(reader: Stuff, word: string): Promise<ChannelHistoryResult> {
    AccessApi.requireActor(reader);
    const ad = this.byHandle.get(word);
    if (ad) {
      if (!this.isAdHocMember(reader, ad)) {
        return { ok: false, reason: 'not-channel-member', facts: { name: word } };
      }
      return { ok: true, frames: this.history.get(word) ?? [] };
    }
    const named = await this.resolveFor(reader, word);
    if (!named.ok) return named;
    return { ok: true, frames: this.history.get(named.channel.getPath()) ?? [] };
  }

  /**
   * Is `actor` in this ad-hoc channel — the live body, or the same
   * PERSON stood back up (keyed on `getIdentityPath()`: every player
   * shares one lineage, so a template-path match admitted everyone).
   */
  private isAdHocMember(actor: Stuff, ad: AdHocChannel): boolean {
    if (ad.members.has(actor)) return true;
    const key = actor.getIdentityPath() ?? '';
    return key !== '' && [...ad.members].some((m) => m.getIdentityPath() === key);
  }

  // --- Subscription (mapped onto the per-subject store) -------------

  /** A player's chat subscription for a subject's chat (its `open-chat` surface). */
  public getSubscription(avatar: Avatar, channel: Subject): ChannelSubscription {
    const sub = subscriptionsOf(avatar, channel);
    return { tunedIn: sub.followed, muted: sub.mutedSurfaces.includes('open-chat') };
  }

  /**
   * Set a player's chat subscription. ⭐ Tuning in (`chat join`) is a
   * JOIN: the joiner and the channel's audience introduce themselves to
   * each other ({@link introduceJoiner}). Leaving does nothing — nobody
   * forgets a name because somebody stopped listening.
   */
  public async setSubscription(
    avatar: Avatar,
    channel: Subject,
    next: Partial<ChannelSubscription>,
  ): Promise<ChannelSubscription> {
    const path = channel.getPath();
    const current = subscriptionsOf(avatar, channel);
    const muted = new Set(current.mutedSurfaces);
    if (next.muted === true) muted.add('open-chat');
    if (next.muted === false) muted.delete('open-chat');
    // ⭐ Through the person's own subscription write — the subject logic's
    // one write, which keeps the follower record beside the stored bit.
    const stored = await avatar.updateSubjectSubscription(path, {
      followed: next.tunedIn ?? current.followed,
      mutedSurfaces: [...muted],
    });
    // ⭐ The channel's live record moves with the join or the leave.
    const playerId = avatar.getPlayerId();
    if (this.tunedIn.has(path)) {
      if (stored.followed && this.present.has(playerId)) this.list(path, playerId, avatar);
      else this.unlist(path, playerId);
    }
    if (next.tunedIn === true) await this.introduceJoiner(avatar, channel);
    // ⭐ A join, a leave or a mute moves the channel's member list (forums
    // W8): the forum source re-reads only that channel's subscribers — and
    // the person's own subject list, whose `followed` just moved.
    SubscriptionApi.poke(SUBSCRIPTION_SOURCES.forum, avatar, { channel: path });
    return this.getSubscription(avatar, channel);
  }

  // --- Introductions (species W6, D15; the owner's 2026-12-16 ruling) ---

  /**
   * ⭐ `joiner` joins `channel`'s audience: with their own
   * `social.autoIntroduceChannels` on, every audience member who does not
   * know them learns their name; and each member whose own setting is on
   * is learned by the joiner. A joiner who is not in the audience (the
   * channel muted, or not tuned in) exchanges nothing. Sourced `channel`,
   * no line and no event; only a MISSING name is written.
   *
   * ⭐⭐ Two rules a post does not need (the owner's 2026-12-17 rulings),
   * because here there is no line — the name is pushed, not read:
   *   - no introduction crosses an ignore or a block in EITHER direction:
   *     if a member ignores or blocks the joiner, neither learns the other
   *     from the join;
   *   - on a channel that permits anonymity, only a person who has posted
   *     PLAINLY there is introduced (they have shown their name on it); a
   *     participant who has only ever posted `--anon` is named to nobody.
   *     A forbidding channel names everyone anyway, so it introduces as is.
   *     (The fact is the introducer's — `AcquaintanceMixin.hasPostedPlainly`.)
   *
   * The audience is the REGISTRY avatars (see {@link audienceFor}), so the
   * joiner is found in it by identity. NPCs are not in a channel's
   * audience, so they neither learn nor are learned here.
   */
  private async introduceJoiner(joiner: Stuff, channel: Subject): Promise<void> {
    const key = joiner.getIdentityPath();
    if (!key) return;
    const audience = await this.audienceFor(channel);
    const self = audience.find((a) => a.getIdentityPath() === key);
    if (self === undefined) return;
    const shownOn = channel.permitsAnonymity() ? channel.getPath() : undefined;
    const apart = (a: Stuff, b: Stuff): boolean => this.shuns(a, b) || this.shuns(b, a);
    this.introduceTo(self, audience.filter((m) => !apart(self, m)), shownOn);
    for (const member of audience) {
      if (member !== self && !apart(self, member)) this.introduceTo(member, [self], shownOn);
    }
  }

  /**
   * ⭐ Coming online is joining again every channel `avatar` JOINED — a
   * stored subscription that follows it (`chat join`, `subject follow`) and
   * has not muted it — one pass per login, from the session's start.
   *
   * ⚠ Not the channels followed only by DEFAULT (every subject you may
   * read): the seeded public channels (`help`, the floor) would make every
   * person online known to every other at each login, and a name is
   * something you learn by an act. Whether you may still read it is
   * {@link introduceJoiner}'s audience question.
   */
  public async introduceOnLogin(avatar: Avatar): Promise<void> {
    for (const path of avatar.subscribedSubjectPaths()) {
      const stored = avatar.getSubjectSubscription(path);
      if (stored?.followed !== true || stored.mutedSurfaces.includes('open-chat')) continue;
      const channel = await SubjectApi.subjectAt(path);
      if (channel !== null && channel.hasChat()) await this.introduceJoiner(avatar, channel);
    }
  }

  /**
   * ⭐⭐ THE rule of who learns `introducer`'s name from a channel — a post,
   * a join and a login all ask it. Of `readers` (already the audience: may
   * read, tuned in, not muted), one who ignores or blocks the introducer
   * learns nothing (a join drops the reverse too — {@link introduceJoiner});
   * the introducer's own setting, the name and the already-known check are
   * {@link Acquaintance.introduceOnChannel}'s.
   */
  private introduceTo(introducer: Stuff, readers: readonly Stuff[], onlyIfShownOn?: string): void {
    if (!MixinApi.isAcquaintance(introducer)) return;
    const admitted = readers.filter((r) => !this.shuns(r, introducer));
    introducer.introduceOnChannel(admitted, onlyIfShownOn === undefined ? undefined : { onlyIfShownOn });
  }

  /** Does `who` ignore or block `other`? */
  private shuns(who: Stuff, other: Stuff): boolean {
    if (!MixinApi.isContacts(who)) return false;
    // Whom they have shut out is theirs to answer, whichever side of a circle each stands.
    return SecurityApi.projectAcross(who, undefined, () => who.ignores(other) || who.blocks(other));
  }

  // --- Lifecycle: light / promote / anonymity -----------------------

  /**
   * `chat on <subject>`: light a subject's chat — the pen at its path,
   * asked in the subject logic (D21).
   */
  public async attachChat(actor: Stuff, word: string): Promise<SubjectAnswer> {
    SecurityApi.assertFieldMutation(this, 'attachChat');
    return SubjectApi.light(actor, word, 'open-chat');
  }

  /**
   * ⭐ `chat promote <handle> <name>` (D23): a group DM becomes a subject in
   * the promoter's home with its chat lit, readable by the conversation's
   * members — allowed by the promoter, in their own frame. Members and
   * history transfer; the ad-hoc entry is disbanded.
   */
  public async promoteAdHoc(handle: string, name: string, promoter: Stuff): Promise<SubjectAnswer> {
    AccessApi.requireActor(promoter);
    SecurityApi.assertFieldMutation(this, 'promoteAdHoc');
    const ad = this.byHandle.get(handle);
    if (!ad || !this.isAdHocMember(promoter, ad)) {
      return { ok: false, reason: 'not-channel-member', facts: { name: handle } };
    }
    const made = await SubjectApi.make(promoter, name);
    if (!made.ok) return made;
    const lit = await SubjectApi.light(promoter, made.path, 'open-chat');
    if (!lit.ok) return lit;
    for (const m of ad.members) {
      const id = m.getIdentityPath();
      if (m === promoter || !id || id === promoter.getIdentityPath()) continue;
      await SubjectApi.allowReader(promoter, made.path, id);
    }
    // Its readers just changed: its live record is built afresh at its next read.
    this.forgetMembers(made.path);
    this.moveRing(handle, made.path);
    this.byHandle.delete(handle);
    const channel = await SubjectApi.subjectAt(made.path);
    if (channel !== null) {
      // The server's own words, not the promoter's: no admission question.
      await this.fanOutPost(promoter, channel, `Promoted this conversation to channel '${name}'.`);
    }
    return { ok: true, reason: 'subject-chat-promoted', facts: { path: made.path }, path: made.path };
  }

  /**
   * Set whether a subject's chat permits anonymous posts — the holder's call
   * about their own space, the pen at the subject's path.
   */
  public async setAnonymity(
    actor: Stuff,
    word: string,
    anonymity: ChannelAnonymity,
  ): Promise<SubjectAnswer> {
    SecurityApi.assertFieldMutation(this, 'setAnonymity');
    const named = await this.resolveFor(actor, word);
    if (!named.ok) return named;
    return SubjectApi.light(actor, named.channel.getPath(), 'open-chat', { anonymity });
  }

  /**
   * ⭐ Who may post on a subject's chat: every reader, or only whoever holds
   * it (the inbox build, D19) — the holder's call, as {@link setAnonymity}
   * is. Whoever hears the channel goes on hearing it.
   */
  public async setPosting(actor: Stuff, word: string, posting: ChannelPosting): Promise<SubjectAnswer> {
    SecurityApi.assertFieldMutation(this, 'setPosting');
    const named = await this.resolveFor(actor, word);
    if (!named.ok) return named;
    const lit = await SubjectApi.light(actor, named.channel.getPath(), 'open-chat', { posting });
    return lit.ok ? { ...lit, reason: `chat-posting-${posting}`, facts: { channel: named.channel.getLeaf() } } : lit;
  }

  public async reservedNames(): Promise<ReadonlySet<string>> {
    return SubjectApi.reservedNames();
  }

  public canDestruct(): VetoResult {
    return {
      ok: false,
      reason:
        'ChannelCatalogue is a system singleton and cannot be destructed; ' +
        'use forceDestruct (admin-gated) if you really mean it',
    };
  }
}

function avatarPlayerIdOf(s: Stuff): string {
  if (PlayerApi.isAvatarStuff(s)) return s.getPlayerId();
  return s.stuffId;
}

/**
 * ⭐ A feed's line reaches each reader as they set that feed (the inbox build,
 * D13): `quiet` is for the channel's own pane alone, `toast` pops up. Any other
 * channel's line is what it always was.
 */
async function feedTags(reader: Stuff, channel: Subject): Promise<string[]> {
  if (!channel.isReadOnly() || !MixinApi.isSubjectSubscriber(reader)) return [];
  const { level } = await reader.subjectSubscription(channel.getPath());
  if (level === 'quiet') return [MessageApi.Tags.Attention.Quiet];
  return level === 'toast' ? [MessageApi.Tags.Attention.Toast] : [];
}

/** A person's stored subscription to `channel`, with its defaults (nothing muted, and followed unless it is one to join). */
function subscriptionsOf(avatar: Avatar, channel: Subject): { followed: boolean; mutedSurfaces: SubjectSurface[] } {
  const raw = avatar.getSubjectSubscription(channel.getPath());
  return {
    followed: typeof raw?.followed === 'boolean' ? raw.followed : channel.isFollowedByDefault(),
    mutedSurfaces: Array.isArray(raw?.mutedSurfaces) ? [...raw.mutedSurfaces] : [],
  };
}

/** A channel's title mid-sentence: `The Floor` → `the Floor`. */
function inSentence(title: string): string {
  return title.replace(/^The /, 'the ');
}

/**
 * How a line signed `speaker` to the person at `who` (forums D8): rendered
 * for them when they are loaded, so the notice names the speaker as the
 * line did. For one who is away, a channel that names everyone (`bare`) or
 * nobody (`handle`) signs the same for all; one that names you only to
 * those who know you (`acquainted`) signs with the handle — a notice never
 * names somebody the line would not have.
 */
function signatureFor(speaker: Stuff, form: PresentationForm, who: string): string {
  const reader = StuffApi.findByIdentityPath(who).find((s) => MixinApi.isSensor(s)) ?? null;
  if (reader !== null && MixinApi.isSensor(reader)) {
    return Mml.flatten(Mml.actor(speaker, { form }).capitalized().toString(reader));
  }
  if (form === 'bare' && MixinApi.isNamed(speaker) && speaker.getName()) return speaker.getName();
  return Mml.flatten(Mml.actor(speaker, { form: 'handle' }).capitalized().toString());
}

/** Who wrote a line: their identity path, and whether they asked to sign it anonymously. */
interface LineAuthor {
  readonly who: string;
  readonly anonymous: boolean;
}

/** A refusal handed on as a line answer. */
function refusedBy(r: Refusal): { ok: false; reason: string; facts: Record<string, unknown> } {
  return { ok: false, reason: r.reason, facts: (r.facts ?? {}) as Record<string, unknown> };
}

/** A line's `<msg>` region (forums D18). */
const MSG_SPAN = /<msg(?:\s[^>]*)?>[\s\S]*?<\/msg>/;
/** The pin mark on a line's `<msg>` (D19). */
const PINNED_ATTR = /^<msg\s[^>]*\bpinned="true"/;

/** The `<msg>` region of a body, or null when it has none (a retracted line). */
function msgSpanOf(body: string): string | null {
  return MSG_SPAN.exec(body)?.[0] ?? null;
}

/** The inside of a `<msg>` region. */
function innerOf(span: string): string {
  return span.replace(/^<msg(?:\s[^>]*)?>/, '').replace(/<\/msg>$/, '');
}

/** A `<msg>` region around `inner` (markup), with the pin mark when pinned. */
function spanOf(inner: string, pinned: boolean): string {
  return pinned ? `<msg pinned="true">${inner}</msg>` : `<msg>${inner}</msg>`;
}

/** The people a span mentions (`<mention who>`), by identity path. */
function mentionsIn(span: string): Set<string> {
  return new Set([...span.matchAll(/<mention\s[^>]*\bwho="([^"]*)"/g)].map((m) => m[1]!));
}

/** The line's text as its writer typed it, from the ring frame's payload. */
function textOf(frame: MessageFrame): string | null {
  const text = (frame.payload as { text?: unknown } | undefined)?.text;
  return typeof text === 'string' ? text : null;
}

/** Retract `commandId` in every ring: each frame reads `body` and keeps no payload text. */
function retractInRings(
  history: Map<string, MessageFrame[]>,
  channels: Iterable<string>,
  commandId: string,
  body: string,
): number {
  if (!commandId) return 0;
  let n = 0;
  for (const channelId of [...channels]) {
    const ring = history.get(channelId);
    if (ring === undefined) continue;
    history.set(
      channelId,
      ring.map((f) => {
        if (f.meta?.commandId !== commandId) return f;
        n++;
        // The payload carries the line's text for structured readers;
        // a retracted line keeps none of it.
        const { payload: _dropped, ...rest } = f;
        return { ...rest, body };
      }),
    );
  }
  return n;
}

/** Amend `commandId` in every ring: its `<msg>` region becomes `span` (and its payload text `text`, when given). */
function amendInRings(
  history: Map<string, MessageFrame[]>,
  channels: Iterable<string>,
  commandId: string,
  span: string,
  text: string | null,
): void {
  for (const channelId of [...channels]) {
    const ring = history.get(channelId);
    if (ring === undefined) continue;
    history.set(
      channelId,
      ring.map((f) => {
        if (f.meta?.commandId !== commandId || msgSpanOf(f.body) === null) return f;
        const body = f.body.replace(MSG_SPAN, () => span);
        const payload =
          text !== null && f.payload !== undefined ? { ...(f.payload as Record<string, unknown>), text } : f.payload;
        return { ...f, body, ...(payload !== undefined ? { payload } : {}) };
      }),
    );
  }
}

/**
 * How a pinned line signs its writer to a reader the writer is not loaded
 * for: the name on a channel that names everyone, else the handle — never
 * a name the line would not have shown (D19).
 */
function awaySignature(author: LineAuthor | undefined, channel: Subject): string {
  const speaker = author !== undefined ? (StuffApi.findByIdentityPath(author.who)[0] ?? null) : null;
  if (speaker === null) return 'Someone';
  if (author?.anonymous === false && !channel.permitsAnonymity() && MixinApi.isNamed(speaker) && speaker.getName()) {
    return speaker.getName();
  }
  return Mml.flatten(Mml.actor(speaker, { form: 'handle' }).capitalized().toString());
}

/** A person's name as a pin records who pinned (their own name). */
function nameOf(who: Stuff): string {
  return MixinApi.isNamed(who) && who.getName() ? who.getName() : who.getPresentation();
}

/** How long ago, in the inbox's short words: `0m`, `2m`, `1h`, `3d`. */
function ageOf(ms: number): string {
  const m = Math.floor(Math.max(0, ms) / 60000);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}
