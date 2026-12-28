// SocialLogic — the hot-reloadable logic singleton behind SocialApi.
// (Doc comment on the class below so @internal lands on the reflection.)

import { Refusal } from '../../../lib/errors';
import { ApiLogic } from "../../../lib/stuff/ApiLogic";
import { CallSecurity, Unshadowable } from "../../../lib/security/decorators";
import { SecurityPolicies } from "../../../lib/security/SecurityPolicies";
import type { Stuff } from "../../../lib/stuff/Stuff";
import { MixinApi } from "../../../api/mixin";
import { GroupApi } from "../../../api/group";
import { PlayerApi } from "../../../api/player";
import { SandboxApi } from "../../../api/sandbox";
import { ShellApi } from "../../../api/shell";
import { GrammarApi } from "../../../api/grammar";
import { Mml } from "../../../api/mml";
import { ProseApi } from "../../../api/prose";
import { MessageApi } from "../../../api/message";
import { EventApi } from "../../../api/event";
import type { Subscription } from "../../../api/event";
import { ConnectionApi } from "../../../api/connection";
import { Events } from "../../../lib/events";
import type { Sensor } from "../../../lib/message/Sensor";
import { AppApi } from "../../../api/app";
import { AppSettingKeys } from "../../../lib/config/AppSettings";
import type { SocialNotificationPayload } from "@saxonberg/types";
import { SUBSCRIPTION_SOURCES, type InboxState } from "@saxonberg/types";
import { DocumentApi } from "../../../api/document";
import { ParcelApi } from "../../../api/parcel";
import { AccessApi } from "../../../api/access";
import { PersistableApi } from "../../../api/persistable";
import { StuffApi } from "../../../api/stuff";
import { SubscriptionApi } from "../../../api/subscription";
import { SerialQueue } from "../../../lib/SerialQueue";
import { Mixins } from "../../../lib/mixin";
import { BLOCKED_LIST, type ContactEntry } from "../../../lib/social/Contacts";
import { Notice, NOTICE_KINDS, type NoticeKind, type NoticeRecord } from "../../../lib/social/Notice";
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
 * The tap install is also callable by the self-warming `PresenceRelay`
 * singleton (the boot()-retirement shape).
 */
const SocialBootCallers = SecurityPolicies.AnyOf(
  SocialApiCallers,
  SecurityPolicies.FromTemplate("/platform/idea/PresenceRelay"),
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

/** See {@link SocialApi.ruleFor}. */
async function ruleForImpl(
  viewer: Stuff,
  person: Stuff,
  opts: RuleForOptions,
): Promise<ResolvedRule> {
  const list = effectiveRuleList(viewer);
  const personId = durablePersonId(person);
  let everyoneElse: ListEntry | null = null;
  for (const entry of list) {
    if (entry.rule.groupRef === RESERVED.everyoneElse) everyoneElse = entry;
    if (opts.excludeMql && isMqlRef(entry.rule.groupRef)) {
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

/** The longest group a notify rule names. */
const RULE_REF_MAX = 500;
/** The most notify rules one person keeps. */
const RULES_MAX = 200;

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
  const rules = host.notifyRules();
  const existing = rules.find((r) => r.groupRef === ref);
  if (ref.length > RULE_REF_MAX) throw new Refusal('kept-too-long', { limit: RULE_REF_MAX });
  if (existing === undefined && rules.length >= RULES_MAX) throw new Refusal('kept-full', { limit: RULES_MAX });
  const base = existing ?? defaultRuleFor(viewer, ref);
  const merged: NotifyRule = { ...base, ...patch, groupRef: ref };
  storeMaterialized(host, viewer, merged);
  return { rule: merged, created: existing === undefined };
}

/** See {@link SocialApi.removeRule}. */
function removeRuleImpl(viewer: Stuff, ref: GroupRef): boolean {
  if (!MixinApi.isNotifyPolicy(viewer)) return false;
  return viewer.removeNotifyRule(ref);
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
type PresenceEvent = "loggedIn" | "loggedOut" | "reconnected" | "disconnected";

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
 * The connecting player's country of origin (display name), or `undefined`
 * when unresolved — localhost / private IPs, an unknown geo, or simply no
 * captured origin for this session. Reads the transient per-connection
 * origin captured at the WS handshake via `ConnectionApi.originOf`; the
 * raw IP never leaves that layer (country is the only datum surfaced).
 */
function presenceCountryFor(actorPlayerId: string): string | undefined {
  try {
    return ConnectionApi.originOf(actorPlayerId).country;
  } catch {
    return undefined;
  }
}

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
  const country = isArrival ? presenceCountryFor(actorPlayerId) : undefined;
  const verb = PRESENCE_VERB[event];

  for (const viewer of PlayerApi.getAllAvatars()) {
    if ((viewer as Stuff) === (actor as Stuff)) continue; // never self-notify
    // Skip stale handles: a destroyed avatar (e.g. a just-logged-out
    // instance still lingering in the registry) can still report
    // `isConnected()` true, but sending to it throws DestroyedObjectError
    // on `onEnvelope` and would abort the whole relay loop.
    if ((viewer as Stuff).isDestroyed()) continue;
    // Sandbox (Decision N): rules stay on the registry avatar; delivery
    // follows the ACTIVE body. A parked viewer's wire body is the live
    // delivery target; an unparked viewer delivers to themselves.
    const deliveryBody = SandboxApi.activeBodyFor(viewer.getPlayerId()) ?? viewer;
    if (!deliveryBody.isConnected()) continue; // online viewers only — skip linkdead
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

    const payload: SocialNotificationPayload = {
      kind: "presence",
      event,
      actor: MessageApi.refOf(actor as Stuff),
      color: rule.color,
      ...(country ? { country } : {}),
    };
    // Render the viewer's customizable Liquid presence template
    // (`social.presenceFormat`, persisted per-character) over the variable
    // context — `who` is a viewer-aware late-bound `Mml.name` (recognition-
    // gated), `country` is null on departures / unresolved origins so the
    // default "from …" tail elides. A syntactically broken custom template
    // never silences the notice — it falls back to the shipped default.
    const vars = {
      who: Mml.actor(actor as Stuff),
      action: verb,
      event,
      category: isArrival ? "arrival" : "departure",
      is_arrival: isArrival,
      country: country ?? null,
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


/* ────────── the inbox (forums W3, D8, D13) ────────── */

/**
 * What a surface tells `SocialApi.notice` about one line, for one reader
 * (forums D8). The surface owns the write and has passed its own gates;
 * this decides whether the reader is told, and files the notice.
 */
export interface NoticeSpec {
  kind: NoticeKind;
  /** Who wrote the line — an identity path. ⚠ Never stored when `anonymous`. */
  sender: string;
  /** The line was signed anonymously (`--anon`): the notice carries no `from`. */
  anonymous: boolean;
  /** How the line signed the sender to this reader: `Remy`, `A weaver`. */
  fromWords: string;
  /** The subject path. */
  place: string;
  /** How a line names the place: `#floor`, `tavern-talk`. */
  placeWords: string;
  /** The thread a followed notice is about (its root entry id). */
  thread?: string;
  /** That thread's title. */
  threadTitle?: string;
  /** The line's text, flattened — a mention's excerpt is cut from it. */
  text?: string;
  /** `false`: told at once only, no inbox entry (`@here`, G6). */
  keep?: boolean;
}

/** The person's own inbox and read marks — asked by the person, of themselves (P2-a). */
const InboxOwnerCallers = SecurityPolicies.AllOf(
  SecurityPolicies.FromMixin("SubjectSubscriberMixin"),
  SecurityPolicies.SelfSubject(0),
);

/** The topic a notice is told under — the person's own inbox, never a broadcast. */
const INBOX_TOPIC = "session.inbox";
/** Where in a home the inbox is filed (`/home/<key>/inbox/<n>`). */
const INBOX_FOLDER = "inbox";
/** The kind a notice is filed as. */
const NOTICE_KIND = "notice";
/** How many notices an inbox keeps (forums G10). */
const INBOX_KEEPS = 500;
/** A read notice older than this drops (forums G10). */
const READ_DROPS_AFTER_MS = 30 * 24 * 60 * 60 * 1000;
/** The longest excerpt a notice keeps, in characters before the ellipsis. */
const EXCERPT_CHARS = 40;

/** One home's inbox writes at a time: a coalesce and a prune read what the last wrote. */
const inboxWrites = new SerialQueue();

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
 * contacts, matched the way `ContactsMixin.blocks` matches — by any
 * character of the sender's account.
 */
async function blocksSender(recipient: string, sender: Stuff | null, senderPath: string): Promise<boolean> {
  const live = loadedAvatar(recipient);
  if (live !== null && sender !== null && MixinApi.isContacts(live)) return live.blocks(sender);
  const stored = await PersistableApi.storedField(recipient, Mixins.Contacts, "_contacts");
  if (!Array.isArray(stored)) return false;
  const ids = new Set<string>();
  const own = playerIdOfIdentity(senderPath);
  if (own !== null) ids.add(own);
  if (sender !== null && PlayerApi.isAvatarStuff(sender)) {
    for (const id of sender.getUser()?.playerIds ?? []) ids.add(id);
  }
  return (stored as ContactEntry[]).some(
    (e) => e?.label === BLOCKED_LIST && e.kind === "avatar" && ids.has(e.playerId),
  );
}

/** A stored notice document's data as a notice, or null when it is not one. */
function noticeOf(data: Record<string, unknown>): Notice | null {
  const kind = data.kind;
  if (typeof kind !== "string" || !(NOTICE_KINDS as readonly string[]).includes(kind)) return null;
  if (typeof data.n !== "number" || typeof data.at !== "number") return null;
  if (typeof data.place !== "string" || typeof data.placeWords !== "string") return null;
  const record: NoticeRecord = {
    n: data.n,
    kind: kind as NoticeKind,
    place: data.place,
    placeWords: data.placeWords,
    at: data.at,
  };
  for (const k of ["from", "fromWords", "thread", "threadTitle", "excerpt"] as const) {
    const v = data[k];
    if (typeof v === "string") record[k] = v;
  }
  if (typeof data.readAt === "number") record.readAt = data.readAt;
  return new Notice(record);
}

/** The first words of a line: whitespace folded, cut at a word with an ellipsis. */
function excerptOf(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= EXCERPT_CHARS) return flat;
  const cut = flat.slice(0, EXCERPT_CHARS);
  const space = cut.lastIndexOf(" ");
  return `${(space > EXCERPT_CHARS / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** Newest first: by `at`, then by number. */
function newestFirst(a: Notice, b: Notice): number {
  return b.getAt() - a.getAt() || b.getN() - a.getN();
}

/** A home's notices, newest first. */
async function noticesIn(home: string): Promise<Notice[]> {
  const docs = await DocumentApi.listKept(NOTICE_KIND, `${home}/${INBOX_FOLDER}`);
  const out: Notice[] = [];
  for (const d of docs) {
    const n = noticeOf(d.getData());
    if (n !== null) out.push(n);
  }
  return out.sort(newestFirst);
}

/**
 * ⭐ A followed thread's notice is kept at its OWN key (forums D8 (3), the
 * audit fix wave): `inbox/thread-<root id>`, one per thread — so a post in a
 * followed thread reads that one record, never the inbox. Every other
 * notice is numbered by the one sequencer.
 */
function threadLeaf(notice: { kind: NoticeKind; thread?: string }): string | null {
  return notice.kind === "followed" && notice.thread !== undefined ? `thread-${notice.thread}` : null;
}

/** Where one notice is kept under `home`. */
function noticePath(home: string, notice: Notice): string {
  const record = notice.toRecord();
  return `${home}/${INBOX_FOLDER}/${threadLeaf(record) ?? notice.getN()}`;
}

/** Re-file one notice with a changed record — its own key, its own path. */
async function refile(home: string, notice: Notice, change: Partial<NoticeRecord>): Promise<void> {
  const record = { ...notice.toRecord(), ...change };
  const leaf = threadLeaf(record);
  await DocumentApi.fileKept(
    NOTICE_KIND,
    leaf === null ? home : `${home}/${INBOX_FOLDER}`,
    { ...record, wipedWithAccounts: true },
    leaf === null ? { folder: INBOX_FOLDER, n: notice.getN() } : { leaf },
  );
}

/**
 * ⭐ Keep an inbox to its bounds (forums G10): its newest 500, and no read
 * notice older than 30 days. Inside the home's turn.
 */
async function pruneInbox(home: string, notices: readonly Notice[], now: number): Promise<Notice[]> {
  const kept: Notice[] = [];
  for (const n of notices) {
    const stale = !n.isUnread() && now - n.getAt() > READ_DROPS_AFTER_MS;
    if (stale || kept.length >= INBOX_KEEPS) {
      await DocumentApi.deleteKept(NOTICE_KIND, noticePath(home, n));
      continue;
    }
    kept.push(n);
  }
  return kept;
}

/** What the inbox subscription shows: unread notices, and how many name you. */
function inboxStateOf(notices: readonly Notice[]): InboxState {
  let unread = 0;
  let mentions = 0;
  for (const n of notices) {
    if (!n.isUnread()) continue;
    unread += 1;
    if (n.getKind() !== "followed") mentions += 1;
  }
  return { unread, mentions };
}

/** Tell the person's inbox subscription its new state, when they are loaded. */
function pokeInbox(recipient: string, notices: readonly Notice[]): void {
  const holder = loadedAvatar(recipient);
  if (holder !== null) SubscriptionApi.poke(SUBSCRIPTION_SOURCES.inbox, holder, inboxStateOf(notices));
}

/** See {@link SocialLogic.notice}. */
async function noticeImpl(recipient: string, spec: NoticeSpec): Promise<void> {
  // An NPC reads no inbox: a mention of one renders and tells nobody.
  if (!PlayerApi.isAvatarIdentityPath(recipient)) return;
  if (recipient === spec.sender) return;
  const sender = StuffApi.findByIdentityPath(spec.sender)[0] ?? null;
  if (await blocksSender(recipient, sender, spec.sender)) return;
  // ⭐ A notice carries the place, its name and an excerpt: only a reader
  // of the place is told (the forums /finalize audit — a mention in a
  // private board or channel told someone who could not read it).
  if (!(await readsPlace(recipient, spec.place))) return;
  const home = ParcelApi.homePathFor(recipient);
  if (home === null) return;
  const now = Date.now();
  // The inbox is listed only for a person in the world, whose inbox count
  // moves on screen now; an absent one's is kept to its bounds at its read.
  const listening = loadedAvatar(recipient) !== null;
  const filing =
    spec.keep === false
      ? null
      : await inboxWrites.run(home, async (): Promise<{ filed: Notice | null; kept: Notice[] | null }> => {
          // ⭐ One unread notice per followed thread (D8 (3)), read by its
          // own key: stamped while unread, opened again once read.
          const leaf = threadLeaf(spec);
          const prior = leaf === null ? null : await DocumentApi.readKept(NOTICE_KIND, `${home}/${INBOX_FOLDER}/${leaf}`);
          const open = prior === null ? null : noticeOf(prior.getData());
          let filed: Notice | null = null;
          if (open !== null && open.isUnread()) {
            await refile(home, open, { at: now });
          } else {
            const record: Omit<NoticeRecord, "n"> = {
              kind: spec.kind,
              ...(spec.anonymous ? {} : { from: spec.sender }),
              fromWords: spec.fromWords,
              place: spec.place,
              placeWords: spec.placeWords,
              ...(spec.thread !== undefined ? { thread: spec.thread } : {}),
              ...(spec.threadTitle !== undefined ? { threadTitle: spec.threadTitle } : {}),
              ...(spec.text !== undefined && spec.kind !== "followed" ? { excerpt: excerptOf(spec.text) } : {}),
              at: now,
            };
            if (leaf !== null) {
              await DocumentApi.fileKept(NOTICE_KIND, `${home}/${INBOX_FOLDER}`, { ...record, n: 0, wipedWithAccounts: true }, { leaf });
              filed = new Notice({ ...record, n: 0 });
            } else {
              const { n } = await DocumentApi.fileKept(NOTICE_KIND, home, { ...record, wipedWithAccounts: true }, {
                folder: INBOX_FOLDER,
                n: "next",
              });
              filed = new Notice({ ...record, n: n ?? 0 });
              // ⭐ An absent recipient's inbox is not listed, so it is kept to
              // its bound by number (the /finalize audit): the numbered notice
              // that falls out of the newest INBOX_KEEPS goes, by its own key.
              if (!listening && n !== null && n > INBOX_KEEPS) {
                await DocumentApi.deleteKept(NOTICE_KIND, `${home}/${INBOX_FOLDER}/${n - INBOX_KEEPS}`);
              }
            }
          }
          return { filed, kept: listening ? await pruneInbox(home, await noticesIn(home), now) : null };
        });
  const line =
    filing?.filed ??
    new Notice({ kind: spec.kind, place: spec.place, placeWords: spec.placeWords, fromWords: spec.fromWords, n: 0, at: now });
  // A followed thread waits in the inbox; a mention, a reply and a mass
  // mention are told at once too, with the toast (D8 (5), D9).
  const body = loadedAvatar(recipient);
  if (body !== null && line.toasts() && PlayerApi.isAvatarStuff(body)) {
    const delivery = SandboxApi.activeBodyFor(body.getPlayerId()) ?? body;
    if (delivery.isConnected()) {
      MessageApi.scene(delivery)
        .topic(INBOX_TOPIC)
        .tags([MessageApi.Tags.Attention.Toast, MessageApi.Tags.Privacy.Private])
        .toSelf(Mml.compose`${line.line()}.`)
        .send();
    }
  }
  if (filing?.kept) pokeInbox(recipient, filing.kept);
}

/** See {@link SocialLogic.inboxOf}. */
async function inboxOfImpl(holder: Stuff): Promise<Notice[]> {
  const home = ParcelApi.homePathFor(holder.getIdentityPath());
  if (home === null) return [];
  const kept = await inboxWrites.run(home, async () => pruneInbox(home, await noticesIn(home), Date.now()));
  // ⭐ Named as the owner knows the sender NOW: a notice filed while they
  // were away was signed as a stranger would see it, and a line signed
  // with a name (`from` present) names whoever knows them by it.
  if (!MixinApi.isBeliefStore(holder)) return kept;
  return kept.map((n) => {
    const record = n.toRecord();
    const known = record.from !== undefined ? holder.knownNameOf(record.from) : null;
    return known ? new Notice({ ...record, fromWords: `${known.charAt(0).toUpperCase()}${known.slice(1)}` }) : n;
  });
}

/** See {@link SocialLogic.markInboxRead}. */
async function markInboxReadImpl(holder: Stuff, which: number | "all"): Promise<number> {
  const self = holder.getIdentityPath();
  const home = ParcelApi.homePathFor(self);
  if (home === null || self === null) return 0;
  let marked = 0;
  let state: Notice[] = [];
  await inboxWrites.run(home, async () => {
    const notices = await noticesIn(home);
    const now = Date.now();
    // `<#>` is the listing's number — newest first, from 1 (G8).
    const targets = which === "all" ? notices.filter((n) => n.isUnread()) : notices.slice(which - 1, which);
    for (const n of targets) {
      if (n.isUnread()) await refile(home, n, { readAt: now });
      marked += 1;
    }
    state = await noticesIn(home);
  });
  pokeInbox(self, state);
  return marked;
}

/** See {@link SocialLogic.inboxDigest}. */
async function inboxDigestImpl(holder: Stuff): Promise<Mml | null> {
  const notices = (await inboxOfImpl(holder)).filter((n) => n.isUnread());
  if (notices.length === 0) return null;
  const count = (k: (n: Notice) => boolean): number => notices.filter(k).length;
  const mentions = count((n) => n.getKind() === "mention" || n.getKind() === "mass");
  const replies = count((n) => n.getKind() === "reply");
  const threads = count((n) => n.getKind() === "followed");
  const parts: string[] = [];
  if (mentions > 0) parts.push(`${mentions} ${mentions === 1 ? "mention" : "mentions"}`);
  if (replies > 0) parts.push(`${replies} ${replies === 1 ? "reply" : "replies"}`);
  if (threads > 0) parts.push(`${threads} followed ${threads === 1 ? "thread" : "threads"} with new posts`);
  return Mml.compose`While you were away: ${parts.join(", ")} — ${Mml.link("mudcmd:inbox", "inbox")}.`;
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
 * formatter and the Phase-3 presence tap (`installPresenceTap`) + message
 * restyle (`styleMessageFor`) land on this same singleton.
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
   * The login subscription — retained so a re-install is a no-op.
   * Transient instance state on the singleton (not persisted); a fresh
   * singleton (post-HMR / post-`clearAll`) re-installs cleanly.
   */
  private loginSub: Subscription<unknown> | null = null;

  /** The logout subscription — retained so re-install is a no-op. */
  private logoutSub: Subscription<unknown> | null = null;

  /** The reconnect subscription — retained so re-install is a no-op. */
  private reconnectSub: Subscription<unknown> | null = null;

  /** The linkdead-drop subscription — retained so re-install is a no-op. */
  private disconnectSub: Subscription<unknown> | null = null;

  /**
   * Ephemeral per-`(actor, viewer, event)` rate-limiter (`key → last-emit
   * ms`). Transient instance state; a fresh singleton starts empty
   * (the `RenownLogic.receptionSeen` precedent). Nothing persisted.
   */
  private presenceSeen = new Map<string, number>();

  /**
   * Install the presence relay (idempotent). Subscribes to
   * `PlayerLoggedIn` / `PlayerLoggedOut` and fans each out to the online
   * viewers whose first-matching rule for the acting player is non-silent.
   * Armed by `PresenceRelay.warm` (the manifest onCreate).
   *
   * Unlike the renown reaction/reception taps, this does NOT
   * `restrictSubscribe`: login/logout is *public presence* (already an
   * open `emittableBy()` engine event), not a per-actor command/utterance
   * cadence side-channel — locking subscribe would wrongly bar other
   * legitimate future presence consumers.
   */
  @CallSecurity(SocialBootCallers)
  public installPresenceTap(): void {
    if (this.loginSub) return;
    const limiter = this.presenceSeen;
    const relay = (event: PresenceEvent) => (p: { playerId: string }) => {
      void relayPresenceImpl(p.playerId, event, limiter).catch((err) =>
        console.error(`SocialLogic: presence ${event} relay failed`, err),
      );
    };
    this.loginSub = EventApi.on<{ playerId: string; userId: string }>(
      Events.PlayerLoggedIn,
      relay("loggedIn"),
    );
    this.reconnectSub = EventApi.on<{ playerId: string; userId: string }>(
      Events.PlayerReconnected,
      relay("reconnected"),
    );
    this.logoutSub = EventApi.on<{ playerId: string }>(
      Events.PlayerLoggedOut,
      relay("loggedOut"),
    );
    this.disconnectSub = EventApi.on<{ playerId: string }>(
      Events.PlayerDisconnected,
      relay("disconnected"),
    );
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

  /** See {@link SocialApi.removeRule}. */
  @CallSecurity(SocialViewerCallers)
  public removeRule(viewer: Stuff, ref: GroupRef): boolean {
    return removeRuleImpl(viewer, ref);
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

  // ── The inbox (forums W3) ──

  /**
   * See {@link SocialApi.notice}. ⭐ After a write's own gates pass (D8): an
   * NPC, the sender themself and a recipient who blocks the sender are
   * skipped; a followed thread coalesces to one unread notice; the notice
   * is filed private under the recipient's home (online or not); an
   * online recipient is told at once, with the toast, unless it is a
   * followed thread. Mute is not asked: a mention always notifies.
   */
  @CallSecurity(SocialApiCallers)
  public notice(recipient: string, spec: NoticeSpec): Promise<void> {
    return noticeImpl(recipient, spec);
  }

  /** The person's own notices, newest first — kept to the inbox's bounds (G10). */
  @CallSecurity(InboxOwnerCallers)
  public inboxOf(holder: Stuff): Promise<Notice[]> {
    return inboxOfImpl(holder);
  }

  /**
   * Mark the person's own notices read: the `which`th of the listing
   * (newest first, from 1), or every unread one. How many were named.
   */
  @CallSecurity(InboxOwnerCallers)
  public markInboxRead(holder: Stuff, which: number | "all"): Promise<number> {
    return markInboxReadImpl(holder, which);
  }

  /**
   * The login digest (D10): one line counting the unread notices by kind,
   * or null when nothing is unread.
   */
  @CallSecurity(InboxOwnerCallers)
  public inboxDigest(holder: Stuff): Promise<Mml | null> {
    return inboxDigestImpl(holder);
  }

  /** What the inbox subscription shows for the person (`InboxSource`). */
  @CallSecurity(InboxOwnerCallers)
  public async inboxState(holder: Stuff): Promise<InboxState> {
    return inboxStateOf(await inboxOfImpl(holder));
  }
}
