/**
 * MessageApi — outbound message routing + the public Scene composer.
 *
 * Public surface:
 *   - `MessageApi.scene(actor)` → fluent Scene builder for multi-audience
 *     composition with auto-stamped commandId/causingCommandId.
 *   - `MessageApi.Tags` → audience tag string constants for
 *     topic and tag values.
 *   - `MessageApi.refOf(stuff)` → wire-safe StuffRef.
 *   - `MessageApi.getSensors`, `messageContents`, `messageContainer`
 *     — low-level routing primitives. Scene.send() reuses these.
 *
 * Frame-shape and routing decisions live here. Composition (Mml) and
 * recipient selection (Scene's .toX methods) are layered on top of
 * the routing primitives, which stay generic ("deliver this object
 * to every Sensor inside this Container").
 *
 * This Api is a thin, security-gated forwarding shell: the logic lives
 * in the hot-reloadable {@link MessageLogic} singleton at
 * `/platform/idea/api/message`, reached synchronously via
 * `StuffApi.singletonSync`. `dest /platform/idea/api/message` reloads it. The
 * `Tags` audience constants and the `Scene` value class stay on this
 * face (frame metadata / a composer value object, not routing logic).
 */

import type { Stuff } from '../lib/stuff/Stuff';
import type { Sensor } from '../lib/message/Sensor';
import type { PresentationForm } from '../lib/description/NounPhrase';
import type { Container } from '../lib/spatial/Container';
import type { Containable } from '../lib/spatial/Containable';
import type {
  EnvelopeTemplate,
  FeedDestination,
  MessageFrame,
  RoutingRule,
  StuffRef,
} from '@saxonberg/types';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { MessageLogic } from '../platform/idea/api/MessageLogic';
import type { Scene } from '../lib/message/Scene';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';
import TopicCatalogue from '../platform/idea/catalogue/TopicCatalogue';

export { Scene } from '../lib/message/Scene';

type SensorStuff = Stuff & Sensor;

const LOGIC_PATH = '/platform/idea/api/message';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/MessageLogic', import.meta.url)
);

/** Resolve the HMR-able MessageLogic singleton (sync). */
function logic(): MessageLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'MessageLogic'
      ) as typeof MessageLogic | null) ?? MessageLogic)()
  );
}

/**
 * Options for low-level broadcast helpers.
 */
export interface MessageBroadcastOptions {
  exclude?: Stuff | null;
}

/**
 * Topic strings are emitted as **dotted-path string literals** at
 * call sites (e.g., `.topic('speech.vocal')`). The authored
 * source of truth for the topic vocabulary is the `topic` documents
 * under a pack's `content/topics/` (warmed by the first scene, never at
 * boot — see
 * `docs/subsystems/topics.md`). Keeping a parallel `TOPICS` constant
 * tree in code led to the same data living in two places; the tree
 * has been retired in favor of literals.
 *
 * Audience tags stay constants because they're not authored content —
 * they're framework-defined frame metadata.
 */

const TAGS = {
  Audience: {
    Actor: 'audience:actor',
    Target: 'audience:target',
    Witness: 'audience:witness',
    Bystander: 'audience:bystander',
  },
  /**
   * ⭐ **The server's word that a frame is private** (broadcast-ready D8)
   * — a tell, a DM, a reply, a hail, a post on a player-made channel.
   * A streamer's client redacts exactly these while on air; it never
   * guesses from a topic. Stored verbatim by the record layer, so a
   * backfilled line redacts too.
   */
  Privacy: {
    Private: 'privacy:private',
  },
  /**
   * ⭐ **The server's word that a frame is never kept** (the MCP build,
   * D10) — a secret shown once (`token issue`). The record layer's frame
   * store skips it, so scrollback and `recall` never hold it; the client
   * shows it once like any line.
   */
  Record: {
    Never: 'record:never',
  },
  /**
   * ⭐ **The server's word that a frame is for the person's attention**
   * (forums D9) — a mention of you, a reply to your post. The client shows
   * it as a toast as well as the line; it is an ordinary frame otherwise.
   */
  Attention: {
    Toast: 'attention:toast',
    /**
     * What its reader asked not to have printed (`notify level <feed> quiet`,
     * `notify level log error`): the terminal skips it, and where it is kept
     * shows it — a feed's line in its channel, a log line in `log`.
     */
    Quiet: 'attention:quiet',
  },
  /**
   * ⭐ **The server's word that a frame is a line of its reader's log**: what
   * `MudlogApi` says, and the sentence of a command that broke. `log` reads by
   * it. The echo of what they typed has a level and a category too, and is no
   * line of it.
   */
  Log: {
    Line: 'log:line',
    /** The sentence of a command that broke: a line, with the reference it gives. */
    broke: (ref: string): string[] => ['level:error', 'category:command', `ref:${ref}`, 'log:line'],
  },
} as const;

/**
 * Message distribution and Scene factory.
 */
export class MessageApi {
  /**
   * ⭐ The topics — the message vocabulary (`combat.hit`, `speech.vocal`),
   * any pack's `content/topics/`, served by {@link TopicCatalogue}: a
   * descriptor by dotted key (authored, inherited, or derived with a
   * diagnostic), the client's snapshot, the communicative flag. Warmed by
   * the first scene of the process, never at boot (documents D13).
   */
  public static topics(): TopicCatalogue {
    return StuffApi.singletonSync('/platform/idea/catalogue/TopicCatalogue', () => new TopicCatalogue());
  }

  static readonly Tags = TAGS;

  /**
   * Wrap a Stuff in a wire-safe reference. Display name is resolved
   * server-side at compose time so the wire payload doesn't depend on
   * a re-resolution step on the client.
   *
   * ⭐⭐ The name is what `viewer` would be shown, in `form` (sweep-2 D211): a ref
   * rides beside a line, and a line saying *a human* whose data says *Mitch* has
   * told a stranger the name. Left out, the viewer is whoever typed the command
   * running — a ref on a command's own notes; a {@link Scene} asks again for each
   * recipient it sends to, and a hand-built frame names its reader here.
   */
  static refOf(stuff: Stuff, viewer?: Stuff, form?: PresentationForm): StuffRef {
    return logic().refOf(stuff, viewer, form);
  }

  /**
   * Begin composing a Scene. Actor identity is required; per-method
   * compositional requirements (Sensor for toSelf/toTarget; Containable
   * for toPeers; Container for toContents) are enforced by the Scene
   * builder.
   */
  static scene(actor: Stuff): Scene {
    return logic().scene(actor);
  }

  /**
   * Get all sensors (objects with SensorMixin) inside a container.
   */
  static getSensors(container: Stuff & Container): SensorStuff[] {
    return logic().getSensors(container);
  }

  /**
   * Send a message to every sensor inside a container.
   *
   * Low-level primitive — caller has already chosen the container.
   * Useful when the speaker IS the container (haunted room speaking
   * to occupants).
   */
  static messageContents(
    container: Stuff & Container,
    frame: MessageFrame,
    opts: MessageBroadcastOptions = {}
  ): void {
    return logic().messageContents(container, frame, opts);
  }

  /**
   * Send a message to all sensors in `source`'s environment.
   *
   * Convenience wrapper for the "speaker is Containable, broadcast to
   * peers in the same location" case. Drops the message with a warning if
   * `source` has no environment.
   */
  static messageContainer(
    source: Stuff & Containable,
    frame: MessageFrame,
    opts: MessageBroadcastOptions = {}
  ): void {
    return logic().messageContainer(source, frame, opts);
  }

  /**
   * Whether `topic` is a **communication act** (say/whisper/shout/emote/
   * chat — the topic's data-driven `communicative` flag; NOT dm /
   * narration / system). Consulted by the renown reception gate on the
   * receive path so non-comm frames never hit the bus. The topic
   * vocabulary is warm before any frame is delivered (`Scene.send` queues
   * behind its first warm).
   */
  static isCommunicative(topic: string): boolean {
    return logic().isCommunicative(topic);
  }

  /**
   * ⭐ The topic vocabulary's first warm, in flight — started if it is cold
   * — or `null` once it is resident (documents D13). `Scene.send` queues its
   * dispatch behind this, in order; session entry awaits it before sending
   * the client its snapshot.
   */
  static topicsWarming(): Promise<void> | null {
    return logic().topicsWarming();
  }

  /**
   * ⭐⭐ **Which feeds this frame belongs in.**
   *
   * One stream, several destinations, an ordered table:
   *
   * - **first match wins** for a `move` — later rules never see it;
   * - a `copy` routes and **keeps going**, which is how a tell reaches
   *   Attention *and* still lands in World;
   * - ⚠⚠ the table always ends in an **undeletable catch-all**, because
   *   every frame must land somewhere. Without one a mistyped predicate
   *   silently drops output, and *in a world where a frame can be "you
   *   are on fire", a lost message is not a cosmetic bug.*
   *
   * ⭐ The predicates read the frame's topic FACETS, not topic strings.
   * `weight = diagnostic` is one rule; the same rule as topic paths is
   * a list of sixty that drifts silently every time a topic is added.
   * This is the payoff the facet taxonomy was built for.
   *
   * ⚠ Evaluated **server-side**, beside the envelope. The client
   * renders the answer and never re-derives it: two evaluators disagree
   * the first time one of them changes, and the disagreement is
   * invisible until somebody's message is in the wrong tab.
   */
  static feedsFor(
    topic: string,
    rules: readonly RoutingRule[],
  ): FeedDestination[] {
    return logic().feedsFor(topic, rules);
  }
}

SecurityApi.decorateApiClass(MessageApi);
