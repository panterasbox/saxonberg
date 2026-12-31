/**
 * NotifyPolicyMixin — the per-character ordered store of attention rules
 * (the structural sibling of `ContactsMixin`'s `_contacts`). Composed on
 * every Avatar at the same site as Contacts; NPCs opt in like Contacts.
 *
 * **Pure storage.** This mixin holds the ordered `NotifyRule[]` and the
 * dumb CRUD/reorder primitives over it — no resolution logic, no virtual
 * baseline, no soft-cap. Strict-ordered first-match resolution lives in
 * `SocialLogic` (behind `SocialApi`); the 50-rule soft cap is enforced at
 * `notify` set-time (the controller), mirroring how Contacts keeps storage
 * dumb. The only setting the mixin owns is the global `social.verbosity`
 * dial (schema-on-mixin, the `EnvironmentMixin` pattern).
 *
 * ⭐ Beside the who-rules stands attention by *what* (the inbox build, D12):
 * `_newsLevels`, how each kind of news reaches this person, by the kind's row
 * path. An app's level is on the app and a feed's on the person's follow of
 * it; `notify level` and `notify forward` find which one a word names.
 *
 * `_logLevel` is the same choice for their log: the lowest level that prints.
 *
 * All of it goes to the person's other bodies (a shade, a circle's) at the
 * mint, and nothing comes back.
 *
 * See [docs/subsystems/social-graph.md].
 */

import type { MixinConstructor, FieldMeta } from "../mixin";
import type { CommandContributions } from "../../api/command";
import {
  SettingTypes,
  type SettingsSchemaEntry,
} from "../shell/Environment";
import type { GroupRef } from "./GroupProvider";
import { PRESENCE_FORMAT_DEFAULT, type NotifyRule } from "./NotifyRule";
import type { Stuff } from "../stuff/Stuff";
import type { Mml } from "../../api/mml";
import type { NewsLevel } from "./NewsKind";
import { CallSecurity } from "../security/decorators";
import { SecurityPolicies } from "../security/SecurityPolicies";
import type { LogLevel, PersonTip } from "@saxonberg/types";
import type {
  ResolvedRule,
  RuleForOptions,
  SetResult,
  ProfileCard,
  RosterRow,
  ReachAnswer,
  ReachSettings,
} from "../../api/social";
import { StuffApi } from "../../api/stuff";
// eslint-disable-next-line no-restricted-imports -- the F2 viewer face: a NotifyPolicy host's rule resolution + display-lens composes forward into the social logic singletons exactly as the api/social facade does (the Combustible/Energized precedent)
import { SocialLogic } from "../../platform/idea/api/SocialLogic";
// eslint-disable-next-line no-restricted-imports -- same seam, the presence half
import { PresenceLogic } from "../../platform/idea/api/PresenceLogic";
// eslint-disable-next-line no-restricted-imports -- same seam, the profile half
import { ProfileLogic } from "../../platform/idea/api/ProfileLogic";

/** Resolve the HMR-able social logic singletons (sync). */
function socialLogic(): SocialLogic {
  return StuffApi.singletonSync(
    "/platform/idea/api/social",
    () => new SocialLogic(),
  );
}
function presenceLogic(): PresenceLogic {
  return StuffApi.singletonSync(
    "/platform/idea/api/presence",
    () => new PresenceLogic(),
  );
}
function profileLogic(): ProfileLogic {
  return StuffApi.singletonSync(
    "/platform/idea/api/profile",
    () => new ProfileLogic(),
  );
}

/**
 * ⭐ Who sets how loudly something reaches a person: their own `notify`, and
 * nothing else — an app acting within their command would otherwise raise its
 * own level.
 */
const NotifyVerb = SecurityPolicies.FromModule("/platform/idea/cmd/social/people/notify/Notify*Controller");

/**
 * Public method surface — methods only, per the inter-stuff contract.
 * `_notifyRules` is a public field so the applier can reflect into it,
 * but it is NOT part of the contract surface; external code goes through
 * these methods (or, for resolution, `SocialApi`).
 */
export interface NotifyPolicy {
  /** Stored rules in list order (precedence order). Read-only snapshot. */
  notifyRules(): readonly NotifyRule[];
  /**
   * Replace the rule with the same `groupRef` in place, or append at the
   * tail when none exists. The caller supplies the fully-built rule.
   */
  upsertNotifyRule(rule: NotifyRule): void;
  /**
   * Like {@link upsertNotifyRule}, but a *newly-inserted* rule lands at
   * `position` (clamped to the list bounds) rather than at the tail. An
   * existing rule with the same `groupRef` is still replaced in place and
   * never moved. The caller owns the position semantics (e.g. reserved-rank
   * ordering) — this stays dumb storage.
   */
  upsertNotifyRuleAt(rule: NotifyRule, position: number): void;
  /** Drop the rule keyed on `groupRef`. Returns true if anything changed. */
  removeNotifyRule(groupRef: GroupRef): boolean;
  /**
   * Move the rule keyed on `groupRef` directly above / below `anchor`.
   * Both must already be stored. Returns true on a successful move.
   */
  reorderNotifyRule(
    groupRef: GroupRef,
    anchor: GroupRef,
    where: "above" | "below",
  ): boolean;

  /** How news of the kind at `kindPath` reaches this person: their own choice, or `null` for the kind's default. */
  newsLevel(kindPath: string): NewsLevel | null;
  /** Keep that choice (`notify level <kind> …`). */
  setNewsLevel(kindPath: string, level: NewsLevel): void;
  /** The lowest level of a log line that prints for them (`notify level log`). */
  logLevel(): LogLevel;
  /** Keep that choice. */
  setLogLevel(level: LogLevel): void;
  /** Everything that reaches them, and how: the game's kinds, their apps, their feeds, their log. */
  reachSettings(): Promise<ReachSettings>;
  /** `notify level <name> <level>`: whichever of those `name` is, or why it is none. */
  chooseReach(name: string, level: string): Promise<ReachAnswer>;
  /** `notify forward <name> on|off`: also to their inbox, for an app or a feed. */
  forwardToInbox(name: string, onOff: "on" | "off" | null): Promise<ReachAnswer>;

  // The viewer face (F2) — policy resolution + display lensing,
  // forwarding into the social logic singletons.
  /** First-matching effective rule for `person` (virtual baseline + tail). */
  resolveNotifyRule(person: Stuff, opts?: RuleForOptions): Promise<ResolvedRule>;
  /** The effective ordered rule list (stored spliced into the baseline). */
  effectiveNotifyRules(): NotifyRule[];
  /** Policy upsert on `ref`, merging `patch` (the `notify` verb's write). */
  setNotifyRule(ref: GroupRef, patch: Partial<NotifyRule>): SetResult;
  /** Policy drop of the rule keyed on `ref` (falls to the baseline tail). */
  clearNotifyRule(ref: GroupRef): boolean;
  /** Policy reorder of `ref` directly above/below `anchor`. */
  moveNotifyRule(ref: GroupRef, anchor: GroupRef, where: "above" | "below"): boolean;
  /** Restyle a speaker's buffered message per this viewer's first match. */
  styleMessageFrom(speaker: Stuff, body: Mml): Promise<Mml>;
  /** The per-viewer room-occupant block (density-collapsed, boosted). */
  composeOccupants(occupants: Stuff[], roomSize: number): Promise<Mml>;
  /** The full inspection card for `target`, viewer-redacted. */
  composeProfileCard(target: Stuff): Promise<ProfileCard>;
  /**
   * ⭐ Who someone is, at tooltip size (forums W11): this viewer's own
   * relationship to them and what `score` shows a stranger, from what is
   * already kept. `who` is an identity path or `#<stuffId>`; `null` for
   * nobody this viewer may be told of. Asked only as the viewer acting.
   */
  composePersonTip(who: string): Promise<PersonTip | null>;
  /**
   * The one viewer-lensed roster row for `target` (`who` / live card):
   * whoever this viewer recognizes is named, wherever they stand. `asSeen`
   * reads them as a look at the room does (`who --here`).
   */
  composeRosterRow(target: Stuff, asSeen?: boolean): RosterRow;
  /** Push a full viewer-lensed roster snapshot to this viewer's session. */
  snapshotRoster(): void;
}

export function NotifyPolicyMixin<TBase extends MixinConstructor>(Base: TBase) {
  class NotifyPolicyMixin extends Base implements NotifyPolicy {
    static _mixinName = "NotifyPolicyMixin";

    /**
     * The hydrator round-trips `_notifyRules` by reflection. Entries are
     * plain-JSON objects (the `ContactsMixin._contacts` precedent), so no
     * marshaller is needed.
     */
    static fieldMeta: FieldMeta = {
      _notifyRules: { persistent: true, runtimeState: true },
      _newsLevels: { persistent: true, runtimeState: true },
      _logLevel: { persistent: true, runtimeState: true },
    };


    /**
     * The global verbosity dial — schema-on-mixin (declared here, not on
     * the `EnvironmentMixin` substrate). Shifts the room-occupant density
     * collapse aggressiveness (consumed by the Phase-2 formatter).
     */
    static settings: SettingsSchemaEntry[] = [
      {
        key: "social.verbosity",
        type: SettingTypes.Enum,
        enumValues: ["minimal", "standard", "verbose"],
        default: "standard",
        description:
          "Room-occupant collapse aggressiveness. `standard` is the " +
          "density-aware default; `verbose` names everyone; `minimal` " +
          "aggregates aggressively even at low density.",
      },
      {
        key: "social.presenceFormat",
        type: SettingTypes.String,
        default: PRESENCE_FORMAT_DEFAULT,
        description:
          "Liquid template for a presence line (someone entering / leaving " +
          "the game). Variables: {{ who }} (viewer-aware name), " +
          "{{ action }} (e.g. 'entered the game'), {{ event }}, " +
          "{{ category }} (arrival|departure), {{ is_arrival }}, " +
          "{{ country }}. Example: " +
          "\"{{ who }} {{ action }}{% if country %} ({{ country }}){% endif %}\".",
      },
      {
        key: "privacy.showStatus",
        type: SettingTypes.Enum,
        enumValues: ["anyone", "contacts+"],
        default: "anyone",
        // The person's own choice (privacy-holes D91).
        private: true,
        description:
          "Who may see your granular presence status (engaged / idle) on " +
          "`who` / `score`. `anyone` offers it to strangers; `contacts+` " +
          "shows only bare online to strangers and the detail to your " +
          "contacts. Bare online is always public — privacy is a disclosure " +
          "floor, never a way to vanish.",
      },
    ];

    /**
     * Player-facing verb operating on this mixin's store. Picked up by
     * `CommandGiver` discovery via the `self` slot (the Contacts pattern).
     * `log` stands beside it: the log is what `notify level log` sets, and a
     * shade, which has no verb of `Avatar`'s own list, reads its own too.
     */
    static commandContributions: CommandContributions = {
      self: ["platform/cmd/social/people/notify.yaml", "platform/cmd/shell/log.yaml"],
      peers: [],
      environment: [],
    };

    /**
     * Persistent storage. Default `[]` matches the Contacts / Alias
     * legacy-tolerant pattern — existing avatar docs without the field
     * hydrate cleanly.
     */
    _notifyRules: NotifyRule[] = [];

    /** How each kind of news reaches them, by its row's path; only what they chose. */
    _newsLevels: Record<string, NewsLevel> = {};

    /** The lowest level of their log that prints. */
    _logLevel: LogLevel = "warn";

    newsLevel(kindPath: string): NewsLevel | null {
      return this._newsLevels[kindPath] ?? null;
    }

    @CallSecurity(SecurityPolicies.FromModule("/platform/idea/api/SocialLogic#SocialLogic"))
    setNewsLevel(kindPath: string, level: NewsLevel): void {
      this._newsLevels[kindPath] = level;
    }

    logLevel(): LogLevel {
      return this._logLevel;
    }

    @CallSecurity(SecurityPolicies.FromModule("/platform/idea/api/SocialLogic#SocialLogic"))
    setLogLevel(level: LogLevel): void {
      this._logLevel = level;
    }

    /** Their rules and their levels, for another body of theirs. */
    @CallSecurity(SecurityPolicies.SelfOnly)
    forkSlice_NotifyPolicy(): unknown {
      return structuredClone({ rules: this._notifyRules, levels: this._newsLevels, log: this._logLevel });
    }

    /** Taken at the mint only: what is set inside a circle goes with it. */
    @CallSecurity(SecurityPolicies.SelfOnly)
    mergeSlice_NotifyPolicy(slice: unknown): void {
      const s = slice as { rules: NotifyRule[]; levels: Record<string, NewsLevel>; log: LogLevel };
      this._notifyRules = [...s.rules];
      this._newsLevels = { ...s.levels };
      this._logLevel = s.log;
    }

    notifyRules(): readonly NotifyRule[] {
      return this._notifyRules;
    }

    upsertNotifyRule(rule: NotifyRule): void {
      const idx = this._notifyRules.findIndex(
        (r) => r.groupRef === rule.groupRef,
      );
      if (idx >= 0) this._notifyRules[idx] = rule;
      else this._notifyRules.push(rule);
    }

    upsertNotifyRuleAt(rule: NotifyRule, position: number): void {
      const idx = this._notifyRules.findIndex(
        (r) => r.groupRef === rule.groupRef,
      );
      if (idx >= 0) {
        this._notifyRules[idx] = rule;
        return;
      }
      const at = Math.max(0, Math.min(position, this._notifyRules.length));
      this._notifyRules.splice(at, 0, rule);
    }

    removeNotifyRule(groupRef: GroupRef): boolean {
      const before = this._notifyRules.length;
      this._notifyRules = this._notifyRules.filter(
        (r) => r.groupRef !== groupRef,
      );
      return this._notifyRules.length < before;
    }

    reorderNotifyRule(
      groupRef: GroupRef,
      anchor: GroupRef,
      where: "above" | "below",
    ): boolean {
      if (groupRef === anchor) return false;
      const moving = this._notifyRules.find((r) => r.groupRef === groupRef);
      const hasAnchor = this._notifyRules.some((r) => r.groupRef === anchor);
      if (!moving || !hasAnchor) return false;
      const without = this._notifyRules.filter((r) => r.groupRef !== groupRef);
      const anchorIdx = without.findIndex((r) => r.groupRef === anchor);
      const insertAt = where === "above" ? anchorIdx : anchorIdx + 1;
      without.splice(insertAt, 0, moving);
      this._notifyRules = without;
      return true;
    }
    // ---- the viewer face (F2) — forwards into the logic singletons ----

    @CallSecurity(SecurityPolicies.TheirOwnAct)
    public reachSettings(): Promise<ReachSettings> {
      return socialLogic().reachSettings(this as unknown as Stuff);
    }

    @CallSecurity(NotifyVerb)
    public chooseReach(name: string, level: string): Promise<ReachAnswer> {
      return socialLogic().chooseReach(this as unknown as Stuff, name, level);
    }

    @CallSecurity(NotifyVerb)
    public forwardToInbox(name: string, onOff: "on" | "off" | null): Promise<ReachAnswer> {
      return socialLogic().forwardToInbox(this as unknown as Stuff, name, onOff);
    }

    public resolveNotifyRule(
      person: Stuff,
      opts?: RuleForOptions,
    ): Promise<ResolvedRule> {
      return socialLogic().ruleFor(this as unknown as Stuff, person, opts ?? {});
    }

    public effectiveNotifyRules(): NotifyRule[] {
      return socialLogic().listRules(this as unknown as Stuff);
    }

    public setNotifyRule(ref: GroupRef, patch: Partial<NotifyRule>): SetResult {
      return socialLogic().setRule(this as unknown as Stuff, ref, patch);
    }

    public clearNotifyRule(ref: GroupRef): boolean {
      return this.removeNotifyRule(ref);
    }

    public moveNotifyRule(
      ref: GroupRef,
      anchor: GroupRef,
      where: "above" | "below",
    ): boolean {
      return socialLogic().reorderRule(this as unknown as Stuff, ref, anchor, where);
    }

    public styleMessageFrom(speaker: Stuff, body: Mml): Promise<Mml> {
      return socialLogic().styleMessageFor(this as unknown as Stuff, speaker, body);
    }

    public composeOccupants(
      occupants: Stuff[],
      roomSize: number,
    ): Promise<Mml> {
      return socialLogic().composeOccupants(
        this as unknown as Stuff,
        occupants,
        roomSize,
      );
    }

    public composeProfileCard(target: Stuff): Promise<ProfileCard> {
      return profileLogic().composeCard(this as unknown as Stuff, target);
    }

    public composePersonTip(who: string): Promise<PersonTip | null> {
      return profileLogic().personTip(this as unknown as Stuff, who);
    }

    public composeRosterRow(target: Stuff, asSeen = false): RosterRow {
      return profileLogic().composeRow(this as unknown as Stuff, target, asSeen);
    }

    public snapshotRoster(): void {
      void presenceLogic().snapshotFor(this as never);
    }
  }
  return NotifyPolicyMixin;
}
