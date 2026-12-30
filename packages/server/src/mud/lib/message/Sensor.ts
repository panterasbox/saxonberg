/**
 * SensorMixin — message receiving with a shadowable filter hook.
 *
 * `onMessage` is the framework-side template method:
 *   1. Run the (possibly shadowed) `filterMessage` extension hook.
 *   2. If it returned `null` the frame is dropped — recipient sees
 *      nothing. Otherwise call `handleMessage` with the (possibly
 *      transformed) frame.
 *
 * Game content (spells, deafness shadows, audit observers) intercepts
 * by shadowing `filterMessage` rather than registering with a parallel
 * hook system. Lifecycle binding, ordering, and call-security
 * mediation are inherited from ShadowApi.
 *
 * `handleMessage` is the subclass-override extension point — Avatar
 * multiplexes to its connected Interactives, NPCs run AI, etc.
 *
 * Frame typing stays `unknown` until Stage 11; producers in Stages
 * 4–10 emit a mix of legacy envelopes and new MessageFrames during
 * the transition.
 */

import type { MixinConstructor } from '../mixin';
import type { EnvelopeTemplate, MessageFrame } from '@saxonberg/types';
import type { Stuff } from '../stuff/Stuff';
import { PerceptionApi } from '../../api/perception';
import { EventApi } from '../../api/event';
import { MessageApi } from '../../api/message';
import { CommReceivedEvent } from '../events/CommReceivedEvent';
import { MixinApi } from '../../api/mixin';
import { SecurityApi } from '../../api/security';
import type { SleepStimulus } from '../sleep/SleepHabit';
import { AETHER_MODALITIES, AETHER_MESSAGE_TOPICS } from './Aether';

/**
 * Public shape provided by SensorMixin.
 */
export interface Sensor {
  onMessage(frame: MessageFrame): void;
  onEnvelope(envelope: EnvelopeTemplate): void;
}

export function SensorMixin<TBase extends MixinConstructor>(Base: TBase) {
  return class SensorMixin extends Base {
    // Mixin marker for detection by MixinApi
    static _mixinName = 'SensorMixin';

    /**
     * Template method — DO NOT override in subclasses. Override
     * `handleMessage` instead, or shadow `filterMessage` for content-
     * driven interception.
     *
     * ⭐ A line crosses a circle's edge, either way (sandbox.md): the outer hop is
     * the boundary's own, and what the receiver does with it, a question to
     * itself at every step, is read across like any projection of a person. Only
     * that: what is heard of it below stays in the speaker's own scope.
     */
    onMessage(frame: MessageFrame): void {
      const transformed = SecurityApi.projectAcross(this as unknown as Stuff, undefined, () => {
        const taken = this.filterMessage(frame);
        if (taken !== null) this.handleMessage(taken);
        return taken;
      }, this);
      if (transformed === null) return;
      // Renown reception (receive-side): a genuinely-perceived
      // COMMUNICATION frame (say/whisper/shout/emote/chat — the topic's
      // `communicative` flag; NOT dm/narration/system) credits the
      // speaker. Renown recovers the speaker from the act registry and
      // skips self-receipt. Fire-and-forget; renown counts each listener
      // once per game day and writes an utterance's receptions as one batch.
      const commandId = transformed.meta?.commandId;
      if (
        commandId !== undefined &&
        MessageApi.isCommunicative(transformed.topic)
      ) {
        EventApi.fire(
          new CommReceivedEvent({
            perceiverId: (this as unknown as Stuff).stuffId,
            commandId,
          })
        );
      }
    }

    /**
     * Shadowable extension point. Default checks per-frame modality
     * attribution: when `frame.meta.modality` is set, drops the frame
     * unless the recipient's `PerceptionApi.sensorium` includes the
     * named modality. Actor self-frames (carrying `audience:actor`)
     * always deliver — you always perceive your own acts.
     *
     * Game content shadows this to drop frames (return null) or
     * transform them (return a modified copy — treat the input as
     * immutable). Per-recipient interception, lifecycle bound to the
     * shadow's host.
     */
    protected filterMessage(frame: MessageFrame): MessageFrame | null {
      // ⭐ A line of their log is told to the person, not the body: no sense
      // hears it, and sleep keeps nothing from it.
      if (frame.tags?.includes(MessageApi.Tags.Log.Line)) return frame;
      // ⭐ A sleeper's senses (sleep D5): the body and the room are gone.
      // Its own cues and its commands' answers pass, and the aether's
      // messages (the mind's channel — a phone holds them upstream);
      // everything else is dropped, unqueued. Its own name said aloud — at
      // speaking volume, as a whole word — wakes it, and the line passes;
      // so does a shout, and a light sleeper wakes to footsteps.
      const self = this as unknown as Stuff;
      if (MixinApi.isVitals(self) && self.isSleeping() && self.getConsciousness() === 'asleep') {
        if (!frame.tags?.includes('audience:actor')) {
          const modality = frame.meta?.modality;
          const aether =
            modality !== undefined && AETHER_MODALITIES.has(modality) &&
            AETHER_MESSAGE_TOPICS.some((t) => frame.topic.startsWith(t));
          if (!aether) {
            // The body decides what wakes it (organism-sleep D9): a sound's
            // level and words, an arrival's pace. A waking frame passes.
            // The level is what reached THIS hearer — the cross-room walk
            // stamps each frame's arrival (`Scene.toAudible`).
            const meta = frame.meta;
            const text = (frame.payload as { text?: unknown } | undefined)?.text;
            const stimulus: SleepStimulus = {};
            if (modality === 'hearing' && meta?.acousticDb !== undefined) {
              stimulus.db = meta.acousticDb;
              if (typeof text === 'string') stimulus.text = text;
            }
            if (meta?.pace !== undefined) stimulus.pace = meta.pace;
            if (stimulus.db === undefined && stimulus.pace === undefined) return null;
            if (!self.rouse(stimulus)) return null;
          }
        }
      }
      const modalityKey = frame.meta?.modality;
      if (!modalityKey) return frame;
      if (frame.tags?.includes('audience:actor')) return frame;
      // Producers stamp `meta.modality` with the modality's organ key
      // (`'hearing'` for sound, `'verbal-esp'` for verbal ESP). The
      // recipient-side gate resolves it via `modalityByOrganKey`,
      // which is what `PerceptionApi.sensorium` indexes against.
      const modality = PerceptionApi.modalityByOrganKey(modalityKey);
      if (!modality) {
        // Unknown organ key — let the frame through rather than
        // silently drop. A content-side bug surfaces as visible
        // delivery, not silent loss.
        return frame;
      }
      if (!PerceptionApi.canPerceive(this as unknown as Stuff, modality)) {
        return null;
      }
      return frame;
    }

    /**
     * @hook The delivery extension point `onMessage` calls once the filter
     * has had its say. An implementation REPLACES this no-op rather than
     * extending it: `HasInteractiveMixin` sends the frame to the holder's
     * connections, a played body also records it and stamps its feeds, an
     * NPC hands it to its brain (sweep-2 D56).
     */
    protected handleMessage(_frame: MessageFrame): void {
      // Default: no-op.
    }

    /**
     * Envelope template method — DO NOT override. Override
     * `handleEnvelope` instead, or shadow `filterEnvelope` for
     * content-driven interception. Parallels {@link onMessage}.
     */
    onEnvelope(envelope: EnvelopeTemplate): void {
      SecurityApi.projectAcross(this as unknown as Stuff, undefined, () => {
        const transformed = this.filterEnvelope(envelope);
        if (transformed !== null) this.handleEnvelope(transformed);
      }, this);
    }

    /**
     * Shadowable extension point for envelope frames. Default
     * returns the envelope unchanged. Treat the input as
     * immutable; return a fresh copy when transforming.
     */
    protected filterEnvelope(
      envelope: EnvelopeTemplate
    ): EnvelopeTemplate | null {
      return envelope;
    }

    /**
     * @hook The envelope delivery extension point `onEnvelope` calls once
     * the filter has had its say. An implementation REPLACES this no-op:
     * `HasInteractiveMixin` sends the envelope to the holder's connections
     * (sweep-2 D56); other Sensors keep the no-op.
     */
    protected handleEnvelope(_envelope: EnvelopeTemplate): void {
      // Default: no-op.
    }
  };
}

/**
 * A host that receives scene output, as a layer above sees it: the public
 * {@link Sensor} plus the delivery hooks it may override and chain
 * (`filterMessage`). The bound of a mixin that has a say in what is heard.
 */
export type Sensing = InstanceType<ReturnType<typeof SensorMixin<MixinConstructor>>>;
