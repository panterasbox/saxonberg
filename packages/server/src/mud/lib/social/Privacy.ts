/**
 * PrivacyMixin — what others may see about this person (privacy-holes D8).
 *
 * Four player settings, keyed by the data and not by any command that
 * shows it: `privacy.history` (your deeds — `chronicle`, the card's
 * prologue and deeds), `privacy.competence` (your competence bands),
 * `privacy.standing` (Play, Make and Fund) and `privacy.renown` (your
 * renown band). Each is `public`, `contacts`, `private` or `list:<name>`
 * (the people on one of your contact lists). The shipped
 * `privacy.showStatus` stays on `NotifyPolicyMixin` with its own two values;
 * the `privacy` verb fronts it too.
 *
 * ⭐ **The read asks the subject**, never the command: `Persona`'s chronicle,
 * `Advancing`'s band reads and the by-key standing and renown reads each ask
 * {@link Privacy.showsTo} inside the read, so every route — a command, `eval`,
 * a pack's code — gets the same answer. The reader is the call's own
 * context (ruling 2): the subject themselves and the system always see; anyone
 * else by the setting.
 *
 * ⚠ Settings live in `holder_snapshots` (the nightly wipe empties them), so a
 * choice survives a restart and not the wipe, and falls back to the default.
 *
 * Composed on `Avatar` — the class that is always a player's — beside
 * `ContactsMixin`, whose lists `contacts` and `list:<name>` read.
 *
 * See [docs/subsystems/social-graph.md] and
 * [docs/requirements/privacy-holes-requirements.md].
 */

import type { MixinConstructor } from '../mixin';
import type { CommandContributions } from '../../api/command';
import { SettingTypes, type SettingsSchemaEntry } from '../shell/Environment';
import type { ActDone, ActRefusal } from '../craft/ActPlan';
import { Stuff } from '../stuff/Stuff';
import { MixinApi } from '../../api/mixin';
import { PlayerApi } from '../../api/player';
import { ExecutionContextApi } from '../../api/execution-context';
import { SecurityError } from '../security/errors';

/** The four kinds of data a person decides the audience of. */
export type PrivacyKind = 'history' | 'competence' | 'standing' | 'renown';

/** A kind the `privacy` verb names: the four, and the shipped `status`. */
export type PrivacyChoiceKind = PrivacyKind | 'status';

/** Every kind's current value, as `privacy` lists them. */
export type PrivacyChoices = Readonly<Record<PrivacyChoiceKind, string>>;

/** What `choosePrivacy` changed: the kind, the audience word, and the list when one was named. */
export interface PrivacyChosen {
  kind: PrivacyChoiceKind;
  audience: 'public' | 'contacts' | 'private' | 'list';
  list?: string;
}

/** Why a choice was refused. */
export type PrivacyRefusal =
  | ActRefusal<'privacy-guest'>
  | ActRefusal<'privacy-no-such-list', { list: string }>
  | ActRefusal<'privacy-not-a-value', { given: string; values: string }>;

/** Public shape provided by PrivacyMixin — methods only. */
export interface Privacy {
  /**
   * May the one reading now see this person's `kind`? True for the person
   * themselves and for the system; otherwise by the setting — `public`,
   * `contacts` (the reader is in this person's contacts), `list:<name>` (the
   * reader is on that list), `private` (no). Sync: the setting, the lists
   * and the reader are all live.
   */
  showsTo(kind: PrivacyKind): boolean;
  /** Every kind's current value — `privacy`'s list; a guest is refused. */
  privacyChoices(): ActDone<PrivacyChoices, ActRefusal<'privacy-guest'>>;
  /**
   * Set who may see `kind` — the `privacy <kind> <value>` write, through
   * `setSetting`, so it and `settings set privacy.<kind> …` are one write.
   * `status` sets the shipped `privacy.showStatus` (`anyone` | `contacts+`).
   */
  choosePrivacy(kind: PrivacyChoiceKind, value: string): ActDone<PrivacyChosen, PrivacyRefusal>;
}

/** The setting key of each kind. */
const KEY_OF: Readonly<Record<PrivacyChoiceKind, string>> = {
  history: 'privacy.history',
  competence: 'privacy.competence',
  standing: 'privacy.standing',
  renown: 'privacy.renown',
  status: 'privacy.showStatus',
};

/** The words a kind's value may be (a `list:` prefix is the fourth). */
const AUDIENCES = 'public | contacts | private | list:<name>';
const STATUS_AUDIENCES = 'anyone | contacts+';

/** A list name: one word, no spaces. */
const LIST_RE = /^list:(\S+)$/;

/** The shape check a `privacy.*` value must pass — the `settings set` validator too. */
function audienceCheck(value: unknown): true | string {
  if (value === 'public' || value === 'contacts' || value === 'private') return true;
  if (typeof value === 'string' && LIST_RE.test(value)) return true;
  return `expected ${AUDIENCES}, got '${String(value)}'`;
}

/** One `privacy.*` setting's schema. */
function audienceSetting(kind: PrivacyKind, fallback: string, what: string): SettingsSchemaEntry {
  return {
    key: KEY_OF[kind],
    type: SettingTypes.String,
    default: fallback,
    description:
      `Who may see ${what}: \`public\`, \`contacts\` (the people in your ` +
      `contacts), \`private\` (only you) or \`list:<name>\` (the people on ` +
      `that contact list).`,
    validator: audienceCheck,
    // The person's own choice: only they (or the system) write it (D91).
    private: true,
  };
}

export function PrivacyMixin<TBase extends MixinConstructor>(Base: TBase) {
  return class PrivacyMixin extends Base implements Privacy {
    static _mixinName = 'PrivacyMixin';

    /**
     * The four keys and their defaults (requirements § Defaults): history
     * and standing private; competence and renown public — what was shown
     * before this build.
     */
    static settings: SettingsSchemaEntry[] = [
      audienceSetting('history', 'private', 'your deeds (`chronicle`, your card)'),
      audienceSetting('competence', 'public', 'your competence bands (`competence`, your card)'),
      audienceSetting('standing', 'private', 'Play, Make and Fund'),
      audienceSetting('renown', 'public', 'your renown band (your card)'),
    ];

    /** `privacy` is innate: every person has it, as they have `settings`. */
    static commandContributions: CommandContributions = {
      self: ['platform/cmd/shell/privacy.yaml'],
      peers: [],
      environment: [],
    };

    public showsTo(kind: PrivacyKind): boolean {
      if (ExecutionContextApi.actingSystem() !== null) return true;
      const value = this.audienceOf(kind);
      // Public is anyone's — nobody acting included.
      if (value === 'public') return true;
      const actor = ExecutionContextApi.getActor();
      if (!(actor instanceof Stuff)) return false;
      const self = this as unknown as Stuff;
      if (actor === self) return true;
      const own = self.getIdentityPath();
      if (own !== null && actor.getIdentityPath() === own) return true;
      if (value === 'contacts') return this.contactOf(actor);
      const list = LIST_RE.exec(value)?.[1];
      if (list !== undefined) return this.contactOf(actor, list);
      // `private`, or a value the validator would refuse (fails closed).
      return false;
    }

    public privacyChoices(): ActDone<PrivacyChoices, ActRefusal<'privacy-guest'>> {
      this.assertActingSelf('privacyChoices');
      if (this.isGuestBody()) return { ok: false, reason: 'privacy-guest' };
      return {
        ok: true,
        facts: {
          history: this.audienceOf('history'),
          competence: this.audienceOf('competence'),
          standing: this.audienceOf('standing'),
          renown: this.audienceOf('renown'),
          status: this.settingOf(KEY_OF.status) ?? 'anyone',
        },
      };
    }

    public choosePrivacy(kind: PrivacyChoiceKind, value: string): ActDone<PrivacyChosen, PrivacyRefusal> {
      this.assertActingSelf('choosePrivacy');
      if (this.isGuestBody()) return { ok: false, reason: 'privacy-guest' };
      const self = this as unknown as Stuff;
      let chosen: PrivacyChosen;
      if (kind === 'status') {
        if (value !== 'anyone' && value !== 'contacts+') {
          return { ok: false, reason: 'privacy-not-a-value', facts: { given: value, values: STATUS_AUDIENCES } };
        }
        chosen = { kind, audience: value === 'anyone' ? 'public' : 'contacts' };
      } else {
        if (audienceCheck(value) !== true) {
          return { ok: false, reason: 'privacy-not-a-value', facts: { given: value, values: AUDIENCES } };
        }
        const list = LIST_RE.exec(value)?.[1];
        if (list !== undefined) {
          // ⭐ The list must exist: a choice naming no list would show your
          // data to nobody while saying it shows it to "the people on" it.
          if (!MixinApi.isContacts(self) || !self.contactLabels().includes(list)) {
            return { ok: false, reason: 'privacy-no-such-list', facts: { list } };
          }
          chosen = { kind, audience: 'list', list };
        } else {
          chosen = { kind, audience: value as 'public' | 'contacts' | 'private' };
        }
      }
      if (!MixinApi.isEnvironment(self)) {
        throw new Error('PrivacyMixin: a privacy host must compose EnvironmentMixin');
      }
      self.setSetting(KEY_OF[kind], value, self);
      return { ok: true, facts: chosen };
    }

    /**
     * ⭐ A person's choices are theirs (D91): whoever is acting — the
     * execution context, never a parameter — must be this person, or the
     * system. A typed throw: only code asks for someone else's.
     */
    private assertActingSelf(act: string): void {
      if (ExecutionContextApi.actingSystem() !== null) return;
      const actor = ExecutionContextApi.getActor();
      const self = this as unknown as Stuff;
      const own = self.getIdentityPath();
      if (actor instanceof Stuff && (actor === self || (own !== null && actor.getIdentityPath() === own))) return;
      throw new SecurityError(`PrivacyMixin.${act}: only the person, acting, reads or makes their choices`, {
        methodName: act,
        policyName: 'ActingSelf',
      });
    }

    /** The stored (or default) value of a kind's setting. */
    private audienceOf(kind: PrivacyKind): string {
      return this.settingOf(KEY_OF[kind]) ?? 'private';
    }

    private settingOf(key: string): string | undefined {
      const self = this as unknown as Stuff;
      if (!MixinApi.isEnvironment(self)) return undefined;
      const v = self.getSetting<unknown>(key);
      return typeof v === 'string' ? v : undefined;
    }

    /** Is `who` in this person's contacts (on `list`, when named)? */
    private contactOf(who: Stuff, list?: string): boolean {
      const self = this as unknown as Stuff;
      return MixinApi.isContacts(self) && self.keepsContact(who, list);
    }

    /** A guest's body: nothing about it is saved, so there is nothing to keep. */
    private isGuestBody(): boolean {
      const self = this as unknown as Stuff;
      return PlayerApi.isAvatarStuff(self) && (self.getIsGuest() || !self.getPlayerId());
    }
  };
}
