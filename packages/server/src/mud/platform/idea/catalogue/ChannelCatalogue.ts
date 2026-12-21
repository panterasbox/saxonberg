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
import type { ChannelAnonymity, SubjectSurface } from '../../../lib/forum/Subject';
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
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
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

/** Chat-facing subscription shape, mapped from the per-subject store. */
export interface ChannelSubscription {
  tunedIn: boolean;
  muted: boolean;
}

const ChannelCatalogueBase = Idea;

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
    this.history.delete(handle);
    return ok;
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
    const readers = await SubjectApi.audienceOf(channel, PlayerApi.getAllAvatars());
    const out: Stuff[] = [];
    for (const r of readers) {
      if (!PlayerApi.isAvatarStuff(r)) continue;
      const sub = this.getSubscription(r, channel);
      if (sub.tunedIn && !sub.muted) out.push(r);
    }
    return out;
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
    opts?: { anonymous?: boolean },
  ): Promise<void> {
    const refused = await SubjectApi.mayPost(speaker, channel);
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
    channel: Subject,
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
    const stamped = await WikiApi.stamp(body, CHAT_SPOILERS);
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
    const safeBody = Mml.fromMarkup(stamped.body);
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

    // ⭐ Who the line names is told — after it landed (forums D8): each
    // person mentioned, and on `@here` / `@channel` the members (G6).
    await this.noticeNamed(speaker, channel, stamped, { form, anonymous });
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
    how: { form: PresentationForm; anonymous: boolean },
  ): Promise<void> {
    const sender = speaker.getIdentityPath();
    if (sender === null) return;
    const text = Mml.flatten(stamped.body);
    const place = channel.getPath();
    const placeWords = `#${channel.getLeaf()}`;
    const told = new Set<string>();
    const tell = async (who: string, kind: 'mention' | 'mass', keep: boolean): Promise<void> => {
      if (told.has(who)) return;
      told.add(who);
      await SocialApi.notice(who, {
        kind,
        sender,
        anonymous: how.anonymous,
        fromWords: signatureFor(speaker, how.form, who),
        place,
        placeWords,
        text,
        keep,
      });
    };
    for (const who of stamped.mentions) await tell(who, 'mention', true);
    if (stamped.mass === null) return;
    const readers = await SubjectApi.audienceOf(channel, PlayerApi.getAllAvatars());
    for (const r of readers) {
      if (!PlayerApi.isAvatarStuff(r) || !this.getSubscription(r, channel).tunedIn) continue;
      if (stamped.mass === 'here' && !r.isConnected()) continue;
      const who = r.getIdentityPath();
      if (who !== null) await tell(who, 'mass', stamped.mass === 'channel');
    }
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
    const sub = subscriptionsOf(avatar, channel.getPath());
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
    const current = subscriptionsOf(avatar, path);
    const muted = new Set(current.mutedSurfaces);
    if (next.muted === true) muted.add('open-chat');
    if (next.muted === false) muted.delete('open-chat');
    avatar.setSubjectSubscription(path, {
      followed: next.tunedIn ?? current.followed,
      mutedSurfaces: [...muted],
    });
    if (next.tunedIn === true) await this.introduceJoiner(avatar, channel);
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
    return MixinApi.isContacts(who) && (who.ignores(other) || who.blocks(other));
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
    const oldRing = this.history.get(handle) ?? [];
    this.history.set(made.path, [...oldRing]);
    this.history.delete(handle);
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

/** A person's stored subscription to `path`, with the default (followed, nothing muted). */
function subscriptionsOf(avatar: Avatar, path: string): { followed: boolean; mutedSurfaces: SubjectSurface[] } {
  const raw = avatar.getSubjectSubscription(path);
  return {
    followed: typeof raw?.followed === 'boolean' ? raw.followed : true,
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
