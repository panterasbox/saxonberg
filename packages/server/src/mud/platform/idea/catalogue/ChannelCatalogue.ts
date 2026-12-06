/**
 * ChannelCatalogue — singleton Idea owning all chat runtime state.
 *
 * Post-retrofit, identity + audience live on the {@link Subject} layer
 * (`Channel.subject` → `Subject.owner` + `Subject.groupRef`). This
 * catalogue owns the chat-specific runtime: the `Channel` cache, the
 * ad-hoc registry, the history rings, and the audience-fanout
 * chokepoint. Subject resolution, group minting, and the per-subject
 * subscription store live on `SubjectCatalogue` (reached via the peer
 * singleton); chat reads them through here.
 *
 * Holds:
 *   - `byName: Map<string, Channel>` — persistent channel cache,
 *     warmed at `onCreate` via `Channel.find({})`.
 *   - `byHandle: Map<string, AdHocChannel>` — runtime-only ad-hoc
 *     registry (no subject — `'ad-hoc'` stays runtime-only in v1).
 *   - `history: Map<channelId, MessageFrame[]>` — per-channel history
 *     rings (FIFO cap 200).
 *
 * Subscription state moved from per-channel to **per-subject**
 * (`SubjectCatalogue`); `getSubscription`/`setSubscription` here map the
 * chat-facing `{tunedIn, muted}` shape onto the subject's `{followed,
 * mutedSurfaces}` (`free-chat` surface), migrating any legacy
 * `chat.subscription.<channelId>` key on first read.
 *
 * `postToChannel` is the single audience-fanout chokepoint: resolve
 * members (open: tuned-in subscribers; player-created: backing-group
 * members via the Subject's `groupRef`; ad-hoc: byHandle members),
 * compose a Scene with `meta.channelId` on every frame, append to the
 * history ring.
 *
 * Not persisted itself; seed YAML is `{ class: /platform/idea/catalogue/ChannelCatalogue,
 * data: {} }`.
 */

import { GrammarApi } from '../../../api/grammar';
import { SecurityApi } from '../../../api/security';
import { Idea } from '../../../lib/stuff/Idea';
import { Channel } from '../../../lib/social/Channel';
import type {
  ChannelAnonymity,
  ChannelRefusalReason,
} from '../../../lib/social/Channel';
import type { ActRefusal } from '../../../lib/craft/ActPlan';
import type { GroupRole } from '../../../lib/social/Group';
import { AdHocChannel } from '../../../lib/social/AdHocChannel';
import { ModerationNode } from '../../../lib/moderation/ModerationNode';
import type { Stuff } from '../../../lib/stuff/Stuff';
import { Property, type PropValue } from '../../../lib/stuff/Propertied';
import { MixinApi } from '../../../api/mixin';
import { MessageApi } from '../../../api/message';
import { ReactionApi } from '../../../api/reaction';
import { ExecutionContextApi } from '../../../api/execution-context';
import { Mml } from '../../../api/mml';
import type { PresentationForm } from '../../../lib/description/NounPhrase';
import { PlayerApi } from '../../../api/player';
import { GroupApi } from '../../../api/group';
import { StuffApi } from '../../../api/stuff';
import { AppApi } from '../../../api/app';
import { AppSettingKeys } from '../../../lib/config/AppSettings';
import type Avatar from '../../../lib/character/Avatar';
import type SubjectCatalogue from './SubjectCatalogue';
import type Subject from '../../../lib/forum/Subject';
import type { MessageFrame } from '@saxonberg/types';
import type { VetoResult } from '../../../lib/errors';
import type { EvictionContext } from '../../../lib/stuff/Stuff';

import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import { AccessApi } from '../../../api/access';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
/** Fallback when app-settings is unread (pre-warm / tests); the seeded
 * `chat.historyCap` is authoritative at runtime. */
const DEFAULT_HISTORY_CAP = 200;
const SUBJECTS_PATH = '/platform/idea/catalogue/SubjectCatalogue';

/** The per-channel history ring cap (operator-tunable via `chat.historyCap`). */
function historyCap(): number {
  try {
    const n = Number(AppApi.setting(AppSettingKeys.chatHistoryCap));
    return Number.isFinite(n) && n > 0 ? n : DEFAULT_HISTORY_CAP;
  } catch {
    return DEFAULT_HISTORY_CAP;
  }
}

/** Chat-facing subscription shape, mapped from the per-subject store. */
/**
 * ⭐ `<spoiler>` is the one piece of markup a channel admits.
 *
 * Chat is where a spoiler gets blurted — "the boss is a mimic" lands
 * in a channel long before anybody writes the article — so a
 * collapsible is worth having here, and the client already renders one
 * click-to-reveal. The APPETITE half of the reveal model is all that
 * applies: a chat line carries no authored capability level, so there
 * is nothing to gate, only something to fold.
 *
 * ⚠ `'spoiler'` and not `'inert'`, let alone `'all'`. A chat line has
 * no render pipeline behind it, and the tags a player must never be
 * able to write are the ones that ACT or CLAIM: `<link>`/`<mention>`
 * become clickables that issue commands, and `<speech>`/`<name>` are
 * identity the composer emits on the server's authority. Headings and
 * tables are merely absurd in a spoken line; those are the ones that
 * would be a hole.
 */
const CHAT_SPOILERS = { tags: 'spoiler' } as const;

/** A channel act's answer: the channel acted on, or the refusal. */
export type ChannelActResult =
  | { ok: true; channel: Channel }
  | ActRefusal<ChannelRefusalReason>;

/** A history read's answer: the ring, or the refusal. */
export type ChannelHistoryResult =
  | { ok: true; frames: readonly MessageFrame[] }
  | ActRefusal<ChannelRefusalReason>;

export interface ChannelSubscription {
  tunedIn: boolean;
  muted: boolean;
}

const DEFAULT_SUBSCRIPTION: ChannelSubscription = {
  tunedIn: true,
  muted: false,
};

const ChannelCatalogueBase = Idea;

export default class ChannelCatalogue extends ChannelCatalogueBase {
  /**
   * a seeded reference catalogue the engine reads to answer *what exists in the world* — every one of these was a verb that simply died inside a circle (`help`, `spells`, `recipes`/`craft`, `studio`, `competence`, `government`): a player standing in their own circle could not read the rulebook.
   *
   * ⭐ Declared, not enumerated. This was one of twenty-seven
   * template-path strings in `api/security.ts`, listed there
   * *"because each is a singleton rather than a class of many"* —
   * which a static on the class makes irrelevant. See
   * `lib/security/BoundaryRole.ts`.
   */
  static boundaryRole: BoundaryRole = 'commons';


  /**
   * Residency veto - a load-bearing process-lifetime singleton is
   * never culled by the self-eviction sweep.
   */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }
  private byName: Map<string, Channel> | null = null;
  private byHandle: Map<string, AdHocChannel> = new Map();
  private history: Map<string, MessageFrame[]> = new Map();

  public override async onCreate(_context?: unknown): Promise<void> {
    await this.warmCache();
  }

  public async warmCache(): Promise<void> {
    const channels = await Channel.find({});
    const map = new Map<string, Channel>();
    for (const c of channels) {
      // An archived channel (the content installer's archive-never-reap)
      // is invisible to every read but never reaped.
      if (c.isArchived()) continue;
      map.set(c.name.toLowerCase(), c);
    }
    this.byName = map;
  }

  public invalidateCache(): void {
    this.byName = null;
  }

  // --- Subject-layer access -----------------------------------------

  /**
   * The peer SubjectCatalogue singleton (sync; throws if unregistered).
   *
   * Resolved on EVERY call and deliberately not cached. This used to
   * hold a live ref with no invalidation, which is the A.4 replacement
   * hazard exactly: a hot reload mints a fresh `SubjectCatalogue`, and
   * the stale cached ref would keep this catalogue pointed at the dead
   * one for the rest of the process.
   *
   * Note this is one of the cases where `weak` would be the WRONG rule
   * rather than a weaker one. A weak ref heals to `null` — permanently,
   * because nothing re-populates the cache — so a hot reload that
   * produced a perfectly good replacement would leave this reading
   * nothing at all. The question the field asks is "which catalogue",
   * an identity question, and the answer is a path resolved on read.
   * `findByTemplatePath` is an O(1) hashtable lookup.
   */
  private subjectsSync(): SubjectCatalogue {
    const s = StuffApi.findByTemplatePath<SubjectCatalogue>(SUBJECTS_PATH);
    if (!s) {
      throw new Error(
        'ChannelCatalogue: SubjectCatalogue singleton not registered ' +
          '(bootstrap order: SubjectCatalogue must precede ChannelCatalogue).',
      );
    }
    return s;
  }

  /**
   * Async twin of {@link subjectsSync} — faults the singleton in when it
   * is not registered yet. Also uncached, for the same reason.
   */
  private async requireSubjects(): Promise<SubjectCatalogue> {
    // ⭐ "Faults the singleton in when it is not registered yet" is
    // precisely what `singleton` does: index read first, clone on a miss.
    return StuffApi.singleton<SubjectCatalogue>(SUBJECTS_PATH);
  }

  /** Resolve the Subject a channel manifests, or null. */
  public async subjectFor(channel: Channel): Promise<Subject | null> {
    if (!channel.subject) return null;
    const subjects = await this.requireSubjects();
    return subjects.resolveById(channel.subject);
  }

  // --- Channel resolution -------------------------------------------

  /**
   * ⭐ The channel a player's words name (naming overhaul D-C5 rule 6) —
   * by its chosen name through the one rule: an exact unique name wins
   * without asking, a word that begins one finds it. A tie is no channel.
   */
  public async resolveByName(name: string): Promise<Channel | null> {
    const map = await this.ensureNameCache();
    const answer = GrammarApi.nameAmong(
      name,
      [...map.values()].map((c) => ({ value: c, keywords: [c.name.toLowerCase()], title: c.name })),
    );
    return answer.kind === 'one' ? answer.one : null;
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
    this.history.delete(handle);
    return ok;
  }

  /**
   * List every channel visible to `actor`: persistent channels whose
   * Subject audience includes the actor (open: everyone), plus ad-hoc
   * handles they're a member of.
   */
  public async visibleChannels(actor: Stuff): Promise<{
    persistent: Channel[];
    adHoc: AdHocChannel[];
  }> {
    AccessApi.requireActor(actor);
    const map = await this.ensureNameCache();
    const subjects = await this.requireSubjects();
    const persistent: Channel[] = [];
    for (const c of map.values()) {
      const subj = c.subject ? await subjects.resolveById(c.subject) : null;
      if (!subj) {
        // Unbound legacy channel — treat as open.
        persistent.push(c);
        continue;
      }
      if (subj.isOpen()) {
        persistent.push(c);
        continue;
      }
      if (await subjects.isAudienceMember(actor, subj)) persistent.push(c);
    }
    const adHoc: AdHocChannel[] = [];
    for (const ad of this.byHandle.values()) {
      if (this.isAdHocMember(actor, ad)) adHoc.push(ad);
    }
    return { persistent, adHoc };
  }

  /**
   * Compute the live audience for a persistent channel — tuned-in
   * subscribers (open) or backing-group members (player-created via the
   * Subject's `groupRef`), filtered to those NOT muted.
   *
   * The audience is always the REGISTRY (field) avatar, even for a
   * player who is currently inside a circle. Comms are seamless across
   * the boundary (Decision N), but the redirect belongs at the delivery
   * seam — `Avatar.handleMessage` forwards a parked body's frames to
   * whatever sockets the live vessel holds — not here. A recipient is
   * also the *viewer* every per-recipient MML name is lensed for, so
   * putting the vessel in the audience makes a field-context render
   * read circle-resident perception state, which the boundary denies:
   * one person stepping into their circle killed the channel post for
   * everyone (found live).
   */
  public async audienceFor(channel: Channel): Promise<Stuff[]> {
    const subject = await this.subjectFor(channel);
    if (channel.kind === 'open-join-standalone' || !subject || subject.isOpen()) {
      const out: Stuff[] = [];
      for (const av of PlayerApi.getAllAvatars()) {
        const sub = this.getSubscription(av, channel);
        if (sub.tunedIn && !sub.muted) out.push(av);
      }
      return out;
    }
    // player-created: route through the group substrate via the Subject.
    const members = subject.getGroupRef()
      ? await GroupApi.membersOf(subject.getGroupRef())
      : [];
    const out: Stuff[] = [];
    for (const m of members) {
      if (!PlayerApi.isAvatarStuff(m)) continue;
      const sub = this.getSubscription(m, channel);
      if (sub.tunedIn && !sub.muted) out.push(m);
    }
    return out;
  }

  /**
   * Post a chat frame to a persistent channel. Composes the Scene
   * (toSelf + toAudience), stamps `meta.channelId`, and pushes the frame
   * into the channel's history ring.
   *
   * ⭐ The admission question first (moderation-go-live D2): the speaker is
   * asked of itself, at the channel's node, before the fan-out — so a
   * muted line reaches no member and no history ring. The refusal is
   * thrown; the command's root words it.
   */
  public async postToChannel(
    speaker: Stuff,
    channel: Channel,
    body: string,
    opts?: { anonymous?: boolean },
  ): Promise<void> {
    if (MixinApi.isCitizen(speaker)) {
      const refused = speaker.expressionRefusal({
        kind: 'speech',
        node: new ModerationNode(`channel:${channel._id ?? channel.name}`),
        where: channel.name,
        text: body,
        freeSlots: [],
        private: false,
      });
      if (refused) throw refused;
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
    for (const m of ad.members) {
      if (m === speaker) continue;
      MessageApi.scene(speaker)
        .topic('speech.channel')
        .modality('verbal-esp')
        .meta({ channelId: ad.handle })
        // ⭐ The channel in a field the record layer keeps (D6): a
        // backfilled frame filters into its channel's terminal too.
        .tags([`channel:${ad.handle}`, MessageApi.Tags.Privacy.Private])
        .toTarget(m, Mml.compose`[${ad.handle}] ${Mml.actor(speaker)}: ${body}`)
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
      .toSelf(Mml.compose`[${ad.handle}] You: ${body}`)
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
      body: `[${ad.handle}] ${speaker.getPresentation()}: ${body}`,
      meta: { timestamp: Date.now(), modality: 'verbal-esp', channelId: ad.handle },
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
    channel: Channel,
    body: string,
    opts?: { anonymous?: boolean },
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
    //   permitted + plain  → `concise`: exactly what every channel did
    //                        before this field existed, byte-identical.
    //                        ⚠ Which means a hooded speaker still reads
    //                        as hooded here — a wart the requirements did
    //                        not decide, recorded as a follow-up rather
    //                        than guessed at, because fixing it is a
    //                        VISIBLE change and this build's bar forbids
    //                        one.
    //   permitted + --anon → `handle`: "a weaver". No `stuff-id` on the
    //                        tag, and no speaker ref on the payload.
    // ⚠ The channel's setting is checked FIRST: a forbidding channel
    // names you whether or not you asked not to be named.
    const anonymous = opts?.anonymous === true && channel.permitsAnonymity();
    const form: PresentationForm = anonymous
      ? 'handle'
      : channel.permitsAnonymity()
        ? 'concise'
        : 'bare';
    const channelId = channel._id ?? channel.name;
    const subject = await this.subjectFor(channel);
    const audience = await this.audienceFor(channel);
    const commandId = ExecutionContextApi.getCurrentCommandContext()?.commandId;
    const reactionScope =
      'channel:' + (subject?.getGroupRef() || channelId);
    const speakerName = Mml.actor(speaker, { form });
    const safeBody = Mml.markdownToMml(
      body,
      Mml.perceiverMentionResolver(speaker),
      CHAT_SPOILERS,
    );
    const selfBody = Mml.compose`[${channel.name}] You: ${safeBody}`;
    const peerBody = Mml.compose`[${channel.name}] ${speakerName}: ${safeBody}`;

    // ⭐ The channel rides a TAG as well as meta/payload (client-surface
    // D6): the record layer stores tags verbatim and nothing else of the
    // frame's shape, so a backfilled line can only find its channel's
    // terminal by this.
    const channelTag = `channel:${channel.name}`;
    // ⭐ A player-made channel is a private frequency (chat.md); an
    // open-join channel is a common band and stays in the clear
    // (broadcast-ready D8 — the server says which, the client never
    // guesses).
    const privacyTags =
      channel.kind === 'player-created' ? [MessageApi.Tags.Privacy.Private] : [];
    // ⭐ The act is noted BEFORE the line fans out (moderation-go-live W10,
    // found by its drive): a witness's gutter ring maps a delivered frame to
    // its act only when the act is already known at delivery
    // (`Application.sendMessageToInteractive`), so a line noted after fan-out
    // had a gutter number on screen that `react`/`conduct report`/`mod mute`/`mod delete
    // --msg` could never resolve. An anonymous line stays anonymous: the
    // ignore check reads a channel line's speaker off its payload only.
    if (commandId) {
      ReactionApi.noteReactableAct({
        commandId,
        subject: speaker,
        scope: reactionScope,
        // A channel that signs the line one way for everyone says so: a
        // personal list may name an anonymous speaker by line only when
        // the line named them (moderation-go-live D25).
        ...(form !== 'concise' ? { form } : {}),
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
        channelName: channel.name,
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
      channelName: channel.name,
      // ⚠ The speaker REF is omitted entirely for an anonymous post, not
      // blanked: a `StuffRef` carries a `stuffId`, and a client that has
      // one can ask the world about it. The rendered line is not the only
      // place a name can leak. `chatTemplate` already tolerates an absent
      // speaker (`App.tsx:67`).
      ...(anonymous ? {} : { speaker: MessageApi.refOf(speaker) }),
      text: body,
    };

    // Self-exclusion by IDENTITY, not by object. The audience is always
    // the registry (field) avatar, but the speaker may be the vessel
    // that person is currently wearing — two different Stuff for one
    // human being. An `===` compare misses that, so a player posting
    // from inside their own circle received their own message twice:
    // once as "You", once as a stranger ("a human").
    const speakerIdentity = speaker.getIdentityPath();
    for (const a of audience) {
      if (a === speaker) continue;
      if (
        speakerIdentity !== null &&
        a.getIdentityPath() === speakerIdentity
      ) {
        continue;
      }
      if (!MixinApi.isSensor(a)) continue;
      a.onMessage({
        id: SecurityApi.uuid(),
        topic: 'speech.channel',
        tags: ['audience:witness', channelTag, ...privacyTags],
        body: peerBody.toString(a),
        meta: { ...baseMeta },
        payload: basePayload,
      });
    }

    this.appendToHistory(channelId, {
      id: SecurityApi.uuid(),
      topic: 'speech.channel',
      tags: ['audience:witness', channelTag, ...privacyTags],
      body: selfBody.toString(speaker),
      meta: { ...baseMeta },
      payload: basePayload,
    });

  }

  public appendToHistory(channelId: string, frame: MessageFrame): void {
    let ring = this.history.get(channelId);
    if (!ring) {
      ring = [];
      this.history.set(channelId, ring);
    }
    ring.push(frame);
    if (ring.length > historyCap()) ring.shift();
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
    if (!commandId) return 0;
    let n = 0;
    for (const [channelId, ring] of this.history) {
      if (!ring.some((f) => f.meta?.commandId === commandId)) continue;
      this.history.set(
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

  /**
   * ⭐ The history ring of a channel, for a READER (controller-liquidity
   * D9): an ad-hoc handle's members, a persistent channel's audience.
   * Fail-closed — an unknown id or a channel with no Subject refuses.
   * `channelId` is a persistent channel's `_id` (or its name) or an
   * ad-hoc handle.
   */
  public async historyFor(
    reader: Stuff,
    channelId: string,
  ): Promise<ChannelHistoryResult> {
    AccessApi.requireActor(reader);
    const ad = this.byHandle.get(channelId);
    if (ad) {
      if (!this.isAdHocMember(reader, ad)) {
        return { ok: false, reason: 'not-member' };
      }
      return { ok: true, frames: this.history.get(channelId) ?? [] };
    }
    const map = await this.ensureNameCache();
    const c =
      [...map.values()].find((x) => x._id === channelId) ??
      map.get(channelId.toLowerCase()) ??
      null;
    if (!c) return { ok: false, reason: 'no-such-channel' };
    const subject = await this.subjectFor(c);
    if (!subject) return { ok: false, reason: 'no-subject' };
    const subjects = await this.requireSubjects();
    if (!(await subjects.isAudienceMember(reader, subject))) {
      return { ok: false, reason: 'not-member' };
    }
    return { ok: true, frames: this.history.get(c._id ?? c.name) ?? [] };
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

  /**
   * ⭐ May `actor` GOVERN this channel — rename it, set its anonymity,
   * disband it (controller-liquidity D9: the gate lives on what it
   * protects, so a replaced controller cannot skip it)? Only a
   * player-created channel, and only its Subject's owner or the holder
   * of the `owner` role of its audience group (a party's captain, who
   * may not be its founder). Fail-closed: no Subject, or an actor who is
   * not a player and owns no group, refuses.
   */
  private async governRefusal(
    actor: Stuff,
    c: Channel,
  ): Promise<ActRefusal<ChannelRefusalReason> | null> {
    // who is acting must be who is named (call-security pass D5)
    AccessApi.requireActor(actor);
    if (c.kind !== 'player-created') {
      return { ok: false, reason: 'not-player-created' };
    }
    const subject = await this.subjectFor(c);
    if (!subject) return { ok: false, reason: 'no-subject' };
    const playerId = PlayerApi.isAvatarStuff(actor) ? actor.getPlayerId() : '';
    if (playerId && subject.getOwner() === playerId) return null;
    if (!subject.isOpen()) {
      const keys = [playerId, actor.getIdentityPath() ?? ''].filter((k) => k);
      for (const key of keys) {
        const role = await GroupApi.roleOf(key, subject.getGroupRef());
        if (role === 'owner') return null;
      }
    }
    return { ok: false, reason: 'not-owner' };
  }

  // --- Subscription (mapped onto the per-subject store) -------------

  /**
   * Read a player's chat subscription for a channel. Resolves through the
   * channel's Subject (`free-chat` surface).
   */
  public getSubscription(avatar: Avatar, channel: Channel): ChannelSubscription {
    if (!channel.subject) return { ...DEFAULT_SUBSCRIPTION };
    const subjects = this.subjectsSync();
    const sub = subjects.getSubscription(avatar, channel.subject);
    return {
      tunedIn: sub.followed,
      muted: sub.mutedSurfaces.includes('open-chat'),
    };
  }

  public setSubscription(
    avatar: Avatar,
    channel: Channel,
    next: Partial<ChannelSubscription>,
  ): ChannelSubscription {
    if (!channel.subject) return { ...DEFAULT_SUBSCRIPTION, ...next };
    const subjects = this.subjectsSync();
    if (next.tunedIn !== undefined) {
      subjects.follow(avatar, channel.subject, next.tunedIn);
    }
    if (next.muted !== undefined) {
      subjects.mute(avatar, channel.subject, 'open-chat', next.muted);
    }
    const sub = subjects.getSubscription(avatar, channel.subject);
    return {
      tunedIn: sub.followed,
      muted: sub.mutedSurfaces.includes('open-chat'),
    };
  }

  // --- Lifecycle: create / promote / disband / rename ---------------

  /**
   * Promote an ad-hoc channel into a persistent player-created channel +
   * a curated Subject (managed group from the cohort). Members + history
   * transfer; the ad-hoc entry is disbanded.
   */
  public async promoteAdHocToManaged(
    handle: string,
    newName: string,
    promoter: Stuff,
  ): Promise<Channel> {
    // Sandbox needs-a-guard (docs/subsystems/sandbox.md): field-visible
    // shared state; denied under circle scope with a receipt.
    SecurityApi.assertFieldMutation(this, 'promoteAdHocToManaged');
    const ad = this.byHandle.get(handle);
    if (!ad) throw new Error(`No ad-hoc channel with handle '${handle}'`);
    const existing = await this.resolveByName(newName);
    if (existing) {
      throw new Error(`A channel named '${newName}' already exists.`);
    }

    const curatedMembers: { id: string; role: GroupRole }[] = [];
    for (const m of ad.members) {
      if (m === promoter) continue;
      const key = m.getTemplatePath();
      if (!key) continue;
      curatedMembers.push({ id: key, role: 'member' });
    }

    const subjects = await this.requireSubjects();
    const subject = await subjects.makeSubject(promoter, newName, {
      curatedMembers,
    });

    const c = new Channel();
    c.name = newName;
    c.kind = 'player-created';
    c.subject = subject._id!;
    c.procedure = 'open';
    await c.save();
    await subjects.addManifestation(subject, 'open-chat', c._id!);

    const map = await this.ensureNameCache();
    map.set(newName.toLowerCase(), c);

    const oldRing = this.history.get(handle) ?? [];
    this.history.set(c._id ?? c.name, [...oldRing]);
    this.history.delete(handle);
    this.byHandle.delete(handle);

    // The server's own words, not the promoter's: no admission question.
    await this.fanOutPost(
      promoter,
      c,
      `Promoted this conversation to channel '${newName}'.`,
    );
    return c;
  }

  /**
   * Create a new player-created channel + its curated Subject (managed
   * group). The Subject owns identity + audience; the channel is its
   * `free-chat` surface.
   */
  public async createPlayerChannel(owner: Stuff, name: string): Promise<Channel> {
    // Sandbox needs-a-guard (docs/subsystems/sandbox.md): field-visible
    // shared state; denied under circle scope with a receipt.
    SecurityApi.assertFieldMutation(this, 'createPlayerChannel');
    const subjects = await this.requireSubjects();
    if (RESERVED_NAMES.has(name.toLowerCase())) {
      throw new Error(`Reserved name '${name}' — pick another.`);
    }
    const existing = await this.resolveByName(name);
    if (existing) {
      throw new Error(`A channel named '${name}' already exists.`);
    }
    // makeSubject mints the managed group + enforces the global handle.
    const subject = await subjects.makeSubject(owner, name, {});
    const c = new Channel();
    c.name = name;
    c.kind = 'player-created';
    c.subject = subject._id!;
    c.procedure = 'open';
    await c.save();
    await subjects.addManifestation(subject, 'open-chat', c._id!);

    const map = await this.ensureNameCache();
    map.set(name.toLowerCase(), c);
    return c;
  }

  /**
   * Create a channel whose Subject is **bound to an existing groupRef**
   * (rather than minting a fresh managed group). The party subsystem uses
   * this to give a party a chat surface keyed on its own `party:<id>`
   * roster — so chat is a pure consumer of the grouping facade and no
   * managed `Group` is created. Returns the minted Channel.
   */
  public async createBoundChannel(
    owner: Stuff,
    name: string,
    groupRef: string,
  ): Promise<Channel> {
    // Sandbox needs-a-guard (docs/subsystems/sandbox.md): field-visible
    // shared state; denied under circle scope with a receipt.
    SecurityApi.assertFieldMutation(this, 'createBoundChannel');
    const subjects = await this.requireSubjects();
    if (RESERVED_NAMES.has(name.toLowerCase())) {
      throw new Error(`Reserved name '${name}' — pick another.`);
    }
    const existing = await this.resolveByName(name);
    if (existing) {
      throw new Error(`A channel named '${name}' already exists.`);
    }
    // Bind the existing ref — makeSubject mints nothing when groupRef is
    // supplied (the `opts.groupRef` branch).
    const subject = await subjects.makeSubject(owner, name, { groupRef });
    const c = new Channel();
    c.name = name;
    c.kind = "player-created";
    c.subject = subject._id!;
    c.procedure = "open";
    await c.save();
    await subjects.addManifestation(subject, "open-chat", c._id!);

    const map = await this.ensureNameCache();
    map.set(name.toLowerCase(), c);
    return c;
  }

  /**
   * Attach a chat surface to an existing Subject (`chat on <subject>`).
   * Only the Subject owner may attach — asked here, of the actor
   * (controller-liquidity D9). The channel takes the Subject's title as
   * its name.
   */
  public async attachChatToSubject(
    actor: Stuff,
    subject: Subject,
    procedure: 'open' | 'ordered' = 'open',
  ): Promise<ChannelActResult> {
    // Sandbox needs-a-guard (docs/subsystems/sandbox.md): field-visible
    // shared state; denied under circle scope with a receipt.
    SecurityApi.assertFieldMutation(this, 'attachChatToSubject');
    const playerId = PlayerApi.isAvatarStuff(actor) ? actor.getPlayerId() : '';
    if (!playerId || subject.getOwner() !== playerId) {
      return { ok: false, reason: 'not-owner' };
    }
    const subjects = await this.requireSubjects();
    const surface = procedure === 'open' ? 'open-chat' : 'ordered-chat';
    if (subject.hasManifestation(surface)) {
      const existingId = subject.manifestationRef(surface);
      const existing = existingId
        ? (await Channel.findById(existingId)) ?? null
        : null;
      if (existing) {
        const map = await this.ensureNameCache();
        map.set(existing.name.toLowerCase(), existing);
        return { ok: true, channel: existing };
      }
    }
    const c = new Channel();
    c.name = subject.getTitle();
    c.kind = subject.isOpen() ? 'open-join-standalone' : 'player-created';
    c.subject = subject._id!;
    c.procedure = procedure;
    await c.save();
    await subjects.addManifestation(subject, surface, c._id!);
    const map = await this.ensureNameCache();
    map.set(c.name.toLowerCase(), c);
    return { ok: true, channel: c };
  }

  /** `actor` ends a player-created channel it governs ({@link governRefusal}). */
  public async disbandPlayerChannel(
    actor: Stuff,
    name: string,
  ): Promise<ChannelActResult> {
    // Sandbox needs-a-guard (docs/subsystems/sandbox.md): field-visible
    // shared state; denied under circle scope with a receipt.
    SecurityApi.assertFieldMutation(this, 'disbandPlayerChannel');
    const c = await this.resolveByName(name);
    if (!c) return { ok: false, reason: 'no-such-channel' };
    const refused = await this.governRefusal(actor, c);
    if (refused) return refused;
    if (c.subject) {
      const subjects = await this.requireSubjects();
      const subj = await subjects.resolveById(c.subject);
      if (subj) await subjects.deleteSubject(subj);
    }
    await c.delete();
    const map = await this.ensureNameCache();
    map.delete(name.toLowerCase());
    if (c._id) this.history.delete(c._id);
    return { ok: true, channel: c };
  }

  /**
   * Set whether a channel permits anonymous posts — the owner's call,
   * asked here of the actor exactly as `disband` asks it
   * ({@link governRefusal}).
   */
  public async setAnonymity(
    actor: Stuff,
    name: string,
    anonymity: ChannelAnonymity,
  ): Promise<ChannelActResult> {
    // Sandbox needs-a-guard: field-visible shared state.
    SecurityApi.assertFieldMutation(this, 'setAnonymity');
    const c = await this.resolveByName(name);
    if (!c) return { ok: false, reason: 'no-such-channel' };
    const refused = await this.governRefusal(actor, c);
    if (refused) return refused;
    c.anonymity = anonymity;
    await c.save();
    return { ok: true, channel: c };
  }

  /** `actor` renames a channel it governs ({@link governRefusal}). */
  public async renamePlayerChannel(
    actor: Stuff,
    oldName: string,
    newName: string,
  ): Promise<ChannelActResult> {
    // Sandbox needs-a-guard (docs/subsystems/sandbox.md): field-visible
    // shared state; denied under circle scope with a receipt.
    SecurityApi.assertFieldMutation(this, 'renamePlayerChannel');
    const c = await this.resolveByName(oldName);
    if (!c) return { ok: false, reason: 'no-such-channel' };
    const refused = await this.governRefusal(actor, c);
    if (refused) return refused;
    if (RESERVED_NAMES.has(newName.toLowerCase())) {
      return { ok: false, reason: 'reserved-name' };
    }
    const clash = await this.resolveByName(newName);
    if (clash) return { ok: false, reason: 'name-taken' };
    c.name = newName;
    await c.save();
    // Rename the Subject handle (and its backing group) to match.
    if (c.subject) {
      const subjects = await this.requireSubjects();
      const subj = await subjects.resolveById(c.subject);
      if (subj) await subjects.renameSubject(subj, newName);
    }
    const map = await this.ensureNameCache();
    map.delete(oldName.toLowerCase());
    map.set(newName.toLowerCase(), c);
    return { ok: true, channel: c };
  }

  /**
   * Ids of every managed Group backing a chat channel — now owned by the
   * Subject layer. Delegates to `SubjectCatalogue.getBackingGroupIds` so
   * the user-facing `group list` view still filters channel-backing
   * Groups out.
   */
  public async getBackingGroupIds(): Promise<ReadonlySet<string>> {
    const subjects = await this.requireSubjects();
    return subjects.getBackingGroupIds();
  }

  public reservedNames(): ReadonlySet<string> {
    return RESERVED_NAMES;
  }

  public canDestruct(): VetoResult {
    return {
      ok: false,
      reason:
        'ChannelCatalogue is a system singleton and cannot be destructed; ' +
        'use forceDestruct (admin-gated) if you really mean it',
    };
  }

  private async ensureNameCache(): Promise<Map<string, Channel>> {
    if (this.byName) return this.byName;
    await this.warmCache();
    return this.byName!;
  }
}

/**
 * ⚠ **Every subcommand in `chat.yaml`, and it must stay that way.** The
 * bare post is a FALLTHROUGH, so a channel named `history` would be
 * unreachable — `chat history` resolves to the subcommand forever. A new
 * subcommand that is not listed here silently steals a name somebody
 * could already have taken.
 */
const RESERVED_NAMES: ReadonlySet<string> = new Set([
  'anonymity',
  'list',
  'join',
  'leave',
  'mute',
  'unmute',
  'who',
  'make',
  'on',
  'rename',
  'disband',
  'history',
  'promote',
]);

function avatarPlayerIdOf(s: Stuff): string {
  if (PlayerApi.isAvatarStuff(s)) return s.getPlayerId();
  return s.stuffId;
}
