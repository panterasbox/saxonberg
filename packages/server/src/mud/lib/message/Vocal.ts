/**
 * VocalMixin — speech for sentient beings.
 *
 * `say(text, target?)` composes a Scene at `speech.vocal`. Default
 * shape (no target): self frame "You say, ...", peers frame "<player>X</player>
 * says, ...". With `--to <target>`: self "You say to <player>Y</player>,
 * ...", peers "<player>X</player> says to <player>Y</player>, ...", and a
 * target frame "<player>X</player> says to you, ...".
 *
 * `whisper(text, target?)` rides the same Scene scaffolding but stamps
 * a lower `meta.acousticDb` for short-reach acoustic propagation. The
 * topic is `speech.vocal`. Always-directed: a bare `whisper hi`
 * with no target falls back to the room (rare; the verb's target arg is
 * optional but expected).
 *
 * `shout(text, target?)` is the loud cousin — `speech.vocal` topic,
 * high `meta.acousticDb` so the sound walk can propagate across rooms.
 *
 * ⭐ A shout carries; a whisper is private (ruling 37). A shout's room
 * hears it as ever, and the rooms within earshot hear it by the audible
 * walk (`Scene.toAudible` with `carried`): *"From the north, someone
 * shouts, "…""* while the words carry, *"From the north, a distant
 * shout."* past them. A whisper's bystanders get *"X whispers something
 * to Y."* and a payload with no `text` — never the words.
 *
 * All three stamp `meta.modality = 'hearing'` for sensorium gating.
 *
 * ⭐ `say`, `whisper` and `shout` each take a language (culture-language
 * D4, ruling 36): the speaker must know it (`language-not-spoken`), and each
 * listener hears the words or *"X says something in the hold tongue."* by
 * whether they know it (`Scene.inLanguage`). A set phrase is heard as words
 * by everyone; a common language (the trade tongue) is plain speech,
 * unstamped. The aether (`dm`, `tell`, a channel) always arrives in the
 * common tongue and takes no language.
 *
 * Scope follows the Containable-wins rule (§7.3): a Containable speaker
 * addresses peers in its environment; a pure-Container speaker (a
 * haunted room) addresses its own contents; a walking-house defers to
 * peers.
 *
 * Scene.send() auto-stamps `commandId` / `causingCommandId` from the
 * active ExecutionContext, so command-attribution flows through speech
 * automatically.
 */

import type { MixinConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import { MessageApi } from '../../api/message';
import { MixinApi } from '../../api/mixin';
import { Mml } from '../../api/mml';
import { ReactionApi } from '../../api/reaction';
import { ExecutionContextApi } from '../../api/execution-context';
import { BiomeApi } from '../../api/biome';
import type { CommandContributions } from '../../api/command';
import type { Language } from '../culture/Language';
import type { ActRefusal } from '../craft/ActPlan';

export interface Vocal {
  /**
   * Speak aloud. `language`, when it is not a common one, is the language
   * spoken — refused `language-not-spoken` unless this speaker knows it.
   */
  say(text: string, target?: Stuff, language?: Language): SpeechResult;
  /** Speak quietly — in `language` as {@link Vocal.say} does. */
  whisper(text: string, target?: Stuff, language?: Language): SpeechResult;
  /** Speak loudly — in `language` as {@link Vocal.say} does. */
  shout(text: string, target?: Stuff, language?: Language): SpeechResult;
  /** Can this voice be heard now — breath to drive it, a medium to carry it? */
  canVocalize(): VocalResult;
}

/**
 * Per-verb acoustic amplitude in decibels, stamped on the frame's
 * `meta.acousticDb` for the sound-propagation walk's reach computation.
 * Reach is determined elsewhere (the senses substrate); this is just
 * the source level.
 *
 * v1 ceiling: these are flat per-verb scalars — every speaker shouts
 * at the same volume regardless of size, condition, or skill. The
 * vitals substrate (deferred) is the natural seam to vary them per-
 * speaker (constitution / oratory / projection / current hp / fatigue);
 * when vitals lands, `meta.acousticDb` becomes a computed value rather
 * than a constant lookup. Until then, the same volume curve applies
 * to everyone.
 */
/** A voice's source level by verb, dB (exported for what a sleeper hears, organism-sleep D9). */
export const VOCAL_DB = {
  whisper: 30,
  say: 60,
  shout: 90,
} as const;

/** What a voice did: heard, or why it could not be (in the body's words). */
export type VocalResult =
  | { ok: true }
  | { ok: false; reason: 'no-breath' | 'no-air'; line: string };

/** What speech did: a voice's answer, or the language it does not speak. */
export type SpeechResult = VocalResult | ActRefusal<'language-not-spoken', { language: string }>;

export function VocalMixin<TBase extends MixinConstructor>(Base: TBase) {
  return class VocalMixin extends Base {
    static _mixinName = 'VocalMixin';

    static commandContributions: CommandContributions = {
      // `tell` moved to `AetherMixin` — non-acoustic comms ride
      // the Aether network, not the vocal apparatus. Vocal stays
      // the acoustic transport (say + whisper + shout).
      self: ['platform/cmd/social/speech/say.yaml', 'platform/cmd/social/speech/whisper.yaml', 'platform/cmd/social/speech/shout.yaml'],
      peers: [],
      environment: [],
    };

    /**
     * ⭐ Can this voice be heard now (underwater D12, D29 seam 5)? A voice
     * needs breath to drive it and a medium that carries it: a body in
     * the drowning response has no breath to call out with, and under
     * water an air voice comes out as bubbles. Emotes and implant
     * messages are not voice — they ride the aether and still work.
     */
    canVocalize(): VocalResult {
      const self = this as unknown as Stuff;
      if (MixinApi.isRespiration(self) && self.isInDrowningResponse()) {
        return { ok: false, reason: 'no-breath', line: 'You cannot get the breath to call out.' };
      }
      const medium = BiomeApi.mediumFor(self);
      if (medium.immersed && !medium.atSurface) {
        // ⭐ A voice carries in what the medium carries AND the body can
        // speak into (underwater D21): merfolk speak water; a man does not.
        let carries = false;
        try {
          carries = BiomeApi.mediumProps(medium.tag).carriesVoice;
        } catch {
          carries = false;
        }
        const plan = MixinApi.isOrganism(self) ? self.getSpecies()?.getBodyPlan() : null;
        if (plan?.getVoiceMedia().includes(medium.tag)) carries = true;
        if (!carries) {
          return { ok: false, reason: 'no-air', line: 'Your words come out as a gout of bubbles, and nobody hears them.' };
        }
      }
      return { ok: true };
    }

    say(text: string, target?: Stuff, language?: Language): SpeechResult {
      return vocalEmit(this as unknown as Stuff, text, {
        topic: 'speech.vocal',
        verb: 'say',
        acousticDb: VOCAL_DB.say,
        target,
        language,
      });
    }

    whisper(text: string, target?: Stuff, language?: Language): SpeechResult {
      return vocalEmit(this as unknown as Stuff, text, {
        topic: 'speech.vocal',
        verb: 'whisper',
        acousticDb: VOCAL_DB.whisper,
        target,
        language,
      });
    }

    shout(text: string, target?: Stuff, language?: Language): SpeechResult {
      return vocalEmit(this as unknown as Stuff, text, {
        topic: 'speech.vocal',
        verb: 'shout',
        acousticDb: VOCAL_DB.shout,
        target,
        language,
      });
    }
  };
}

interface VocalEmitOptions {
  topic: string;
  verb: 'say' | 'whisper' | 'shout';
  acousticDb: number;
  target?: Stuff;
  /** The language spoken, if one was named; a common one is plain speech. */
  language?: Language;
}

/**
 * Shared body composition + Scene send for the three acoustic verbs.
 * The verb's word ("say" / "whisper" / "shout") drives the prose; the
 * dB and topic come from the calling method.
 */
function vocalEmit(
  speaker: Stuff,
  text: string,
  opts: VocalEmitOptions,
): SpeechResult {
  // A common language is the speech everyone shares: plain speech. Any
  // other the speaker must know — asked before anything else.
  const language = opts.language === undefined || opts.language.common ? undefined : opts.language;
  if (language !== undefined && !(MixinApi.isLinguist(speaker) && speaker.knowsLanguage(language))) {
    return { ok: false, reason: 'language-not-spoken', facts: { language: language.inWords() } };
  }
  // ⭐ The admission question (moderation-go-live D2), before a sound is
  // made: a muted speaker's line reaches nobody, and the refusal is the
  // notice. Thrown — the command's root words it from its row.
  if (MixinApi.isCitizen(speaker)) {
    const refused = speaker.expressionRefusal({ kind: 'speech', text, freeSlots: [], private: false });
    if (refused) throw refused;
  }
  const can = (speaker as unknown as { canVocalize(): VocalResult }).canVocalize();
  if (!can.ok) {
    // What others see is the attempt: bubbles, or a mouth working at the
    // air. The words reach nobody.
    if (can.reason === 'no-air' && MixinApi.isContainable(speaker)) {
      MessageApi.scene(speaker)
        .topic('act.deed')
        .toPeers(Mml.compose`Bubbles break from ${Mml.actor(speaker)}'s mouth.`)
        .send();
    }
    return can;
  }
  const parsed = Mml.markdownToMml(
    text,
    Mml.perceiverMentionResolver(speaker),
  );
  const speechFragment = Mml.speech(parsed);
  const verbSelf = opts.verb;
  const verbThird = opts.verb === 'say' ? 'says' : `${opts.verb}s`;

  const target = opts.target;
  // ` in the hold tongue` — after the address, before the words.
  const tongue = language ? ` in ${language.inWords()}` : '';
  let selfBody: Mml;
  let peersBody: Mml;
  let targetBody: Mml | undefined;
  // What is heard of it with no words in it: a listener who does not know
  // the language, and every bystander to a whisper (ruling 37).
  let peersSomething: Mml;
  let targetUnheard: Mml | undefined;
  if (target) {
    const targetName = Mml.actor(target);
    selfBody = Mml.compose`You ${verbSelf} to ${targetName}${tongue}, ${speechFragment}`;
    peersBody = Mml.compose`${Mml.actor(speaker)} ${verbThird} to ${targetName}${tongue}, ${speechFragment}`;
    targetBody = Mml.compose`${Mml.actor(speaker)} ${verbThird} to you${tongue}, ${speechFragment}`;
    peersSomething = Mml.compose`${Mml.actor(speaker)} ${verbThird} something to ${targetName}${tongue}.`;
    if (language) targetUnheard = Mml.compose`${Mml.actor(speaker)} ${verbThird} something to you${tongue}.`;
  } else {
    selfBody = Mml.compose`You ${verbSelf}${tongue}, ${speechFragment}`;
    peersBody = Mml.compose`${Mml.actor(speaker)} ${verbThird}${tongue}, ${speechFragment}`;
    peersSomething = Mml.compose`${Mml.actor(speaker)} ${verbThird} something${tongue}.`;
  }
  const peersUnheard = language ? peersSomething : undefined;

  const scene = MessageApi.scene(speaker)
    .topic(opts.topic)
    .modality('hearing')
    .toSelf(selfBody)
    .meta({ acousticDb: opts.acousticDb })
    .payload({
      speaker: MessageApi.refOf(speaker),
      text,
      ...(target ? { target: MessageApi.refOf(target) } : {}),
    });

  if (target && targetBody) {
    scene.toTarget(target, targetBody);
  }

  // ⭐ In a language, each listener hears the words or the unheard line
  // (D4). A set phrase is known by sound to everyone: words for all.
  const setPhrase = language !== undefined && language.isSetPhrase(text);
  if (language) {
    if (setPhrase) scene.inLanguage(language);
    else {
      scene.inLanguage(language, {
        target: targetUnheard,
        peers: peersUnheard,
        contents: peersUnheard,
        audible: peersUnheard,
      });
    }
  }

  if (opts.verb === 'whisper') {
    // ⭐ A whisper is private (ruling 37): the bystanders see that you
    // whispered, and never the words — not in the line, not in the frame.
    const unworded = {
      speaker: MessageApi.refOf(speaker),
      ...(target ? { target: MessageApi.refOf(target) } : {}),
    };
    if (MixinApi.isContainable(speaker)) scene.toPeers(peersSomething, unworded);
    else if (MixinApi.isContainer(speaker)) scene.toContents(peersSomething, unworded);
    else throw new Error('VocalMixin requires composition with Container or Containable');
  } else if (opts.verb === 'shout' && MixinApi.isContainable(speaker)) {
    // ⭐ A shout carries (ruling 37): the room hears it as it always has
    // (the peers frame), and the rooms within earshot by the audible walk — the words while
    // they still carry, from someone they cannot see; past that, a distant
    // shout.
    const someone = (direction: string): Mml =>
      Mml.compose`From the ${direction}, someone ${verbThird}${tongue}, ${speechFragment}`;
    const someoneUnheard = (direction: string): Mml =>
      Mml.compose`From the ${direction}, someone ${verbThird} something${tongue}.`;
    scene.toPeers(peersBody).toAudible(peersBody, {
      descriptor: opts.verb,
      carried: { words: someone, ...(language && !setPhrase ? { unheard: someoneUnheard } : {}) },
    });
  } else if (MixinApi.isContainable(speaker)) {
    scene.toPeers(peersBody);
  } else if (MixinApi.isContainer(speaker)) {
    scene.toContents(peersBody);
  } else {
    throw new Error(
      'VocalMixin requires composition with Container or Containable'
    );
  }

  // Reactability capture: say/whisper/shout are reactable acts. A
  // whisper is just as reactable as a say/shout — it fans a peers frame
  // to in-range overhearers who share the one commandId. Skip
  // command-less background speech (no commandId → not reactable).
  const commandId = ExecutionContextApi.getCurrentCommandContext()?.commandId;
  if (commandId) {
    const scope = ReactionApi.locationScopeFor(speaker);
    if (scope) {
      ReactionApi.noteReactableAct({ commandId, subject: speaker, scope });
    }
  }

  scene.send();
  // ⭐ Every mind in the place notes it — the speaker too — whoever spoke:
  // a player, a Cast member, an Extra with no meter of its own (mind review 11).
  const place = MixinApi.isContainable(speaker) ? speaker.getContainer() : null;
  if (place && MixinApi.isContainer(place)) {
    for (const mind of place.getContents()) if (MixinApi.isEquanimity(mind)) mind.noteUtterance(speaker);
  }
  return { ok: true };
}
