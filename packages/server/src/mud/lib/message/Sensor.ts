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
import { AppApi } from '../../api/app';
import { AppSettingKeys } from '../config/AppSettings';
import { AETHER_MODALITIES, AETHER_MESSAGE_TOPICS } from './Aether';

/** Numeric AppSetting read, falling back to the seeded literal. */
function dial(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    if (raw === '' || raw == null) return fallback;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    // @quiet a world with no AppSettings singleton (a bare test) reads the seed.
    return fallback;
  }
}

/** Does `text` say `name` as a whole word (hyphens and letters are word
 * characters: `wire-ada-3` is one name), case-insensitively? */
function saysName(text: string, name: string): boolean {
  if (name.length === 0) return false;
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\w-])${esc}($|[^\\w-])`, 'i').test(text);
}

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
     */
    onMessage(frame: MessageFrame): void {
      const transformed = this.filterMessage(frame);
      if (transformed === null) return;
      this.handleMessage(transformed);
      // Renown reception (receive-side): a genuinely-perceived
      // COMMUNICATION frame (say/whisper/shout/emote/chat — the topic's
      // `communicative` flag; NOT dm/narration/system) credits the
      // speaker. Renown recovers the speaker from the act registry and
      // skips self-receipt. Fire-and-forget; a later debounce can coalesce
      // this hot path.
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
      // ⭐ A sleeper's senses (sleep D5): the body and the room are gone.
      // Its own cues and its commands' answers pass, and the aether's
      // messages (the mind's channel — a phone holds them upstream);
      // everything else is dropped, unqueued. Its own name said aloud — at
      // speaking volume, as a whole word — wakes it, and the line passes.
      const self = this as unknown as Stuff;
      if (MixinApi.isVitals(self) && self.isSleeping() && self.getConsciousness() === 'asleep') {
        if (!frame.tags?.includes('audience:actor')) {
          const modality = frame.meta?.modality;
          const aether =
            modality !== undefined && AETHER_MODALITIES.has(modality) &&
            AETHER_MESSAGE_TOPICS.some((t) => frame.topic.startsWith(t));
          if (!aether) {
            const db = (frame.meta as { acousticDb?: unknown } | undefined)?.acousticDb;
            const text = (frame.payload as { text?: unknown } | undefined)?.text;
            const named =
              modality === 'hearing' && typeof db === 'number' &&
              db >= dial(AppSettingKeys.sleepWakeNameDb, 60) &&
              typeof text === 'string' && MixinApi.isNamed(self) &&
              saysName(text, self.getName());
            if (!named) return null;
            self.wake('name');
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
     * Subclass-override delivery hook. Avatar overrides to multiplex
     * to its connected Interactives; NPCs override for AI processing;
     * default is a no-op.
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
      const transformed = this.filterEnvelope(envelope);
      if (transformed === null) return;
      this.handleEnvelope(transformed);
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
     * Subclass-override delivery hook for envelope frames. Avatar
     * overrides to multiplex to its connected Interactives; NPCs and
     * other Sensors default to no-op.
     */
    protected handleEnvelope(_envelope: EnvelopeTemplate): void {
      // Default: no-op.
    }
  };
}

