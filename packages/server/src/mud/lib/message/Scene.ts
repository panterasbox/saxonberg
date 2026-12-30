/**
 * Scene — the multi-audience message composer (a `lib/message/` value
 * object).
 *
 * Built via `MessageApi.scene(actor)` (its author-facing face); the
 * private constructor admits no other entry. Queue per-audience frames
 * with the fluent `.toSelf` / `.toTarget` / `.toPeers` / `.toContents`
 * methods, then `.send()` composes each frame, stamps commandId /
 * causingCommandId from the ambient ExecutionContext, and dispatches
 * through `MessageApi`'s routing primitives.
 *
 * Composition (Mml) and recipient selection live here; the frame-shape
 * and routing decisions stay in `MessageApi`.
 */

import type { Stuff } from '../stuff/Stuff';
import type { Sensor } from './Sensor';
import type { Containable } from '../spatial/Containable';
import type { Container } from '../spatial/Container';
import type { MessageFrame, StuffRef } from '@saxonberg/types';
import { SecurityApi } from '../../api/security';
import { MixinApi } from '../../api/mixin';
import { StuffApi } from '../../api/stuff';
import { ExecutionContextApi } from '../../api/execution-context';
import { Mml } from '../../api/mml';
import { MessageApi } from '../../api/message';
import { PerceptionApi } from '../../api/perception';
import { AudienceGather } from '../perception/AudienceGather';
import { Sound } from '../perception/Sound';
import type { Language } from '../culture/Language';

/**
 * What a producer passes to `.toSelf` / `.toTarget` / `.toPeers` /
 * `.toContents`. Plain string is treated as raw markup-already (parity
 * with how content was authored before the redesign — but new code
 * should use Mml).
 */
type Body = Mml | string;

interface AudienceFrame {
  recipientKind: 'self' | 'target' | 'peers' | 'contents' | 'audible';
  body: Body;
  payload?: unknown;
  // Per-audience override of the audience: tag.
  audience: 'actor' | 'target' | 'witness';
  target?: Stuff & Sensor;
  // 'audible' only: short noun phrase ("whistle") used to compose the
  // faint directional line delivered to reached-but-not-same-room
  // sensors ("From the north, a faint whistle.").
  descriptor?: string;
  // 'audible' only: the words a reached farther room hears while they
  // still carry (see {@link Scene.toAudible}).
  carried?: CarriedWords;
}

/**
 * What a farther room hears of a sound that carries WORDS (a shout,
 * culture-language ruling 37): the line while the words still carry, given
 * the direction they came from, and the line a listener who does not
 * follow the scene's language hears instead (none: everyone gets the words,
 * as a set phrase does).
 */
interface CarriedWords {
  words: (direction: string) => Body;
  unheard?: (direction: string) => Body;
}

/**
 * Compose multi-audience messages with one `.send()` call. Built via
 * `MessageApi.scene(actor)`; private constructor — no other entry.
 */
export class Scene {
  // Vendor-internal sentinel; the only constructor caller is
  // `MessageApi.scene`. Forces every external caller through that
  // factory (which stamps the ambient ExecutionContext at compose
  // time).
  static readonly #sentinel = Symbol('scene-construct');

  #actor: Stuff;
  #topic: string | null = null;
  #modality: string | null = null;
  #extraMeta: Partial<MessageFrame['meta']> = {};
  #sharedTags: string[] = [];
  #sharedPayload: unknown = undefined;
  #frames: AudienceFrame[] = [];
  #language: Language | null = null;
  #unheard: Partial<Record<AudienceFrame['recipientKind'], Body>> = {};

  /** @internal — only `MessageApi.scene` may call. */
  constructor(actor: Stuff, sentinel: symbol) {
    if (sentinel !== Scene.#sentinel) {
      throw new Error('Scene is constructed via MessageApi.scene(actor) only');
    }
    this.#actor = actor;
  }

  /** @internal — used by MessageApi.scene to bypass the sentinel. */
  static _construct(actor: Stuff): Scene {
    return new Scene(actor, Scene.#sentinel);
  }

  /** Set the topic. Required before `.send()`. */
  topic(path: string): this {
    this.#topic = path;
    return this;
  }

  /**
   * Stamp the perception-modality attribution on every composed
   * frame's `meta.modality`. Used by sensory producers
   * (`VocalMixin.say` → `'hearing'`, `AetherMixin.tell` →
   * `'verbal-esp'`) so reception-side gating at
   * `SensorMixin.filterMessage` can drop frames whose modality
   * isn't in the recipient's sensorium. System / log / narrative
   * frames omit this call and deliver unconditionally.
   */
  modality(name: string): this {
    this.#modality = name;
    return this;
  }

  /**
   * Stamp additional `meta` fields on every composed frame. Used for
   * cross-cutting non-modality meta like `acousticDb` (sound source
   * amplitude, drives propagation reach) and `channelId` (channel
   * attribution for chat / multi-party DM frames). Merges with whatever
   * the framework otherwise stamps (`timestamp`, `commandId`,
   * `causingCommandId`, `modality`). Successive calls accumulate.
   */
  meta(partial: Partial<MessageFrame['meta']>): this {
    Object.assign(this.#extraMeta, partial);
    return this;
  }

  /**
   * ⭐ **This scene is in a language** (culture-language D4): the listener
   * decides. Each recipient whose audience has an `unheard` body is asked
   * whether they follow `language` (`Linguist.knowsLanguage` — an animal
   * is no Linguist and follows none): one who does gets the words; anyone
   * else gets the unheard body, and the payload's `text` (where speech
   * carries its words) is removed. ⚠ The words never ride a frame to
   * someone who cannot follow them — not even for a filter to drop later.
   *
   * An audience with no unheard body hears the words (the speaker's own
   * line; a set phrase passes none at all). `meta.language` — the
   * language's path — rides only a frame whose payload carries the words
   * (P17: a listener who got none — a non-knower, a whisper's bystander, a
   * farther room past the words — has no use for it).
   */
  inLanguage(language: Language, unheard: Partial<Record<AudienceFrame['recipientKind'], Body>> = {}): this {
    this.#language = language;
    this.#unheard = { ...unheard };
    return this;
  }

  /** Append shared tags. Merged with per-audience auto-tags. */
  tags(tags: string[]): this {
    this.#sharedTags.push(...tags);
    return this;
  }

  /** Set a shared payload — applied to any audience that doesn't override. */
  payload(p: unknown): this {
    this.#sharedPayload = p;
    return this;
  }

  /**
   * Frame for the actor. Requires the actor to be a Sensor (else throws
   * — composition error, not user-input error).
   */
  toSelf(body: Body, payload?: unknown): this {
    if (!MixinApi.isSensor(this.#actor)) {
      throw new Error(
        'Scene.toSelf requires the actor to be a Sensor'
      );
    }
    this.#assertNoDuplicate('self');
    this.#frames.push({
      recipientKind: 'self',
      audience: 'actor',
      body,
      payload,
      target: this.#actor,
    });
    return this;
  }

  /**
   * Frame for an explicit target. Throws if the target isn't a Sensor.
   */
  toTarget(target: Stuff, body: Body, payload?: unknown): this {
    if (!MixinApi.isSensor(target)) {
      throw new Error('Scene.toTarget requires the target to be a Sensor');
    }
    this.#assertNoDuplicate('target');
    this.#frames.push({
      recipientKind: 'target',
      audience: 'target',
      body,
      payload,
      target,
    });
    return this;
  }

  /**
   * Frame for everyone in the actor's environment except the actor and
   * any explicit target. Requires the actor to be Containable.
   */
  toPeers(body: Body, payload?: unknown): this {
    if (!MixinApi.isContainable(this.#actor)) {
      throw new Error(
        'Scene.toPeers requires the actor to be Containable'
      );
    }
    this.#assertNoDuplicate('peers');
    this.#frames.push({
      recipientKind: 'peers',
      audience: 'witness',
      body,
      payload,
    });
    return this;
  }

  /**
   * Frame for everyone inside the actor's contents (excluding the
   * actor itself). Requires the actor to be a Container — used when
   * the actor IS the place (haunted location, ambient narrator).
   */
  toContents(body: Body, payload?: unknown): this {
    if (!MixinApi.isContainer(this.#actor)) {
      throw new Error(
        'Scene.toContents requires the actor to be a Container'
      );
    }
    this.#assertNoDuplicate('contents');
    this.#frames.push({
      recipientKind: 'contents',
      audience: 'witness',
      body,
      payload,
    });
    return this;
  }

  /**
   * Discrete-event cross-room sound push. Unlike `.toPeers` (the
   * actor's one room), this fans one attenuated, directional frame to
   * every hearing sensor the sound reaches — same room plus adjacent
   * rooms, blocked by closed doors, faded by distance — via the
   * audience-gather walk over the shipped acoustic graph.
   *
   * The source level is read from `.meta({ acousticDb })` at `.send()`
   * time (finally making that seam live); the per-recipient threshold
   * drop asks each hearer (`hearingThresholdDb()` — its kind's hearing). `body` is the
   * same-room full body; `opts.descriptor` is the short noun phrase for
   * the faint directional line delivered to farther rooms. Stamp
   * `.modality('hearing')` so no-hearing sensors are dropped by the
   * existing sensorium gate. Requires the actor to be Containable (it
   * must sit somewhere in the world).
   *
   * ⭐ `opts.carried` — a sound with words in it (a shout, ruling 37). A
   * farther room hears the words while they still carry — while the level
   * has faded no further than the faint line's own fade
   * (`FAINT_LOSS_DB`): *"From the north, someone shouts, "Last orders!""*.
   * Past that it hears the descriptor's line (*"From the north, a distant
   * shout."*). In a language ({@link Scene.inLanguage}) a listener who does
   * not follow it gets `carried.unheard` instead of the words. Beside a
   * `.toPeers` frame, the actor's own container keeps the peers line and
   * this walk reaches everyone else. ⚠ A farther
   * frame with no words in its body carries none in its payload either.
   */
  toAudible(body: Body, opts?: { descriptor?: string; carried?: CarriedWords }): this {
    if (!MixinApi.isContainable(this.#actor)) {
      throw new Error('Scene.toAudible requires the actor to be Containable');
    }
    this.#assertNoDuplicate('audible');
    this.#frames.push({
      recipientKind: 'audible',
      audience: 'witness',
      body,
      descriptor: opts?.descriptor,
      carried: opts?.carried,
    });
    return this;
  }

  /**
   * Compose every queued audience frame, stamp commandId /
   * causingCommandId from the ambient ExecutionContext, and dispatch.
   */
  send(): void {
    if (this.#topic === null) {
      throw new Error('Scene.send() requires a topic');
    }
    if (this.#frames.length === 0) return;

    const cmdCtx = ExecutionContextApi.getCurrentCommandContext();
    const commandId = cmdCtx?.commandId;
    const causingCommandId =
      ExecutionContextApi.getCurrentCausingCommandId() ?? undefined;

    // ⭐ The topic vocabulary loads with the pipeline (documents D13): while
    // it is cold — the first scenes of a process — dispatch waits IN ORDER
    // behind the one warm, and every queued scene dispatches, in order, when
    // it lands. No frame is ever classified cold and none is dropped. The
    // ids are captured now, so a queued frame is attributed to its command.
    const warming = MessageApi.topicsWarming();
    if (warming !== null || QUEUED.length > 0) {
      QUEUED.push(() => this.#dispatch(commandId, causingCommandId));
      if (warming !== null) void warming.then(drainQueued, drainQueued);
      else drainQueued();
      return;
    }
    this.#dispatch(commandId, causingCommandId);
  }

  /** Render every frame and deliver it — `send`'s body, now or once topics are warm. */
  #dispatch(commandId: string | undefined, causingCommandId: string | undefined): void {

    const explicitTarget = this.#frames.find(
      (f) => f.recipientKind === 'target'
    )?.target;
    const actorAsContainable = MixinApi.isContainable(this.#actor)
      ? this.#actor
      : null;
    const actorAsContainer = MixinApi.isContainer(this.#actor)
      ? this.#actor
      : null;

    // ⭐⭐ Two passes (controllers-are-io D29). RENDER every frame for every
    // recipient under ONE steady-light hold, so a Scene to thirty people walks
    // the room's light once rather than thirty times; then DELIVER, in the same
    // order, with the hold released. ⚠ The hold must never span a delivery: a
    // delivered frame can run a brain that lights a lamp, and a memo that
    // outlived it would leave a player in the dark they had just lit.
    const deliveries: { recipient: Stuff & Sensor; frame: MessageFrame }[] = [];
    const release = this.#frames.some((f) => f.body instanceof Mml)
      ? PerceptionApi.holdLightSteady()
      : null;
    try {
      this.#render(deliveries, {
        commandId,
        causingCommandId,
        explicitTarget,
        actorAsContainable,
        actorAsContainer,
      });
    } finally {
      release?.();
    }
    for (const { recipient, frame } of deliveries) recipient.onMessage(frame);
  }

  /** The render pass: every frame this Scene owes, built and not yet sent. */
  #render(
    deliveries: { recipient: Stuff & Sensor; frame: MessageFrame }[],
    ctx: {
      commandId: string | undefined;
      causingCommandId: string | undefined;
      explicitTarget: (Stuff & Sensor) | undefined;
      actorAsContainable: (Stuff & Containable) | null;
      actorAsContainer: (Stuff & Container) | null;
    },
  ): void {
    const { commandId, causingCommandId, explicitTarget, actorAsContainable, actorAsContainer } = ctx;
    for (const af of this.#frames) {
      const tags = [`audience:${af.audience}`, ...this.#sharedTags];
      const payload = af.payload ?? this.#sharedPayload;

      // Build a fresh frame per recipient. The body is materialized
      // against the recipient as the `viewer` so any per-recipient
      // `toMml(viewer)` (Quantity, future pedagogical-seam-aware
      // values) sees the right reader.
      const buildFrame = (recipient: Stuff & Sensor): MessageFrame => {
        const meta: MessageFrame['meta'] = { timestamp: Date.now() };
        if (commandId !== undefined) meta.commandId = commandId;
        if (causingCommandId !== undefined) meta.causingCommandId = causingCommandId;
        if (this.#modality !== null) meta.modality = this.#modality;
        Object.assign(meta, this.#extraMeta);
        // ⭐ In a language, the listener decides (D4): the words, or the
        // unheard body and a payload with no words in it.
        const unheard = this.#unheardFor(af.recipientKind, recipient);
        const shown = unheard ?? af.body;
        // ⭐ A body is one synchronous READ under the send's hold: an NPC's
        // `look` over a full room re-walked the light graph per object, and a
        // long clock advance stopped the world answering for minutes (the
        // ceramics drives, runs 29–30; the silk walk's counter, again).
        const body: MessageFrame['body'] =
          shown instanceof Mml ? shown.toString(recipient) : shown;
        const frame: MessageFrame = {
          id: SecurityApi.uuid(),
          topic: this.#topic!,
          tags,
          body,
          meta,
        };
        if (payload !== undefined) {
          const known = namedFor(recipient, payload);
          frame.payload = unheard === null ? known : withoutWords(known);
        }
        if (this.#language !== null && carriesWords(frame.payload)) meta.language = this.#language.path;
        return frame;
      };

      switch (af.recipientKind) {
        case 'self': {
          const recipient = af.target!;
          deliveries.push({ recipient, frame: buildFrame(recipient) });
          break;
        }
        case 'target': {
          const recipient = af.target!;
          deliveries.push({ recipient, frame: buildFrame(recipient) });
          break;
        }
        case 'peers': {
          if (!actorAsContainable) break;
          const env = actorAsContainable.getContainer();
          if (!env) break;
          const skip = new Set<Stuff>([this.#actor]);
          if (explicitTarget) skip.add(explicitTarget);
          for (const sensor of MessageApi.getSensors(env)) {
            if (skip.has(sensor as Stuff)) continue;
            deliveries.push({ recipient: sensor, frame: buildFrame(sensor) });
          }
          break;
        }
        case 'contents': {
          if (!actorAsContainer) break;
          for (const sensor of MessageApi.getSensors(actorAsContainer)) {
            if ((sensor as Stuff) === this.#actor) continue;
            deliveries.push({ recipient: sensor, frame: buildFrame(sensor) });
          }
          break;
        }
        case 'audible': {
          const sourceLoc = enclosingLocation(this.#actor);
          if (!sourceLoc) break;
          const sourceDb = this.#extraMeta.acousticDb;
          if (typeof sourceDb !== 'number' || !Number.isFinite(sourceDb)) {
            break;
          }
          // ⚠ The actor has its own `.toSelf` line, as `peers` assumes: the
          // gather reaches every hearing sensor in the room, the actor too,
          // and `ring` told its ringer both "You tap a mug" and "a human
          // taps a mug" (the ceramics browser walk).
          const skip = new Set<Stuff>([this.#actor]);
          if (explicitTarget) skip.add(explicitTarget);
          // ⭐ With a peers frame beside it (a shout), the room the actor
          // stands in keeps its own line and the walk reaches the rest.
          const env = actorAsContainable?.getContainer();
          if (env && this.#frames.some((f) => f.recipientKind === 'peers')) {
            for (const sensor of MessageApi.getSensors(env)) skip.add(sensor as Stuff);
          }
          for (const arrival of AudienceGather.gather(sourceLoc, sourceDb)) {
            if (skip.has(arrival.sensor as unknown as Stuff)) continue;
            // ⭐ Each hearer's own threshold — its kind's hearing (species
            // D8): an arrival an elf hears, a human does not.
            const thresholdDb = MixinApi.isPerception(arrival.sensor)
              ? arrival.sensor.hearingThresholdDb()
              : Sound.DEFAULT_HEARING_THRESHOLD_DB;
            if (arrival.db < thresholdDb) continue;
            // Same-room (direction null) → the full body via buildFrame;
            // a reached farther room → a faint directional line.
            const frame = buildFrame(arrival.sensor);
            // ⭐ Each hearer's frame carries the level that ARRIVED at it, not
            // the source's: a sleeper two rooms off hears a shout faint, and
            // what wakes it reads this (organism-sleep finalize).
            frame.meta!.acousticDb = arrival.db;
            if (arrival.direction !== null) {
              // ⛔ A farther room hears a sound, never sees who made it: its
              // line names nobody (*"someone shouts"*, *"a faint whistle"*),
              // so its frame carries no `speaker`/`target` either — not on
              // the wire, not in the client's line data, not in `recall`.
              if (frame.payload !== undefined) frame.payload = unnamed(frame.payload);
              const carried = af.carried && !fadesPastWords(sourceDb, arrival.db) ? af.carried : null;
              const deaf = carried !== null && carried.unheard !== undefined && !this.#follows(arrival.sensor);
              if (carried) {
                // The words still carry: the frame keeps them unless this
                // hearer does not follow the language (buildFrame took them
                // out already when it gave the unheard body).
                const line = deaf ? carried.unheard!(arrival.direction) : carried.words(arrival.direction);
                frame.body = line instanceof Mml ? line.toString(arrival.sensor) : line;
              } else {
                frame.body = composeFaint(
                  af.descriptor,
                  arrival.direction,
                  sourceDb,
                  arrival.db,
                ).toString(arrival.sensor);
              }
              if (carried === null || deaf) {
                if (frame.payload !== undefined) frame.payload = withoutWords(frame.payload);
                delete frame.meta!.language;
              }
            }
            deliveries.push({ recipient: arrival.sensor, frame });
          }
          break;
        }
      }
    }
  }

  /**
   * The unheard body `recipient` gets in place of the words — `null` when
   * they hear the words: the scene is in no language, the audience has no
   * unheard body, or the recipient knows the language.
   */
  #unheardFor(kind: AudienceFrame['recipientKind'], recipient: Stuff & Sensor): Body | null {
    const language = this.#language;
    if (language === null) return null;
    const unheard = this.#unheard[kind];
    if (unheard === undefined) return null;
    return this.#follows(recipient) ? null : unheard;
  }

  /** Does `recipient` follow this scene's language? Always, in none. */
  #follows(recipient: Stuff & Sensor): boolean {
    const language = this.#language;
    if (language === null) return true;
    return MixinApi.isLinguist(recipient) && recipient.knowsLanguage(language);
  }

  #assertNoDuplicate(kind: AudienceFrame['recipientKind']): void {
    if (this.#frames.some((f) => f.recipientKind === kind)) {
      throw new Error(
        `Scene already has a .to${capitalize(kind)} frame; multiple ` +
          `frames of the same kind are not allowed`
      );
    }
  }
}

/**
 * A payload with its words taken out — speech carries them in `text`
 * (culture-language D4). Any other payload is passed on as it is.
 */
function withoutWords(payload: unknown): unknown {
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) return payload;
  const { text: _words, ...rest } = payload as Record<string, unknown>;
  return rest;
}

/** Does a payload carry words (speech's `text`, culture-language D4)? */
function carriesWords(payload: unknown): boolean {
  return payload !== null && typeof payload === 'object' && (payload as { text?: unknown }).text !== undefined;
}

/**
 * ⭐⭐ A payload as `recipient` knows who is in it (sweep-2 D211): every
 * reference it carries (`speaker`, `target`, `recipients`, whatever the key) is
 * named as the line names them. One payload went to everybody, and a stranger
 * read *a human says* with the speaker's name beside it in the frame.
 */
function namedFor(recipient: Stuff, payload: unknown): unknown {
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) return payload;
  const out: Record<string, unknown> = {};
  let renamed = false;
  const rename = (ref: StuffRef): StuffRef => {
    const who = StuffApi.findById(ref.stuffId);
    if (who === undefined) return ref;
    renamed = true;
    return MessageApi.refOf(who, recipient);
  };
  for (const [key, value] of Object.entries(payload)) {
    if (isStuffRef(value)) out[key] = rename(value);
    else if (Array.isArray(value) && value.length > 0 && value.every(isStuffRef)) out[key] = value.map(rename);
    else out[key] = value;
  }
  return renamed ? out : payload;
}

/** Is `value` a {@link StuffRef} and nothing more? */
function isStuffRef(value: unknown): value is StuffRef {
  if (value === null || typeof value !== 'object') return false;
  if (typeof (value as { stuffId?: unknown }).stuffId !== 'string') return false;
  return Object.keys(value).every((k) => k === 'stuffId' || k === 'displayName');
}

/**
 * A payload with nobody named in it — the `speaker` and `target` refs taken
 * out, for a hearer who cannot see who made the sound. Any other payload is
 * passed on as it is.
 */
function unnamed(payload: unknown): unknown {
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) return payload;
  const { speaker: _speaker, target: _target, ...rest } = payload as Record<string, unknown>;
  return rest;
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * The room a Stuff sits in — `Containable.getEnclosingPlace()`, the one
 * walk up the container chain (controller-liquidity D7): a whistle in a
 * hand propagates from the room, not the hand; a shout in a boat from the
 * river. Returns the actor itself when it is a non-Containable Container
 * (a humming room). `null` when placeless.
 */
function enclosingLocation(start: Stuff): (Stuff & Container) | null {
  if (MixinApi.isContainable(start)) return start.getEnclosingPlace();
  return MixinApi.isContainer(start) ? start : null;
}

/**
 * The level a sound may lose before a farther room hears it as
 * *distant* rather than *faint* — one room's open-air hop loses 20 dB, two
 * lose 40. ⭐ It is also where words stop carrying (ruling 37): a shout's
 * words reach the rooms that would hear it faint, never the ones that hear
 * it distant.
 */
const FAINT_LOSS_DB = 35;

/** Has a sound lost so much on its way that it arrives distant (and wordless)? */
function fadesPastWords(sourceDb: number, deliveredDb: number): boolean {
  return sourceDb - deliveredDb >= FAINT_LOSS_DB;
}

/**
 * The faint directional line for a sound reaching a room past its
 * source ("From the north, a faint whistle."). Fades the adjective by
 * how much level was lost: within `FAINT_LOSS_DB` of source → "faint",
 * beyond → "distant".
 */
function composeFaint(
  descriptor: string | undefined,
  direction: string,
  sourceDb: number,
  deliveredDb: number,
): Mml {
  const noun = descriptor && descriptor.length > 0 ? descriptor : 'sound';
  const adjective = fadesPastWords(sourceDb, deliveredDb) ? 'distant' : 'faint';
  return Mml.compose`From the ${direction}, a ${adjective} ${noun}.`;
}

/**
 * Scenes waiting on the topic vocabulary's first warm, in send order
 * (documents D13). Module-scoped value construction; drained by
 * {@link drainQueued} the moment the warm lands.
 */
const QUEUED: Array<() => void> = [];

/** Dispatch every queued scene, in order (a warm that failed still delivers — routing falls back loudly). */
function drainQueued(): void {
  while (QUEUED.length > 0) {
    const next = QUEUED.shift()!;
    try {
      next();
    } catch (err) {
      console.error('Scene: a queued dispatch failed:', err);
    }
  }
}
