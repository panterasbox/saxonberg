/**
 * FocusedMixin — interactive-command-giver state for drill,
 * pronoun memory, and the `focus` verb.
 *
 * Decoration on top of `CommandGiverMixin`. Avatars compose it via
 * `ShelledCharacter`; NPCs that script commands but don't need
 * drill state or pronoun stash leave it off.
 *
 * Owns:
 *
 *   - **Active focus fragment**, defaults to `"here"`. The dispatcher
 *     reads it via `$focus` expansion as the search anchor for verbs
 *     whose YAML opts in (`scope: ['$focus', ...]`); inspection-
 *     shaped commands (`look`, `open`, `close`) update it
 *     post-resolve via the drill-trail rule. Movement
 *     (`Mobile.traverse` / `teleport`) clears it before the
 *     auto-look-on-arrival.
 *
 *     Naming note: the giver-side state is **focus**, not **scope**.
 *     `scope` is the general term for the MQL search anchor an
 *     expression resolves against; `focus` is the specific persisted
 *     state on the command giver. They're related but distinct
 *     concepts — keeping them named differently avoids the constant
 *     "which scope?" question.
 *
 *   - Pronoun memory stash (`it`/`him`/`her`/`them`/`last`). The
 *     dispatcher updates it post-resolve; the resolver reads it
 *     when a query's seed is a dynamic pronoun.
 *
 *   - The `focus` self-bucket command contribution. Givers
 *     without `FocusedMixin` don't see `focus` on their recency
 *     stack.
 *
 * Synthetic vars declared here:
 *
 *   - `$focus` → current focus fragment.
 *
 * Pronoun words (`me`, `here`, `it`/`him`/`her`/`them`) are NOT
 * shell vars. They are first-class MQL keywords recognized by the
 * resolver — typing `look him` or `look here` works because MQL's
 * pronoun seed handles them, not because of variable expansion.
 *
 * Naming note: `getPronounMemory()` rather than `getPronouns()`
 * because `GenderedMixin` already owns the latter (returning a
 * single Pronouns enum value describing the host itself). The
 * stash is a separate concept.
 */

import type { Stuff } from '../stuff/Stuff';
import type { CommandGiver } from './CommandGiver';
import type Interactive from '../../platform/idea/Interactive';
import { ShellApi } from '../../api/shell';
import { PronounMemory } from '../../api/mql';
import type { CommandContributions } from '../../api/command';
import type { DefaultAliasEntry } from '../shell/Alias';
import type { SyntheticVarEntry } from '../../api/shell';
import {
  SubscriptionApi,
  type SubscribableFieldDescriptor,
} from '../../api/subscription';

/**
 * Public shape provided by FocusedMixin.
 */
export interface Focused {
  /**
   * Read the giver's active focus fragment — the persisted MQL
   * scope state. Surfaced to verbs via the `$focus` synthetic var
   * inside YAML `scope:` and `default:` declarations. Defaults to
   * `"here"`. Inspection-shaped commands (`look`, `open`, …)
   * update focus post-resolve via the dispatcher's drill-trail
   * rule; the `focus` command sets it explicitly.
   */
  getFocus(): string;
  setFocus(fragment: string): void;
  clearFocus(): void;
  /**
   * Per-giver MQL pronoun stash (`it`/`him`/`her`/`them`/`$$`).
   * Updated post-resolve by the dispatcher; read by the resolver
   * when those seeds appear in a chain.
   */
  getPronounMemory(): PronounMemory;
  /**
   * The look on arrival: focus back to here, then the giver's own arrival
   * command (`movement.arrivalCommand`, default `look`), forced. How a
   * mover learns where it is — no line tells it that it moved.
   */
  autoLookOnArrival(interactive?: Interactive): Promise<void>;
}

/**
 * ⚠ Composed OVER `CommandGiverMixin` (a decoration on a giver — it forces
 * the arrival look as a command). One ABSTRACT construct signature, not
 * `MixinConstructor`'s union — the union drops the base's members (see
 * `NestingConstructor`) — because the avatar chain runs through the abstract
 * `Character` (the `HasLineMixin` precedent). The class it returns is
 * therefore `abstract` too; it declares no abstract member.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type GiverBase = abstract new (...args: any[]) => Stuff & CommandGiver;

export function FocusedMixin<TBase extends GiverBase>(Base: TBase) {
  abstract class FocusedMixin extends Base {
    static _mixinName = 'FocusedMixin';

    /**
     * ⭐ The pronouns, as removable query aliases (naming overhaul D-B7):
     * the memory is this mixin's, so are the words for it.
     */
    static defaultAliases: DefaultAliasEntry[] = [
      { name: 'it', body: '~it', at: 'query', description: 'The thing you last named' },
      { name: 'them', body: '~them', at: 'query', description: 'The things you last named' },
      { name: 'him', body: '~him', at: 'query', description: 'The man you last named' },
      { name: 'her', body: '~her', at: 'query', description: 'The woman you last named' },
    ];

    /**
     * Self-bucket commands every Focused giver picks up. The
     * `focus` meta-command lives here because the state it
     * inspects/mutates (the focus fragment) is on this mixin.
     */
    static commandContributions: CommandContributions = {
      self: ['platform/cmd/perception/focus.yaml'],
    };

    /**
     * Synthetic vars sourced from this mixin's state. v1 ships
     * exactly one — `$focus` reads the live drilled fragment.
     */
    static syntheticVars: SyntheticVarEntry[] = [
      {
        name: 'focus',
        description: "The giver's current focus fragment.",
        read: (giver) => (giver as Stuff & { getFocus(): string }).getFocus(),
      },
    ];

    /**
     * Live-query subscribable fields. The `focus` descriptor's primary
     * job is to install the meta-bus dependency-index entry at
     * `(FieldChangedEvent.KIND, 'field', 'focus')` so the `setFocus`
     * / `clearFocus` field-change fires don't sail into the void.
     *
     * No v1 client field-set asks for `focus` directly — the canonical
     * `me.focus` subscription resolves an MQL query against the
     * giver's focus fragment and projects the *targets*, not the
     * fragment string itself. The descriptor still exists because
     * every query-bound subscription installs a holder-level dependency
     * entry (crowded-rooms D1) that this key's fire wakes, and a descriptor whose `read` returns a string is
     * the cleanest way to keep the substrate's prototype-chain walk
     * uniform.
     */
    static subscribableFields: SubscribableFieldDescriptor[] = [
      {
        name: 'focus',
        read: (stuff) =>
          (stuff as Stuff & { getFocus(): string }).getFocus(),
      },
    ];

    /**
     * Active focus fragment. Transient — every Focused giver
     * starts at `"here"` and resets to `"here"` on movement
     * (the auto-look-on-arrival path post-`clearFocus()`).
     * Inspection-shaped commands update this via the dispatcher's
     * `updates_focus` path; the `focus` command sets it explicitly.
     */
    private _focus: string = '~here';

    /**
     * Per-giver pronoun stash. Transient — populated post-resolve
     * by the dispatcher (`CommandApi.resolveAndValidate`) and read
     * by the resolver for `~it`/`~him`/`~her`/`~them`/`~last`.
     */
    private _pronounMemory: PronounMemory = new PronounMemory();

    getFocus(): string {
      return this._focus;
    }

    setFocus(fragment: string): void {
      const trimmed = fragment.trim();
      const next = trimmed.length > 0 ? trimmed : '~here';
      this._focus = SubscriptionApi.fireFieldChange(
        this,
        'focus',
        this._focus,
        next,
      );
    }

    clearFocus(): void {
      this._focus = SubscriptionApi.fireFieldChange(
        this,
        'focus',
        this._focus,
        '~here',
      );
    }

    getPronounMemory(): PronounMemory {
      return this._pronounMemory;
    }

    /**
     * ⭐ The look on arrival belongs to the body that READS one (sweep-2
     * W5): its target is `$focus`, which only a focused giver keeps, so it
     * lives here and not on every mover: a caller asks
     * `MixinApi.isFocused` first, and a body without focus (every NPC)
     * learns where it is from its brain.
     *
     * Resets focus to here first: bare `look` reads `$focus`, and a focus
     * drilled in the last room (a `widget`) would come up empty in this
     * one. Then the giver's own choice of command (`movement.arrivalCommand`,
     * default `look`; empty runs nothing), forced so it echoes like one they
     * typed (owner, 2026-11-08), on the connection that is entering when
     * there is one — the card belongs on THAT session. ⭐ `look`, not
     * `sense` (client-surface D10, #52): the first view of a place and every
     * later one agree. Errors are swallowed: a flaky look must not fail the
     * movement. ⭐ This look IS how the mover learns where they are — no
     * line tells them they moved (alpha-places W9).
     */
    async autoLookOnArrival(interactive?: Interactive): Promise<void> {
      this.clearFocus();
      try {
        const command = (
          ShellApi.resolveSetting<string>(this, 'movement.arrivalCommand') ?? 'look'
        ).trim();
        if (command.length === 0) return;
        await this.forceCommand(command, interactive ? { interactive } : {});
      } catch {
        // Swallow — see the doc.
      }
    }
  }
  return FocusedMixin;
}
