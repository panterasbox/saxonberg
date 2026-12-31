// SocialLogic — the hot-reloadable logic singleton behind SocialApi.
// (Doc comment on the class below so @internal lands on the reflection.)

import { createHash } from 'crypto';
import { Refusal } from '../../../lib/errors';
import type { ActRefusal } from "../../../lib/craft/ActPlan";
import { ApiLogic } from "../../../lib/stuff/ApiLogic";
import { CallSecurity, Unshadowable } from "../../../lib/security/decorators";
import { SecurityPolicies } from "../../../lib/security/SecurityPolicies";
import type { Stuff } from "../../../lib/stuff/Stuff";
import { MixinApi } from "../../../api/mixin";
import { GroupApi } from "../../../api/group";
import { PlayerApi } from "../../../api/player";
import { CourtApi } from "../../../api/court";
import { EmploymentApi } from "../../../api/employment";
import { FloorApi } from "../../../api/floor";
import { ContractApi } from "../../../api/contract";
import { SecurityApi } from "../../../api/security";
import { ExecutionContextApi } from "../../../api/execution-context";
import { SandboxApi } from "../../../api/sandbox";
import { ShellApi } from "../../../api/shell";
import { GrammarApi } from "../../../api/grammar";
import { Mml } from "../../../api/mml";
import { ProseApi } from "../../../api/prose";
import { MessageApi } from "../../../api/message";
import type { Sensor } from "../../../lib/message/Sensor";
import { AppApi } from "../../../api/app";
import { AppSettingKeys } from "../../../lib/config/AppSettings";
import type {
  NoticeOpens,
  NoticeRow,
  NotificationsAnswer,
  ReachSettings,
  SocialNotificationPayload,
} from "@saxonberg/types";
import { MUDLOG_LEVELS } from "../../../api/mudlog";
import type { SubjectSubscription } from "../../../lib/forum/SubjectSubscriber";
import { SUBSCRIPTION_SOURCES, type InboxState } from "@saxonberg/types";
import { DocumentApi } from "../../../api/document";
import { ParcelApi } from "../../../api/parcel";
import { AccessApi } from "../../../api/access";
import { PersistableApi } from "../../../api/persistable";
import { StuffApi } from "../../../api/stuff";
import { SubscriptionApi } from "../../../api/subscription";
import { Mixins } from "../../../lib/mixin";
import { BLOCKED_LIST, IGNORED_LIST, type ContactEntry } from "../../../lib/social/Contacts";
import InboxRegistry from "../registry/InboxRegistry";
import { Notice, type NoticeFact, type NoticeList, type NoticeRecord } from "../../../lib/social/Notice";
import { NewsKind, type NewsLevel } from "../../../lib/social/NewsKind";
import { AppNotifications } from "../../../lib/social/AppNotifications";
import { Template } from "../../../lib/stuff/Template";
import { TemplatePaths } from "../../../lib/paths";
import type { AetherHosted } from "../../../lib/augmentation/AetherHosted";
import type { HasLine, HomeScreen } from "../../../lib/augmentation/HasLine";
import App from "../App";
import type Interactive from "../Interactive";
import { User } from "../../../lib/identity/User";
import { PressApi } from "../../../api/press";
import type { Release } from "../../../lib/press/Release";
import { AVATAR_IDENTITY_PREFIX } from "../../../lib/character/Estate";
import type { StoredDocument } from "../../../lib/document/StoredDocument";
import type { HasInteractive } from "../../../lib/connection/HasInteractive";
import { SecurityError } from "../../../lib/security/errors";
import { CommandApi } from "../../../api/command";
import { DiagnosticApi } from "../../../api/diagnostics";
import type { GroupRef } from "../../../lib/social/GroupProvider";
import type { NotifyPolicy } from "../../../lib/social/NotifyPolicy";
import {
  RESERVED,
  PRESENCE_FORMAT_DEFAULT,
  type NotifyRule,
  type ResolvedRule,
  type RuleForOptions,
  type SetResult,
  type ReservedId,
  type PaletteToken,
} from "../../../lib/social/NotifyRule";

const SocialApiCallers = SecurityPolicies.FromModule("/api/social#SocialApi");
/** The F2 viewer face (NotifyPolicy hosts) forwards here as the viewer. */
const SocialViewerCallers = SecurityPolicies.AnyOf(
  SocialApiCallers,
  SecurityPolicies.AllOf(
    SecurityPolicies.FromMixin("NotifyPolicyMixin"),
    SecurityPolicies.SelfSubject(0),
  ),
);

/**
 * Code-side baseline fallback — used only when AppSettings isn't warmed
 * (pre-boot / unit fixtures). The live defaults are seeded from
 * `social.baselineRules` in the platform pack's `content/settings/social/social.yaml` (the renown
 * `receptionWindowS` precedent: try AppSettings, fall back to a sane
 * literal so a pre-warm read is still safe).
 */
const BASELINE_FALLBACK: Record<ReservedId, Omit<NotifyRule, "groupRef">> = {
  [RESERVED.foes]: {
    nameRendering: "feature-string",
    boostInDense: false,
    onConnect: "silent",
    onDisconnect: "silent",
    onMessage: "silent",
    color: "rose",
  },
  [RESERVED.friends]: {
    nameRendering: "name",
    boostInDense: true,
    onConnect: "show",
    onDisconnect: "show",
    onMessage: "full",
    color: "amber",
  },
  [RESERVED.everyoneElse]: {
    nameRendering: "name",
    boostInDense: false,
    onConnect: "silent",
    onDisconnect: "silent",
    onMessage: "silent",
    color: "neutral",
  },
  [RESERVED.strangers]: {
    nameRendering: "feature-string",
    boostInDense: false,
    onConnect: "silent",
    onDisconnect: "silent",
    onMessage: "silent",
    color: "slate",
  },
};

const DEFAULT_COLOR_FALLBACK: PaletteToken = "neutral";

/** The viewer's durable player id, or '' for a non-Avatar viewer. */
function viewerPlayerId(viewer: Stuff): string {
  return PlayerApi.isAvatarStuff(viewer) ? viewer.getPlayerId() : "";
}

/**
 * The membership key for a person used in group tests — uniformly the
 * `templatePath` (a player as `/platform/agent/Avatar/<playerId>`, an NPC as its own
 * path), so no avatar-vs-NPC branch. Null when it has no path (can't match a
 * group ref).
 */
function durablePersonId(person: Stuff): string | null {
  return person.getIdentityPath() ?? null;
}

/**
 * The canonical groupRef a reserved label resolves to. `foes` / `friends`
 * are contacts labels (`contacts:<viewer>:<id>`); `everyone-else` /
 * `strangers` are bare pseudo-subjects. This MUST match
 * `Contacts.groupRefOf` (what `notify ~friends` resolves to) so a
 * materialized reserved rule dedups its virtual twin.
 */
function canonicalReservedRef(viewer: Stuff, id: ReservedId): GroupRef {
  if (id === RESERVED.everyoneElse || id === RESERVED.strangers) return id;
  return `contacts:${viewerPlayerId(viewer)}:${id}`;
}

/** Load the baseline field defaults for a reserved id (AppSettings → fallback). */
function baselineFields(id: ReservedId): Omit<NotifyRule, "groupRef"> {
  try {
    const raw = AppApi.setting(AppSettingKeys.socialBaselineRules);
    if (raw) {
      const map = JSON.parse(raw) as Record<
        string,
        Partial<Omit<NotifyRule, "groupRef">>
      >;
      const entry = map[id];
      if (entry) return { ...BASELINE_FALLBACK[id], ...entry };
    }
  } catch {
    /* AppSettings not warmed (pre-boot / tests) — use the literal */
  }
  return BASELINE_FALLBACK[id];
}

/** The neutral color a fresh custom rule inherits (AppSettings → fallback). */
function defaultColor(): PaletteToken {
  try {
    const raw = AppApi.setting(AppSettingKeys.socialDefaultColor);
    if (raw) return raw as PaletteToken;
  } catch {
    /* not warmed */
  }
  return DEFAULT_COLOR_FALLBACK;
}

/** Build the virtual baseline rule for a reserved id. */
function baselineRule(viewer: Stuff, id: ReservedId): NotifyRule {
  return { groupRef: canonicalReservedRef(viewer, id), ...baselineFields(id) };
}

/** A fresh, neutral custom rule for a never-seen ref. */
function defaultCustomRule(ref: GroupRef): NotifyRule {
  return {
    groupRef: ref,
    nameRendering: "name",
    boostInDense: false,
    onConnect: "silent",
    onDisconnect: "silent",
    onMessage: "silent",
    color: defaultColor(),
  };
}

/**
 * The reserved id a stored ref materializes (so `setRule`/reorder can seed
 * the right baseline defaults for it), or null for a true custom ref.
 */
function reservedIdOf(viewer: Stuff, ref: GroupRef): ReservedId | null {
  for (const id of [
    RESERVED.foes,
    RESERVED.friends,
    RESERVED.everyoneElse,
    RESERVED.strangers,
  ] as ReservedId[]) {
    if (canonicalReservedRef(viewer, id) === ref) return id;
  }
  return null;
}

/** Default rule for any ref — reserved baseline when recognized, else neutral. */
function defaultRuleFor(viewer: Stuff, ref: GroupRef): NotifyRule {
  const id = reservedIdOf(viewer, ref);
  return id ? baselineRule(viewer, id) : defaultCustomRule(ref);
}

/**
 * The reserved ids that resolve at the **head** of the effective list (the
 * `effectiveRuleList` virtual head), in baseline-rank order: `foes` before
 * `friends`. `everyone-else` / `strangers` are tail baselines and keep the
 * default append behaviour when materialized.
 */
const HEAD_RESERVED: readonly ReservedId[] = [RESERVED.foes, RESERVED.friends];

/** Is `id` a head-baseline reserved id (`foes` / `friends`)? */
function isHeadReserved(id: ReservedId | null): id is ReservedId {
  return id === RESERVED.foes || id === RESERVED.friends;
}

/**
 * The stored-list index a freshly-materialized head-baseline reserved rule
 * should occupy so it preserves its virtual-head precedence: above every
 * custom rule, and in baseline rank (`foes` before `friends`). The index is
 * the count of higher-ranked head-baseline rules already stored — so `foes`
 * always lands at 0 and `friends` lands just after a stored `foes`.
 */
function headInsertIndex(
  host: NotifyPolicy,
  viewer: Stuff,
  id: ReservedId,
): number {
  const myRank = HEAD_RESERVED.indexOf(id);
  let idx = 0;
  for (const r of host.notifyRules()) {
    const rid = reservedIdOf(viewer, r.groupRef);
    if (isHeadReserved(rid) && HEAD_RESERVED.indexOf(rid) < myRank) idx++;
  }
  return idx;
}

/** The longest group a notify rule names. */
const RULE_REF_MAX = 500;
/** The most notify rules one person keeps. */
const RULES_MAX = 200;

/**
 * Persist a (newly-built) rule into the store. A head-baseline reserved id
 * (`foes` / `friends`) being **materialized for the first time** is inserted
 * at the head (preserving baseline rank) rather than appended, so it keeps
 * the precedence its virtual twin had above all custom rules. Everything
 * else (custom refs, the `everyone-else` / `strangers` tail) appends. An
 * already-stored rule is replaced in place and never moved (re-materializing
 * is precedence-stable) — `upsertNotifyRuleAt` handles that case.
 */
function storeMaterialized(
  host: NotifyPolicy,
  viewer: Stuff,
  rule: NotifyRule,
): void {
  // ⭐ Asked where a rule is STORED: ordering a rule nobody has set stores it
  // too, and went round a limit asked only of `notify set`.
  const rules = host.notifyRules();
  if (rule.groupRef.length > RULE_REF_MAX) throw new Refusal('kept-too-long', { limit: RULE_REF_MAX });
  if (rules.length >= RULES_MAX && !rules.some((r) => r.groupRef === rule.groupRef)) throw new Refusal('kept-full', { limit: RULES_MAX });
  const id = reservedIdOf(viewer, rule.groupRef);
  if (isHeadReserved(id)) {
    host.upsertNotifyRuleAt(rule, headInsertIndex(host, viewer, id));
  } else {
    host.upsertNotifyRule(rule);
  }
}

interface ListEntry {
  rule: NotifyRule;
  reserved: boolean;
}

/**
 * The effective ordered rule list: the virtual `foes`/`friends` baseline
 * (when not materialized) → the player's stored rules in order → the
 * virtual `strangers`/`everyone-else` tail. A reserved label only
 * materializes a stored row once edited; otherwise it resolves at its
 * baseline position with baseline defaults. `strangers` precedes the
 * always-true `everyone-else` catch-all so an unrecognized person resolves
 * to `strangers` and a recognized one falls to `everyone-else`.
 */
function effectiveRuleList(viewer: Stuff): ListEntry[] {
  const stored: readonly NotifyRule[] = MixinApi.isNotifyPolicy(viewer)
    ? viewer.notifyRules()
    : [];
  const storedRefs = new Set(stored.map((r) => r.groupRef));

  const head: ListEntry[] = [];
  for (const id of [RESERVED.foes, RESERVED.friends] as ReservedId[]) {
    if (!storedRefs.has(canonicalReservedRef(viewer, id))) {
      head.push({ rule: baselineRule(viewer, id), reserved: true });
    }
  }

  const mid: ListEntry[] = stored.map((r) => ({ rule: r, reserved: false }));

  const tail: ListEntry[] = [];
  for (const id of [RESERVED.strangers, RESERVED.everyoneElse] as ReservedId[]) {
    if (!storedRefs.has(canonicalReservedRef(viewer, id))) {
      tail.push({ rule: baselineRule(viewer, id), reserved: true });
    }
  }

  return [...head, ...mid, ...tail];
}

/**
 * Does `rule` apply to `person` for `viewer`? `strangers` → not yet
 * met in person (species W6: a name read only on a channel is still a
 * stranger here — `metInPerson`); `everyone-else` → always (the tail); any other ref →
 * `GroupApi.isMember` on the person's durable id (covers the normalized
 * `friends`/`foes` contacts refs, groups at paths, and MQL).
 */
async function matchesRule(
  viewer: Stuff,
  person: Stuff,
  personId: string | null,
  rule: NotifyRule,
): Promise<boolean> {
  const ref = rule.groupRef;
  if (ref === RESERVED.strangers) {
    return !(MixinApi.isBeliefStore(viewer) && viewer.metInPerson(person));
  }
  if (ref === RESERVED.everyoneElse) return true;
  if (!personId) return false;
  try {
    return await GroupApi.isMember(personId, ref);
  } catch {
    return false;
  }
}

function asResolved(entry: ListEntry): ResolvedRule {
  return { ...entry.rule, reserved: entry.reserved };
}

/**
 * Is `ref` an `mql:` group ref? Safe against the bare reserved
 * pseudo-subjects (`strangers` / `everyone-else`), which aren't
 * `source:id`-shaped and make `GroupApi.parseRef` throw — those are never
 * MQL, so a throw resolves to `false`. The notification fan-out's
 * `excludeMql` walk reaches the reserved tail, so this guard must be total.
 */
function isMqlRef(ref: GroupRef): boolean {
  try {
    return GroupApi.parseRef(ref).source === "mql";
  } catch {
    return false;
  }
}

/**
 * See {@link SocialApi.ruleFor}. ⭐ Somebody under a disguise that hides who
 * they are gets the rule a stranger gets (sweep-2 D232): a group they are in, or
 * having met them, would tell the reader who is under the hood.
 */
async function ruleForImpl(
  viewer: Stuff,
  person: Stuff,
  opts: RuleForOptions,
): Promise<ResolvedRule> {
  const list = effectiveRuleList(viewer);
  const personId = durablePersonId(person);
  const veiled = viewer.stuffId !== person.stuffId && MixinApi.isDisguisable(person) && person.getDisguise()?.masksIdentity === true;
  let everyoneElse: ListEntry | null = null;
  for (const entry of list) {
    if (entry.rule.groupRef === RESERVED.everyoneElse) everyoneElse = entry;
    if (opts.excludeMql && isMqlRef(entry.rule.groupRef)) {
      continue;
    }
    if (veiled) {
      if (entry.rule.groupRef === RESERVED.strangers || entry.rule.groupRef === RESERVED.everyoneElse) return asResolved(entry);
      continue;
    }
    if (await matchesRule(viewer, person, personId, entry.rule)) {
      return asResolved(entry);
    }
  }
  // Defensive tail catch-all (effectiveRuleList always supplies it, but a
  // materialized `everyone-else` set to a non-default could be reordered
  // away — resolve to the baseline regardless so ruleFor is total).
  return everyoneElse
    ? asResolved(everyoneElse)
    : asResolved({ rule: baselineRule(viewer, RESERVED.everyoneElse), reserved: true });
}

/** See {@link SocialApi.listRules}. */
function listRulesImpl(viewer: Stuff): NotifyRule[] {
  return effectiveRuleList(viewer).map((e) => e.rule);
}

/** See {@link SocialApi.setRule}. */
function setRuleImpl(
  viewer: Stuff,
  ref: GroupRef,
  patch: Partial<NotifyRule>,
): SetResult {
  if (!MixinApi.isNotifyPolicy(viewer)) {
    const rule: NotifyRule = { ...defaultRuleFor(viewer, ref), ...patch, groupRef: ref };
    return { rule, created: false };
  }
  const host: NotifyPolicy = viewer;
  const existing = host.notifyRules().find((r) => r.groupRef === ref);
  const base = existing ?? defaultRuleFor(viewer, ref);
  const merged: NotifyRule = { ...base, ...patch, groupRef: ref };
  storeMaterialized(host, viewer, merged);
  return { rule: merged, created: existing === undefined };
}

/** See {@link SocialApi.reorderRule}. */
function reorderRuleImpl(
  viewer: Stuff,
  ref: GroupRef,
  anchor: GroupRef,
  where: "above" | "below",
): boolean {
  if (!MixinApi.isNotifyPolicy(viewer)) return false;
  const host: NotifyPolicy = viewer;
  // Reorder operates on stored rows; a referenced reserved label that
  // isn't materialized yet is seeded with its baseline defaults first.
  ensureStored(host, viewer, ref);
  ensureStored(host, viewer, anchor);
  return host.reorderNotifyRule(ref, anchor, where);
}

function ensureStored(host: NotifyPolicy, viewer: Stuff, ref: GroupRef): void {
  if (host.notifyRules().some((r) => r.groupRef === ref)) return;
  storeMaterialized(host, viewer, defaultRuleFor(viewer, ref));
}

/* ── Phase 2: the display-lensing occupant formatter ─────────────────── */

/** A pre-grouped occupant's render disposition (see {@link modeFor}). */
type RenderMode = "boosted" | "individual" | "grouped" | "hidden";

/** The verbosity dial's three positions. */
type Verbosity = "minimal" | "standard" | "verbose";

/**
 * Density level `0..3` from the room's renderable-occupant count — the
 * requirements' four-tier table (`<10` / `10–30` / `30–100` / `>100`).
 * Boundaries: 30 sits in the `10–30` tier, 100 in the `30–100` tier.
 */
function densityLevel(roomSize: number): number {
  if (roomSize < 10) return 0;
  if (roomSize <= 30) return 1;
  if (roomSize <= 100) return 2;
  return 3;
}

/** The viewer's `social.verbosity` (schema default `standard`). */
function verbosityOf(viewer: Stuff): Verbosity {
  const v = ShellApi.resolveSetting<string>(viewer, "social.verbosity");
  return v === "minimal" || v === "verbose" ? v : "standard";
}

/**
 * The density level after verbosity modulation: `minimal` shifts one tier
 * more aggressive, `verbose` disables collapse entirely (signalled by a
 * `-1` level — every non-hidden occupant renders individually).
 */
function effectiveLevel(roomSize: number, verbosity: Verbosity): number {
  if (verbosity === "verbose") return -1;
  const base = densityLevel(roomSize);
  return verbosity === "minimal" ? Math.min(3, base + 1) : base;
}

/**
 * How a single occupant renders, given the effective density `level` and
 * the rule that matched them. Boosted rules (`boostInDense`) are always
 * lifted and named; `hidden` rules are dropped. Otherwise the rule's
 * `nameRendering` and the tier decide individual-vs-grouped — `name`-class
 * occupants (`everyone-else`) collapse only at the top tier, while
 * `feature-string`-class occupants (`strangers`) collapse from the
 * `30–100` tier up, matching the requirements table.
 */
function modeFor(level: number, rule: ResolvedRule): RenderMode {
  if (rule.boostInDense) return "boosted";
  if (rule.nameRendering === "hidden") return "hidden";
  if (level < 0) return "individual"; // verbose — no collapse
  switch (rule.nameRendering) {
    case "name":
      return level >= 3 ? "grouped" : "individual";
    case "feature-string":
      return level >= 2 ? "grouped" : "individual";
    case "count-only":
      return "grouped";
    default:
      return "individual";
  }
}

/** The species common-name of an organism occupant, or null. */
function speciesNameOf(occ: Stuff): string | null {
  if (!MixinApi.isOrganism(occ)) return null;
  return occ.getSpecies()?.getCommonNames()[0] ?? null;
}

/**
 * The most-distinctive worn feature of an occupant, parsed out of the
 * `distinguishing` form (`"a dwarf wearing red robes"` → `"red robes"`).
 * Null when nothing notable is worn — composing *through* the shipped
 * primitive rather than re-deriving it.
 *
 * ⚠ It PARSES A STRING, and that is a seam, not a design. The honest
 * shape is a `mostNotableWorn` face on the object; this is left as-is
 * because it is what shipped and nothing observable rides on the
 * difference. Recorded on the naming slate.
 *
 * Viewer-blind (`undefined`) on purpose: the group label it feeds is one
 * label for the whole room, so resolving it per viewer would promise a
 * per-viewer answer the grouping cannot keep.
 */
function wornFeatureOf(occ: Stuff): string | null {
  const salient = occ.describeFor(undefined, 'distinguishing');
  const marker = " wearing ";
  const idx = salient.lastIndexOf(marker);
  if (idx < 0) return null;
  const worn = salient.slice(idx + marker.length).trim();
  return worn.length > 0 ? worn : null;
}

/**
 * One occupant's line in the roll-call, as a LATE-BOUND reference.
 *
 * ⭐ It used to be hand-built markup with the name resolved eagerly,
 * because `Mml.actor` could not carry the `color` attribute the
 * attention rule supplies and could not ask for the richer form. Both
 * are ordinary arguments now, so this composes like every other emitter
 * in the game and the name resolves beside whoever is reading.
 *
 * ⚠ What stays eager is the RULE — boost / hide / group — because that
 * is an attention decision about this viewer, not a name. The two were
 * conflated, and conflating them is what forced every rich surface to
 * give up per-recipient naming.
 *
 * `presence` is the form: this is a presence scan, so it carries the
 * activity-status affix ("…, watching the empty road").
 */
function nameMml(_viewer: Stuff, occ: Stuff, color?: PaletteToken): Mml {
  const name = Mml.actor(occ, { form: 'presence', ...(color ? { color } : {}) });
  // ⭐ "Tolla, seated on a bar stool" — the seat is its own link (owner,
  // 2026-11-01). Read from the body's real posture, never authored.
  //
  // ⚠ A SLEEPER's rest is the presence form's to say (organism-sleep W3:
  // `RecognitionLogic.decorate` appends `sleepWhere()` — *asleep on the
  // straw*, *dozing*). Saying it here too read every sleeper twice.
  const asleep = MixinApi.isVitals(occ) && occ.sleepWhere() !== null;
  const rest = !asleep && MixinApi.isPosed(occ) ? occ.currentRest() : null;
  return rest ? Mml.compose`${name}, ${rest.phrase} ${Mml.thing(rest.host)}` : name;
}

/**
 * A collapsed-group line — a targetable handle carrying its MQL seed in a
 * `mudq:` `<link>` so the four client addressability paths (hover →
 * command-bar preview, expand-on-pull, inspection-card drill, verb-time
 * `mqlMany`) have something to resolve. `mudq:` is inert-but-painted in v1
 * (see `message-rendering.md`); the click/preview wiring is the deferred
 * seam. The seed is the human-readable room-scope query (`dwarves in red
 * robes` / `others`); percent-encoding is deferred with the click handler.
 */
function groupHandle(seed: string, label: string): Mml {
  return Mml.link(`mudq:${seed}`, label);
}

/** See {@link SocialApi.composeOccupants}. */
async function composeOccupantsImpl(
  viewer: Stuff,
  occupants: Stuff[],
  roomSize: number,
): Promise<Mml> {
  const level = effectiveLevel(roomSize, verbosityOf(viewer));

  const boosted: Mml[] = [];
  const individual: Mml[] = [];
  const collapsible: Stuff[] = [];

  for (const occ of occupants) {
    // Eager (await) resolution: ruleFor is async (membership rides
    // GroupApi.isMember), but MML toString is sync. v1 renders the
    // occupant block for a single known viewer (look's toSelf, arrival's
    // forceCommand('look')), so we resolve here rather than via a
    // late-bound sync wrapper. Late-binding for a future multi-recipient
    // enter-broadcast is the deferred seam.
    const rule = await ruleForImpl(viewer, occ, {});
    switch (modeFor(level, rule)) {
      case "boosted":
        boosted.push(nameMml(viewer, occ, rule.color));
        break;
      case "individual":
        individual.push(nameMml(viewer, occ));
        break;
      case "grouped":
        collapsible.push(occ);
        break;
      case "hidden":
        break;
    }
  }

  // Similarity-group the collapsible occupants by (species, worn feature).
  // A group needs a shared tuple AND at least two members to read as a
  // count line ("12 dwarves in red robes"); everything else — incomplete
  // tuples and lone occupants — falls to the generic "(N others present)".
  const tupleGroups = new Map<string, Stuff[]>();
  const generic: Stuff[] = [];
  for (const occ of collapsible) {
    const species = speciesNameOf(occ);
    const feature = wornFeatureOf(occ);
    if (species && feature) {
      const key = `${species}␟${feature}`;
      const bucket = tupleGroups.get(key);
      if (bucket) bucket.push(occ);
      else tupleGroups.set(key, [occ]);
    } else {
      generic.push(occ);
    }
  }

  const grouped: Mml[] = [];
  for (const [key, members] of tupleGroups) {
    if (members.length < 2) {
      generic.push(...members);
      continue;
    }
    const sep = key.indexOf("␟");
    const species = key.slice(0, sep);
    const feature = key.slice(sep + 1);
    const plural = GrammarApi.pluralize(members[0]!, species);
    const seed = `${plural} in ${feature}`;
    grouped.push(groupHandle(seed, `${members.length} ${seed}`));
  }
  if (generic.length > 0) {
    const n = generic.length;
    const noun = n === 1 ? "other present" : "others present";
    grouped.push(groupHandle("others", `(${n} ${noun})`));
  }

  return Mml.list([...boosted, ...individual, ...grouped]);
}

/* ── Phase 3: the presence relay + message restyle ───────────────────── */

/**
 * Rate-limiter window (ms) per `(actor, viewer, event)` — a transient,
 * in-memory cadence cap (the `RenownLogic.receptionSeen` precedent;
 * nothing persisted). Cadence is *mechanism*, not a legislated value, so
 * it's a code constant rather than an AppSettings dial. A re-login inside
 * the window is dropped so a flapping connection doesn't spam a viewer.
 */
const PRESENCE_RATE_WINDOW_MS = 60_000;

/**
 * The four player-presence transitions, all gated on having a character
 * in the world (a bare welcome-screen socket and the OAuth layer never
 * reach here). Arrivals (`loggedIn` / `reconnected`) ride a rule's
 * `onConnect` surface; departures (`loggedOut` / `disconnected`) ride
 * `onDisconnect`.
 */
export type PresenceEvent = "loggedIn" | "loggedOut" | "reconnected" | "disconnected";

/** Arrivals ride `onConnect`; everything else is a departure (`onDisconnect`). */
const PRESENCE_ARRIVALS: ReadonlySet<PresenceEvent> = new Set([
  "loggedIn",
  "reconnected",
]);

/** The player-facing verb phrase for each transition (`<name> has <verb>.`). */
const PRESENCE_VERB: Record<PresenceEvent, string> = {
  loggedIn: "entered the game",
  reconnected: "reconnected",
  loggedOut: "left the game",
  disconnected: "disconnected",
};

/**
 * Fan a presence transition out to every online viewer whose first-
 * matching rule (excluding MQL refs — too costly as a notification
 * subject) for the acting player carries a non-silent surface. The frame
 * renders inline in each viewer's message buffer (no separate
 * notification surface), tinted by the rule color.
 *
 * Runs as substrate code (no command context) — the match comes from the
 * *viewer's own* rule list under the viewer's identity, so this never
 * exposes who-policied-whom: the pushed frame carries only the actor ref,
 * event, and color, never the rule list. Cost is `O(online viewers ×
 * rules × isMember)`; the default-silent baseline for non-contacts bounds
 * the fan-out (only bucketed non-silent rules emit).
 */
async function relayPresenceImpl(
  actorPlayerId: string,
  event: PresenceEvent,
  limiter: Map<string, number>,
): Promise<void> {
  const actor = PlayerApi.findAvatarByPlayerId(actorPlayerId);
  if (!actor) return;
  const now = Date.now();
  const isArrival = PRESENCE_ARRIVALS.has(event);
  // Country of origin rides arrivals only (a connection has an origin; a
  // departure doesn't). Resolved once per relay, shared across viewers.
  const country = isArrival ? actor.getConnectionCountry() : undefined;
  const verb = PRESENCE_VERB[event];

  // Online viewers only: a linkdead one hears nothing.
  const viewers = PlayerApi.connectedAvatars();
  // ⭐ Named by the one rule `who` has (`composeRosterRow`): this line is no
  // look at them, so whoever the reader recognizes is named wherever they
  // stand; a stranger, and anybody veiled, reads as a look reads them.
  // ⭐ The frame says no more than its line (sweep-2 D211): the same name, and
  // for somebody veiled no id, in the tag or the payload — an id seen on them
  // bare-faced is their name.
  // Nor where they came from (D233): in a small realm a country is a name.
  const named = (viewer: (typeof viewers)[number]): { line: Mml; actor: SocialNotificationPayload["actor"]; country?: string } => {
    const row = viewer.composeRosterRow(actor as Stuff);
    if (row.veiled) return { line: Mml.text(row.header), actor: { displayName: row.header } };
    return {
      line: Mml.fromMarkup(Mml.actor(actor as Stuff, { label: row.header }).toString(viewer as Stuff & Sensor)),
      actor: { stuffId: (actor as Stuff).stuffId, displayName: row.header },
      ...(country ? { country } : {}),
    };
  };
  // ⚠ Somebody signing out is leaving the world while this is told, and each
  // rule below is awaited: who left, as each viewer knows them, is read now —
  // read later, the line said *something has left the game*.
  const known = new Map<Stuff, ReturnType<typeof named>>();
  if (!isArrival) for (const viewer of viewers) known.set(viewer, named(viewer));
  for (const viewer of viewers) {
    if ((viewer as Stuff) === (actor as Stuff)) continue; // never self-notify
    // ⚠ The rule below is awaited: a viewer who left meanwhile is skipped.
    if (viewer.isDestroyed()) continue;
    // Sandbox (Decision N): rules stay on the registry avatar; delivery
    // follows the ACTIVE body. A parked viewer's wire body is the live
    // delivery target; an unparked viewer delivers to themselves.
    const deliveryBody = SandboxApi.activeBodyFor(viewer.getPlayerId()) ?? viewer;
    if (!deliveryBody.isConnected()) continue;
    const rule = await ruleForImpl(viewer, actor as Stuff, {
      excludeMql: true,
    });
    const surface = isArrival ? rule.onConnect : rule.onDisconnect;
    if (surface === "silent") continue; // muted — nothing surfaces

    // Rate-limit per (actor, viewer, event). Transient; nothing persisted.
    const key = `${actorPlayerId}|${viewerPlayerId(viewer)}|${event}`;
    const last = limiter.get(key);
    if (last !== undefined && now - last < PRESENCE_RATE_WINDOW_MS) continue;
    limiter.set(key, now);

    const who = known.get(viewer) ?? named(viewer);
    const payload: SocialNotificationPayload = {
      kind: "presence",
      event,
      actor: who.actor,
      color: rule.color,
      ...(who.country ? { country: who.country } : {}),
    };
    // Render the viewer's customizable Liquid presence template
    // (`social.presenceFormat`, persisted per-character) over the variable
    // context — `who` is the person as this viewer knows them, `country` is null on departures / unresolved origins so the
    // default "from …" tail elides. A syntactically broken custom template
    // never silences the notice — it falls back to the shipped default.
    const vars = {
      who: who.line,
      action: verb,
      event,
      category: isArrival ? "arrival" : "departure",
      is_arrival: isArrival,
      country: who.country ?? null,
    };
    const template =
      ShellApi.resolveSetting<string>(viewer, "social.presenceFormat") ||
      PRESENCE_FORMAT_DEFAULT;
    let line: Mml;
    try {
      line = ProseApi.format(template, vars);
    } catch {
      line = ProseApi.format(PRESENCE_FORMAT_DEFAULT, vars);
    }
    // Resolve viewer-aware (we're already per-viewer), then tint inline by
    // the rule color (a `<highlight>` wrap when not the neutral default,
    // mirroring `styleMessageForImpl`).
    const resolved = line.toString(viewer as Stuff & Sensor);
    const body =
      rule.color && rule.color !== "neutral"
        ? Mml.fromMarkup(
            `<highlight color="${Mml.escape(rule.color)}">${resolved}</highlight>`,
          )
        : Mml.fromMarkup(resolved);
    // Per-viewer isolation: a single bad recipient (mid-teardown handle,
    // a send that throws) must not deny every other viewer their frame.
    // The scene anchors on the ACTIVE body so a parked viewer's notice
    // lands in their circle session (delivery follows identity).
    try {
      MessageApi.scene(deliveryBody)
        .topic("session.presence")
        .toSelf(body, payload)
        .send();
    } catch {
      // best-effort relay — drop this viewer, continue the scan
    }
  }
}

/**
 * Restyle a matched speaker's already-buffered message body per the
 * viewer's first-matching `onMessage` surface (a *notification* surface,
 * never feed-filtering — the message is never dropped):
 *   - `full`    → wrap the body in a `<highlight>` tinted by the rule color;
 *   - `summary` → (Phase 3b) aggregation has no clean per-recipient hook
 *     yet, so render like `full` for now (the limitation is flagged);
 *   - `silent`  → suppress the *notification* only; the body renders
 *     unchanged (never dropped).
 *
 * MQL refs are excluded (consistent with the presence relay — a message
 * restyle is a notification surface, and MQL refs are not notification
 * subjects). `body.toString(viewer)` materializes the inner per recipient.
 */
async function styleMessageForImpl(
  viewer: Stuff,
  speaker: Stuff,
  body: Mml,
): Promise<Mml> {
  const rule = await ruleForImpl(viewer, speaker, { excludeMql: true });
  if (rule.onMessage === "silent") return body;
  // `full` and `summary` both highlight in the rule color for now.
  return Mml.fromMarkup(
    `<highlight color="${Mml.escape(rule.color)}">` +
      `${body.toString(viewer as Stuff & Sensor)}</highlight>`,
  );
}


/* ────────── what reached a person (forums W3, D8, D13; the inbox build, D1) ────────── */

/**
 * What a producer tells `SocialApi.notice` (the inbox build, D5): which kind
 * of news, the reason row that words it and the facts that row needs. The
 * producer owns the write and has passed its own gates; this decides whether
 * the person is told, and files the entry. It never carries a sentence.
 */
export interface NoticeSpec {
  /** The `news` row's path (`/platform/news/mentions`). */
  kind: string;
  /** The reason row that words it — one of the kind's own `words`. */
  reason: string;
  /** What the row needs: words and numbers. `who` is how the line signed `from` to this reader. */
  facts: Readonly<Record<string, NoticeFact>>;
  /** Who did it — an identity path. ⚠ Asked by the block rule, and never stored when `anonymous` or `veiled`. */
  from?: string;
  /** The line was signed anonymously (`--anon`): the entry carries no `from`. */
  anonymous?: boolean;
  /** The sender wears a disguise that hides who they are: the entry names them as the line did, and carries no `from`, nor the place that is them. */
  veiled?: boolean;
  /** The path it is about; only somebody who may read it is told. */
  place?: string;
  /** The followed thread it is about (its root entry id): one unread entry per thread. */
  thread?: string;
  /** The line's text, flattened with its spoilers folded — the entry keeps its first words. */
  excerpt?: string;
  /** The act that said the channel line it quotes, by which the quote is replaced when that line is taken out. */
  line?: string;
  /** What opens it, run by whoever was told. ⚠ It says no more than the line does. */
  opens?: NoticeOpens;
  /** `false`: told at once only, no entry (`@here`, G6). */
  keep?: boolean;
  /**
   * ⭐ What it tells of, by a name of its own, when the act may be finished more
   * than once: the entry is filed at a key made of it, so a second telling finds
   * it there and tells nobody.
   */
  once?: string;
}

/**
 * What an app tells one person (`SocialApi.notification`; the inbox build,
 * D7): which app, which of the notifications its row declares, and the facts
 * that one's words need. The rest is a message's alone.
 */
export interface NotificationSpec {
  /** The app's row path. */
  app: string;
  /** One of that row's `notifications`. */
  key: string;
  facts: Readonly<Record<string, NoticeFact>>;
  /** The sender's identity path, when a person sent it. ⚠ Asked by the block and ignore rules, and never stored when `veiled`. */
  from?: string;
  /** The sender wears a disguise that hides who they are: the entry names them as `who`, and carries neither `from` nor who else it was for. */
  veiled?: boolean;
  /** How the list names the sender: that person as the recipient knows them, or a business. */
  who?: string;
  /** Everybody else a direct message was for, by identity path; absent when it cannot be answered. */
  cohort?: readonly string[];
  /** The sender's own line already showed it to them (a direct message): filed read, and not told again. */
  shown?: boolean;
}

/**
 * A message the kernel writes for a house, or for whoever posted a run
 * (`SocialApi.message`): who it is from, as the list names them, and the reason
 * row that words it, with its facts.
 */
export interface MessageSpec {
  who: string;
  reason: string;
  facts: Readonly<Record<string, unknown>>;
}

/**
 * A feed's line on its way to a follower's inbox (`SocialApi.forwarded`): the
 * channel's path and its last word, and the line. `shown`: their own screen
 * already said it in full.
 */
export interface ForwardedLine {
  via: string;
  channel: string;
  text: string;
  shown: boolean;
  /** Who said it, when the line names them. */
  from?: string;
  /** The act that said it, by which the copy is replaced when the line is taken out. */
  line?: string;
  /** What it tells of, for a line that may be posted again ({@link NoticeSpec.once}). */
  once?: string;
}

/** What was newly put on the sign-in screen (`SocialApi.onSignInChanged`): the release, and how it reads. */
export interface SignInSpec {
  path: string;
  headline: string;
  alert: boolean;
}

/** What `notifications read` marked, and the entry it named; null for a number the list does not show. */
export type PhoneReadAnswer = { ok: true; marked: number; entry: Notice | null } | null;

/** What a `notify level` or `notify forward` did, or why not: a reason row and what it needs. */
export type ReachAnswer = { ok: true; reason: string; facts: Record<string, string> } | ActRefusal<string, Record<string, string | number>>;

/** `inbox read`'s answer: how many entries were marked, or why none was. */
export type InboxReadAnswer =
  | {
      ok: true;
      /** How many entries were marked; null when all that is unread is alerts, which `all` never reads. */
      marked: number | null;
      /** The security alerts still unread after `all`, when there are any. */
      alertsLeft?: number;
      /** What the entry says in full, when it says more than its line. */
      full?: { line: Mml; text: Mml };
    }
  | ActRefusal<'inbox-no-entry', { which: string }>;

/** An entry and where it is filed — a number or a thread's own key, under the home that keeps it. */
interface Filed {
  path: string;
  notice: Notice;
}

/** The person's own inbox and read marks — asked by the person, of themselves (P2-a). */
const InboxOwnerCallers = SecurityPolicies.AllOf(
  SecurityPolicies.FromMixin("SubjectSubscriberMixin"),
  SecurityPolicies.SelfSubject(0),
);

/** The topic a notice is told under — the person's own inbox, never a broadcast. */
const INBOX_TOPIC = "session.inbox";
/** The kind an entry is filed as. */
const NOTICE_KIND = "notice";
/** The kind a kind of news is shipped as. */
const NEWS_KIND = "news";
/** The kind an account's reading of the sign-in screen is kept as. */
const MARK_KIND = "news-mark";
/** The two lists, each its own folder in a home (`/home/<key>/inbox/<n>`, `…/phone/<n>`; D1). */
const LISTS: readonly NoticeList[] = ["inbox", "phone"];
/** The kinds that name somebody: the counts say how many of the unread do. */
const MENTIONS = "/platform/news/mentions";
const REPLIES = "/platform/news/replies";
/** The kind nobody can turn down, and the other one read from the releases. */
const SECURITY = "/platform/news/security";
const HEADLINES = "/platform/news/headlines";
/** How many entries a list keeps (forums G10). */
const LIST_KEEPS = 500;
/** A read entry older than this drops (forums G10). */
const READ_DROPS_AFTER_MS = 30 * 24 * 60 * 60 * 1000;
/** The longest excerpt an entry keeps, in characters before the ellipsis. */
const EXCERPT_CHARS = 40;

/** Run `step` in a home's turn: a coalesce and a prune read what the last wrote. */
function inHome<T>(home: string, step: () => Promise<T>): Promise<T> {
  return DocumentApi.keptTurns(NOTICE_KIND).run(home, step);
}

/** A spoiler as a kept text holds it: the tag its writer typed. */
const FOLDED = /<spoiler(?: level="(\d)")?>([\s\S]*?)<\/spoiler>/g;

/** Where the room each list has left is remembered. */
function memory(): InboxRegistry {
  return StuffApi.singletonSync("/platform/idea/registry/InboxRegistry", () => new InboxRegistry());
}

/** The player id an avatar identity path names, or null. */
function playerIdOfIdentity(identityPath: string): string | null {
  if (!PlayerApi.isAvatarIdentityPath(identityPath)) return null;
  const id = identityPath.slice(identityPath.lastIndexOf("/") + 1);
  return id || null;
}

/** The loaded body of the person at `identityPath`, if any. */
function loadedAvatar(identityPath: string): Stuff | null {
  const id = playerIdOfIdentity(identityPath);
  return id === null ? null : ((PlayerApi.findAvatarByPlayerId(id) as Stuff | undefined) ?? null);
}

/** The account (a user id) `holder` is played from, or null — a guest has none that keeps anything. */
function accountOf(holder: Stuff): string | null {
  if (!PlayerApi.isAvatarStuff(holder)) return null;
  const user = holder.getUser();
  return user === undefined || user.anonymous ? null : (user._id ?? null);
}

/**
 * The body a person's connections are on now: a holodeck body stands in for the
 * one it left. ⚠ Its connections are asked of it, and its subscriptions are its
 * own; anything else about the person is asked of the body they left, which
 * answers for them while they are inside, and which the boundary lets be asked.
 */
function bodyInUse(body: Stuff): Stuff {
  const worn = PlayerApi.isAvatarStuff(body) ? SandboxApi.activeBodyFor(body.getPlayerId()) : null;
  return worn === null || worn.isDestroyed() ? body : worn;
}

/**
 * ⭐ May the person at `who` read `place` now? A public place, anyone; a
 * private one, asked of their body in the world by the one read rule. ⚠ An
 * absent person fails closed: whether an identity reads a private path with
 * nobody to ask is the person handle's (person-targeting-slate § 3), the
 * rule the follower record already keeps (`SubjectLogic` `readsNow`).
 */
async function readsPlace(who: string, place: string): Promise<boolean> {
  // A direct message is no path: its producer (`CommsMixin`) files a notice
  // only for a person the line REACHED, so its recipient reads it by
  // construction — and `readersOf` would refuse the key as a path.
  if (place.startsWith("dm:")) return true;
  if ((await AccessApi.readersOf(place)).mode === "public") return true;
  const body = loadedAvatar(who);
  return body !== null && (await AccessApi.mayReadAs(body, place));
}

/**
 * ⭐ Does the person at `recipient` block the sender (D8 (1), moderation
 * D9)? Asked of their live body when it is loaded; else of their stored
 * contacts.
 */
async function blocksSender(recipient: string, sender: Stuff | null, senderPath: string): Promise<boolean> {
  const live = loadedAvatar(recipient);
  if (live !== null && sender !== null && MixinApi.isContacts(live)) return live.blocks(sender);
  return storedOn([BLOCKED_LIST], recipient, sender, senderPath);
}

/**
 * Is the sender on one of the lists `labels` in `recipient`'s stored contacts?
 * Matched the way `ContactsMixin.blocks` matches: by any character of the
 * sender's account.
 */
async function storedOn(labels: readonly string[], recipient: string, sender: Stuff | null, senderPath: string): Promise<boolean> {
  const stored = await PersistableApi.storedField(recipient, Mixins.Contacts, "_contacts");
  if (!Array.isArray(stored)) return false;
  const ids = new Set<string>();
  const own = playerIdOfIdentity(senderPath);
  if (own !== null) ids.add(own);
  if (sender !== null && PlayerApi.isAvatarStuff(sender)) {
    for (const id of sender.getUser()?.playerIds ?? []) ids.add(id);
  }
  return (stored as ContactEntry[]).some(
    (e) => labels.includes(e?.label) && e.kind === "avatar" && ids.has(e.playerId),
  );
}

/** A defect in what is stored, said where its author looks — nothing is shown to the reader. */
function sayDefect(path: string, message: string): void {
  void DiagnosticApi.record({ path, message, stack: new Error("notice").stack ?? null }).catch((err: unknown) =>
    console.warn(`SocialLogic: ${message} (${path}); the diagnostic was not kept: ${String(err)}`),
  );
}

/**
 * ⭐⭐ The producer gate's four questions about the row and what was handed
 * over (the inbox build, D6; the Api face already refused a caller that is no
 * module). The row is read at every filing, never cached, and only a row a
 * pack shipped counts: a `news` document somebody saves at a path they hold
 * opens nothing. Throws `SecurityError` naming the question that failed.
 */
async function admittedKind(recipient: string, spec: NoticeSpec, caller: unknown): Promise<NewsKind> {
  const deny = (why: string): never => {
    throw new SecurityError(`SocialApi.notice: ${why}`, { methodName: "notice", policyName: "NewsProducer" });
  };
  const [row] = await newsRows(spec.kind);
  if (row === undefined) return deny(`no pack ships a kind of news at '${spec.kind}'`);
  const kind = new NewsKind(row.getPath(), row.getData());
  if (!kind.getProducers().some((p) => isProducer(p, caller, spec))) {
    return deny(`'${spec.kind}' does not name its caller as a producer under its own root`);
  }
  if (!kind.getWords().includes(spec.reason)) return deny(`'${spec.reason}' is not one of the words of '${spec.kind}'`);
  const isPath = recipient.startsWith("/");
  if (recipient === "" || isPath !== (kind.getScope() === "character")) {
    return deny(`'${spec.kind}' is the ${kind.getScope()}'s, and '${recipient}' names ${isPath ? "a character" : "no character"}`);
  }
  assertFacts(spec.reason, spec.facts);
  return kind;
}

/** An entry keeps words and numbers, never a live thing. */
function assertFacts(reason: string, facts: Readonly<Record<string, unknown>>): void {
  for (const [name, value] of Object.entries(facts)) {
    if (typeof value === "string" || (typeof value === "number" && Number.isFinite(value))) continue;
    throw new TypeError(`the fact '${name}' of '${reason}' is neither words nor a number`);
  }
}

/**
 * Is `caller` the producer an entry names? A module, by its own id. ⭐ A
 * mixin (`/lib/comms/Comms#CommsMixin`) has no id of its own to match — its
 * host's class has — so it is asked by composition, and holds only for a host
 * filing as ITSELF: a person can never file in somebody else's name.
 */
function isProducer(producer: string, caller: unknown, spec: NoticeSpec): boolean {
  const mixin = /#(\w+Mixin)$/.exec(producer)?.[1];
  if (mixin === undefined) return SecurityPolicies.FromModule(producer).allows(caller, null, "notice", []) === true;
  if (SecurityPolicies.FromMixin(mixin).allows(caller, null, "notice", []) !== true) return false;
  const self = (caller as Stuff).getIdentityPath();
  return self !== null && spec.from === self;
}

/** What a stored entry says opens it, or null when it says nothing. */
function opensOf(stored: unknown): NoticeOpens | null {
  const { runs, channel, post } = (stored ?? {}) as Record<string, unknown>;
  if (typeof runs !== "string") return null;
  return {
    runs,
    ...(typeof channel === "string" ? { channel } : {}),
    ...(typeof post === "string" ? { post } : {}),
  };
}

/** A stored entry's data as a notice, or null when it is not one. */
function noticeOf(data: Record<string, unknown>): Notice | null {
  const { n, list, reason, facts, at, readAt } = data;
  if (typeof n !== "number" || typeof at !== "number" || typeof reason !== "string") return null;
  // An inbox entry is of a kind, or came by a feed; a phone entry is an app's.
  if (typeof (list === "phone" ? data.app : (data.kind ?? data.via)) !== "string") return null;
  if (!(LISTS as readonly unknown[]).includes(list)) return null;
  if (typeof facts !== "object" || facts === null || Array.isArray(facts)) return null;
  const record: NoticeRecord = {
    n,
    list: list as NoticeList,
    reason,
    facts: { ...(facts as Record<string, NoticeFact>) },
    at,
  };
  for (const k of ["kind", "app", "key", "who", "account", "from", "place", "via", "line", "thread", "excerpt"] as const) {
    const v = data[k];
    if (typeof v === "string") record[k] = v;
  }
  const opens = opensOf(data.opens);
  if (opens !== null) record.opens = opens;
  if (Array.isArray(data.cohort)) record.cohort = data.cohort.filter((c): c is string => typeof c === "string");
  if (typeof readAt === "number") record.readAt = readAt;
  return new Notice(record);
}

/** Stored documents as entries; one that is not an entry is skipped, and said. */
function filedOf(docs: readonly StoredDocument[]): Filed[] {
  const out: Filed[] = [];
  for (const d of docs) {
    const notice = noticeOf(d.getData());
    if (notice === null) sayDefect(d.getPath(), "a stored notice does not read as one; it is not shown");
    else out.push({ path: d.getPath(), notice });
  }
  return out;
}

/** The first words of a line: whitespace folded, cut at a word with an ellipsis; what a spoiler covers is cut the same way. */
function excerptOf(text: string): string {
  const flat = text.replace(FOLDED, "…").replace(/\s+/g, " ").trim();
  if (flat.length <= EXCERPT_CHARS) return flat;
  const cut = flat.slice(0, EXCERPT_CHARS);
  const space = cut.lastIndexOf(" ");
  return `${(space > EXCERPT_CHARS / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** The records of `kind` whose card says `is` under `key`, found by it (one indexed read). */
function keyed(kind: string, key: "account" | "line", is: string): Promise<StoredDocument[]> {
  return DocumentApi.findKept(kind, key, { eq: is });
}

/** Newest first: by `at`, then by number. */
function newestFirst(a: Filed, b: Filed): number {
  return b.notice.getAt() - a.notice.getAt() || b.notice.getN() - a.notice.getN();
}

/** The home an entry at `path` is filed under (`/home/<key>`). */
function homeOfEntry(path: string): string {
  return path.split("/").slice(0, 3).join("/");
}

/** The folder of one list in `home`. */
function folderOf(home: string, list: NoticeList): string {
  return `${home}/${list}`;
}

/** Re-file one entry with a changed record — at the key it already has. Inside its home's turn. */
async function refile(at: Filed, change: Partial<NoticeRecord>): Promise<void> {
  const record = { ...at.notice.toRecord(), ...change };
  if (record.readAt === undefined) delete record.readAt;
  const home = homeOfEntry(at.path);
  const leaf = at.path.slice(at.path.lastIndexOf("/") + 1);
  await DocumentApi.fileKept(
    NOTICE_KIND,
    /^\d+$/.test(leaf) ? home : folderOf(home, record.list),
    { ...record, wipedWithAccounts: true },
    /^\d+$/.test(leaf) ? { folder: record.list, n: Number(leaf) } : { leaf },
  );
}

/** Read, and past the 30 days a read entry is kept? */
function isStale(notice: Notice, now: number): boolean {
  return !notice.isUnread() && now - notice.getAt() > READ_DROPS_AFTER_MS;
}

/** Whose an entry is, for sharing the list out: the app's, a message's sender's, the feed's, or its kind of news. */
function sourceOf(notice: Notice): string {
  const { app, via, from, who, kind } = notice.toRecord();
  if (app !== undefined && app !== TemplatePaths.messagesApp) return app;
  return via ?? from ?? who ?? kind ?? "";
}

/**
 * ⭐ Which of `kept` (newest first) goes when its list is over: the oldest one
 * read; and with none read, the oldest of whichever source holds the most, so
 * that no app and no sender pushes out what somebody else said unread.
 */
function firstToGo(kept: readonly Filed[]): Filed | undefined {
  const read = kept.filter((f) => !f.notice.isUnread()).at(-1);
  if (read !== undefined) return read;
  const held = new Map<string, number>();
  for (const f of kept) held.set(sourceOf(f.notice), (held.get(sourceOf(f.notice)) ?? 0) + 1);
  const most = Math.max(...held.values());
  return kept.filter((f) => held.get(sourceOf(f.notice)) === most).at(-1);
}

/**
 * ⭐ One list of a home, newest first, kept to its bounds (forums G10): no read
 * entry older than 30 days, and at most 500 in all ({@link firstToGo}). Inside
 * the home's turn.
 */
async function keptToBounds(home: string, list: NoticeList): Promise<Filed[]> {
  const now = Date.now();
  const all = filedOf(await DocumentApi.listKept(NOTICE_KIND, folderOf(home, list))).sort(newestFirst);
  const gone = all.filter((f) => isStale(f.notice, now));
  let kept = all.filter((f) => !gone.includes(f));
  while (kept.length > LIST_KEEPS) {
    const out = firstToGo(kept)!;
    gone.push(out);
    kept = kept.filter((f) => f !== out);
  }
  for (const f of gone) await DocumentApi.deleteKept(NOTICE_KIND, f.path);
  memory().setRoom(folderOf(home, list), LIST_KEEPS - kept.length);
  return kept;
}

/** {@link keptToBounds}, in the home's turn. */
function listIn(home: string, list: NoticeList): Promise<Filed[]> {
  return inHome(home, () => keptToBounds(home, list));
}

/**
 * An entry was just added to a list, at `n` when it is numbered: keep it to its
 * bounds, whoever is or is not there to read it. Inside the home's turn. ⭐ The
 * list is read only when it could be over: one whose numbers have not reached
 * the bound is not, and one read before says how many more it takes.
 */
async function madeRoom(home: string, list: NoticeList, n: number | null): Promise<void> {
  const folder = folderOf(home, list);
  const room = memory().getRoom(folder);
  if (room !== undefined && room > 0) memory().setRoom(folder, room - 1);
  else if (room !== undefined || (n !== null && n > LIST_KEEPS)) await keptToBounds(home, list);
}

/**
 * ⭐ An account's entries (D3): found by the account's key, whichever of its
 * homes they are filed under. A read one past its 30 days goes, in the turn
 * of the home that keeps it.
 */
async function accountEntries(account: string): Promise<Filed[]> {
  const now = Date.now();
  const kept: Filed[] = [];
  for (const f of filedOf(await keyed(NOTICE_KIND, "account", account))) {
    if (!isStale(f.notice, now)) kept.push(f);
    else await inHome(homeOfEntry(f.path), () => DocumentApi.deleteKept(NOTICE_KIND, f.path));
  }
  return kept;
}

/** The apps running on `holder`'s line, by row path. */
function hostedApps(holder: Stuff | null): Map<string, App> {
  const out = new Map<string, App>();
  if (holder === null || !MixinApi.isAetherHost(holder)) return out;
  for (const app of holder.getHostedApps()) {
    const at = app.getTemplatePath();
    if (at !== null && app instanceof App) out.set(at, app);
  }
  return out;
}

/**
 * What the apps told the person whose home this is, newest first: all of it,
 * or one app's. The one list the phone and `messages` read (D1, D8).
 */
async function phoneEntries(home: string, app: string | null): Promise<Filed[]> {
  const all = await listIn(home, "phone");
  return app === null ? all : all.filter((f) => f.notice.getApp() === app);
}

/**
 * Everything `holder` was told: their own inbox, their account's entries, and
 * ⭐ what an app they forward has said since they forwarded it (D2). A
 * forwarded entry is the phone's own document, shown in both lists: read in
 * either, it is read. Newest first.
 */
async function inboxEntries(holder: Stuff): Promise<Filed[]> {
  const home = ParcelApi.homePathFor(holder.getIdentityPath());
  if (home === null) return [];
  const account = accountOf(holder);
  const apps = hostedApps(holder);
  const forwards = [...apps.values()].some((a) => a.isForwarded());
  const [own, shared, phone] = await Promise.all([
    listIn(home, "inbox"),
    account === null ? Promise.resolve([]) : accountEntries(account),
    forwards ? phoneEntries(home, null) : Promise.resolve([]),
  ]);
  const here = new Set(own.map((f) => f.path));
  const forwarded = phone.filter((f) => apps.get(f.notice.getApp() ?? "")?.isForwarded(f.notice.getAt()) === true);
  return [...own, ...shared.filter((f) => !here.has(f.path)), ...forwarded].sort(newestFirst);
}

/** The name `holder` knows `person` by, whichever side of a circle asks, or null. */
function knownTo(holder: Stuff, person: string): string | null {
  return MixinApi.isBeliefStore(holder) ? SecurityApi.projectAcross(holder, undefined, () => holder.knownNameOf(person)) : null;
}

/**
 * The entries as `holder` reads them, each worded by its row (D5). ⭐ A
 * sender is named as the owner knows them NOW: an entry filed while they
 * were away signed them as a stranger would see them, and a line signed with
 * a name (`from` present) names whoever knows them by it; ⭐ one signed under a
 * hood has no `from`, and nothing kept says whose it was (sweep-2 D211). An entry whose row
 * is gone is left out and said, never shown blank.
 */
async function worded(holder: Stuff | null, entries: readonly Filed[]): Promise<Filed[]> {
  const out: Filed[] = [];
  for (const f of entries) {
    const record = f.notice.toRecord();
    const name = record.from !== undefined && holder !== null ? knownTo(holder, record.from) : null;
    if (name) {
      const known = `${name.charAt(0).toUpperCase()}${name.slice(1)}`;
      if (record.who !== undefined) record.who = known;
      if (record.facts.who !== undefined) record.facts = { ...record.facts, who: known };
    }
    const words = await wordsOf(record);
    if (words === null) sayDefect(f.path, `no reason row '${record.reason}' words this notice; it is not shown`);
    else out.push({ path: f.path, notice: new Notice(record, words.line) });
  }
  return out;
}

/** A stored fact as it is worded: a spoiler its writer folded is folded again, everything else plain text. */
function factShown(fact: NoticeFact): NoticeFact | Mml {
  if (typeof fact !== "string" || fact.search(FOLDED) < 0) return fact;
  let out = "";
  let at = 0;
  for (const m of fact.matchAll(FOLDED)) {
    out += Mml.escape(fact.slice(at, m.index)) + Mml.spoiler(Math.min(3, Number(m[1] ?? 1)) as 0 | 1 | 2 | 3, m[2]!).toString();
    at = m.index + m[0].length;
  }
  return Mml.fromMarkup(out + Mml.escape(fact.slice(at)));
}

/** What `record`'s row says, for its facts; null when no row words it. */
function wordsOf(record: NoticeRecord): Promise<{ line: Mml; topic: string } | null> {
  return CommandApi.wordReason(record.reason, Object.fromEntries(Object.entries(record.facts).map(([k, v]) => [k, factShown(v)])));
}

/* ── the sign-in screen's releases (the inbox build, D4) ── */

/** How far an account has read of the sign-in screen: one record, found by its account. */
interface NewsMark {
  /** The newest headline it was shown, by when it was put on the screen. */
  headlinesSeenAt: number;
  /** The alerts it has read, by path. */
  alertsRead: string[];
}

/** Where `account`'s mark is, and what it says; one that is not there yet has seen nothing. */
async function markOf(account: string): Promise<{ path: string | null; mark: NewsMark }> {
  const [doc] = await keyed(MARK_KIND, "account", account);
  const data = doc?.getData() ?? {};
  return {
    path: doc?.getPath() ?? null,
    mark: {
      headlinesSeenAt: typeof data.headlinesSeenAt === "number" ? data.headlinesSeenAt : 0,
      alertsRead: Array.isArray(data.alertsRead) ? data.alertsRead.filter((p): p is string => typeof p === "string") : [],
    },
  };
}

/** Move `account`'s mark on: one record, read and written in its own turn. */
function moveMark(account: string, to: { headlinesSeenAt?: number; alertRead?: string }): Promise<void> {
  return DocumentApi.keptTurns(MARK_KIND).run(account, async () => {
    const { path, mark } = await markOf(account);
    const at = path ?? (await accountHome(account))?.home;
    if (at === undefined) return sayDefect(SECURITY, `account '${account}' has no character to keep what it has read`);
    const next = {
      account,
      headlinesSeenAt: Math.max(mark.headlinesSeenAt, to.headlinesSeenAt ?? 0),
      alertsRead: [...new Set([...mark.alertsRead, ...(to.alertRead !== undefined ? [to.alertRead] : [])])],
      wipedWithAccounts: true,
    };
    await DocumentApi.fileKept(MARK_KIND, path === null ? at : homeOfEntry(path), next, { leaf: MARK_KIND });
  });
}

/**
 * ⭐ What of the sign-in screen `holder`'s account is still owed, newest
 * first: the alerts nobody has read on any of its characters, and the
 * headlines put up since it was last shown one. Never one older than the
 * account: a newcomer is told what happens from now on. Read from the releases
 * at every asking, so nothing is written for anybody when one goes out.
 */
async function owedReleases(holder: Stuff): Promise<{ alerts: Release[]; headlines: Release[] }> {
  const account = accountOf(holder);
  const since = PlayerApi.isAvatarStuff(holder) ? holder.getUser()?.createdAt.getTime() : undefined;
  if (account === null || since === undefined) return { alerts: [], headlines: [] };
  const up = PressApi.onSignIn().filter((r) => (r.getSignInSinceMs() ?? 0) >= since);
  if (up.length === 0) return { alerts: [], headlines: [] };
  const { mark } = await markOf(account);
  return {
    alerts: up.filter((r) => r.isAlert() && !mark.alertsRead.includes(r.getPath())),
    headlines: up.filter((r) => !r.isAlert() && (r.getSignInSinceMs() ?? 0) > mark.headlinesSeenAt),
  };
}

/** An unread alert as an entry: it heads the list, and is nobody's document but the release's. */
function alertEntry(release: Release): Filed {
  return {
    path: release.getPath(),
    notice: new Notice({
      n: 0,
      list: "inbox",
      kind: SECURITY,
      reason: "security-alert",
      facts: { headline: Mml.flatten(release.getHeadline()) },
      at: release.getSignInSinceMs() ?? 0,
    }),
  };
}

/** The alerts last printed to `holder`, by number ({@link SubjectSubscriber.getAlertsPrinted}). */
function printedTo(holder: Stuff): readonly string[] {
  return MixinApi.isSubjectSubscriber(holder) ? holder.getAlertsPrinted() : [];
}

/** They were printed to `holder` again. */
function notePrinted(holder: Stuff, alerts: readonly string[]): void {
  if (MixinApi.isSubjectSubscriber(holder)) holder.setAlertsPrinted(alerts);
}

/** Is `person` coming in now? What is filed for them then waits, and is told with the rest. */
function isArriving(person: Stuff): boolean {
  const body = bodyInUse(person);
  return MixinApi.isHasInteractive(body) && [...body.getInteractives()].some((i) => i.getArrival() === "gathering");
}

/**
 * ⭐ The number each of the `unread` alerts has for `holder`, by path: those last
 * printed to them first, a read one included until they list their inbox again,
 * then what came since.
 */
function alertOrder(holder: Stuff, unread: readonly Release[]): string[] {
  return [...new Set([...printedTo(holder), ...unread.map((r) => r.getPath())])];
}

/**
 * The inbox as it is listed and numbered: the alerts still unread, then
 * everything else, newest first. `freshly`: it is being printed whole, so its
 * numbers start again from what is there now.
 */
async function listedInbox(holder: Stuff, freshly = false): Promise<{ n: number; at: Filed }[]> {
  const [{ alerts }, entries] = await Promise.all([owedReleases(holder), inboxEntries(holder)]);
  if (freshly) {
    const before = printedTo(holder).length;
    notePrinted(holder, alerts.map((r) => r.getPath()));
    // The card, if it is open, shows the same numbers.
    if (before > alerts.length) SubscriptionApi.poke(SUBSCRIPTION_SOURCES.notifications, holder);
  }
  const order = alertOrder(holder, alerts);
  const [first, rest] = await Promise.all([worded(holder, alerts.map(alertEntry)), worded(holder, entries)]);
  return [
    ...first.map((at) => ({ n: order.indexOf(at.path) + 1, at })).sort((a, b) => a.n - b.n),
    ...rest.map((at, i) => ({ n: order.length + i + 1, at })),
  ];
}

/** See {@link SocialLogic.onSignInChanged}. */
async function onSignInChangedImpl(added: SignInSpec | null, alertsMoved: boolean): Promise<void> {
  await orElse("the sign-in screen's news was not told", added?.alert === false ? HEADLINES : SECURITY, async () => {
    const playing = (PlayerApi.connectedAvatars() as Stuff[]).filter((b) => keptIdentity(b) !== null);
    if (added !== null) {
      const kind = (await newsKinds()).find((k) => k.getPath() === (added.alert ? SECURITY : HEADLINES));
      const said = await wordedLine(added.alert ? "security-alert" : "arrival-headline", { headline: added.headline });
      if (kind !== undefined && said !== null) {
        // By its path, not a number: it opens this alert whatever has come since.
        const opens = { runs: added.alert ? `inbox read ${added.path}` : "press" };
        for (const body of listeners({ bodies: playing }, kind)) say(body, kind, said.line, opens);
      }
    }
    if (alertsMoved) await pokeInboxes(playing);
  }, undefined);
}

/** What the inbox subscription shows `holder`: unread in each list, and how many name them. */
async function inboxStateFor(holder: Stuff): Promise<InboxState> {
  const home = ParcelApi.homePathFor(holder.getIdentityPath());
  if (home === null) return { unread: 0, mentions: 0, phone: 0, total: 0, alerts: 0 };
  const [inbox, phone, { alerts }] = await Promise.all([inboxEntries(holder), phoneEntries(home, null), owedReleases(holder)]);
  const unread = inbox.filter((f) => f.notice.isUnread());
  const waiting = phone.filter((f) => f.notice.isUnread());
  return {
    unread: unread.length + alerts.length,
    mentions: unread.filter((f) => f.notice.getKind() === MENTIONS || f.notice.getKind() === REPLIES).length,
    phone: waiting.length,
    // A forwarded entry is in both lists, and is one thing unread.
    total: new Set([...unread, ...waiting].map((f) => f.path)).size + alerts.length,
    alerts: alerts.length,
  };
}

/**
 * Tell each of `bodies` its inbox subscription's new state, and its open card to
 * read again. ⭐ The subscription is on the body they are in, and shows what that
 * body shows, read where it stands: reading a list also drops what is past it. Each by itself: one that fails stops nobody else's.
 */
async function pokeInboxes(bodies: readonly Stuff[]): Promise<void> {
  for (const body of bodies) {
    const holder = bodyInUse(body);
    await orElse("an inbox's counts were not sent", body.getIdentityPath() ?? body.stuffId, async () => {
      SubscriptionApi.poke(SUBSCRIPTION_SOURCES.notifications, holder);
      // As the logic it is: the lists are read through doors open to it alone.
      const state = await SecurityApi.atReceiver(holder, () => inboxStateFor(holder), ExecutionContextApi.getCurrentTarget());
      SubscriptionApi.poke(SUBSCRIPTION_SOURCES.inbox, holder, state);
    }, undefined);
  }
}

/** Whose home an entry is filed under, and who is in the world to be told. */
interface Recipient {
  identity: string;
  home: string;
  account: string | null;
  bodies: Stuff[];
}

/**
 * Whom `recipient` names: a character by identity path, or an account by
 * user id. ⭐ An account's entry is filed under its Compact character's home
 * (D3) and told to every body the account has in the world. Null when
 * nothing can be filed: an NPC and a guest keep no list; an account with no
 * character has no home, which is said aloud.
 */
async function recipientOf(recipient: string, kind: NewsKind): Promise<Recipient | null> {
  if (kind.getScope() === "character") {
    // An NPC reads no inbox: a mention of one renders and tells nobody.
    if (!PlayerApi.isAvatarIdentityPath(recipient)) return null;
    const home = ParcelApi.homePathFor(recipient);
    const body = loadedAvatar(recipient);
    return home === null ? null : { identity: recipient, home, account: null, bodies: body === null ? [] : [body] };
  }
  const keeper = await accountHome(recipient);
  if (keeper === null) {
    sayDefect(kind.getPath(), `account '${recipient}' has no character to keep its news; it was not filed`);
    return null;
  }
  return { ...keeper, account: recipient, bodies: PlayerApi.avatarsOfUser(recipient) };
}

/** The home that keeps an account's records: its Compact character's (D3). Null for an account with no character. */
async function accountHome(account: string): Promise<{ identity: string; home: string } | null> {
  const compact = (await User.findById<User>(account))?.compactCharacterId() ?? null;
  const identity = compact === null ? null : `${AVATAR_IDENTITY_PREFIX}${compact}`;
  const home = identity === null ? null : ParcelApi.homePathFor(identity);
  return identity === null || home === null ? null : { identity, home };
}

/**
 * File one entry in a list, in its home's turn. ⭐ One that is told `once` is
 * filed at its own key, and null is the answer when it is there already.
 */
async function fileEntry(to: Recipient, record: Omit<NoticeRecord, "n">, once?: string): Promise<Filed | null> {
  const { home } = to;
  return inHome(home, async () => {
    if (once !== undefined) {
      const folder = folderOf(home, record.list);
      // A digest: the key is in the entry's path, which must say no more than its line.
      const leaf = `once-${createHash("sha256").update(once).digest("hex").slice(0, 24)}`;
      const path = `${folder}/${leaf}`;
      if ((await DocumentApi.readKept(NOTICE_KIND, path)) !== null) return null;
      await DocumentApi.fileKept(NOTICE_KIND, folder, { ...record, n: 0, wipedWithAccounts: true }, { leaf });
      await madeRoom(home, record.list, null);
      return { path, notice: new Notice({ ...record, n: 0 }) };
    }
    if (record.thread !== undefined) {
      // ⭐ One unread entry per followed thread (forums D8 (3)), at its own
      // key and read by it, never by listing: stamped while unread, opened
      // again once read.
      const leaf = `thread-${record.thread}`;
      const path = `${folderOf(home, record.list)}/${leaf}`;
      const prior = await DocumentApi.readKept(NOTICE_KIND, path);
      const open = prior === null ? null : noticeOf(prior.getData());
      if (open !== null && open.isUnread()) {
        await refile({ path, notice: open }, { at: record.at });
        return { path, notice: new Notice({ ...open.toRecord(), at: record.at }) };
      }
      await DocumentApi.fileKept(
        NOTICE_KIND,
        folderOf(home, record.list),
        { ...record, n: 0, wipedWithAccounts: true },
        { leaf },
      );
      if (prior === null) await madeRoom(home, record.list, null);
      return { path, notice: new Notice({ ...record, n: 0 }) };
    }
    const { path, n } = await DocumentApi.fileKept(NOTICE_KIND, home, { ...record, wipedWithAccounts: true }, {
      folder: record.list,
      n: "next",
    });
    await madeRoom(home, record.list, n);
    return { path, notice: new Notice({ ...record, n: n ?? 0 }) };
  });
}

/** Filed as read, since it was about to be shown, and it was not: it waits after all. */
async function waitsAfterAll({ path }: Filed): Promise<void> {
  await inHome(homeOfEntry(path), async () => {
    const doc = await DocumentApi.readKept(NOTICE_KIND, path);
    const now = doc === null ? null : noticeOf(doc.getData());
    if (now !== null) await refile({ path, notice: now }, { readAt: undefined });
  });
}

/**
 * Do `work`; what goes wrong with it is kept as a diagnostic about `where`,
 * and the caller goes on with `otherwise`: an act that is done is not undone
 * because word of it could not be kept, nor a sign-in stopped by one list.
 */
async function orElse<T>(what: string, where: string, work: () => Promise<T>, otherwise: T): Promise<T> {
  try {
    return await work();
  } catch (err) {
    void DiagnosticApi.record(DiagnosticApi.failure(what, where, err)).catch((lost: unknown) =>
      console.warn(`SocialLogic: ${what} (${where}), and that was not kept`, lost),
    );
    return otherwise;
  }
}

/**
 * ⭐ Word on its way to somebody, whichever side of a circle it comes from: a
 * person is told, and has it kept, by the body of record, so the work is done
 * in the field, where that body is, and with no more reach than that. What is
 * handed over is words, paths and numbers, from the modules the Api's doors name.
 * ⛔ A function, never a method: it runs what it is given, on that side and as
 * the logic, and a method can be called by whoever finds the logic.
 */
function across(logic: SocialLogic, tell: () => Promise<void>): Promise<void> {
  return SecurityApi.atReceiver(null, tell, logic);
}

/** See {@link SocialLogic.notice}. */
async function noticeImpl(recipient: string, spec: NoticeSpec, caller: unknown): Promise<void> {
  const kind = await admittedKind(recipient, spec, caller);
  await orElse("a notice was not filed", kind.getPath(), () => fileNotice(recipient, spec, kind), undefined);
}

/** Whom an admitted notice reaches, and its filing. */
async function fileNotice(recipient: string, spec: NoticeSpec, kind: NewsKind): Promise<void> {
  if (recipient === spec.from) return;
  const to = await recipientOf(recipient, kind);
  if (to === null) return;
  if (spec.from !== undefined) {
    const sender = StuffApi.findByIdentityPath(spec.from)[0] ?? null;
    if (await blocksSender(to.identity, sender, spec.from)) return;
  }
  // ⭐ A notice carries the place, its name and an excerpt: only a reader
  // of the place is told (the forums /finalize audit — a mention in a
  // private board or channel told someone who could not read it).
  if (spec.place !== undefined && !(await readsPlace(to.identity, spec.place))) return;
  const record: Omit<NoticeRecord, "n"> = {
    list: "inbox",
    kind: kind.getPath(),
    reason: spec.reason,
    facts: { ...spec.facts },
    ...(to.account !== null ? { account: to.account } : {}),
    ...(spec.from !== undefined && spec.anonymous !== true && spec.veiled !== true ? { from: spec.from } : {}),
    // A direct message's place is its sender.
    ...(spec.place !== undefined && !(spec.veiled === true && spec.place.startsWith("dm:")) ? { place: spec.place } : {}),
    ...(spec.thread !== undefined ? { thread: spec.thread } : {}),
    ...(spec.excerpt !== undefined ? { excerpt: excerptOf(spec.excerpt) } : {}),
    ...(spec.line !== undefined ? { line: spec.line } : {}),
    ...(spec.opens !== undefined ? { opens: { ...spec.opens } } : {}),
    at: Date.now(),
  };
  const listening = listeners(to, kind);
  // ⭐ A line shown in full as it comes has been read; a kind that is counted
  // names something to go and look at, so it waits all the same.
  if (listening.length > 0 && kind.getAtArrival() === "line") record.readAt = record.at;
  const filed = spec.keep === false ? { path: "", notice: new Notice({ ...record, n: 0 }) } : await fileEntry(to, record, spec.once);
  if (filed === null) return;
  const told = await tellNow(listening, kind, filed.notice);
  if (!told && record.readAt !== undefined && spec.keep !== false) await waitsAfterAll(filed);
  if (spec.keep !== false) await pokeInboxes(to.bodies);
}

/**
 * Who hears news of `kind` as it comes: each body somebody plays, unless they
 * keep the kind quiet (D13), or are coming in now and are about to be told.
 * ⭐ Somebody inside a circle is asked by the body they left: it answers for
 * them, and what it is sent reaches the one they wear. One who cannot be asked
 * is said, and hears nothing; everybody else does.
 */
function listeners(to: Pick<Recipient, 'bodies'>, kind: NewsKind): (Stuff & Sensor)[] {
  return to.bodies.filter((b): b is Stuff & Sensor & HasInteractive => {
    try {
      return MixinApi.isSensor(b) && MixinApi.isHasInteractive(b) && b.isAttended() && !isArriving(b) && levelFor(b, kind) !== "quiet";
    } catch (err) {
      void DiagnosticApi.record(DiagnosticApi.failure("whether they are told as it comes was not read", b.getIdentityPath(), err)).catch((lost: unknown) =>
        console.warn(`SocialLogic: whether ${b.getIdentityPath()} is told as it comes was not read, and that was not kept`, lost),
      );
      return false;
    }
  });
}

/** Say `line` to `body` as its person set `kind`, clicking which runs `opens`. One it cannot be said to stops nobody else's. Was it said? */
function say(body: Stuff & Sensor, kind: NewsKind, line: Mml, opens: NoticeOpens): boolean {
  try {
    MessageApi.scene(body).topic(INBOX_TOPIC).tags(noticeTags(levelFor(body, kind))).toSelf(line).payload({ opens }).send();
    return true;
  } catch (err) {
    void DiagnosticApi.record(DiagnosticApi.failure("news was not told as it came", body.getIdentityPath(), err)).catch((lost: unknown) =>
      console.warn(`SocialLogic: news was not told to ${body.getIdentityPath()} as it came, and that was not kept`, lost),
    );
    return false;
  }
}

/**
 * Tell each of them at once, as its person set the kind. In the producer's own words for this
 * reader — a fact filed a moment ago is as the line signed it. Did any of them hear it?
 */
async function tellNow(listening: readonly (Stuff & Sensor)[], kind: NewsKind, notice: Notice): Promise<boolean> {
  if (listening.length === 0) return false;
  const record = notice.toRecord();
  const words = await wordsOf(record);
  if (words === null) {
    sayDefect(kind.getPath(), `no reason row '${record.reason}' words this notice; nobody was told`);
    return false;
  }
  const line = notice.wordedAs(words.line).sentence();
  return listening.map((body) => say(body, kind, line, record.opens ?? { runs: "inbox" })).includes(true);
}

/**
 * See {@link SocialLogic.forwarded}. Only a line of the channel's own words is
 * kept, with the feed it came by; whoever blocks or ignores who said it is
 * sent nothing, as they would not have been told.
 */
async function forwardedImpl(identity: string, line: ForwardedLine): Promise<void> {
  const home = PlayerApi.isAvatarIdentityPath(identity) ? ParcelApi.homePathFor(identity) : null;
  if (home === null) return;
  await orElse("a feed's line was not forwarded", line.via, async () => {
    const body = loadedAvatar(identity);
    if (line.from !== undefined && (await unheard(identity, body, line.from))) return;
    const at = Date.now();
    await fileEntry(
      { identity, home, account: null, bodies: body === null ? [] : [body] },
      {
        list: "inbox",
        via: line.via,
        reason: "feed-forwarded",
        facts: { channel: line.channel, text: line.text },
        opens: { runs: `chat history ${line.via}`, channel: line.via },
        ...(line.from !== undefined ? { from: line.from } : {}),
        ...(line.line !== undefined ? { line: line.line } : {}),
        at,
        ...(line.shown ? { readAt: at } : {}),
      },
      line.once,
    );
    if (body !== null) await pokeInboxes([body]);
  }, undefined);
}

/** See {@link SocialLogic.retractLine}. */
async function retractLineImpl(line: string, body: string): Promise<void> {
  if (line === "") return;
  const words = Mml.stripTags(body);
  await orElse("the copies of a line taken out were not replaced", line, async () => {
    const homes = new Set<string>();
    for (const { path } of filedOf(await keyed(NOTICE_KIND, "line", line))) {
      await inHome(homeOfEntry(path), async () => {
        // Read again inside the turn: it may have been read or dropped since.
        const doc = await DocumentApi.readKept(NOTICE_KIND, path);
        const notice = doc === null ? null : noticeOf(doc.getData());
        if (notice === null) return;
        const { facts, excerpt } = notice.toRecord();
        await refile(
          { path, notice },
          {
            ...(facts.text !== undefined ? { facts: { ...facts, text: words } } : {}),
            ...(excerpt !== undefined ? { excerpt: words } : {}),
          },
        );
        homes.add(homeOfEntry(path));
      });
    }
    await pokeInboxes([...homes].flatMap((h) => PlayerApi.findAvatarByPlayerId(h.slice(h.lastIndexOf("/") + 1)) ?? []));
  }, undefined);
}

/** Would the person at `identity` not hear the one at `from`: they block them, or `body` ignores them? */
async function unheard(identity: string, body: Stuff | null, from: string): Promise<boolean> {
  const sender = StuffApi.findByIdentityPath(from)[0] ?? null;
  if (await blocksSender(identity, sender, from)) return true;
  // An ignored sender's line is dropped before anything asks about it, and
  // is not kept either: nobody is told they were ignored.
  if (body === null) return storedOn([IGNORED_LIST], identity, sender, from);
  return sender !== null && body !== null && MixinApi.isContacts(body) && body.ignores(sender);
}

/** One thing that waits on a person, worded, and the command that opens it. */
export interface Waiting {
  line: Mml;
  runs: string;
}

/** What `inbox` shows: what waits on the person until it is done, and what they were told, newest first. */
export interface InboxRead {
  waiting: Waiting[];
  entries: Notice[];
}

/** What waits on `holder`, asked before their list is read: a case it closes is news in it. */
async function waitingIn(holder: Stuff): Promise<Waiting[]> {
  return keptIdentity(holder) === null ? [] : waitingOn(holder, accountOf(holder));
}

/** See {@link SocialLogic.inboxOf}. */
async function inboxOfImpl(holder: Stuff): Promise<InboxRead> {
  const waiting = await waitingIn(holder);
  return { waiting, entries: (await listedInbox(holder, true)).map((l) => l.at.notice) };
}

/** An entry as the card shows it, numbered as its list is. */
function rowOf(holder: Stuff, entry: Notice, n: number, list: "inbox" | "notifications", apps: Map<string, App>): NoticeRow {
  const viewer = MixinApi.isSensor(holder) ? holder : undefined;
  const { opens, app, excerpt } = entry.toRecord();
  const from = app === undefined ? null : (apps.get(app) ?? null);
  const runs = from === null ? null : runsOf(from, entry);
  // A message read by its number is said whole: running its list after it would say it again.
  const said = list === "notifications" && entry.getSender() !== null;
  const about = said ? null : (opens ?? (runs === null ? null : { runs }));
  return {
    n,
    ...(app !== undefined ? { app: MixinApi.isHasLine(holder) ? holder.nameOf(app) : app } : {}),
    text: (app === undefined ? entry.line() : entry.signedLine()).toString(viewer),
    ...(excerpt !== undefined ? { excerpt } : {}),
    at: entry.getAt(),
    unread: entry.isUnread(),
    ...(entry.getKind() === SECURITY ? { alert: true as const } : {}),
    reads: `${list} read ${n}`,
    ...(about !== null ? { opens: about } : {}),
  };
}

/** See {@link SocialLogic.notificationsCard}. */
async function notificationsCardImpl(holder: Stuff, shows: "inbox" | "phone"): Promise<NotificationsAnswer> {
  const viewer = MixinApi.isSensor(holder) ? holder : undefined;
  const apps = hostedApps(holder);
  const waiting = await waitingIn(holder);
  const listed = await listedInbox(holder);
  const screen: HomeScreen = MixinApi.isHasLine(holder) ? await holder.homeScreen() : { entries: [], apps: [] };
  const identity = holder.getIdentityPath();
  const home = identity === null ? null : ParcelApi.homePathFor(identity);
  const unread = new Map<string, number>();
  for (const f of home === null ? [] : await phoneEntries(home, null)) {
    const app = f.notice.getApp() ?? "";
    if (f.notice.isUnread()) unread.set(app, (unread.get(app) ?? 0) + 1);
  }
  return {
    shows,
    inbox: {
      waiting: waiting.map((w) => ({ text: w.line.toString(viewer), runs: w.runs })),
      entries: listed.map(({ n, at }) => rowOf(holder, at.notice, n, "inbox", apps)),
      readsAll: "inbox read all",
    },
    phone: {
      ...(screen.heading !== undefined ? { heading: screen.heading } : {}),
      ...(screen.refusal !== undefined ? { refusal: screen.refusal.toString(viewer) } : {}),
      entries: screen.entries.map((e, i) => rowOf(holder, e, i + 1, "notifications", apps)),
      readsAll: "notifications read all",
      apps: screen.apps.map(({ path, ...tile }) => ({ ...tile, unread: unread.get(path) ?? 0 })),
      more: "apps",
    },
  };
}

/** Mark each of `targets` read, in the turn of the home that keeps it. */
async function markRead(targets: readonly Filed[]): Promise<void> {
  const readAt = Date.now();
  for (const at of targets) {
    if (!at.notice.isUnread()) continue;
    // Read again inside the turn: a thread's entry may have been stamped since.
    await inHome(homeOfEntry(at.path), async () => {
      const doc = await DocumentApi.readKept(NOTICE_KIND, at.path);
      const now = doc === null ? null : noticeOf(doc.getData());
      if (now !== null && now.isUnread()) await refile({ path: at.path, notice: now }, { readAt });
    });
  }
}

/** The number `which` is, or undefined: a listing's count from 1 (G8). */
function numberIn(which: string): number | undefined {
  return /^[1-9]\d*$/.test(which) ? Number(which) : undefined;
}

/** See {@link SocialLogic.markInboxRead}. */
async function markInboxReadImpl(holder: Stuff, which: string): Promise<InboxReadAnswer> {
  let targets: Filed[];
  let alertsLeft = 0;
  if (which === "all") {
    targets = (await inboxEntries(holder)).filter((f) => f.notice.isUnread());
    // What protects an account is read one at a time, by its number.
    alertsLeft = (await owedReleases(holder)).alerts.length;
  } else {
    // An alert's own line names it by its path; its number is held while the list it was printed in is in front of them.
    const n = numberIn(which);
    const alert = n === undefined ? which : alertOrder(holder, (await owedReleases(holder)).alerts)[n - 1];
    if (alert !== undefined) return readAlert(holder, alert, which);
    const entry = (await listedInbox(holder)).find((l) => l.n === n)?.at;
    if (entry === undefined) return { ok: false, reason: "inbox-no-entry", facts: { which } };
    targets = [entry];
  }
  await markRead(targets);
  // An account's entry read here is read on every character it is shown to.
  const account = targets.some((f) => f.notice.toRecord().account !== undefined) ? accountOf(holder) : null;
  await pokeInboxes(account === null ? [holder] : PlayerApi.avatarsOfUser(account));
  return {
    ok: true,
    marked: targets.length === 0 && alertsLeft > 0 ? null : targets.length,
    ...(alertsLeft > 0 ? { alertsLeft } : {}),
  };
}

/** Read the alert at `path`: its text, and the mark that clears it on every character of the account. */
async function readAlert(holder: Stuff, path: string, which: string): Promise<InboxReadAnswer> {
  const release = PressApi.onSignIn().find((r) => r.isAlert() && r.getPath() === path);
  const account = accountOf(holder);
  const [entry] = release === undefined ? [] : await worded(holder, [alertEntry(release)]);
  if (release === undefined || entry === undefined || account === null) return { ok: false, reason: "inbox-no-entry", facts: { which } };
  const row = await PressApi.rowFor(release, holder);
  await moveMark(account, { alertRead: release.getPath() });
  await pokeInboxes(PlayerApi.avatarsOfUser(account));
  return {
    ok: true,
    marked: 1,
    ...(row.body.trim() === "" ? {} : { full: { line: entry.notice.line(), text: Mml.fromMarkup(row.body) } }),
  };
}

/* ── the phone's list (the inbox build, D7, D8) ── */

/**
 * See {@link SocialLogic.notification}. ⭐ The words are read off the app's
 * ROW, here and now: neither the caller nor a running instance says what its
 * notification is worded by (P29).
 */
async function notificationImpl(identity: string, spec: NotificationSpec): Promise<void> {
  const row = await Template.findByPath(spec.app);
  const data = (row?.data ?? {}) as Record<string, unknown>;
  const declared = new AppNotifications(spec.app, data.notifications).named(spec.key);
  if (declared === null) throw new TypeError(`SocialApi.notification: '${spec.app}' declares no notification '${spec.key}'`);
  assertFacts(declared.reason, spec.facts);
  // Only a message is from somebody: any other app speaks as itself.
  if (spec.app !== TemplatePaths.messagesApp && (spec.from ?? spec.who ?? spec.shown ?? spec.cohort) !== undefined) {
    throw new TypeError(`SocialApi.notification: '${spec.app}' names a sender; only Messages has one`);
  }
  await orElse("a notification was not filed", spec.app, () => fileNotification(identity, spec, declared.reason), undefined);
}

/**
 * See {@link SocialLogic.message}. The act it tells of is done, so nothing
 * that goes wrong here is thrown back at it: it is kept as a diagnostic.
 */
async function messageImpl(identity: string, spec: MessageSpec): Promise<void> {
  if (!PlayerApi.isAvatarIdentityPath(identity)) return;
  await orElse("a message was not sent", spec.reason, async () => {
    const said = await wordedLine(spec.reason, spec.facts);
    if (said === null) return;
    const facts = { text: Mml.flatten(said.line.toString()) };
    await notificationImpl(identity, { app: TemplatePaths.messagesApp, key: "message", facts, who: spec.who });
  }, undefined);
}

/** Whom an admitted notification reaches, and its filing, worded by the row's `reason`. */
async function fileNotification(identity: string, spec: NotificationSpec, reason: string): Promise<void> {
  // An NPC has no line, a guest keeps no list, and nobody messages themself.
  const home = PlayerApi.isAvatarIdentityPath(identity) ? ParcelApi.homePathFor(identity) : null;
  if (home === null || identity === spec.from) return;
  // Inside a circle, the body they left: it answers for them, and passes on what it is sent.
  const body = loadedAvatar(identity);
  if (spec.from !== undefined && (await unheard(identity, body, spec.from))) return;
  // ⭐ Only somebody who has the app: one uninstalled since says nothing.
  const app = body === null ? null : (hostedApps(body).get(spec.app) ?? null);
  if (body !== null && app === null) return;
  const line = body !== null && MixinApi.isHasLine(body) ? body : null;
  const canShow = line !== null && !isArriving(line) && line.canBeShown();
  const level = app?.getNotifyLevel() ?? "quiet";
  const at = Date.now();
  const shown = spec.shown ?? (canShow && level !== "quiet");
  const filed = await fileEntry(
    { identity, home, account: null, bodies: body === null ? [] : [body] },
    {
      list: "phone",
      app: spec.app,
      key: spec.key,
      reason,
      facts: { ...spec.facts },
      ...(spec.who !== undefined ? { who: spec.who } : {}),
      ...(spec.from !== undefined && spec.veiled !== true ? { from: spec.from } : {}),
      // Nobody to answer once it is only what is kept: the rest of a hooded person's message says as much as they would.
      ...(spec.cohort !== undefined ? { cohort: spec.veiled === true ? [] : [...spec.cohort] } : {}),
      at,
      ...(shown ? { readAt: at } : {}),
    },
  );
  if (filed === null || line === null || app === null) return;
  let missed = !canShow;
  if (shown && spec.shown !== true && !(await orElse("a notification was not shown as it came", identity, () => showNow(line, app, filed.notice, level), false))) {
    await waitsAfterAll(filed);
    missed = true;
  }
  // Somebody away is told the count as they sign in, not by the phone.
  if (missed && !isArriving(line) && !(MixinApi.isHasInteractive(line) && !line.isAttended())) line.noteWaiting(at);
  await pokeInboxes([line]);
}

/** `Calendar: <its words>`, or `Message from Dave's Bar: <the message>`: one use of the line, like a message read. Was it said? */
async function showNow(line: Stuff & HasLine, app: Stuff & AetherHosted, filed: Notice, level: NewsLevel): Promise<boolean> {
  const [entry] = await worded(line, [{ path: app.getTemplatePath() ?? "", notice: filed }]);
  if (entry === undefined) return false;
  const { notice } = entry;
  const who = notice.getSender();
  const said =
    who === null ? Mml.compose`${app.getAppName()}: ${notice.line()}` : Mml.compose`Message from ${who}: ${notice.line()}`;
  line.spendLineUse();
  MessageApi.scene(line)
    .topic("session.notice")
    .tags(noticeTags(level))
    .toSelf(said)
    .payload({ opens: { runs: runsOf(app, notice) ?? "notifications" } })
    .send();
  return true;
}

/** The command clicking what `app` said runs, as its row has it, or null. */
function runsOf(app: (Stuff & AetherHosted) | null, entry: Notice): string | null {
  return app instanceof App ? (app.getNotifications().named(entry.toRecord().key ?? "")?.runs ?? null) : null;
}

/** A person's own line is private; one they want to pop up says so. */
function noticeTags(level: NewsLevel): string[] {
  return [...(level === "toast" ? [MessageApi.Tags.Attention.Toast] : []), MessageApi.Tags.Privacy.Private];
}

/** The body somebody plays now, at `identity`. */
function playedBody(identity: string): Stuff | null {
  const loaded = loadedAvatar(identity);
  return loaded === null ? null : bodyInUse(loaded);
}

/** See {@link SocialLogic.phoneList}. */
async function phoneListImpl(identity: string, app: string | null): Promise<Notice[]> {
  const home = ParcelApi.homePathFor(identity);
  if (home === null) return [];
  return (await worded(playedBody(identity), await phoneEntries(home, app))).map((f) => f.notice);
}

/** See {@link SocialLogic.readPhone}. */
async function readPhoneImpl(identity: string, which: string, app: string | null): Promise<PhoneReadAnswer> {
  const home = ParcelApi.homePathFor(identity);
  const entries = home === null ? [] : await phoneEntries(home, app);
  let targets: Filed[];
  let entry: Notice | null = null;
  if (which === "all") targets = entries.filter((f) => f.notice.isUnread());
  else {
    const one = (await worded(playedBody(identity), entries))[(numberIn(which) ?? 0) - 1];
    if (one === undefined) return null;
    targets = [one];
    entry = one.notice;
  }
  await markRead(targets);
  const body = loadedAvatar(identity);
  if (body !== null) await pokeInboxes([body]);
  return { ok: true, marked: targets.length, entry };
}

/** See {@link SocialLogic.clearApp}. */
async function clearAppImpl(identity: string, app: string): Promise<void> {
  const home = ParcelApi.homePathFor(identity);
  if (home === null) return;
  await inHome(home, async () => {
    for (const f of await keptToBounds(home, "phone")) {
      if (f.notice.getApp() === app) await DocumentApi.deleteKept(NOTICE_KIND, f.path);
    }
  });
  const body = loadedAvatar(identity);
  if (body !== null) await pokeInboxes([body]);
}

/* ── `notify` over what (the inbox build, D12) ── */

/** What a word names: a kind of news, an app, a feed, or one of the two fixed ones. */
type Reached =
  | { is: "log" }
  | { is: "security" }
  | { is: "kind"; name: string; path: string }
  | { is: "app"; name: string; path: string; app: App }
  | { is: "feed"; name: string; path: string };

const LEVEL_WORDS: readonly NewsLevel[] = ["toast", "line", "quiet"];

/** The kinds of news packs ship, as stored: the one at `at` (one read), or all of them. */
function newsRows(at?: string): Promise<StoredDocument[]> {
  return DocumentApi.shippedOfKind(NEWS_KIND, at);
}

/** Every kind of news the packs ship, in its order; a row that does not read is left out, and said. */
async function newsKinds(): Promise<NewsKind[]> {
  const out: NewsKind[] = [];
  for (const row of await newsRows()) {
    try {
      out.push(new NewsKind(row.getPath(), row.getData()));
    } catch (err) {
      // One pack's broken row never takes the others' with it: its author is told.
      void DiagnosticApi.record({
        path: row.getPath(),
        message: err instanceof Error ? err.message : String(err),
        stack: err instanceof Error ? (err.stack ?? null) : null,
      }).catch((lost: unknown) => console.warn(`SocialLogic: a broken kind of news at ${row.getPath()} was not reported`, lost));
    }
  }
  return out.sort((a, b) => a.getOrder() - b.getOrder() || a.getName().localeCompare(b.getName()));
}

/** Their apps that have anything to say, by the word that names each. */
function notifyingApps(person: Stuff): { name: string; path: string; app: App }[] {
  return [...hostedApps(person)]
    .filter(([, app]) => app.getNotifications().any())
    .map(([path, app]) => ({ name: path.slice(path.lastIndexOf("/") + 1), path, app }));
}

/** The read-only channels `person` follows: their feeds. */
async function feedsOf(person: Stuff): Promise<{ name: string; path: string; sub: SubjectSubscription }[]> {
  if (!MixinApi.isSubjectSubscriber(person)) return [];
  const out: { name: string; path: string; sub: SubjectSubscription }[] = [];
  for (const channel of (await person.visibleChannels()).persistent) {
    if (!channel.isReadOnly()) continue;
    const sub = await person.subjectSubscription(channel.getPath());
    if (sub.followed) out.push({ name: channel.getLeaf(), path: channel.getPath(), sub });
  }
  return out;
}

/** How news of `kind` reaches `person`: as they chose, else as the kind says; security always pops up. */
function levelFor(person: Stuff, kind: NewsKind): NewsLevel {
  if (kind.getPath() === SECURITY) return "toast";
  return (MixinApi.isNotifyPolicy(person) ? person.newsLevel(kind.getPath()) : null) ?? kind.getDefault();
}

/**
 * ⭐ What `word` names among everything that reaches `person` (D12), by the one
 * naming rule: the log and security, whose answers are fixed and win a tie; a
 * kind of news by its name; an app of theirs by its word or its own name; a
 * feed they follow by its last word. Something typed with a `/` is a path, and
 * names what lies there. Two things by one word are refused, both named; and
 * nothing is.
 */
async function resolveReach(person: Stuff, word: string): Promise<{ ok: true; to: Reached } | (ReachAnswer & { ok: false })> {
  const typed = word.trim().replace(/^#/, "");
  const [kinds, feeds] = await Promise.all([newsKinds(), feedsOf(person)]);
  const things: { value: Exclude<Reached, { is: "log" | "security" }>; keywords: string[] }[] = [
    ...kinds
      .filter((k) => k.getPath() !== SECURITY)
      .map((k) => ({ value: { is: "kind" as const, name: k.getName(), path: k.getPath() }, keywords: [k.getName()] })),
    ...notifyingApps(person).map((a) => ({ value: { is: "app" as const, ...a }, keywords: [a.name, a.app.getAppName().toLowerCase()] })),
    ...feeds.map((f) => ({ value: { is: "feed" as const, name: f.name, path: f.path }, keywords: [f.name] })),
  ];
  let hits: Reached[];
  if (typed.includes("/")) {
    const at = GrammarApi.pathAmong(typed, things.map((t) => t.value.path));
    const paths = at.kind === "one" ? [at.one] : at.kind === "tie" ? at.tie : [];
    hits = things.map((t) => t.value).filter((t) => paths.includes(t.path));
  } else {
    const fixed: { value: Reached; keywords: string[] }[] = [
      { value: { is: "log" }, keywords: ["log"] },
      { value: { is: "security" }, keywords: ["security"] },
    ];
    const named = GrammarApi.nameAmong<Reached>(typed, [...fixed, ...things].map((t) => ({ ...t, title: t.keywords[0]! })));
    hits = named.kind === "one" ? [named.one] : named.kind === "tie" ? [...named.tie] : [];
  }
  const sure = hits.find((h) => h.is === "log" || h.is === "security") ?? (hits.length === 1 ? hits[0] : undefined);
  if (sure !== undefined) return { ok: true, to: sure };
  if (hits.length === 0) return { ok: false, reason: "notify-no-such", facts: { name: typed } };
  const apps = hits.filter((h) => h.is === "app").length;
  const these = hits.map((h) => {
    if (h.is === "app") return apps === 1 ? "the app" : `the app ${h.path}`;
    return h.is === "feed" ? `the channel ${h.path}` : "the kind of news";
  });
  return {
    ok: false,
    reason: "notify-ambiguous",
    facts: { name: typed, these: these.join(" or "), channel: hits.some((h) => h.is === "feed") ? 1 : 0 },
  };
}

/** The level a player's word names among `levels`, or undefined. */
function levelNamed<L extends string>(word: string, levels: readonly L[]): L | undefined {
  const named = GrammarApi.nameAmong(word, levels.map((l) => ({ value: l, keywords: [l], title: l })));
  return named.kind === "one" ? named.one : undefined;
}

/** See {@link SocialLogic.reachSettings}. */
async function reachSettingsImpl(person: Stuff): Promise<ReachSettings> {
  const [kinds, feeds] = await Promise.all([newsKinds(), feedsOf(person)]);
  return {
    game: kinds.map((k) => ({
      name: k.getName(),
      path: k.getPath(),
      level: levelFor(person, k),
      ...(k.getPath() === SECURITY ? { always: true } : {}),
    })),
    apps: notifyingApps(person).map(({ name, path, app }) => ({ name, path, level: app.getNotifyLevel(), forwarded: app.isForwarded() })),
    feeds: feeds.map(({ name, path, sub }) => ({ name, path, level: sub.level ?? "line", forwarded: sub.forward === true })),
    log: MixinApi.isNotifyPolicy(person) ? person.logLevel() : null,
  };
}

/** See {@link SocialLogic.chooseReach}. */
async function chooseReachImpl(person: Stuff, word: string, typed: string): Promise<ReachAnswer> {
  const usage: ReachAnswer = { ok: false, reason: "notify-level-usage", facts: {} };
  if (word.trim() === "") return usage;
  const named = await resolveReach(person, word);
  // `notify level quiet`: the level is there, and it is the name that was left out.
  if (!named.ok) return named.reason === "notify-no-such" && typed.trim() === "" && levelNamed(word, LEVEL_WORDS) !== undefined ? usage : named;
  const { to } = named;
  if (to.is === "log") {
    const level = levelNamed(typed, MUDLOG_LEVELS);
    if (level === undefined || !MixinApi.isNotifyPolicy(person)) return { ok: false, reason: "notify-pick-log-level", facts: {} };
    person.setLogLevel(level);
    return { ok: true, reason: "notify-level-log", facts: { level } };
  }
  if (to.is === "security") return { ok: false, reason: "notify-security-always", facts: {} };
  const level = levelNamed(typed, LEVEL_WORDS);
  if (level === undefined) return { ok: false, reason: "notify-pick-level", facts: {} };
  if (to.is === "app") to.app.setNotifyLevel(level);
  else if (to.is === "kind" && MixinApi.isNotifyPolicy(person)) person.setNewsLevel(to.path, level);
  else if (MixinApi.isSubjectSubscriber(person)) await person.updateSubjectSubscription(to.path, { level });
  return { ok: true, reason: level === "quiet" ? `notify-level-quiet-${to.is}` : `notify-level-${level}`, facts: { name: to.name } };
}

/** See {@link SocialLogic.forwardToInbox}. */
async function forwardToInboxImpl(person: Stuff, word: string, onOff: "on" | "off" | null): Promise<ReachAnswer> {
  if (word.trim() === "" || onOff === null) return { ok: false, reason: "notify-forward-usage", facts: {} };
  const named = await resolveReach(person, word);
  if (!named.ok) return named;
  const { to } = named;
  const on = onOff === "on";
  if (to.is === "log") return { ok: false, reason: "notify-log-stays", facts: {} };
  if (to.is === "kind" || to.is === "security") {
    return { ok: false, reason: "notify-forward-already", facts: { name: to.is === "kind" ? to.name : to.is } };
  }
  if (to.is === "app") {
    to.app.setForwarded(on ? Date.now() : null);
    // What was forwarded leaves the inbox's count with it.
    await pokeInboxes([person]);
  } else if (MixinApi.isSubjectSubscriber(person)) {
    // A forwarded feed is a stored choice: its record is how somebody away is found.
    await person.updateSubjectSubscription(to.path, on ? { followed: true, forward: true } : { forward: false });
  }
  return { ok: true, reason: on ? "notify-forward-on" : "notify-forward-off", facts: { name: to.name } };
}

/* ── what a person is told as they arrive (the inbox build, D10) ── */

/** At most this many pieces of news are told in full; the rest are counted. */
const NEWS_IN_FULL = 8;
/** At most this many headlines are told; the rest are counted. */
const HEADLINES_TOLD = 3;
/** The phone's line names at most this many apps. */
const APPS_NAMED = 3;

/** A row's line, or `null` with a diagnostic when no row words it. */
async function wordedLine(reason: string, facts: Readonly<Record<string, unknown>>): Promise<{ line: Mml; topic: string } | null> {
  const said = await CommandApi.wordReason(reason, facts);
  if (said === null) sayDefect(reason, `no reason row '${reason}': its line was not shown`);
  return said;
}

/** Say `line` to the connection that arrived, and to no other of theirs (P30). */
function tellConnection(interactive: Interactive, person: Stuff, topic: string, line: Mml): void {
  interactive.sendMessage({
    id: SecurityApi.uuid(),
    topic,
    tags: [MessageApi.Tags.Privacy.Private],
    body: line.toString(MixinApi.isSensor(person) ? person : undefined),
    meta: { timestamp: Date.now() },
  });
}

/** Has the connection gone since, or gone to another body? */
function hasLeft(interactive: Interactive, person: Stuff): boolean {
  return interactive.isDestroyed() || interactive.getHolder()?.stuffId !== person.stuffId;
}

/** Whoever is told, when they are somebody a list is kept for; a guest is nobody. */
function keptIdentity(person: Stuff): string | null {
  const identity = person.getIdentityPath();
  return identity !== null && ParcelApi.homePathFor(identity) !== null ? identity : null;
}

/**
 * ⭐ What is in force, above everything else, in its shipped words: the world
 * about to reboot, and each act that holds on their account.
 */
async function tellInForce(person: Stuff, interactive: Interactive): Promise<void> {
  const reboot = AppApi.scheduledReboot();
  if (reboot !== null && reboot.counting && reboot.zero === null) {
    const told = await wordedLine("reboot-in", { left: reboot.left, why: reboot.reason });
    if (told !== null) tellConnection(interactive, person, told.topic, told.line);
  }
  if (!MixinApi.isCitizen(person)) return;
  for (const notice of await person.owedNotices()) tellConnection(interactive, person, "shell.error", notice);
}

/** The entries as lines of the screen, a long one's later lines set in like its first. */
function screenLines(lines: readonly Mml[]): Mml | undefined {
  if (lines.length === 0) return undefined;
  return Mml.fromMarkup(lines.map((l) => `  ${l.toString().replace(/\n/g, "\n  ")}`).join("\n"));
}

/**
 * ⭐ The news since they were last told: the security alerts still unread, then
 * each kind that is told in full, newest first, at most eight together; then the count of the rest, the count of each kind
 * that is counted, and what the phone's list gained. The entries told in full
 * come back, to be marked read. ⚠ What an app they forward has said is the
 * phone's to count, not told here twice.
 */
async function newsSince(
  person: Stuff,
  identity: string,
  since: number | null,
  alerts: readonly Release[],
  numbers: readonly string[],
): Promise<{ lines: Mml[]; full: Filed[] }> {
  const home = ParcelApi.homePathFor(identity);
  if (home === null) return { lines: [], full: [] };
  const isNew = (f: Filed): boolean => f.notice.isUnread() && (since === null || f.notice.getAt() >= since);
  const news = (await inboxEntries(person)).filter((f) => f.notice.getKind() !== null && isNew(f));
  const phone = (await phoneEntries(home, null)).filter(isNew);

  const counted = (await newsKinds()).filter((k) => k.getAtArrival() === "count");
  const isCounted = (f: Filed): boolean => counted.some((k) => k.getPath() === f.notice.getKind());
  const inFull = await worded(person, news.filter((f) => !isCounted(f)));
  const lines: Mml[] = [];
  const say = async (reason: string, facts: Record<string, unknown>): Promise<void> => {
    const said = await wordedLine(reason, facts);
    if (said !== null) lines.push(said.line);
  };

  // An alert is told by its number in the inbox, which it heads; telling it does not read it.
  for (const alert of alerts) {
    if (lines.length >= NEWS_IN_FULL) break;
    if (since !== null && (alert.getSignInSinceMs() ?? 0) < since) continue;
    await say("arrival-alert", { headline: Mml.flatten(alert.getHeadline()), number: numbers.indexOf(alert.getPath()) + 1 });
  }
  const told = alerts.filter((r) => since === null || (r.getSignInSinceMs() ?? 0) >= since).length;
  const full = inFull.slice(0, NEWS_IN_FULL - lines.length);
  lines.push(...full.map((f) => f.notice.sentence()));
  if (told + inFull.length > lines.length) await say("arrival-more", { count: told + inFull.length - lines.length });
  const counts = counted
    .map((k) => k.counted(news.filter((f) => f.notice.getKind() === k.getPath()).length))
    .filter((c) => c !== "");
  if (counts.length > 0) await say("arrival-counts", { counts: counts.join(", ") });

  if (phone.length > 0 && MixinApi.isHasLine(person)) {
    const per = new Map<string, number>();
    for (const f of phone) per.set(f.notice.getApp() ?? "", (per.get(f.notice.getApp() ?? "") ?? 0) + 1);
    const most = [...per].sort((a, b) => b[1] - a[1]);
    await say("arrival-phone", {
      count: phone.length,
      apps: most.slice(0, APPS_NAMED).map(([app, n]) => `${person.nameOf(app)} ${n}`).join(", "),
      others: Math.max(0, most.length - APPS_NAMED),
      // An implant is known, not looked at: only what is read off a screen is a phone.
      where: person.getCarriers().some((c) => c.getManifestsAs() !== "known") ? "phone" : "line",
    });
  }
  return { lines, full };
}

/** The headlines they are owed, newest first: at most three, and the count of the rest. */
async function headlineLines(headlines: readonly Release[]): Promise<Mml[]> {
  const lines: Mml[] = [];
  const say = async (reason: string, facts: Record<string, unknown>): Promise<void> => {
    const said = await wordedLine(reason, facts);
    if (said !== null) lines.push(said.line);
  };
  for (const r of headlines.slice(0, HEADLINES_TOLD)) await say("arrival-headline", { headline: Mml.flatten(r.getHeadline()) });
  if (headlines.length > HEADLINES_TOLD) await say("arrival-more-headlines", { count: headlines.length - HEADLINES_TOLD });
  return lines;
}

/**
 * What waits on them until it is done, worded: asked of whoever keeps each at
 * every reading, and never stored (D9). `person` is null for an account held
 * at the door.
 */
async function waitingOn(person: Stuff | null, account: string | null): Promise<Waiting[]> {
  const who = person?.getIdentityPath() ?? `account ${account ?? "?"}`;
  const asked = [
    ...(person === null ? [] : await orElse("what waits to be decided was not read", who, () => EmploymentApi.waitingOn(who), [])),
    ...(await orElse("what the court waits for was not read", who, () => CourtApi.waitingOn(account === null ? null : `account:${account}`, person), [])),
  ];
  const out: Waiting[] = [];
  for (const { reason, facts, runs } of asked) {
    const said = await wordedLine(reason, facts);
    if (said !== null) out.push({ line: said.line, runs });
  }
  return out;
}

/** See {@link SocialLogic.doorNotices}. */
async function doorNoticesImpl(userId: string): Promise<Mml[]> {
  // First, as it closes a case whose hold has ended, which is then news.
  const waiting = await waitingOn(null, userId);
  const told = await orElse("the news at the door was not read", `account ${userId}`, async () => {
    const atDoor = new Set((await newsKinds()).filter((k) => k.isToldAtDoor()).map((k) => k.getPath()));
    const news = (await accountEntries(userId)).filter((f) => f.notice.isUnread() && atDoor.has(f.notice.getKind() ?? ""));
    const said = await worded(null, news.sort(newestFirst));
    await markRead(said);
    return said.map((f) => f.notice.sentence());
  }, []);
  return [...waiting.map((w) => w.line), ...told];
}

/** See {@link SocialLogic.arrival}. */
async function arrivalImpl(person: Stuff, interactive: Interactive, since: number | null): Promise<number | null> {
  if (interactive.getHolder()?.stuffId !== person.stuffId) {
    throw new TypeError("SocialLogic.arrival: a person arrives by a connection of their own");
  }
  const identity = keptIdentity(person);
  const arrives = interactive.getArrival() !== "told";
  // ⭐ An access token's connection is an agent's: nothing is told to it, so nothing it passed over counts as read.
  const agent = interactive.getGrant() !== null;
  const who = identity ?? person.stuffId;

  let waiting: Waiting[] = [];
  if (arrives) interactive.setArrival("gathering");
  try {
    if (arrives) await orElse("what is in force was not said", who, () => tellInForce(person, interactive), undefined);
    // An estate that passed is given back when the person comes themself, and ⭐ said
    // at once: nothing keeps that line, so it does not wait on the reads below, and
    // with nobody left to hear it the estate waits for their next arrival.
    const passed = agent && PlayerApi.isAvatarStuff(person) && person.getEscheatedAt() > 0;
    if (identity !== null && arrives && !passed && !hasLeft(interactive, person)) {
      const estate = (await orElse("the estate was not settled", who, () => PlayerApi.touchEstate(identity, { returning: true }), null))?.notice;
      const said = estate === undefined ? null : await wordedLine(estate.reason, estate.facts);
      if (said !== null) tellConnection(interactive, person, said.topic, said.line);
    }
    if (MixinApi.isAetherHost(person)) await person.notifyAppsReached();
    // What time has decided while nobody looked is decided now, and is news (#410).
    if (identity !== null && arrives) {
      await orElse("claims past their deadline were not settled", who, () => ContractApi.settleClaimsOf(identity), undefined);
      await orElse("bills past their window were not settled", who, () => FloorApi.settleBillsOf(identity), undefined);
      waiting = agent ? [] : await waitingOn(person, accountOf(person));
    }
  } finally {
    // From here on what is filed is told as it is filed: the lists are read after it.
    if (arrives) interactive.setArrival("ahead");
  }
  if (hasLeft(interactive, person)) return since;
  if (!arrives) return since;
  interactive.setArrival("told");
  if (identity === null || agent) return since;

  const at = Date.now();
  const owed = await orElse("the sign-in screen's releases were not read", who, () => owedReleases(person), { alerts: [], headlines: [] });
  // Its numbers start again, unless another window of theirs still shows the last ones.
  const elsewhere = MixinApi.isHasInteractive(person) && [...person.getInteractives()].some((i) => i !== interactive && i.isAttended());
  const numbers = elsewhere ? alertOrder(person, owed.alerts) : owed.alerts.map((r) => r.getPath());
  const { lines, full } = await orElse("the news was not read", who, () => newsSince(person, identity, since, owed.alerts, numbers), { lines: [], full: [] });
  const headlines = await headlineLines(owed.headlines);
  if (hasLeft(interactive, person)) return since;
  if (waiting.length + lines.length + headlines.length > 0) {
    const screen = await wordedLine("arrival-screen", {
      waiting: screenLines(waiting.map((w) => w.line)),
      news: screenLines(lines),
      headlines: screenLines(headlines),
    });
    if (screen === null) return since;
    tellConnection(interactive, person, screen.topic, screen.line);
    notePrinted(person, numbers);
  }
  // Shown once to the account, whichever character came: one write, and only when there was one.
  const account = accountOf(person);
  const newest = owed.headlines[0]?.getSignInSinceMs() ?? null;
  if (newest !== null && account !== null) {
    await orElse("the headlines shown were not marked", who, () => moveMark(account, { headlinesSeenAt: newest }), undefined);
  }
  // They have the count now: the phone does not say it again.
  if (MixinApi.isHasLine(person) && person.canBeShown()) person.noteWaiting(null);
  if (full.length > 0) {
    await markRead(full);
    await pokeInboxes(account === null ? [person] : PlayerApi.avatarsOfUser(account));
  }
  return at;
}

/**
 * SocialLogic — the hot-reloadable logic singleton behind
 * {@link SocialApi}.
 *
 * Lives at `/platform/idea/api/social` (a stateless `Stuff` singleton, no backing
 * `Template`); `SocialApi`'s public statics forward here via
 * `StuffApi.singletonSync`. The shared `ruleFor` first-match primitive and
 * the store CRUD all live in module-private free functions (the
 * `RenownLogic` discipline — so the public-to-public self-calls don't trip
 * the gate). Each public method carries the `FromModule` gate.
 *
 * Phase 1 surface: the rule store + `ruleFor`. The Phase-2 occupant
 * formatter, the Phase-3 presence relay (`relayPresence`, which
 * `PresenceRelay` calls) and the message restyle (`styleMessageFor`) are here too.
 *
 * TODO Phase 3b — `styleMessageFor` is implemented and unit-tested but is
 * NOT yet wired into the live message-delivery path. The clean per-
 * recipient seam (`SensorMixin.onMessage` is a framework template method
 * marked "DO NOT override"; the speech producers compose one multi-
 * recipient `Scene`) would require a broader comms/messaging refactor to
 * late-bind the per-viewer restyle, deferred rather than forced here. A
 * future consumer (a `filterMessage`-shadow or a late-bound producer-side
 * wrapper) calls `viewer.styleMessageFrom(speaker, body)` at the
 * compose seam. `summary` currently renders like `full` (no clean
 * per-recipient aggregation hook yet).
 *
 * @internal
 */
@Unshadowable
export class SocialLogic extends ApiLogic {
  /**
   * A presence transition, told to the online viewers whose first-matching
   * rule for the acting player is non-silent. `PresenceRelay`'s alone — it
   * holds the subscriptions and `limiter`.
   *
   * Unlike the renown reaction/reception taps, the subscriptions behind it are
   * NOT `restrictSubscribe`d: login/logout is *public presence*, not a
   * per-actor command/utterance cadence side-channel.
   */
  @CallSecurity(SecurityPolicies.FromTemplate("/platform/idea/PresenceRelay"))
  public relayPresence(playerId: string, event: PresenceEvent, limiter: Map<string, number>): Promise<void> {
    return relayPresenceImpl(playerId, event, limiter);
  }

  /** See {@link SocialApi.styleMessageFor}. */
  @CallSecurity(SocialViewerCallers)
  public styleMessageFor(
    viewer: Stuff,
    speaker: Stuff,
    body: Mml,
  ): Promise<Mml> {
    return styleMessageForImpl(viewer, speaker, body);
  }

  /** See {@link SocialApi.ruleFor}. */
  @CallSecurity(SocialViewerCallers)
  public async ruleFor(
    viewer: Stuff,
    person: Stuff,
    opts: RuleForOptions = {},
  ): Promise<ResolvedRule> {
    return ruleForImpl(viewer, person, opts);
  }

  /** See {@link SocialApi.listRules}. */
  @CallSecurity(SocialViewerCallers)
  public listRules(viewer: Stuff): NotifyRule[] {
    return listRulesImpl(viewer);
  }

  /** See {@link SocialApi.setRule}. */
  @CallSecurity(SocialViewerCallers)
  public setRule(
    viewer: Stuff,
    ref: GroupRef,
    patch: Partial<NotifyRule>,
  ): SetResult {
    return setRuleImpl(viewer, ref, patch);
  }

  /** See {@link SocialApi.composeOccupants}. */
  @CallSecurity(SocialViewerCallers)
  public composeOccupants(
    viewer: Stuff,
    occupants: Stuff[],
    roomSize: number,
  ): Promise<Mml> {
    return composeOccupantsImpl(viewer, occupants, roomSize);
  }

  /** See {@link SocialApi.reorderRule}. */
  @CallSecurity(SocialViewerCallers)
  public reorderRule(
    viewer: Stuff,
    ref: GroupRef,
    anchor: GroupRef,
    where: "above" | "below",
  ): boolean {
    return reorderRuleImpl(viewer, ref, anchor, where);
  }

  /** Everything that reaches the person, and how (`notify`; the inbox build, D12). */
  @CallSecurity(SocialViewerCallers)
  public reachSettings(person: Stuff): Promise<ReachSettings> {
    return reachSettingsImpl(person);
  }

  /** ⭐ `notify level <name> <level>`: finds what `name` is, and keeps the choice where that thing keeps it. */
  @CallSecurity(SocialViewerCallers)
  public chooseReach(person: Stuff, name: string, level: string): Promise<ReachAnswer> {
    return chooseReachImpl(person, name, level);
  }

  /** `notify forward <name> on|off`: an app's or a feed's entries, also in the inbox. */
  @CallSecurity(SocialViewerCallers)
  public forwardToInbox(person: Stuff, name: string, onOff: "on" | "off" | null): Promise<ReachAnswer> {
    return forwardToInboxImpl(person, name, onOff);
  }

  // ── The inbox (forums W3) ──

  /**
   * See {@link SocialApi.notice}. `caller` is whoever called the Api face,
   * taken there and never from the producer: the row's `producers` are asked
   * of it (D6). Then the person's own rules (forums D8): an NPC, the sender
   * themself, a recipient who blocks the sender and one who may not read the
   * place are skipped; a followed thread is one unread entry; whoever is
   * playing is told at once, as the kind says. Mute is not asked: a mention
   * always notifies.
   */
  @CallSecurity(SocialApiCallers)
  public notice(recipient: string, spec: NoticeSpec, caller: unknown): Promise<void> {
    return across(this, () => noticeImpl(recipient, spec, caller));
  }

  /** See {@link SocialApi.notification}. */
  @CallSecurity(SocialApiCallers)
  public notification(identity: string, spec: NotificationSpec): Promise<void> {
    return across(this, () => notificationImpl(identity, spec));
  }

  /** See {@link SocialApi.message}. */
  @CallSecurity(SocialApiCallers)
  public message(identity: string, spec: MessageSpec): Promise<void> {
    return across(this, () => messageImpl(identity, spec));
  }

  /** See {@link SocialApi.phoneList}. */
  @CallSecurity(SocialApiCallers)
  public phoneList(identity: string, app: string | null): Promise<Notice[]> {
    return phoneListImpl(identity, app);
  }

  /** See {@link SocialApi.readPhone}. */
  @CallSecurity(SocialApiCallers)
  public readPhone(identity: string, which: string, app: string | null): Promise<PhoneReadAnswer> {
    return readPhoneImpl(identity, which, app);
  }

  /** See {@link SocialApi.clearApp}. */
  @CallSecurity(SocialApiCallers)
  public clearApp(identity: string, app: string): Promise<void> {
    return clearAppImpl(identity, app);
  }

  /** What waits on the person, and what they were told, newest first — their own and their account's, kept to the list's bounds (G10). */
  @CallSecurity(InboxOwnerCallers)
  public inboxOf(holder: Stuff): Promise<InboxRead> {
    return inboxOfImpl(holder);
  }

  /** Both lists as the card shows them, `shows` in front: the person's own (the inbox build, D26). */
  @CallSecurity(InboxOwnerCallers)
  public notificationsCard(holder: Stuff, shows: "inbox" | "phone"): Promise<NotificationsAnswer> {
    return notificationsCardImpl(holder, shows);
  }

  /**
   * Mark the person's own entries read: the one the listing numbers `which`
   * (newest first, from 1), or `all` the unread ones. How many were named, or
   * the refusal when the listing shows no such number.
   */
  @CallSecurity(InboxOwnerCallers)
  public markInboxRead(holder: Stuff, which: string): Promise<InboxReadAnswer> {
    return markInboxReadImpl(holder, which);
  }

  /** The sign-in screen: see `SubjectSubscriber.tellArrival`, which asks it of the person themself. */
  @CallSecurity(InboxOwnerCallers)
  public arrival(person: Stuff, interactive: Interactive, since: number | null): Promise<number | null> {
    return arrivalImpl(person, interactive, since);
  }

  /** See {@link SocialApi.forwarded}. */
  @CallSecurity(SocialApiCallers)
  public forwarded(identity: string, line: ForwardedLine): Promise<void> {
    return across(this, () => forwardedImpl(identity, line));
  }

  /** See {@link SocialApi.retractLine}. */
  @CallSecurity(SocialApiCallers)
  public retractLine(line: string, body: string): Promise<void> {
    return across(this, () => retractLineImpl(line, body));
  }

  /** See {@link SocialApi.onSignInChanged}. */
  @CallSecurity(SocialApiCallers)
  public onSignInChanged(added: SignInSpec | null, alertsMoved: boolean): Promise<void> {
    return across(this, () => onSignInChangedImpl(added, alertsMoved));
  }

  /** See {@link SocialApi.doorNotices}. */
  @CallSecurity(SocialApiCallers)
  public doorNotices(userId: string): Promise<Mml[]> {
    return doorNoticesImpl(userId);
  }

  /** What the inbox subscription shows for the person (`InboxSource`). */
  @CallSecurity(InboxOwnerCallers)
  public inboxState(holder: Stuff): Promise<InboxState> {
    return inboxStateFor(holder);
  }
}
