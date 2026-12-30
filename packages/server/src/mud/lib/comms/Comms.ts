/**
 * CommsMixin — a person's comms: the words they send at a distance, who
 * they last spoke with, and (from W4) what is waiting.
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
 * Messages' (`MessagesApp`); what is the PERSON's stays here — the held
 * lines, the cohorts, reception. Every working carrier shows a message and
 * spends one use of its battery (§ 12.1: an honest cost of carrying two).
 * Controllers ask and render; none decides.
 *
 * Perceiving the aether is `AetherMixin` (the gated sense a tuner
 * confers); the line is `HasLineMixin`.
 */

import { AETHER_MODALITIES, AETHER_MESSAGE_TOPICS } from "../message/Aether";
import type { MixinConstructor } from "../mixin";
import type { Stuff } from "../stuff/Stuff";
import type { Sensing } from "../message/Sensor";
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
import { SUBSCRIPTION_SOURCES, type MessageFrame } from "@saxonberg/types";
import { InactiveCapabilityError } from "../security/RequiresActive";
import { MixinApi } from "../../api/mixin";
import type { LineReach } from "../augmentation/LineReach";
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

export interface Comms {
  /**
   * Send a private message to one or more targets over the Aether,
   * on behalf of this update's host (the operator). Single-target
   * produces the classic `tell` rendering; multi-target stamps the
   * full cohort + optional `meta.channelId` and adds a "(also to: …)"
   * hint to per-recipient frames.
   */
  tell(
    target: Stuff | readonly Stuff[],
    text: string,
    opts?: { channelId?: string },
  ): Promise<void>;

  /**
   * Most-recent cohort this update's operator addressed. Read by the
   * `dm .` pronoun verb. `null` until the operator has sent.
   */
  getLastOutboundCohort(): readonly Stuff[] | null;

  /**
   * ⭐ The addressees a message from this person cannot reach because
   * each of them blocks this person (moderation-go-live D9). The answer
   * is UNREACHABLE, never *blocked*: a controller re-emits it through the
   * binder's own shortage policy, so to the sender a person who blocks
   * them reads exactly as a person who is not in the world. `tell` asks
   * the same question and never delivers to one of these.
   */
  unreachableAmong(targets: readonly Stuff[]): Stuff[];

  /**
   * Most-recent cohort that addressed this update's operator. For a
   * 1:1 inbound this is `[sender]`; for a multi-party DM it's
   * `[sender, ...siblings]` so a reply-all has every party. Read by
   * `reply`.
   */
  getLastInboundCohort(): readonly Stuff[] | null;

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
   * Can a frame that arrived over the aether be taken now? `null` means
   * deliver; otherwise why it waits (D8, D9).
   */
  receptionRefusal(frame: MessageFrame): ReceptionRefusalReason | null;

  /**
   * Hold `frame` if it came over the aether and cannot be taken now —
   * appended to `heldInbound` and dropped from delivery. Returns whether
   * it was held. Also notices when anything held can now go, and
   * schedules the flush. Asked by this layer's `filterMessage` (D8).
   */
  holdIfUnreachable(frame: MessageFrame): boolean;

  /**
   * Deliver what was held and re-run what was typed while it could not
   * go — *"While you were away…"*. Runs on its own once anything held
   * can move (the next frame, or `enter`).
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

/** Why a frame over the aether waits: a send reason, or the eyes (D9). */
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

/** The most typed lines a person holds (D8). */
const HELD_OUTBOUND_CAP = 50;
/** The most frames a person holds; past it the oldest are kept and the rest counted. */
const HELD_INBOUND_CAP = 200;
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

/** Why nothing can go, and the carrier whose state is the fix. */
interface SendBlock {
  why: AetherRefusalReason;
  carrier?: string;
}

// mixin-order: outside SensorMixin -- filterMessage: a line that cannot be taken now is held before the sense gate would drop it
export function CommsMixin<TBase extends MixinConstructor<Stuff & Sensing>>(Base: TBase) {
  class CommsMixin extends Base implements Comms {
    static _mixinName = "CommsMixin";

    /** The status bar's AETHER row reads this off the `self` card (D13). */
    static subscribableFields: SubscribableFieldDescriptor[] = [
      { name: "aetherState", read: (stuff) => (stuff as unknown as Comms).aetherWord() },
    ];

    static fieldMeta: FieldMeta = {
      heldOutbound: { persistent: true },
      heldInbound: { persistent: true },
      heldInboundLost: { persistent: true },
    };

    /**
     * Persisted: the command lines the person ran that could not go yet,
     * in order — re-run as typed when they can (D8). Nothing is invented
     * at send time; a line that no longer resolves fails in its own words.
     */
    heldOutbound: string[] = [];

    /** Persisted: frames that arrived over the aether and could not be taken. */
    heldInbound: MessageFrame[] = [];

    /** Persisted: how many arriving frames were dropped past the cap. */
    heldInboundLost = 0;

    /** One flush in flight at a time. Runtime only. */
    private _flushScheduled = false;

    /** The AETHER word as last shown — a change pokes the card. Runtime only. */
    private _notedAetherWord: string | null = null;

    /**
     * Cohort state. Runtime-only — NOT persisted. TypeScript `private` per
     * the proxy-receiver constraint.
     */
    private _lastInboundDmCohort: Stuff[] | null = null;
    private _lastOutboundDmCohort: Stuff[] | null = null;

    getLastInboundCohort(): readonly Stuff[] | null {
      return this._lastInboundDmCohort;
    }

    getLastOutboundCohort(): readonly Stuff[] | null {
      return this._lastOutboundDmCohort;
    }

    recordInboundCohort(cohort: readonly Stuff[]): void {
      this._lastInboundDmCohort = [...cohort];
    }

    unreachableAmong(targets: readonly Stuff[]): Stuff[] {
      const me = this as unknown as Stuff;
      return targets.filter((t) => t !== me && MixinApi.isContacts(t) && t.blocks(me));
    }

    async tell(
      target: Stuff | readonly Stuff[],
      text: string,
      opts?: { channelId?: string },
    ): Promise<void> {
      // The person sends as themselves. Transport, not decision: the
      // controllers asked `sendOrHold` first, so an untuned sender here is
      // a caller bug — throw (P3), never send unheard.
      const operator = this as unknown as Stuff;
      if (!MixinApi.isActive(operator, "AetherMixin")) {
        throw new InactiveCapabilityError("AetherMixin", "tell");
      }

      // ⭐ An addressee who blocks this person is never delivered to
      // (D9). The send controllers asked first (`unreachableAmong`) and
      // answered as the binder answers for someone not in the world; this
      // is the model's own floor for any caller that did not.
      const asked: readonly Stuff[] = Array.isArray(target)
        ? target
        : [target as Stuff];
      const closed = this.unreachableAmong(asked);
      const targets = closed.length === 0 ? asked : asked.filter((t) => !closed.includes(t));
      if (targets.length === 0) return;
      // ⭐ The admission question (moderation-go-live D2): a DM lands at no
      // place and no channel, so only a realm-wide act covers it; one
      // recipient is a private line.
      if (MixinApi.isCitizen(operator)) {
        const refused = operator.expressionRefusal({
          kind: "speech",
          node: new ModerationNode("realm"),
          text,
          freeSlots: [],
          private: targets.length === 1,
        });
        if (refused) throw refused;
      }

      const stamped = await WikiApi.stamp(text, CHAT_SPOILERS);
      // A `[[…]]` naming two kinds asks which (G1): nothing is sent. Thrown; the command's root words it.
      if (!stamped.ok) throw new Refusal(stamped.reason, stamped.facts);
      // ⭐ The message is a `<msg>` span (forums D18): the chat template
      // reads the region, and the line reads the same on every surface.
      const parsed = Mml.msg(Mml.fromMarkup(stamped.body));
      const isMulti = targets.length > 1;
      const channelMeta = opts?.channelId ? { channelId: opts.channelId } : {};
      const recipientRefs = targets.map((t) => MessageApi.refOf(t));

      // Self-frame body. Single-target: "X → Y: msg". Multi: cohort
      // names spelled out so the operator sees who they hit.
      const selfBody = isMulti
        ? Mml.compose`${Mml.actor(operator)} → ${Mml.fromMarkup(
            targets.map((t) => Mml.actor(t).toString()).join(", "),
          )}: ${parsed}`
        : Mml.compose`${Mml.actor(operator)} → ${Mml.actor(targets[0]!)}: ${parsed}`;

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
                target: MessageApi.refOf(targets[0]!),
                text,
              },
        )
        .send();

      // Per-target frames (one Scene per target — Scene.toTarget caps
      // at one per call; the cohort case needs N).
      for (const t of targets) {
        if (!MixinApi.isSensor(t)) continue;
        let targetBody;
        if (isMulti) {
          const others = targets
            .filter((other) => other !== t)
            .map((other) => Mml.actor(other).toString())
            .join(", ");
          const cohortHint = others
            ? Mml.fromMarkup(` (also to: ${others})`)
            : Mml.fromMarkup("");
          targetBody = Mml.compose`${Mml.actor(operator)} → you${cohortHint}: ${parsed}`;
        } else {
          targetBody = Mml.compose`${Mml.actor(operator)} → you: ${parsed}`;
        }
        MessageApi.scene(operator)
          .topic("speech.comms")
          .modality("verbal-esp")
          .meta(channelMeta)
          .tags([MessageApi.Tags.Privacy.Private])
          .toTarget(t, targetBody)
          .payload(
            isMulti
              ? {
                  speaker: MessageApi.refOf(operator),
                  recipients: recipientRefs,
                  text,
                }
              : {
                  speaker: MessageApi.refOf(operator),
                  target: MessageApi.refOf(t),
                  text,
                },
          )
          .send();
        // Stamp the recipient's inbound cohort on the recipient's own
        // comms — a person composes it; anything else has nowhere to
        // record a cohort (and could not reply anyway).
        if (MixinApi.isComms(t)) {
          const inbound = isMulti
            ? [operator, ...targets.filter((o) => o !== t)]
            : [operator];
          t.recordInboundCohort(inbound);
        }
      }

      this._lastOutboundDmCohort = [...targets];
      this.spendOnHost();

      // ⭐ A mention in a DM files a notice (forums, owner after W3): "Remy
      // mentioned you in a direct message." — told to the people the line
      // REACHED, never a third party it named: a notice carries an excerpt,
      // and a DM's words are its recipients' alone.
      const sender = operator.getIdentityPath();
      if (sender !== null && stamped.mentions.length > 0) {
        const text = Mml.flatten(stamped.body);
        for (const t of targets) {
          const who = t.getIdentityPath();
          if (who === null || !stamped.mentions.includes(who)) continue;
          await SocialApi.notice(who, {
            kind: "mention",
            sender,
            anonymous: false,
            fromWords: Mml.flatten(
              Mml.actor(operator).capitalized().toString(MixinApi.isSensor(t) ? t : undefined),
            ),
            place: `dm:${sender}`,
            placeWords: "a direct message",
            text,
          });
        }
      }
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

    receptionRefusal(frame: MessageFrame): ReceptionRefusalReason | null {
      // Asleep is a SEND rule (a screen can't be worked); for what arrives,
      // the line still reaches — the screen check below holds it.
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
      const reach = this.reach();
      const onlyScreens =
        reach !== null &&
        !reach.byNature &&
        reach.through.length > 0 &&
        reach.through.every((c) => c.getManifestsAs() !== "known");
      if (onlyScreens && !this.canReadAScreen()) return "cannot-see";
      return null;
    }

    /**
     * ⭐ Held, never silent (aether-devices D8). A frame that came over the
     * aether and cannot be taken now — no tuner, Messages missing, a screen
     * you cannot see — is HELD before the sense gate would drop it, and
     * delivered under *"While you were away…"* when it can be. Every producer
     * (a dm, a channel line, a remote emote, a forum notice) is covered
     * without being touched. Everything else falls through to the sense gate
     * unchanged.
     */
    protected filterMessage(frame: MessageFrame): MessageFrame | null {
      return this.holdIfUnreachable(frame) ? null : super.filterMessage(frame);
    }

    holdIfUnreachable(frame: MessageFrame): boolean {
      const modality = frame.meta?.modality;
      const ours = frame.tags?.includes("audience:actor") ?? false;
      if (modality && AETHER_MODALITIES.has(modality) && !ours) {
        if (this.receptionRefusal(frame) !== null) {
          if (this.heldInbound.length >= HELD_INBOUND_CAP) {
            this.heldInboundLost += 1;
          } else {
            this.heldInbound.push(frame);
          }
          return true;
        }
      }
      // Delivered over the aether: the host it came through spends a read.
      if (modality && AETHER_MODALITIES.has(modality) && !ours) this.spendOnHost();
      this.scheduleFlushIfMovable();
      this.noteAetherWord();
      return false;
    }

    /**
     * A message sent or read spends `useWh` of EVERY working carrier with a
     * battery (D5, § 12.1: both screens show it — an honest cost of
     * carrying two). One without (an implant, a body tuned by nature)
     * spends nothing.
     */
    private spendOnHost(): void {
      const me = this as unknown as Stuff;
      const at = Math.floor(WorldClockApi.getNow().value);
      for (const c of this.reach()?.through ?? []) {
        if (MixinApi.isBattery(c)) c.spendUse(at, me.stuffId);
      }
    }

    async flushHeld(): Promise<void> {
      this._flushScheduled = false;
      const me = this as unknown as Stuff;
      // Inbound: every held frame that can be taken now, in order.
      const ready = this.heldInbound.filter((f) => this.receptionRefusal(f) === null);
      const lost = this.heldInboundLost;
      if (ready.length > 0 || (lost > 0 && this.heldInbound.length === ready.length)) {
        this.heldInbound = this.heldInbound.filter((f) => !ready.includes(f));
        this.heldInboundLost = 0;
        const lostNote = lost > 0 ? ` (${lost} more were lost — too many waited.)` : "";
        MessageApi.scene(me)
          .topic("speech.comms")
          .toSelf(Mml.fromMarkup(`\nWhile you were away…${lostNote}\n`))
          .send();
        if (MixinApi.isSensor(me)) for (const f of ready) me.onMessage(f);
      }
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
      });
    }

    /** Is anything held, and can some of it move now? Then flush once, after this frame. */
    private scheduleFlushIfMovable(): void {
      if (this._flushScheduled) return;
      if (this.heldOutbound.length === 0 && this.heldInbound.length === 0) return;
      const outboundCan = this.heldOutbound.length > 0 && this.sendBlock() === null;
      const inboundCan = this.heldInbound.some((f) => this.receptionRefusal(f) === null);
      if (!outboundCan && !inboundCan) return;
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
        !reach.byNature &&
        reach.through.length > 0 &&
        reach.through.every((c) => c.getManifestsAs() !== "known") &&
        MixinApi.isVitals(me) && me.isSleeping() && me.getConsciousness() === "asleep"
      ) {
        return { why: "asleep", carrier: reach.nameOf(reach.through[0]!) };
      }
      return null;
    }
  }
  return CommsMixin;
}
