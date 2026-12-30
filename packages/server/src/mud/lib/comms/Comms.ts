/**
 * CommsMixin — a person's comms: the words they send at a distance, who
 * they last spoke with, and what they typed that is waiting to go.
 *
 * Composed on the person (`Avatar` — every played body; ⚠ never
 * `Character`: no NPC ever talks at a distance). Carries the `tell` send
 * behind the `dm` / `reply` / `broadcast` / `chat` verbs, and the DM cohort
 * state. The sender of every frame is the person (`this`).
 *
 * **What the person's comms asks before a message goes** (aether-devices
 * D8, the Exchange build): `sendOrHold` — does the person's line reach them
 * right now (`HasLineMixin.lineReach`: every working carrier they bear, or
 * their own nature), and does the line run **Messages**? The verbs are
 * Messages' (`MessagesApp`); what is the PERSON's stays here — the lines
 * typed and held, the cohorts, reception. What ARRIVES is never held: every
 * message is kept on the recipient's phone list as it is sent, read when it
 * was shown to them and unread when it was not (the inbox build, D8). ⭐ So a
 * message reaches somebody who is signed out, when the sender keeps them as a
 * contact: `addressees` says who a name means, in the world or not, and
 * `tell` files it for whoever is away. Every working carrier shows a message and
 * spends one use of its battery (§ 12.1: an honest cost of carrying two).
 * Controllers ask and render; none decides.
 *
 * Perceiving the aether is `AetherMixin` (the gated sense a tuner
 * confers); the line is `HasLineMixin`.
 */

import { AETHER_MODALITIES, AETHER_MESSAGE_TOPICS } from "../message/Aether";
import type { MixinConstructor } from "../mixin";
import type { Stuff } from "../stuff/Stuff";
import type { Sensing, Sensor } from "../message/Sensor";
import { Refusal } from "../errors";
import { MessageApi } from "../../api/message";
import { Mml } from "../../api/mml";
import { WikiApi } from "../../api/wiki";
import { SocialApi } from "../../api/social";
import { ScheduleApi } from "../../api/schedule";
import { WorldClockApi } from "../../api/worldclock";
import { SubscriptionApi, type SubscribableFieldDescriptor } from "../../api/subscription";
import { PerceptionApi } from "../../api/perception";
import type { FieldMeta } from "../mixin";
import { SUBSCRIPTION_SOURCES, type MessageFrame, type StuffRef } from "@saxonberg/types";
import { InactiveCapabilityError } from "../security/RequiresActive";
import { CallSecurity } from "../security/decorators";
import { SecurityPolicies } from "../security/SecurityPolicies";
import { MixinApi } from "../../api/mixin";
import { GrammarApi } from "../../api/grammar";
import { StuffApi } from "../../api/stuff";
import { SecurityApi } from "../../api/security";
import { DiagnosticApi } from "../../api/diagnostics";
import type { ContactPerson } from "../social/Contacts";
import type { LineReach } from "../augmentation/LineReach";
import { TemplatePaths } from "../paths";
import type { NewsLevel } from "../social/NewsKind";
import { ModerationNode } from "../moderation/ModerationNode";

/**
 * ⭐ `<spoiler>` is the one piece of markup a conversation admits — a dm
 * is stamped under the `spoiler` policy (forums D4).
 *
 * Chat is where a spoiler gets blurted — "the boss is a mimic" lands
 * in a channel long before anybody writes the article — so a
 * collapsible is worth having here, and the client already renders one
 * click-to-reveal. The APPETITE half of the reveal model is all that
 * applies: a chat line carries no authored capability level, so there
 * is nothing to gate, only something to fold.
 *
 * ⚠ `'spoiler'` and not `'rich'`, let alone `'all'`. A chat line has
 * no render pipeline behind it, and the tags a player must never be
 * able to write are the ones that ACT or CLAIM: `<link>`/`<mention>`
 * become clickables that issue commands, and `<speech>`/`<name>` are
 * identity the composer emits on the server's authority. Headings and
 * tables are merely absurd in a spoken line; those are the ones that
 * would be a hole.
 */
const CHAT_SPOILERS = { policy: 'spoiler' } as const;

/**
 * Somebody a message is for by who they are: signed out, or in the world under
 * a hood, where the sender's line must not say which body here is theirs. If
 * they are here it reaches them as any message does; it is kept on their
 * phone's list either way.
 */
export interface AwayPerson {
  identity: string;
  /** What the sender calls them, or *someone*. */
  name: string;
}

/** Who a message goes to: those in the world, and those it goes to by name alone. */
export interface Addressees {
  here: Stuff[];
  away: AwayPerson[];
  /** How many that is; 0 is nobody. */
  count: number;
}

/**
 * ⭐ What sends in a person's name, or reads whom they keep and who wrote to
 * them, is their own act (`TheirOwnAct`): a verb they typed, or their own code.
 * Whoever else holds their body is refused.
 */
export interface Comms {
  /**
   * Send a private message to one or more targets over the Aether,
   * on behalf of this update's host (the operator). Single-target
   * produces the classic `tell` rendering; multi-target stamps the
   * full cohort + optional `meta.channelId` and adds a "(also to: …)"
   * hint to per-recipient frames. For each of `opts.away` it is kept unread.
   */
  tell(
    target: Stuff | readonly Stuff[],
    text: string,
    opts?: { channelId?: string; away?: readonly AwayPerson[] },
  ): Promise<void>;

  /**
   * ⭐ Who the words after `dm` mean (the inbox build): `found`, whom the
   * binder found in the world, and any contact of this person's that a name in
   * `words` means better or that nobody found answers to, signed in or not.
   * Somebody signed out who is no contact is not found.
   *
   * ⭐⭐ **A block is never told** (Record Act 2.3). Somebody who blocks this
   * person reads as somebody who is not in the world: a stranger is not
   * found, and a contact is `away`, so the message is sent in the same words
   * and kept for nobody.
   */
  addressees(found: readonly Stuff[], words: string): Promise<Addressees>;

  /** Say `text` to all of `to`. Several who are here also share a thread, as `chat <handle>`. */
  message(to: Addressees, text: string): Promise<void>;

  /**
   * Who `reply` answers: everyone in the last direct message this person
   * received, or (`one`) its sender alone. The last one they were at play for,
   * else the newest on their phone's list, so a message that waited can be
   * answered. Whoever has signed out since is `away` if they are a contact,
   * and out of it if not. Empty when there is nobody to answer.
   *
   * ⭐ Somebody who wrote under a hood is answered only while they wear it: with
   * it off, the line would say who it was. Whoever has put one on since is
   * answered by the name they were called, and the line does not say it is them.
   */
  whoToAnswer(one: boolean): Promise<Addressees>;

  /**
   * Stamp this update's inbound cohort. Called by the sending comms
   * update on each recipient's comms update after `tell` composes the
   * frames.
   */
  recordInboundCohort(cohort: readonly Stuff[]): void;

  /**
   * Can a message leave this person right now? `null` means go; otherwise
   * the refusal — its row words the fix and whether the line was kept. The one question the send
   * controllers ask (D8). `commandText` is the line the player ran.
   */
  sendOrHold(commandText: string): AetherRefusal | null;

  /**
   * The words for why nothing can leave right now, or `null` — the same
   * line `sendOrHold` says, without holding anything. For a gate on a verb
   * that is not held (`forum`, `broadcast`).
   */
  cannotSendLine(): string | null;

  /**
   * Can a frame on `topic` that arrived over the aether be taken now?
   * `null` means deliver; otherwise why not (D8, D9).
   */
  receptionRefusal(frame: { readonly topic?: string }): ReceptionRefusalReason | null;

  /**
   * Did `frame` come over the aether with nothing to show it? It is dropped
   * then: a message waits on the phone's list, a channel's line in the
   * channel's history, and a wave from far away is missed. Also notices when
   * what is held can now go, and schedules the flush. Asked by this layer's
   * `filterMessage` (D8).
   */
  missesFrame(frame: MessageFrame): boolean;

  /**
   * ⭐ Say `text` to everyone in `audience` as this person, over `extent`
   * (`broadcast`). Whoever cannot be shown it now finds it among their
   * messages.
   */
  announce(audience: readonly Stuff[], text: string, extent: string): Promise<void>;

  /**
   * Re-run what was typed while it could not go, and say how many
   * notifications waited. Runs on its own once either can happen (the next
   * frame, or `enter`).
   */
  flushHeld(): Promise<void>;

  /**
   * Whether this person can reach past the room, as the word the status
   * bar shows (D13): `tuned 80%`, `tuned`, `packed`, `off`, `dead`,
   * `not yours`, `no Messages`, `no tuner`.
   */
  aetherWord(): string;

  /**
   * Something that tunes this person just changed (a phone readied,
   * switched on, set down, charged): flush what is held if it can now move,
   * and refresh the status word. Told by the device on its own acts (D8 —
   * the act says something; never a timer).
   */
  noticeTuning(): void;
}

/** Why a message cannot leave (or arrive) right now. */
export type AetherRefusalReason =
  | "none"
  | "packed"
  | "off"
  | "dead"
  | "not-yours"
  | "card-only"
  | "no-messages"
  // ⭐ Asleep with only a screen to read it on (sleep D6): a screen needs
  // eyes, so the send is held until you wake. An implant (`known`) or your
  // own nature needs none, and sends asleep.
  | "asleep";

/** Why a frame over the aether is not taken: a send reason, or the eyes (D9). */
export type ReceptionRefusalReason = AetherRefusalReason | "cannot-see";

/**
 * A refusal to send (failure-model D11): `aether-<why>`, whose row words the
 * fix and whether the line was kept — pass it on with `context.refuse`.
 */
export interface AetherRefusal {
  ok: false;
  /** `aether-<why>` — the reason row's code. */
  reason: `aether-${AetherRefusalReason}`;
  /** Why, in the person's own vocabulary. */
  why: AetherRefusalReason;
  /**
   * `kept`: held to run when it can go; `cap`: not kept, past the cap;
   * `app`: the app that could not reach the line (Messages); `carrier`:
   * the carrier whose state is the fix.
   */
  facts: { kept?: string; cap?: string; app?: string; carrier?: string };
  /** Was the command kept to run when it can go? (`false` past the cap.) */
  held: boolean;
}

/** One party to a direct message: the body it came by, and who they are for good. */
interface Party {
  who: Stuff;
  identity: string | null;
  /** They wore a disguise that hides who they are when it came. */
  veiled: boolean;
}

/**
 * ⭐ Ask `who` what is theirs to answer, whichever side of a circle each of the
 * two stands on (sandbox.md, *Comm-seam inventory*). Reads only.
 */
function ask<T>(who: Stuff, read: () => T): T {
  return SecurityApi.projectAcross(who, undefined, read);
}

/** Does `who` wear a disguise that hides who they are? A line about them says so, and nothing sent with it says more. */
function isVeiled(who: Stuff): boolean {
  return MixinApi.isDisguisable(who) && ask(who, () => who.getDisguise()?.masksIdentity === true);
}

/** A word that names a person: not a set, a path, an id or a step of a query. */
const A_NAME = /^(?!me$)[^~#/@$:[\]{}]+$/i;

/** The most typed lines a person holds (D8). */
const HELD_OUTBOUND_CAP = 50;
/** Topics whose frames need Messages on the receiving host (D9). */
const MESSAGES_TOPICS = AETHER_MESSAGE_TOPICS;

/** The key Messages is installed under (its row's last segment). */
const MESSAGES = "messages";

/**
 * The one-line fix each reason names (D8), for `cannotSendLine` — the
 * unheld verbs' validator (`forum`, `broadcast`), which can only return a
 * string. A held send is worded by its `aether-<why>` reason row.
 */
const REFUSAL_LINES: Record<AetherRefusalReason, string> = {
  none:
    "Nothing you carry reaches your line. A phone does — the general store sells one.",
  packed: "Messages can't reach your line: your {carrier} is in your pack — ready it.",
  off: "Messages can't reach your line: your {carrier} is off — `switch {carrier} on`.",
  dead: "Messages can't reach your line: your {carrier} is dead. Charge it.",
  "not-yours": "Messages can't reach your line: that {carrier} runs only for its owner.",
  "card-only": "Messages can't reach your line: a travel card shows it only at a terminal.",
  "no-messages": "Messages isn't on your line — `apps install messages`.",
  asleep: "Messages can't reach your line: your {carrier} needs your eyes, and you are asleep.",
};

/** How a direct message reaches `t`: as they set Messages, and as it ships for somebody with no line. */
function levelOfMessages(t: Stuff): NewsLevel {
  if (!MixinApi.isHasLine(t)) return "line";
  return ask(t, () => t.getHostedApps().find((a) => a.getTemplatePath() === TemplatePaths.messagesApp)?.getNotifyLevel()) ?? "line";
}

/** A direct message on its way out: whom its line says it is for, and its words. */
interface Outgoing {
  targets: readonly Stuff[];
  away: readonly AwayPerson[];
  parsed: Mml;
  isMulti: boolean;
  recipientRefs: StuffRef[];
  text: string;
  channelMeta: { channelId?: string };
}

/** Whom a message is kept for: a body in the world, or who somebody away is. */
type Recipient = Stuff | string;

/** Who `r` is for good. */
function identityOf(r: Recipient): string | null {
  return typeof r === "string" ? r : r.getIdentityPath();
}

/** Why nothing can go, and the carrier whose state is the fix. */
interface SendBlock {
  why: AetherRefusalReason;
  carrier?: string;
}

// mixin-order: outside SensorMixin -- filterMessage: a line nothing can show now is dropped before the sense gate is asked
export function CommsMixin<TBase extends MixinConstructor<Stuff & Sensing>>(Base: TBase) {
  class CommsMixin extends Base implements Comms {
    static _mixinName = "CommsMixin";

    /** The status bar's AETHER row reads this off the `self` card (D13). */
    static subscribableFields: SubscribableFieldDescriptor[] = [
      { name: "aetherState", read: (stuff) => (stuff as unknown as Comms).aetherWord() },
    ];

    static fieldMeta: FieldMeta = {
      heldOutbound: { persistent: true },
    };

    /**
     * Persisted: the command lines the person ran that could not go yet,
     * in order — re-run as typed when they can (D8). Nothing is invented
     * at send time; a line that no longer resolves fails in its own words.
     */
    heldOutbound: string[] = [];

    /** One flush in flight at a time. Runtime only. */
    private _flushScheduled = false;

    /** The AETHER word as last shown — a change pokes the card. Runtime only. */
    private _notedAetherWord: string | null = null;

    /**
     * Cohort state. Runtime-only — NOT persisted. TypeScript `private` per
     * the proxy-receiver constraint.
     */
    private _lastInboundDmCohort: Party[] | null = null;

    recordInboundCohort(cohort: readonly Stuff[]): void {
      this._lastInboundDmCohort = cohort.map((who) => ({ who, identity: who.getIdentityPath(), veiled: isVeiled(who) }));
    }

    @CallSecurity(SecurityPolicies.TheirOwnAct)
    async addressees(found: readonly Stuff[], words: string): Promise<Addressees> {
      const me = this as unknown as Stuff;
      const contacts = await this.myContacts();
      // ⭐ One found who is hooded stays among them: left out, the line would tell whether it is them under it.
      const others = contacts.filter((c) => c.body === null || isVeiled(c.body) || !found.includes(c.body));
      const meant = new Set<ContactPerson>();
      const named = new Set<Stuff>();
      const outnamed = new Set<Stuff>();
      for (const word of words.split(",").map((w) => w.trim().toLowerCase())) {
        if (!A_NAME.test(word)) continue;
        const said = word.split(/\s+/);
        const scores = GrammarApi.scoreAll(found.map((t) => t.perceivedKeywordsFor(me).map((k) => k.toLowerCase())), said);
        const theirs = GrammarApi.scoreAll(others.map((c) => [c.name.toLowerCase()]), said);
        const best = Math.max(0, ...scores);
        const top = Math.max(0, ...theirs);
        // Against somebody found, only a better answer: a name typed whole, over
        // one it merely begins.
        const better =
          best === 0
            ? top >= GrammarApi.TIER_PREFIX
            : top >= GrammarApi.TIER_WORDS && GrammarApi.scoreTier(top) > GrammarApi.scoreTier(best);
        if (better) others.forEach((c, i) => theirs[i] === top && meant.add(c));
        found.forEach((t, i) => scores[i]! > 0 && (better ? outnamed : named).add(t));
      }
      const here = [
        ...found.filter((t) => named.has(t) || !outnamed.has(t)),
        ...[...meant].flatMap((c) => (c.body !== null && !isVeiled(c.body) ? [c.body] : [])),
      ];
      // A hooded contact goes by the name they were called: the line would otherwise say *a hooded figure* for it.
      return this.withoutBlockers(here, [...meant].filter((c) => c.body === null || isVeiled(c.body)), contacts);
    }

    @CallSecurity(SecurityPolicies.TheirOwnAct)
    async whoToAnswer(one: boolean): Promise<Addressees> {
      const me = this as unknown as Stuff;
      const live = this._lastInboundDmCohort;
      // What is filed names nobody who was hooded.
      const parties = live ?? (await this.filedCohort()).map((identity) => ({ who: null, identity, veiled: false }));
      const contacts = await this.myContacts();
      const here: Stuff[] = [];
      const away: AwayPerson[] = [];
      for (const { who, identity, veiled } of one ? parties.slice(0, 1) : parties) {
        // A body gone since may have come back as another: found by who they are.
        const body = who !== null && !who.isDestroyed() ? who : identity === null ? null : (StuffApi.findByIdentityPath(identity)[0] ?? null);
        const contact = contacts.find((c) => c.identity === identity);
        const hooded = body !== null && isVeiled(body);
        if (veiled) {
          // Hooded when they wrote: with the hood off, or its wearer gone, naming them would say who it was.
          if (hooded) here.push(body);
        } else if (body !== null && !hooded) here.push(body);
        else if (contact !== undefined) away.push(contact);
        // Seen when they wrote, and hooded since: by what they are called, never as the figure in the hood.
        else if (hooded && identity !== null) {
          away.push({ identity, name: (MixinApi.isBeliefStore(me) ? me.knownNameOf(identity) : null) ?? "someone" });
        }
      }
      return this.withoutBlockers(here, away, contacts);
    }

    /** Whoever this person keeps as a contact, in the world or not. */
    private async myContacts(): Promise<ContactPerson[]> {
      const me = this as unknown as Stuff;
      if (!MixinApi.isContacts(me)) return [];
      const own = me.getIdentityPath();
      return (await me.contactPeople()).filter((c) => c.identity !== own);
    }

    /**
     * Who was in the newest direct message on the phone's list, its sender
     * first: by who they are. Nobody, when its sender was hooded: the entry does
     * not say who it was, and the one before it is not what they are answering.
     */
    private async filedCohort(): Promise<string[]> {
      const me = this as unknown as Stuff;
      const own = me.getIdentityPath();
      if (own === null || !MixinApi.isHasLine(me)) return [];
      for (const notice of await SocialApi.phoneList(own, TemplatePaths.messagesApp)) {
        const { from, cohort } = notice.toRecord();
        // Only somebody's direct message has a cohort: a broadcast, or a house's message, cannot be answered.
        if (cohort !== undefined) return from === undefined ? [] : [from, ...cohort];
      }
      return [];
    }

    /**
     * Those of `here` a message can be delivered to, and those it is only said
     * to be kept for: whoever blocks this person is a contact who is away, or nobody.
     * One who is hooded is nobody: their contact's name would say who they are.
     */
    private withoutBlockers(here: readonly Stuff[], away: readonly AwayPerson[], contacts: readonly ContactPerson[]): Addressees {
      const blockers = this.blockersAmong(here);
      const asAway = contacts.filter((c) => c.body !== null && blockers.includes(c.body) && !isVeiled(c.body));
      const to = {
        here: here.filter((t) => !blockers.includes(t)),
        away: [...away, ...asAway].map(({ identity, name }) => ({ identity, name })),
      };
      return { ...to, count: to.here.length + to.away.length };
    }

    /** Those of `targets` who block this person (moderation-go-live D9). */
    private blockersAmong(targets: readonly Stuff[]): Stuff[] {
      const me = this as unknown as Stuff;
      return targets.filter((t) => t !== me && MixinApi.isContacts(t) && ask(t, () => t.blocks(me)));
    }

    @CallSecurity(SecurityPolicies.TheirOwnAct)
    async message({ here, away }: Addressees, text: string): Promise<void> {
      const me = this as unknown as Stuff;
      // Somebody away is in no thread: a line said there would not reach them.
      const thread = here.length > 1 && MixinApi.isSubjectSubscriber(me) ? await me.openAdHocChat([me, ...here]) : null;
      await this.tell(here, text, { away, ...(thread ? { channelId: thread.handle } : {}) });
    }

    @CallSecurity(SecurityPolicies.TheirOwnAct)
    async tell(
      target: Stuff | readonly Stuff[],
      text: string,
      opts?: { channelId?: string; away?: readonly AwayPerson[] },
    ): Promise<void> {
      // The person sends as themselves. Transport, not decision: the
      // controllers asked `sendOrHold` first, so an untuned sender here is
      // a caller bug — throw (P3), never send unheard.
      const operator = this as unknown as Stuff;
      if (!MixinApi.isActive(operator, "AetherMixin")) {
        throw new InactiveCapabilityError("AetherMixin", "tell");
      }

      // ⭐ An addressee who blocks this person is never delivered to
      // (D9). `addressees` and `whoToAnswer` have already taken them out;
      // this is the model's own floor for any caller that did not ask.
      const asked: readonly Stuff[] = Array.isArray(target)
        ? target
        : [target as Stuff];
      const closed = this.blockersAmong(asked);
      const targets = closed.length === 0 ? asked : asked.filter((t) => !closed.includes(t));
      const away = opts?.away ?? [];
      // ⭐ Of those it goes to by name alone, whoever is here all the same, under
      // a hood: sent it as anybody is. One this person also spoke to by their
      // looks is sent it once; whoever blocks them, not at all.
      const byName = away
        .filter((a) => !targets.some((t) => t.getIdentityPath() === a.identity))
        .flatMap((a) => StuffApi.findByIdentityPath(a.identity).slice(0, 1));
      const readers = [...targets, ...byName.filter((b) => this.blockersAmong([b]).length === 0)];
      const total = targets.length + away.length;
      if (total === 0) return;
      // ⭐ The admission question (moderation-go-live D2): a DM lands at no
      // place and no channel, so only a realm-wide act covers it; one
      // recipient is a private line.
      if (MixinApi.isCitizen(operator)) {
        const refused = operator.expressionRefusal({
          kind: "speech",
          node: new ModerationNode("realm"),
          text,
          freeSlots: [],
          private: total === 1,
        });
        if (refused) throw refused;
      }

      const stamped = await WikiApi.stamp(text, CHAT_SPOILERS);
      // A `[[…]]` naming two kinds asks which (G1): nothing is sent. Thrown; the command's root words it.
      if (!stamped.ok) throw new Refusal(stamped.reason, stamped.facts);
      // ⭐ The message is a `<msg>` span (forums D18): the chat template
      // reads the region, and the line reads the same on every surface.
      const parsed = Mml.msg(Mml.fromMarkup(stamped.body));
      const isMulti = total > 1;
      const channelMeta = opts?.channelId ? { channelId: opts.channelId } : {};
      const recipientRefs = targets.map((t) => MessageApi.refOf(t));

      // Self-frame body. Single-target: "X → Y: msg". Multi: cohort
      // names spelled out so the operator sees who they hit.
      const selfBody =
        !isMulti && targets.length === 1
          ? Mml.compose`${Mml.actor(operator)} → ${Mml.actor(targets[0]!)}: ${parsed}`
          : Mml.compose`${Mml.actor(operator)} → ${Mml.fromMarkup(
              [...targets.map((t) => Mml.actor(t).toString()), ...away.map((a) => Mml.compose`${a.name}`.toString())].join(", "),
            )}: ${parsed}`;

      MessageApi.scene(operator)
        .topic("speech.comms")
        .modality("verbal-esp")
        .meta(channelMeta)
        // ⭐ Private by the server's word (broadcast-ready D8).
        .tags([MessageApi.Tags.Privacy.Private])
        .toSelf(selfBody)
        .payload(
          isMulti
            ? {
                speaker: MessageApi.refOf(operator),
                recipients: recipientRefs,
                text,
              }
            : {
                speaker: MessageApi.refOf(operator),
                ...(targets.length === 1 ? { target: MessageApi.refOf(targets[0]!) } : {}),
                text,
              },
        )
        .send();

      // ⭐ Who was shown it: asked before each line goes, by the rule that
      // delivers it, so what is filed read is what they saw.
      const shown = new Set<Stuff>();

      // Per-target frames (one Scene per target — Scene.toTarget caps
      // at one per call; the cohort case needs N).
      for (const t of readers) {
        try {
          if (MixinApi.isSensor(t) && this.sendTo(t, { targets, away, parsed, isMulti, recipientRefs, text, channelMeta })) shown.add(t);
          // Stamp the recipient's inbound cohort on the recipient's own
          // comms — a person composes it; anything else has nowhere to
          // record a cohort (and could not reply anyway). ⭐ Nor does somebody who
          // ignores the sender: they saw no line, and `reply` would answer one.
          const ignored = MixinApi.isContacts(t) && ask(t, () => t.ignores(operator));
          if (!ignored && MixinApi.isComms(t)) SecurityApi.atReceiver(t, () => t.recordInboundCohort([operator, ...targets.filter((o) => o !== t)]), operator);
        } catch (err) {
          // ⭐ One who cannot be asked, or sent it, never keeps it from the rest: it waits for them, unread.
          void DiagnosticApi.record(DiagnosticApi.failure("a message was not shown to them", t.getIdentityPath(), err)).catch((lost: unknown) =>
            console.warn(`CommsMixin: a message was not shown to ${t.getIdentityPath()}, and that was not kept`, lost),
          );
        }
      }

      this.spendOnLine();
      const reached = readers.map((t) => t.getIdentityPath());
      const recipients: Recipient[] = [...readers, ...away.map((a) => a.identity).filter((who) => !reached.includes(who))];
      // Those it was for, as its line named them: nobody it called by the hood they wore.
      const cohort = [...targets.filter((t) => !isVeiled(t)).map((t) => t.getIdentityPath()), ...away.map((a) => a.identity)];
      await this.fileMessage(recipients, Mml.flatten(stamped.body, "folded"), shown, cohort);

      // ⭐ A mention in a DM files a notice (forums, owner after W3): "Remy
      // mentioned you in a direct message." — told to the people the line
      // REACHED, never a third party it named: a notice carries an excerpt,
      // and a DM's words are its recipients' alone.
      const sender = operator.getIdentityPath();
      if (sender !== null && stamped.mentions.length > 0) {
        const text = Mml.flatten(stamped.body, "folded");
        for (const t of recipients) {
          const who = identityOf(t);
          if (who === null || !stamped.mentions.includes(who)) continue;
          await SocialApi.notice(who, {
            kind: "/platform/news/mentions",
            reason: "notify-mentioned",
            facts: {
              who: this.signedFor(t),
              where: "a direct message",
            },
            from: sender,
            ...(isVeiled(operator) ? { veiled: true } : {}),
            place: `dm:${sender}`,
            excerpt: text,
            opens: { runs: "messages" },
          });
        }
      }
    }

    @CallSecurity(SecurityPolicies.TheirOwnAct)
    async announce(audience: readonly Stuff[], text: string, extent: string): Promise<void> {
      const speaker = this as unknown as Stuff;
      const said = Mml.markdownToMml(text, Mml.perceiverMentionResolver(speaker));
      const line = Mml.fromMarkup(
        `<chan id="broadcast" label="Broadcast">${Mml.actor(speaker).toString()}: ${said.toString()}</chan>`,
      );
      const about = { speaker: MessageApi.refOf(speaker), text, extent };
      MessageApi.scene(speaker)
        .topic("session.notice")
        .modality("verbal-esp")
        .toSelf(line)
        .payload({ ...about, audienceSize: audience.length })
        .send();
      const missed: Stuff[] = [];
      for (const a of audience) {
        if (a.stuffId === speaker.stuffId) continue;
        // ⭐ A notice to everyone on the ground is not theirs to turn down;
        // one the line cannot show them now waits among their messages.
        try {
          if (MixinApi.isHasLine(a) && !ask(a, () => a.canBeShown())) missed.push(a);
          MessageApi.scene(speaker)
            .topic("session.notice")
            .modality("verbal-esp")
            .toTarget(a, line)
            .payload(about)
            .send();
        } catch (err) {
          // It waits for them, as for anybody it could not be shown to.
          if (!missed.includes(a)) missed.push(a);
          void DiagnosticApi.record(DiagnosticApi.failure("a broadcast was not shown to them", a.getIdentityPath(), err)).catch((lost: unknown) =>
            console.warn(`CommsMixin: a broadcast was not shown to ${a.getIdentityPath()}, and that was not kept`, lost),
          );
        }
      }
      await this.fileMessage(missed, Mml.flatten(said.toString(), "folded"), new Set());
    }

    /**
     * This person as `t` knows them; somebody away cannot be asked, so as a
     * stranger sees them, until their list is read. ⭐ Under a hood, as everybody
     * sees them: a handle is their job, and says more than the line does.
     */
    private signedFor(t: Recipient): string {
      const me = this as unknown as Stuff;
      const signed = typeof t === "string" && !isVeiled(me) ? Mml.actor(me, { form: "handle" }) : Mml.actor(me);
      return Mml.flatten(signed.capitalized().toString(typeof t !== "string" && MixinApi.isSensor(t) ? t : undefined));
    }

    /**
     * The message's line to `t`, who is here, as they set Messages: `quiet` only
     * waits in their list. Was it shown to them (asked before it goes, by the
     * rule that delivers it)?
     */
    private sendTo(t: Stuff & Sensor, it: Outgoing): boolean {
      const operator = this as unknown as Stuff;
      const level = levelOfMessages(t);
      if (level === "quiet") return false;
      const identity = t.getIdentityPath();
      // Each as `t` knows them: somebody away has no body to be described by.
      const others = [
        ...it.targets.filter((o) => o !== t).map((o) => Mml.actor(o).toString()),
        ...it.away
          .filter((a) => a.identity !== identity)
          .map((a) => Mml.compose`${(MixinApi.isBeliefStore(t) ? ask(t, () => t.knownNameOf(a.identity)) : null) ?? "someone"}`.toString()),
      ].join(", ");
      const cohortHint = Mml.fromMarkup(others ? ` (also to: ${others})` : "");
      const canShow = MixinApi.isHasLine(t) && ask(t, () => t.canBeShown("speech.comms"));
      MessageApi.scene(operator)
        .topic("speech.comms")
        .modality("verbal-esp")
        .meta(it.channelMeta)
        .tags([MessageApi.Tags.Privacy.Private, ...(level === "toast" ? [MessageApi.Tags.Attention.Toast] : [])])
        .toTarget(t, Mml.compose`${Mml.actor(operator)} → you${cohortHint}: ${it.parsed}`)
        .payload({
          speaker: MessageApi.refOf(operator),
          ...(it.isMulti ? { recipients: it.recipientRefs } : { target: MessageApi.refOf(t) }),
          text: it.text,
        })
        .send();
      return canShow;
    }

    /**
     * Keep the message on each recipient's phone list, read when their screen
     * showed it. `cohort` is everybody a direct message is for, so that one
     * that waited can be answered.
     */
    private async fileMessage(
      recipients: readonly Recipient[],
      text: string,
      shown: ReadonlySet<Stuff>,
      cohort?: readonly (string | null)[],
    ): Promise<void> {
      const me = this as unknown as Stuff;
      const from = me.getIdentityPath();
      if (from === null) return;
      await Promise.all(
        recipients.map(async (t) => {
          const who = identityOf(t);
          if (who === null || t === me) return;
          await SocialApi.notification(who, {
            app: TemplatePaths.messagesApp,
            key: "message",
            facts: { text },
            from,
            ...(isVeiled(me) ? { veiled: true } : {}),
            who: this.signedFor(t),
            // Somebody away was sent no line: whether they can be shown it is asked as it is filed.
            ...(typeof t === "string" ? {} : { shown: shown.has(t) }),
            ...(cohort ? { cohort: cohort.filter((c): c is string => c !== null && c !== who && c !== from) } : {}),
          });
        }),
      );
    }

    aetherWord(): string {
      const block = this.sendBlock();
      if (block !== null) {
        switch (block.why) {
          case "none":
            return "no tuner";
          case "not-yours":
            return "not yours";
          case "card-only":
            return "card only";
          case "no-messages":
            return "no Messages";
          default:
            return block.why;
        }
      }
      const at = Math.floor(WorldClockApi.getNow().value);
      let best: number | null = null;
      for (const c of this.reach()?.through ?? []) {
        if (!MixinApi.isBattery(c)) continue;
        const pct = c.chargeFraction(at);
        if (best === null || pct > best) best = pct;
      }
      return best === null ? "tuned" : `tuned ${Math.floor(best * 10) * 10}%`;
    }

    /**
     * Poke the `self` card when the AETHER word changes (D13). Asked on
     * every frame the person receives: every act that re-tunes a person
     * tells them something (readying, switching, installing). The first
     * read of a session seeds silently.
     */
    private noteAetherWord(): void {
      const word = this.aetherWord();
      if (this._notedAetherWord !== null && word !== this._notedAetherWord) {
        const subject = (this as unknown as Stuff).getIdentityPath();
        if (subject) SubscriptionApi.poke(SUBSCRIPTION_SOURCES.mql, null, { durableSubject: subject });
        SubscriptionApi.poke(SUBSCRIPTION_SOURCES.notifications, this as unknown as Stuff);
      }
      this._notedAetherWord = word;
    }

    /** @nothing a line that can go now is not held — the send proceeds. */
    sendOrHold(commandText: string): AetherRefusal | null {
      const block = this.sendBlock();
      if (block === null) return null;
      const { why } = block;
      const reason = `aether-${why}` as const;
      const about = { app: "Messages", ...(block.carrier ? { carrier: block.carrier } : {}) };
      if (this.heldOutbound.length >= HELD_OUTBOUND_CAP) {
        return { ok: false, reason, why, facts: { ...about, cap: String(HELD_OUTBOUND_CAP) }, held: false };
      }
      this.heldOutbound.push(commandText);
      return { ok: false, reason, why, facts: { ...about, kept: "yes" }, held: true };
    }

    cannotSendLine(): string | null {
      const block = this.sendBlock();
      if (block === null || block.why === "no-messages") return null;
      return REFUSAL_LINES[block.why].replace(/\{carrier\}/g, block.carrier ?? "phone");
    }

    receptionRefusal(frame: { readonly topic?: string }): ReceptionRefusalReason | null {
      // Asleep is a SEND rule (a screen can't be worked); for what arrives,
      // the line still reaches — the screen check below answers it.
      const sent = this.sendBlock();
      const block = sent?.why === "asleep" ? null : sent;
      if (block !== null && block.why !== "no-messages") return block.why;
      const topic = frame.topic ?? "";
      if (block !== null && MESSAGES_TOPICS.some((t) => topic.startsWith(t))) {
        return "no-messages";
      }
      // D9: what a screen shows needs eyes and a waking mind. Sight is an
      // organ question with no light in it — a lit screen reads in the
      // dark. A blindness condition meets this rule with no change here.
      // ⭐ Only when EVERY way the line reaches the person is a screen: a
      // borne implant, or a body tuned by nature, knows it straight.
      if (this.reach()?.needsEyes() === true && !this.canReadAScreen()) return "cannot-see";
      return null;
    }

    /**
     * ⭐ A frame that came over the aether and cannot be taken now — no tuner,
     * Messages missing, a screen you cannot see — is dropped before the sense
     * gate asks (aether-devices D8; the inbox build, D8): a message already
     * waits on your phone's list, a channel's line in the channel's history.
     * Everything else falls through to the sense gate unchanged.
     */
    protected filterMessage(frame: MessageFrame): MessageFrame | null {
      return this.missesFrame(frame) ? null : super.filterMessage(frame);
    }

    missesFrame(frame: MessageFrame): boolean {
      const modality = frame.meta?.modality;
      const ours = frame.tags?.includes("audience:actor") ?? false;
      if (modality && AETHER_MODALITIES.has(modality) && !ours) {
        if (this.receptionRefusal(frame) !== null) return true;
        // Delivered over the aether: what it came through spends a read.
        this.spendOnLine();
      }
      this.scheduleFlushIfMovable();
      this.noteAetherWord();
      return false;
    }

    /** A message sent or read is one use of the line (D5, § 12.1). */
    private spendOnLine(): void {
      const me = this as unknown as Stuff;
      if (MixinApi.isHasLine(me)) me.spendLineUse();
    }

    async flushHeld(): Promise<void> {
      this._flushScheduled = false;
      const me = this as unknown as Stuff;
      if (MixinApi.isHasLine(me)) await me.sayWhatWaited();
      // Outbound: the lines typed while nothing could carry them.
      if (this.heldOutbound.length > 0 && this.sendBlock() === null) {
        const lines = this.heldOutbound;
        this.heldOutbound = [];
        if (!MixinApi.isCommandGiver(me)) return;
        for (const line of lines) {
          MessageApi.scene(me)
            .topic("speech.comms")
            .toSelf(Mml.compose`Sending what you held: ${line}`)
            .send();
          await me.executeCommand(line);
        }
      }
    }

    noticeTuning(): void {
      // After the act that told us: a device is told mid-move, before the
      // move core has put it in its bearer's sources or its hand.
      ScheduleApi.schedule(0, () => {
        this.scheduleFlushIfMovable();
        this.noteAetherWord();
        // Another carrier may show the line now, whatever the word is.
        SubscriptionApi.poke(SUBSCRIPTION_SOURCES.notifications, this as unknown as Stuff);
      });
    }

    /** Is anything waiting, and can some of it move now? Then flush once, after this frame. */
    private scheduleFlushIfMovable(): void {
      if (this._flushScheduled) return;
      const me = this as unknown as Stuff;
      const outboundCan = this.heldOutbound.length > 0 && this.sendBlock() === null;
      if (!outboundCan && !(MixinApi.isHasLine(me) && me.hasWaitingToSay())) return;
      this._flushScheduled = true;
      ScheduleApi.schedule(0, () => void this.flushHeld());
    }

    /** Awake, and able to perceive by sight (D9). */
    private canReadAScreen(): boolean {
      const me = this as unknown as Stuff;
      if (MixinApi.isVitals(me) && me.getConsciousness() !== "conscious") return false;
      return PerceptionApi.canPerceive(me, PerceptionApi.modalityByName("vision"));
    }

    /** How this person's line reaches them for their own use, or `null` with no line. */
    private reach(): LineReach | null {
      const me = this as unknown as Stuff;
      return MixinApi.isHasLine(me) ? me.lineReach(null) : null;
    }

    /**
     * Why a message cannot leave right now — the line does not reach the
     * person (the most fixable carrier named), or it runs no Messages — or
     * `null`.
     */
    private sendBlock(): SendBlock | null {
      const reach = this.reach();
      if (reach === null) return { why: "none" };
      if (!reach.ok()) {
        const b = reach.mostFixable();
        if (b === null || b.why === "not-borne") return { why: "none" };
        return { why: b.why, carrier: reach.nameOf(b.carrier) };
      }
      const me = this as unknown as Stuff;
      if (!(MixinApi.isAetherHost(me) && me.hasApp(MESSAGES))) return { why: "no-messages" };
      // ⭐ Asleep, a screen cannot be worked (sleep D6): held while every
      // carrier reaching you must be read off a screen. Narrowed to ASLEEP
      // on purpose: an unconscious body sending from a phone is a shipped
      // hole the sleep build records (R8) and does not widen.
      if (
        reach.needsEyes() &&
        MixinApi.isVitals(me) && me.isSleeping() && me.getConsciousness() === "asleep"
      ) {
        return { why: "asleep", carrier: reach.nameOf(reach.through[0]!) };
      }
      return null;
    }
  }
  return CommsMixin;
}
