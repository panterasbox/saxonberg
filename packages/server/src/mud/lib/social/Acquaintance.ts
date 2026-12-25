/**
 * AcquaintanceMixin — making yourself, others and what you know known to
 * others: introductions and pointing out.
 *
 * The SPEAKER's half of recognition. You introduce yourself (`introduce`,
 * the NPC `introduces` brain, the `social.autoIntroduce` arrival hook),
 * introduce a person you know by the name you know them by, point a
 * creature out and say what you believe it is (`point`), and are
 * introduced by a channel to the readers who do not know you yet
 * (`social.autoIntroduceChannels`). The LISTENER's half — who knows whom,
 * and as what — is `BeliefStoreMixin`'s; what a teller says a creature is
 * and who hears it are the recognition face's (`tellingOf`, `tellAround`).
 *
 * Modality-neutral: you can introduce yourself by sign, gesture or any
 * modality the audience perceives, not only speech — so this is not
 * `VocalMixin`. Composed on every `Character` (Avatar + NPC).
 *
 * NOT for: emotes (`SoulMixin`); speech (`VocalMixin`); the identity memory
 * itself (`BeliefStoreMixin`).
 */

import type { FieldMeta, MixinConstructor } from '../mixin';
import { CallSecurity } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';
import { Stuff as StuffBase, type Stuff } from '../stuff/Stuff';
import { MessageApi } from '../../api/message';
import { MixinApi } from '../../api/mixin';
import { GrammarApi } from '../../api/grammar';
import { Mml } from '../../api/mml';
import type { CommandContributions } from '../../api/command';
import {
  SettingTypes,
  type SettingsSchemaEntry,
} from '../shell/Environment';
import type { ActOutcome, ActRefusal } from '../craft/ActPlan';
import { ShellApi } from '../../api/shell';
import { StuffApi } from '../../api/stuff';
import { PlayerApi } from '../../api/player';
import { RECOGNITION } from '../belief/BeliefStore';
import type { MentionChoice } from '../wiki/render';

export interface Acquaintance {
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
   * ⭐ Introduce somebody else — a person, by the name you know them by
   * (`introduce <person>`). Everyone who perceives you is told, and holds
   * a `told` record sourced to you. Refuses `introduce-not-known` when you
   * do not know their name, `introduce-not-a-person` for an animal.
   */
  introduceOther(subject: Stuff): IntroduceAnswer;
  /**
   * ⭐ Point a creature out and say what you BELIEVE it is (`point`;
   * species W6, D15, the 2026-12-17 ruling) — its name if it has one and
   * its kind at the rung you can tell it to. Introducing a person is
   * social; telling what a creature is is knowledge: two verbs, one
   * belief sink. Every PERSON who perceives you is told and holds a
   * `told` record sourced to you — true or not: telling teaches the name,
   * not natural history. An animal hears it and learns nothing. Refuses
   * `point-a-person` at a person, `point-not-known` when you have
   * nothing to tell.
   */
  pointOut(subject: Stuff): PointAnswer;
  /**
   * ⭐ Your plain post reached `readers`, or you and they met by a join
   * (species W6, D15; the 2026-12-16 ruling): with
   * `social.autoIntroduceChannels` on, each one who does not know you
   * learns your name, sourced `channel`. The channel calls it with the
   * readers its one rule admits (past the mute, ignore and block filters;
   * on a join, both ways). `onlyIfShownOn` (a join or a login on a channel
   * that permits anonymity): introduce only if you have posted PLAINLY on
   * that channel — shown your name there (the owner's 2026-12-17 ruling).
   */
  introduceOnChannel(readers: readonly Stuff[], opts?: { onlyIfShownOn?: string }): void;
  /**
   * ⭐ Your line was signed with your name on the channel at `channelPath`
   * (a plain post — never `--anon`). Written by the channel's fan-out
   * alone; read by {@link introduceOnChannel}'s `onlyIfShownOn`.
   */
  notePostedPlainly(channelPath: string): void;
  /** Have you posted plainly on the channel at `channelPath`? */
  hasPostedPlainly(channelPath: string): boolean;
  /**
   * ⭐ The people you can name by `word` (forums D7) — what an `@word` in
   * your chat line or post resolves against. Asked of your memory of who
   * is who (the belief store's recognition realm — no second list), and of
   * your own name: those whose name you know IS `word` (or whose first name
   * is), else those whose name begins with it. People only — players and
   * the cast; an animal or a nameless extra is never a candidate.
   */
  peopleKnownAs(word: string): MentionChoice[];
}

/** What `introduceOther` answers. */
export type IntroduceAnswer =
  | ActOutcome
  | ActRefusal<'introduce-not-known' | 'introduce-not-a-person', { subject: Stuff }>;

/** What `pointOut` answers. */
export type PointAnswer =
  | ActOutcome
  | ActRefusal<'point-not-known' | 'point-a-person', { subject: Stuff }>;

export function AcquaintanceMixin<TBase extends MixinConstructor>(Base: TBase) {
  class AcquaintanceMixin extends Base implements Acquaintance {
    static _mixinName = 'AcquaintanceMixin';

    static settings: SettingsSchemaEntry[] = [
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
          'When on, joining a channel (or coming online in one you joined) ' +
          'and your first plain post there introduce you to each reader ' +
          'who does not know you yet, so they learn your name. A post made ' +
          'with --anon never introduces you; on a channel that allows ' +
          'anonymous posts, joining and coming online introduce only people ' +
          'who have posted there under their name. Nobody is introduced ' +
          'across an ignore or a block, either way.',
      },
    ];

    /**
     * The channel paths this person has posted plainly on — persisted with
     * the person. ⚠ Not a field of the channel subscription: a STORED
     * subscription is what makes a channel one you joined
     * (`ChannelCatalogue.introduceOnLogin`), and a post is not a join.
     */
    static fieldMeta: FieldMeta = {
      _postedPlainlyOn: { persistent: true, runtimeState: true },
    };

    _postedPlainlyOn: string[] = [];

    static commandContributions: CommandContributions = {
      // `introduce` is for a person, `point` its twin for a creature
      // (telling what it is).
      self: [
        'platform/cmd/social/people/introduce.yaml',
        'platform/cmd/perception/point.yaml',
      ],
      peers: [],
      environment: [],
    };

    introduceSelf(): boolean {
      const actor = this as unknown as Stuff;
      const name = MixinApi.isNamed(actor) ? actor.getName() || null : null;
      if (!name) return false;
      // Modality-neutral (sign / gesture / speech) — same topic the
      // `introduce` verb uses; peers render the actor by their CURRENT
      // perception ("a tall stranger introduces themselves as Tolla"),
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

    introduceOther(subject: Stuff): IntroduceAnswer {
      const actor = this as unknown as Stuff;
      // ⭐ People only: an animal is pointed out, never introduced (the
      // 2026-12-17 ruling) — even one whose name you know.
      if (!MixinApi.isPersona(subject) && MixinApi.isOrganism(subject) && !subject.isPerson()) {
        return { ok: false, reason: 'introduce-not-a-person', facts: { subject } };
      }
      // The name you know them by — you can only vouch for that.
      // ⚠ Keyed on the PERSON (`getIdentityPath()`), as the belief store
      // writes it — every player shares one lineage.
      const name = MixinApi.isBeliefStore(actor) ? actor.knownNameOf(subject.getIdentityPath() ?? '') : null;
      if (!name) return { ok: false, reason: 'introduce-not-known', facts: { subject } };
      MessageApi.scene(actor)
        .topic('act.deed')
        .toSelf(Mml.compose`You introduce ${Mml.actor(subject)} as ${name}.`)
        .toPeers(Mml.compose`${Mml.actor(actor)} introduces ${Mml.actor(subject)} as ${name}.`)
        .send();
      StuffBase._recognitionFace()?.tellAround(actor, subject, { name, believedKind: null }, false);
      return { ok: true, facts: undefined };
    }

    pointOut(subject: Stuff): PointAnswer {
      const actor = this as unknown as Stuff;
      // What you call it is the recognition face's — its name, its kind
      // at the rung you can tell.
      // A person is introduced, never pointed out (owner, 2026-12-17).
      if (MixinApi.isOrganism(subject) && subject.isPerson()) return { ok: false, reason: 'point-a-person', facts: { subject } };
      const telling = StuffBase._recognitionFace()?.tellingOf(actor, subject) ?? null;
      if (telling === null) return { ok: false, reason: 'point-not-known', facts: { subject } };
      // What you point at: the thing as you call it, and where it is.
      const where = MixinApi.isContainable(subject) && subject.getPlacement() !== null ? ` ${subject.whereFor(actor)}` : '';
      const it = `${subject.handlePhrase(actor).definite()}${where}`;
      MessageApi.scene(actor)
        .topic('act.deed')
        .toSelf(Mml.compose`You point to ${it}. ${Mml.speech(telling.said)}`)
        .toPeers(Mml.compose`${Mml.actor(actor)} points to ${it}. ${Mml.speech(telling.said)}`)
        .send();
      StuffBase._recognitionFace()?.tellAround(actor, subject, telling, true);
      return { ok: true, facts: undefined };
    }

    introduceOnChannel(readers: readonly Stuff[], opts?: { onlyIfShownOn?: string }): void {
      const actor = this as unknown as Stuff;
      if (opts?.onlyIfShownOn !== undefined && !this.hasPostedPlainly(opts.onlyIfShownOn)) return;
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

    @CallSecurity(SecurityPolicies.FromModule('/platform/idea/catalogue/ChannelCatalogue'))
    notePostedPlainly(channelPath: string): void {
      if (!this._postedPlainlyOn.includes(channelPath)) this._postedPlainlyOn.push(channelPath);
    }

    hasPostedPlainly(channelPath: string): boolean {
      return this._postedPlainlyOn.includes(channelPath);
    }

    peopleKnownAs(word: string): MentionChoice[] {
      const actor = this as unknown as Stuff;
      const known: MentionChoice[] = [];
      const self = actor.getIdentityPath();
      const ownName = MixinApi.isNamed(actor) ? actor.getName() : '';
      if (self && ownName) known.push({ who: self, name: ownName });
      if (MixinApi.isBeliefStore(actor)) {
        for (const [referent, record] of actor.recallRealm(RECOGNITION)) {
          if (!record.knownAs || referent === self || !isPersonAt(referent)) continue;
          known.push({ who: referent, name: record.knownAs });
        }
      }
      // ⭐ The one rule (GrammarApi): a whole name or a first name is the
      // phrase tier and cuts every prefix; else each word begins a name.
      const answer = GrammarApi.nameAmong(
        word,
        known.map((c) => ({
          value: c,
          keywords: [c.name.toLowerCase(), (c.name.split(/\s+/)[0] ?? '').toLowerCase()],
          title: c.name,
        })),
      );
      return answer.kind === 'one' ? [answer.one] : answer.kind === 'tie' ? answer.tie : [];
    }
  }
  return AcquaintanceMixin;
}

/**
 * Is the referent at `identityPath` a person a mention may name (forums
 * D7)? A player always — their body need not be loaded; anyone else only
 * when loaded and of the cast (an extra is a role, never a name; an animal
 * is pointed out, never mentioned).
 */
function isPersonAt(identityPath: string): boolean {
  if (PlayerApi.isAvatarIdentityPath(identityPath)) return true;
  return StuffApi.findByIdentityPath(identityPath).some((s) => MixinApi.isCast(s));
}
