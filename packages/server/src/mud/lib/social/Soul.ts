/**
 * SoulMixin — expressive (emote) capability for sentient beings.
 *
 * Parallel to `VocalMixin` but for the emote channel: speech rides
 * acoustic propagation; emotes ride the ESP modality (`'emotive-esp'`).
 * `SoulMixin` composes onto every `Character` (Avatar + NPC) — emoting
 * is innate, not augment-gated.
 *
 * The mixin owns rendering AND verb-side send for the in-room cases.
 * Channel-routed and DM-handle-routed emotes call `renderEmote` /
 * `renderFreeForm` to get per-audience Mml triples, then compose their
 * own Scene — same rendering, different audience routing. The mixin is
 * NOT a router; the controllers / router branches decide where the
 * frames go.
 *
 * NOT for: speech (use `VocalMixin`); aether comms (use `AetherMixin`);
 * sensorium gating (the `'emotive-esp'` modality stamp + the shipped
 * `SensorMixin.filterMessage` do that automatically — implantless
 * recipients drop the frame).
 */

import type { MixinConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import { MessageApi } from '../../api/message';
import { MixinApi } from '../../api/mixin';
import { Mml } from '../../api/mml';
import { ReactionApi } from '../../api/reaction';
import { ExecutionContextApi } from '../../api/execution-context';
import type {
  CommandContributions,
} from '../../api/command';
import {
  SettingTypes,
  type SettingsSchemaEntry,
} from '../shell/Environment';
import type { Emote } from './Emote';
import type { ActOutcome, ActRefusal } from '../craft/ActPlan';
import { GrammarApi } from '../../api/grammar';
import { ShellApi } from '../../api/shell';
import { EmoteGrammarRunner } from './EmoteGrammar';

export interface EmoteOptions {
  target?: Stuff;
  fills?: Record<string, string>;
  /**
   * The `commandId` of a prior act this emote is reacting to. When set,
   * the emote rides the reaction layer: it is tallied against that act,
   * may toggle, and — at/above the volume threshold — has its diegetic
   * fan-out suppressed in favour of the batched counter. Absent for an
   * ordinary emote. See docs/subsystems/reactions.md.
   */
  inReactionTo?: string;
}

export interface EmoteBodies {
  self: Mml;
  peer: Mml;
  target?: Mml;
}

export interface Soul {
  /** Per-audience prose for a catalog emote. */
  renderEmote(emote: Emote, opts?: EmoteOptions): EmoteBodies;
  /** Per-audience prose for a free-form emote body. */
  renderFreeForm(text: string, target?: Stuff): EmoteBodies;
  /** In-room catalog emote: render + compose Scene + send. */
  emote(emote: Emote, opts?: EmoteOptions): void;
  /** In-room free-form emote: render + compose Scene + send. */
  emoteFree(text: string, target?: Stuff, inReactionTo?: string): void;
  /**
   * Is `other` standing in the same place as this actor — inside the
   * room that carries an emote (D7)? Anyone else is reached only over the
   * aether.
   */
  sharesPlaceWith(other: Stuff): boolean;
  /**
   * Introduce yourself to everyone in range — a modality-neutral social
   * act (the shared core behind the `introduce` verb, the NPC
   * `introduces` brain, and the player auto-introduce hook). Emits the
   * introduction scene and writes each in-range perceiver's recognition
   * of you (`learnIdentity`). Returns false (no-op) if you have no proper
   * name to give.
   */
  introduceSelf(): boolean;
  /**
   * ⭐ Say aloud what this body BELIEVES `subject` is (species W6, D15) —
   * a person by the name you know them by; a creature by its name if it
   * has one and its kind at the rung you can tell it to; a plant by its
   * kind. Everyone who perceives you is told, and holds a `told` record
   * sourced to you — true or not: telling teaches the name, not natural
   * history. Refuses `introduce-not-known` when you have nothing to tell.
   */
  tellOf(subject: Stuff): TellAnswer;
  /**
   * ⭐ Your plain post reached `readers` (species W6, D15): with
   * `social.autoIntroduceChannels` on, each one who does not know you
   * learns your name, sourced `channel`. The channel calls it with the
   * readers who ACCEPTED the line (past the mute and the ignore filters).
   */
  introduceOnChannel(readers: readonly Stuff[]): void;
}

/** What `tellOf` answers. */
export type TellAnswer =
  | ActOutcome
  | ActRefusal<'introduce-not-known', { subject: Stuff }>;

/** The contraction a told creature's pronoun takes before its kind. */
const IS_CONTRACTION: Readonly<Record<string, string>> = { he: "he's", she: "she's", it: "it's", they: "they're" };

/** `he's` / `she's` / `it's` — a person's pronouns, else an animal's sex. */
function pronounIs(subject: Stuff): string {
  let pronoun = 'it';
  if (MixinApi.isGendered(subject)) pronoun = GrammarApi.pronoun(subject);
  else if (MixinApi.isOrganism(subject)) {
    const sex = subject.getSex();
    if (sex === 'male') pronoun = 'he';
    else if (sex === 'female') pronoun = 'she';
  }
  return IS_CONTRACTION[pronoun] ?? `${pronoun} is`;
}

/** Every perceiver where `teller` stands but the subject is told — `told`, sourced to the teller. */
function teach(teller: Stuff, subject: Stuff, name: string | null, believedKind: string | null | undefined): void {
  const env = MixinApi.isContainable(teller) ? teller.getContainer() : null;
  if (!env) return;
  for (const listener of MessageApi.getSensors(env)) {
    if (listener.stuffId === subject.stuffId || listener.stuffId === teller.stuffId) continue;
    if (!MixinApi.isBeliefStore(listener)) continue;
    listener.learnIdentityOf(subject, name, {
      learned: 'told',
      toldBy: teller,
      ...(believedKind ? { believedKind } : {}),
    });
  }
}

export function SoulMixin<TBase extends MixinConstructor>(Base: TBase) {
  return class SoulMixin extends Base implements Soul {
    static _mixinName = 'SoulMixin';

    /**
     * Schema entry for the Layer-2 emoji-render preference. Server emits
     * both the glyph (if any) AND the prose body; client decides per
     * setting. Per-channel granularity is reserved (`text | emoji | both`
     * applies globally in v1; per-channel tuning lands when the chat
     * styling surface grows).
     */
    static settings: SettingsSchemaEntry[] = [
      {
        key: 'social.emote.render',
        type: SettingTypes.Enum,
        default: 'both',
        enumValues: ['text', 'emoji', 'both'],
        description:
          'How emote frames render in the client. `text` = prose only; ' +
          '`emoji` = glyph only (with prose fallback if no glyph); ' +
          '`both` = glyph alongside prose. The server emits both shapes ' +
          'on every frame; the client picks.',
      },
      // Per-user reaction display controls. Read client-side from the
      // settings sync and applied to the rendered widget. In v1 these
      // are client-render preferences: the server always emits both the
      // below-threshold line and the above-threshold delta; honoring
      // `muteChannels`/`alwaysAggregate` server-side is a later
      // refinement. See docs/subsystems/reactions.md § Per-user controls.
      {
        key: 'social.react.intensity',
        type: SettingTypes.Enum,
        default: 'normal',
        enumValues: ['off', 'subtle', 'normal', 'vivid'],
        description:
          'Animation intensity for reaction counters/trains. `off` ' +
          'renders a static count; `vivid` plays the full train.',
      },
      {
        key: 'social.react.muteChannels',
        type: SettingTypes.Boolean,
        default: false,
        description:
          'Suppress the reaction counter widget on chat-channel ' +
          'messages (client-side render preference in v1).',
      },
      {
        key: 'social.react.alwaysAggregate',
        type: SettingTypes.Boolean,
        default: false,
        description:
          'Always show the compact counter instead of individual ' +
          'reaction prose lines, even below the volume threshold.',
      },
      {
        key: 'social.react.tagGroup',
        type: SettingTypes.Boolean,
        default: true,
        description:
          'Group reactions into tag buckets (e.g. approval) rather ' +
          'than per-verb buckets in the counter widget.',
      },
      {
        key: 'social.react.collapseThreshold',
        type: SettingTypes.Number,
        default: 25,
        description:
          'Client-side count at which the reaction sample collapses ' +
          'behind a single expandable summary.',
      },
      {
        key: 'social.autoIntroduce',
        type: SettingTypes.Boolean,
        default: false,
        description:
          'When on, you introduce yourself automatically as you arrive ' +
          'somewhere new, so the people there learn your name. Social ' +
          'NPCs (e.g. most bartenders) have this intrinsically via an ' +
          '`introduces` behavior instead of this setting.',
      },
      {
        key: 'social.autoIntroduceChannels',
        type: SettingTypes.Boolean,
        default: true,
        description:
          'When on, your first plain post on a channel introduces you to ' +
          'each reader who does not know you yet, so they learn your name. ' +
          'A post made with --anon never introduces you.',
      },
    ];

    static commandContributions: CommandContributions = {
      // `introduce` rides Soul (social expression on every Character),
      // NOT Vocal — you can introduce yourself by sign, gesture, or any
      // modality the audience perceives, not only speech. `react` rides
      // Soul too: a reaction dispatches an emote, so it requires Soul.
      self: ['platform/cmd/social/speech/emote.yaml', 'platform/cmd/social/people/introduce.yaml', 'platform/cmd/social/speech/react.yaml'],
      peers: [],
      environment: [],
    };

    renderEmote(emote: Emote, opts?: EmoteOptions): EmoteBodies {
      const actor = this as unknown as Stuff;
      const bound = {
        target: opts?.target ?? null,
        fills: opts?.fills ?? {},
      };
      const runner = new EmoteGrammarRunner(emote);
      const out: EmoteBodies = {
        self: runner.render(bound, 'self', actor),
        peer: runner.render(bound, 'peer', actor),
      };
      if (bound.target) {
        out.target = runner.render(bound, 'target', actor);
      }
      return out;
    }

    renderFreeForm(text: string, target?: Stuff): EmoteBodies {
      const actor = this as unknown as Stuff;
      const parsed = Mml.markdownToMml(
        text.trim(),
        Mml.perceiverMentionResolver(actor),
      );
      const actorName = Mml.actor(actor);
      // Single peer body covers BOTH peers and the explicit target —
      // the target's cockpit substitutes "you" for its own `<name>` /
      // `<mention>` match (per-viewer rendering rule). The actor's
      // self body uses the literal "You" prefix because the actor
      // isn't tagged in the body and so doesn't trigger the
      // substitution.
      // ⭐ Only add the stop the author did not write. Every one of the
      // 68 authored `free` emote values in shipped content ends in a
      // period — that IS the convention, an emote value is a finished
      // clause — so appending one unconditionally rendered every single
      // one with a double stop. A live drive read it off the bar wall:
      //
      //     Dave winks knowingly at no one in particular..
      //
      // A player typing `emote waves.` got the same. Terminal
      // punctuation includes a closing quote or bracket after the stop
      // (`emote mutters "fine."`).
      const needsStop = !/[.!?…]["'”’)\]]?$/.test(text.trim());
      const selfBody = needsStop
        ? Mml.compose`You ${parsed}.`
        : Mml.compose`You ${parsed}`;
      const peerBody = needsStop
        ? Mml.compose`${actorName} ${parsed}.`
        : Mml.compose`${actorName} ${parsed}`;
      const out: EmoteBodies = { self: selfBody, peer: peerBody };
      if (target) out.target = peerBody;
      return out;
    }

    introduceSelf(): boolean {
      const actor = this as unknown as Stuff;
      const name = MixinApi.isNamed(actor) ? actor.getName() || null : null;
      if (!name) return false;
      // Modality-neutral (sign / gesture / speech) — same topic the
      // `introduce` verb uses; peers render the actor by their CURRENT
      // perception ("a tall stranger introduces themselves as Mara"),
      // upgraded by the learnIdentity below for next time.
      MessageApi.scene(actor)
        .topic('act.deed')
        .toSelf(Mml.compose`You introduce yourself as ${name}.`)
        .toPeers(
          Mml.compose`${Mml.actor(actor)} introduces themselves as ${name}.`,
        )
        .send();
      const env = MixinApi.isContainable(actor) ? actor.getContainer() : null;
      if (env) {
        for (const listener of MessageApi.getSensors(env)) {
          if (listener.stuffId === actor.stuffId) continue;
          if (MixinApi.isBeliefStore(listener)) {
            listener.learnIdentityOf(actor, name);
          }
        }
      }
      return true;
    }

    tellOf(subject: Stuff): TellAnswer {
      const actor = this as unknown as Stuff;
      const notKnown: TellAnswer = { ok: false, reason: 'introduce-not-known', facts: { subject } };
      // A person: the name you know them by — you can only vouch for that.
      // ⚠ Keyed on the PERSON (`getIdentityPath()`), as the belief store
      // writes it — every player shares one lineage.
      if (MixinApi.isPersona(subject)) {
        const name = MixinApi.isBeliefStore(actor) ? actor.knownNameOf(subject.getIdentityPath() ?? '') : null;
        if (!name) return notKnown;
        MessageApi.scene(actor)
          .topic('act.deed')
          .toSelf(Mml.compose`You introduce ${Mml.actor(subject)} as ${name}.`)
          .toPeers(Mml.compose`${Mml.actor(actor)} introduces ${Mml.actor(subject)} as ${name}.`)
          .send();
        teach(actor, subject, name, undefined);
        return { ok: true, facts: undefined };
      }
      if (!MixinApi.isOrganism(subject)) return notKnown;
      // A living thing: its name is public (G1); its kind is what YOU can
      // tell it to — a rung read, or a kind the tree does not read (a
      // plant) by its common name. The floor (*some small animal*) is no kind.
      const name = MixinApi.isNamed(subject) ? subject.getName() || null : null;
      const read = subject.rungFor(actor);
      let kind: string | null = null;
      let believedKind: string | undefined;
      if (read !== null && read.how !== 'floor') {
        kind = read.phrase.render();
        believedKind = read.node;
      } else if (read === null) {
        const common = subject.getCommonNames()[0];
        if (common) kind = GrammarApi.phrase(common, 'indefinite').render();
        believedKind = subject.getSpeciesPath() ?? undefined;
      }
      if (name === null && kind === null) return notKnown;
      const said =
        name === null ? `That's ${kind}.`
          : kind === null ? `That's ${name}.`
            : `That's ${name} — ${pronounIs(subject)} ${kind}.`;
      // What you point at: the thing as you call it, and where it is.
      const where = MixinApi.isContainable(subject) && subject.getPlacement() !== null ? ` ${subject.whereFor(actor)}` : '';
      const it = `${subject.handlePhrase(actor).definite()}${where}`;
      MessageApi.scene(actor)
        .topic('act.deed')
        .toSelf(Mml.compose`You point to ${it}. ${Mml.speech(said)}`)
        .toPeers(Mml.compose`${Mml.actor(actor)} points to ${it}. ${Mml.speech(said)}`)
        .send();
      teach(actor, subject, name, believedKind ?? null);
      return { ok: true, facts: undefined };
    }

    introduceOnChannel(readers: readonly Stuff[]): void {
      const actor = this as unknown as Stuff;
      if (ShellApi.resolveSetting<boolean>(actor, 'social.autoIntroduceChannels') !== true) return;
      const name = MixinApi.isNamed(actor) ? actor.getName() || null : null;
      if (!name) return;
      const self = actor.getIdentityPath();
      for (const reader of readers) {
        if (reader.stuffId === actor.stuffId || (self !== null && reader.getIdentityPath() === self)) continue;
        if (!MixinApi.isBeliefStore(reader) || reader.recognizes(actor)) continue;
        reader.learnIdentityOf(actor, name, { learned: 'channel' });
      }
    }

    emote(emote: Emote, opts?: EmoteOptions): void {
      // ⭐ The admission question (moderation-go-live D2): a catalog emote's
      // bytes are authored, but a slot filled with the person's own words
      // is not — those are the free slots an emote-only hold refuses.
      const actor = this as unknown as Stuff;
      if (MixinApi.isCitizen(actor)) {
        // A `free` fill, or an open enum's fill from outside its list
        // (D15) — a manner from the vocabulary is authored bytes.
        const freeSlots = emote.freeSlotsOf(opts?.fills ?? {});
        // The words in those slots are the person's own: the host's filter reads them.
        const fills = freeSlots.map((slot) => opts?.fills?.[slot] ?? '');
        const refused = actor.expressionRefusal({ kind: 'emote', text: null, freeSlots, fills, private: false });
        if (refused) throw refused;
      }
      this.sendEmoteScenes(
        this.renderEmote(emote, opts),
        { verb: emote.verb, emoji: emote.emoji, tags: emote.tags },
        {
          verb: emote.verb,
          ...(emote.emoji !== undefined ? { emoji: emote.emoji } : {}),
          tags: emote.tags,
        },
        opts?.target,
        opts?.inReactionTo,
      );
    }

    emoteFree(text: string, target?: Stuff, inReactionTo?: string): void {
      // A free-form emote is every byte typed (D2).
      const actor = this as unknown as Stuff;
      if (MixinApi.isCitizen(actor)) {
        const refused = actor.expressionRefusal({ kind: 'emote', text, freeSlots: [], private: false });
        if (refused) throw refused;
      }
      this.sendEmoteScenes(
        this.renderFreeForm(text, target),
        { freeForm: true, text },
        { verb: 'free-form', tags: [], customText: text },
        target,
        inReactionTo,
      );
    }

    /**
     * ⭐ The room carries emotes (aether-devices D7). An emote is TWO
     * scenes, never one:
     *
     * - **the room** — self, everyone sharing the actor's place, and a
     *   target standing there — with NO modality. Every sensor in the
     *   place receives it, NPCs included, so an `emote` witness fires.
     *   Arcane-science rule 1: every place carries what is expressed in
     *   it to whoever is there. No device, no sense, no gate.
     * - **past the room** — a target somewhere else gets one `toTarget`
     *   frame stamped `emotive-esp`; whether it arrives is the
     *   receiver's reception. Sent only when the actor is tuned — an
     *   NPC never is, so its leg is a skip, not a refusal (P3); a
     *   player's refusal is asked by the controller before this runs.
     *
     * Emotes get no sense of their own: the room scene's missing
     * modality is a statement about the carrier, true of every emote.
     */
    private sendEmoteScenes(
      bodies: EmoteBodies,
      payload: Record<string, unknown>,
      reaction: { verb: string; emoji?: string; tags: string[]; customText?: string },
      target: Stuff | undefined,
      inReactionTo: string | undefined,
    ): void {
      const actor = this as unknown as Stuff;
      const inRoom = target !== undefined && this.sharesPlaceWith(target);
      const scene = MessageApi.scene(actor)
        .topic('act.emote')
        .toSelf(bodies.self)
        .payload(payload);

      if (target && inRoom && bodies.target) {
        scene.toTarget(target, bodies.target);
      }

      if (MixinApi.isContainable(actor)) {
        scene.toPeers(bodies.peer);
      } else if (MixinApi.isContainer(actor)) {
        scene.toContents(bodies.peer);
      } else {
        throw new Error(
          'SoulMixin requires composition with Container or Containable for in-room emote',
        );
      }

      // Reaction layer: a scoped emote is tallied against the prior act
      // and — at/above threshold — has its diegetic line suppressed. A
      // NON-reaction emote is itself a reactable act (the else branch);
      // a reaction's own frame is NEVER noted reactable — the
      // regress-stopper.
      if (inReactionTo !== undefined) {
        const decision = ReactionApi.onScopedEmote({
          reactor: actor,
          inReactionTo,
          ...reaction,
        });
        if (decision.suppressFanOut) return; // counter only, no line
        scene.meta({ inReactionTo });
      } else {
        noteEmoteReactable(actor);
      }
      scene.send();
      // ⭐ Every mind in the place notes it — the speaker too — whoever spoke:
      // a player, a Cast member, an Extra with no meter of its own (mind review 11).
      const place = MixinApi.isContainable(actor) ? actor.getContainer() : null;
      if (place && MixinApi.isContainer(place)) {
        for (const mind of place.getContents()) if (MixinApi.isEquanimity(mind)) mind.noteUtterance(actor);
      }

      if (target && !inRoom && bodies.target) {
        // The sender's half of "a tuner at both ends". Skip, not refuse:
        // an untuned actor here is an NPC (players are refused upstream).
        if (!MixinApi.isActive(actor, 'AetherMixin')) return;
        // ⭐ Never to someone elsewhere who blocks the actor (moderation-go-
        // live D9). The binder already treats them as not in the world; this
        // is the model's own floor for a caller that bound the target itself.
        if (MixinApi.isContacts(target) && target.blocks(actor)) return;
        MessageApi.scene(actor)
          .topic('act.emote')
          .modality('emotive-esp')
          .toTarget(target, bodies.target)
          .payload(payload)
          .send();
      }
    }

    sharesPlaceWith(other: Stuff): boolean {
      const actor = this as unknown as Stuff;
      if (!MixinApi.isContainable(actor) || !MixinApi.isContainable(other)) {
        // A pure container (the place itself) holds its own audience.
        return MixinApi.isContainable(other) && other.getContainer() === actor;
      }
      const here = actor.getContainer();
      return here !== null && here !== undefined && other.getContainer() === here;
    }
  };
}

/**
 * Note a non-reaction emote as a reactable act, keyed by the active
 * command's `commandId` and scoped to the actor's co-present circle.
 * Skips command-less background emotes. A reaction's own frame never
 * reaches here — that's the regress-stopper.
 */
function noteEmoteReactable(actor: Stuff): void {
  const commandId = ExecutionContextApi.getCurrentCommandContext()?.commandId;
  if (!commandId) return;
  const scope = ReactionApi.locationScopeFor(actor);
  if (scope) {
    ReactionApi.noteReactableAct({ commandId, subject: actor, scope });
  }
}

