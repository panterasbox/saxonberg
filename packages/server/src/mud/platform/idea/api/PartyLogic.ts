// PartyLogic — the hot-reloadable logic singleton behind PartyApi.
// (Doc comment on the class below so @internal lands on the reflection.)

import { GrammarApi } from '../../../api/grammar';
import { ApiLogic } from "../../../lib/stuff/ApiLogic";
import { CallSecurity, Unshadowable } from "../../../lib/security/decorators";
import { SecurityPolicies } from "../../../lib/security/SecurityPolicies";
import type { Stuff } from "../../../lib/stuff/Stuff";
import { MixinApi } from "../../../api/mixin";
import { PlayerApi } from "../../../api/player";
import { GroupApi } from "../../../api/group";
import { SubjectApi } from "../../../api/subject";
import { StuffApi } from "../../../api/stuff";
import { SecurityApi } from "../../../api/security";
import { Party, DEFAULT_FORMATION_PATH } from "../Party";
import { PartyRecord } from "../../../lib/party/PartyRecord";
import { PartyGroupProvider } from "../../../lib/party/PartyGroupProvider";
import type { PartyOpResult, PartySimpleResult } from "../../../api/party";
import { PartyApi } from "../../../api/party";

const PartyApiCallers = SecurityPolicies.FromModule("/api/party#PartyApi");
/** The F3 member face (PartyMember hosts) forwards here as the member. */
const PartyMemberCallers = SecurityPolicies.AnyOf(
  PartyApiCallers,
  SecurityPolicies.AllOf(
    SecurityPolicies.FromMixin("PartyMemberMixin"),
    SecurityPolicies.SelfSubject(0),
  ),
);

/**
 * The roster materialization is also callable by the self-warming
 * `PartyRoster` singleton (the boot()-retirement shape): the provider
 * + record machinery stays module-private HERE, the manifest home
 * drives it at onCreate.
 */
const PartyBootCallers = SecurityPolicies.AnyOf(
  PartyApiCallers,
  SecurityPolicies.FromTemplate("/platform/idea/PartyRoster"),
);

/** The party: grouping provider, module-level so it survives a logic-
 * singleton recreation (fireChange reaches the same instance registered
 * with GroupRegistry). */
let partyProvider: PartyGroupProvider | null = null;

/**
 * PartyLogic — the party operational core behind {@link PartyApi}.
 *
 * Lives at `/platform/idea/api/party`; the `PartyApi` statics forward here. Owns two
 * things: the **combat friend/foe seam** (`sideOf`/`areAllied` — the two
 * pure functions combat consumes, read straight off the party's own
 * roster, never `GroupApi`) and the **party lifecycle** (form / invite /
 * accept / leave / kick / disband / transfer / side / muster / stand-down).
 *
 * A party is a first-class **Idea**: its state is encapsulated on the
 * object and it is discovered through the Stuff graph
 * (`StuffApi.findByTemplatePath`) — there is no central registry map.
 * Durable parties are mirrored into a {@link PartyRecord} document (which
 * doubles as the queryable durable index + the boot-warm source);
 * ad-hoc parties are Ideas that never persist.
 *
 * Heavy logic lives in module-private functions so nothing routes through
 * the instance proxy mid-operation (the `ConditionLogic` precedent).
 *
 * @internal
 */
@Unshadowable
export class PartyLogic extends ApiLogic {
  /** Boot: register the `party:` provider + re-materialize durable parties
   * into live Ideas. Called from `AppBootstrap` after `GroupRegistry`. */
  /**
   * Register the `party:` grouping provider + re-materialize durable
   * parties into live Ideas. Idempotent. Driven by `PartyRoster.warm`
   * (the manifest onCreate).
   */
  @CallSecurity(PartyBootCallers)
  public async materializeRoster(): Promise<void> {
    return bootImpl();
  }

  /* ───────────────── the combat seam (sync) ───────────────── */

  @CallSecurity(PartyApiCallers)
  public sideOf(combatant: Stuff): string {
    return sideOfImpl(combatant);
  }

  @CallSecurity(PartyApiCallers)
  public areAllied(a: Stuff, b: Stuff): boolean {
    return sideOfImpl(a) === sideOfImpl(b);
  }

  @CallSecurity(PartyApiCallers)
  public formationPathOf(combatant: Stuff): string {
    return formationPathOfImpl(combatant);
  }

  @CallSecurity(PartyApiCallers)
  public roleOf(combatant: Stuff): string {
    return roleOfImpl(combatant);
  }

  @CallSecurity(PartyApiCallers)
  public isCaptain(combatant: Stuff): boolean {
    return isCaptainImpl(combatant);
  }

  @CallSecurity(PartyApiCallers)
  public activePartyOf(member: Stuff): Party | null {
    return activePartyOfImpl(member);
  }

  @CallSecurity(PartyApiCallers)
  public async partiesOf(memberId: string): Promise<readonly Party[]> {
    return partiesOfImpl(memberId);
  }

  /* ───────────────── lifecycle (async) ───────────────── */

  @CallSecurity(PartyMemberCallers)
  public async form(
    founder: Stuff,
    name: string,
    durable: boolean,
  ): Promise<PartyOpResult> {
    return formImpl(founder, name, durable);
  }

  @CallSecurity(PartyMemberCallers)
  public async invite(inviter: Stuff, invitee: Stuff): Promise<PartyOpResult> {
    return inviteImpl(inviter, invitee);
  }

  @CallSecurity(PartyMemberCallers)
  public async accept(invitee: Stuff): Promise<PartyOpResult> {
    return acceptImpl(invitee);
  }

  @CallSecurity(PartyMemberCallers)
  public async enlist(hirer: Stuff, hiree: Stuff): Promise<PartySimpleResult> {
    return enlistImpl(hirer, hiree);
  }

  @CallSecurity(PartyMemberCallers)
  public async leave(member: Stuff): Promise<PartySimpleResult> {
    return leaveImpl(member);
  }

  @CallSecurity(PartyMemberCallers)
  public async kick(captain: Stuff, targetId: string): Promise<PartySimpleResult> {
    return kickImpl(captain, targetId);
  }

  @CallSecurity(PartyMemberCallers)
  public async disband(captain: Stuff): Promise<PartySimpleResult> {
    return disbandImpl(captain);
  }

  @CallSecurity(PartyMemberCallers)
  public async transfer(
    captain: Stuff,
    newCaptainId: string,
  ): Promise<PartySimpleResult> {
    return transferImpl(captain, newCaptainId);
  }

  @CallSecurity(PartyMemberCallers)
  public async setSide(captain: Stuff, side: string): Promise<PartySimpleResult> {
    return setSideImpl(captain, side);
  }

  @CallSecurity(PartyMemberCallers)
  public async setFormation(
    captain: Stuff,
    name: string,
  ): Promise<PartySimpleResult> {
    return setFormationImpl(captain, name);
  }

  @CallSecurity(PartyMemberCallers)
  public async assignRole(
    captain: Stuff,
    role: string,
    targetId: string,
  ): Promise<PartySimpleResult> {
    return assignRoleImpl(captain, role, targetId);
  }

  @CallSecurity(PartyMemberCallers)
  public async muster(member: Stuff, name: string): Promise<PartyOpResult> {
    return musterImpl(member, name);
  }

  @CallSecurity(PartyMemberCallers)
  public async standDown(member: Stuff): Promise<PartySimpleResult> {
    return standDownImpl(member);
  }
}

/* ───────────────────────── boot / materialize ───────────────────────── */

async function bootImpl(): Promise<void> {
  if (!partyProvider) partyProvider = new PartyGroupProvider();
  const reg = await GroupApi.registry();
  reg.register(partyProvider);
  // Re-materialize durable parties from their records into live Ideas.
  const records = await PartyRecord.find<PartyRecord>({});
  for (const rec of records) {
    if (!rec.path || StuffApi.findByTemplatePath(rec.path)) continue;
    await materializeParty(rec);
  }
}

/** Create a live Party Idea from a durable record (boot warm / lazy). */
async function materializeParty(rec: PartyRecord): Promise<Party> {
  // ⭐ Clone the row with the record's path as the MINTED IDENTITY. The
  // lineage is `/platform/idea/Party`; the identity is this party's.
  // (`setTemplatePath` on a fresh `create` is the pattern D17 retired —
  // it made the minted identity masquerade as a lineage.)
  const party = await StuffApi.clone<Party>(
    '/platform/idea/Party',
    undefined,
    // identity-keyed-by: own-record — `PartyRecord.path` IS this string
    // (we are standing the party up FROM that record), and every
    // member's `activePartyPath` references it. Not re-derivable (a
    // uuid), but recorded, which is the other half of the rule.
    { asIdentityPath: rec.path },
  );
  // The party's formation loads with it (documents D7).
  if (rec.formationPath) await PartyApi.formations().ensure(rec.formationPath);
  party.applyRecord(rec);
  return party;
}

/** Upsert a durable party's record (a no-op for an ad-hoc party). */
async function persistParty(party: Party): Promise<void> {
  if (!party.isDurable()) return;
  const path = party.getIdentityPath();
  if (!path) return;
  const existing = (await PartyRecord.find<PartyRecord>({ path }))[0];
  await party.toRecord(existing).save();
}

function fireChange(party: Party): void {
  const path = party.getIdentityPath();
  if (path) partyProvider?.fireChange(path);
}

/* ───────────────────────── member identity ───────────────────────── */

/** A combatant's durable member ref: an Avatar's playerId, else its
 * templatePath. Party members answer for themselves
 * (`PartyMember.partyMemberId`); the fallback covers the non-member
 * combatants `sideOf` keys (rung 3). */
function memberIdOf(s: Stuff): string {
  if (MixinApi.isPartyMember(s)) return s.partyMemberId();
  if (PlayerApi.isAvatarStuff(s)) return s.getPlayerId() ?? "";
  return s.getIdentityPath() ?? "";
}

/** Resolve a member ref back to a live Stuff, or null. */
function resolveMember(id: string): Stuff | null {
  if (id.startsWith("/")) {
    return StuffApi.findByTemplatePath<Stuff>(id) ?? null;
  }
  return (PlayerApi.findAvatarByPlayerId(id) as Stuff | undefined) ?? null;
}

/** The live Party Idea at a templatePath, or null. */
function partyAt(path: string): Party | null {
  const stuff = StuffApi.findByTemplatePath(path);
  return stuff instanceof Party ? stuff : null;
}

/* ───────────────────────── the seam ───────────────────────── */

function sideOfImpl(combatant: Stuff): string {
  // Rung 1 — an active party's combatSide (de jure: Avatar / Mercenary).
  if (MixinApi.isPartyMember(combatant)) {
    const path = combatant.getActivePartyPath();
    if (path) {
      const party = partyAt(path);
      if (party) return party.getCombatSide();
    }
  }
  // Rung 2 — the owner's side (de facto: pet/companion). Seam only; pets
  // are unbuilt this cycle, so nothing hits this rung yet.
  // Rung 3 — a side of one, keyed by durable id (two distinct solos never
  // ally; today's 1v1 is the degenerate case). ⚠ The PERSON, not the
  // lineage — every player shares one template path, so keyed on it every
  // unpartied player was one side (controller-liquidity D11).
  return `solo:${combatant.getIdentityPath() ?? memberIdOf(combatant)}`;
}

function activePartyOfImpl(member: Stuff): Party | null {
  if (!MixinApi.isPartyMember(member)) return null;
  const path = member.getActivePartyPath();
  return path ? partyAt(path) : null;
}

/* ───────────────────── formation resolution (sync) ───────────────────── */

/** The total chain: the active party's chosen formation, else the default
 * preset. NEVER `''`/null — the caller has no null branch. */
function formationPathOfImpl(combatant: Stuff): string {
  return (
    activePartyOfImpl(combatant)?.getFormationPath() || DEFAULT_FORMATION_PATH
  );
}

function roleOfImpl(combatant: Stuff): string {
  const party = activePartyOfImpl(combatant);
  return party ? party.roleOfMember(memberIdOf(combatant)) : "";
}

function isCaptainImpl(combatant: Stuff): boolean {
  const party = activePartyOfImpl(combatant);
  return party ? party.isCaptain(memberIdOf(combatant)) : false;
}

/** The formation Idea's role vocabulary, duck-read structurally so this
 * module never imports `lib/combat` (the one-way combat→party dep). */
function formationRolesAt(path: string): readonly string[] {
  // Resident with the party (documents D7).
  return PartyApi.formations().need(path).roles;
}

async function partiesOfImpl(memberId: string): Promise<readonly Party[]> {
  const records = await PartyRecord.find<PartyRecord>({ memberIds: memberId });
  const out: Party[] = [];
  for (const rec of records) {
    out.push(partyAt(rec.path) ?? (await materializeParty(rec)));
  }
  return out;
}

/* ───────────────────────── lifecycle impls ───────────────────────── */

async function formImpl(
  founder: Stuff,
  name: string,
  durable: boolean,
): Promise<PartyOpResult> {
  if (!MixinApi.isPartyMember(founder)) {
    return { ok: false, reason: "not-a-party-member" };
  }
  if (founder.getActivePartyPath()) {
    return { ok: false, reason: "already-in-a-party" };
  }
  const trimmed = name.trim();
  if (!trimmed) return { ok: false, reason: "name-required" };
  if (durable) {
    const clash = await PartyRecord.find<PartyRecord>({ name: trimmed });
    if (clash.length > 0) return { ok: false, reason: "name-taken" };
  }

  const founderId = memberIdOf(founder);
  const party = await StuffApi.clone<Party>(
    '/platform/idea/Party',
    undefined,
    // identity-keyed-by: own-record — the record written just below
    // carries this path, and members reference it by
    // `activePartyPath`. Recorded, not re-derivable.
    { asIdentityPath: `/platform/idea/party/${SecurityApi.uuid()}` },
  );
  party.setName(trimmed);
  party.setFounderId(founderId);
  party.setCaptainId(founderId);
  party.setDurable(durable);
  party.admit(founder);
  await persistParty(party);

  // ⭐ Party chat (the floor build, N4): a subject in the leader's home,
  // `/home/<leader>/party`, chat lit, private and read by the party (its
  // roster ref — chat is a consumer of the grouping facade). It stays where
  // it was made until the party disbands. Homes are players' only: a
  // founder with none (an NPC) founds a party with no chat subject.
  const home = MixinApi.isWorkspace(founder) ? founder.getHomePath() : null;
  if (home === null) {
    console.info(`PartyLogic.form: ${founder.getIdentityPath() ?? 'a founder'} has no home; the party has no chat subject`);
  } else {
    const chatPath = `${home}/party`;
    await SubjectApi.makeFor(
      chatPath,
      { title: trimmed, surfaces: { 'open-chat': {} } },
      { mode: 'private', allow: [party.partyRef()] },
    );
    party.setChannelRef(chatPath);
    await persistParty(party);
  }
  return { ok: true, party };
}

async function inviteImpl(
  inviter: Stuff,
  invitee: Stuff,
): Promise<PartyOpResult> {
  const party = activePartyOfImpl(inviter);
  if (!party) return { ok: false, reason: "not-in-a-party" };
  if (!party.isCaptain(memberIdOf(inviter))) {
    return { ok: false, reason: "not-the-captain" };
  }
  if (!MixinApi.isPartyMember(invitee)) {
    return { ok: false, reason: "cannot-join" };
  }
  if (invitee.getActivePartyPath()) {
    return { ok: false, reason: "target-already-in-a-party" };
  }
  party.extendInvite(invitee);
  return { ok: true, party };
}

async function acceptImpl(invitee: Stuff): Promise<PartyOpResult> {
  if (!MixinApi.isPartyMember(invitee)) {
    return { ok: false, reason: "cannot-join" };
  }
  if (invitee.getActivePartyPath()) {
    return { ok: false, reason: "already-in-a-party" };
  }
  const path = invitee.getPendingInvitePartyPath();
  if (!path) return { ok: false, reason: "no-invite" };
  const party = partyAt(path);
  if (!party) return { ok: false, reason: "invite-expired" };

  party.admit(invitee);
  await persistParty(party);
  fireChange(party);
  return { ok: true, party };
}

/** Add a member with no invite handshake (the merc-hire path). */
async function enlistImpl(
  hirer: Stuff,
  hiree: Stuff,
): Promise<PartySimpleResult> {
  const party = activePartyOfImpl(hirer);
  if (!party) return { ok: false, reason: "not-in-a-party" };
  if (!party.isCaptain(memberIdOf(hirer))) {
    return { ok: false, reason: "not-the-captain" };
  }
  if (!MixinApi.isPartyMember(hiree)) {
    return { ok: false, reason: "cannot-join" };
  }
  if (hiree.getActivePartyPath()) {
    return { ok: false, reason: "target-already-in-a-party" };
  }
  party.admit(hiree);
  await persistParty(party);
  fireChange(party);
  return { ok: true };
}

async function leaveImpl(member: Stuff): Promise<PartySimpleResult> {
  if (!MixinApi.isPartyMember(member)) {
    return { ok: false, reason: "not-in-a-party" };
  }
  const party = activePartyOfImpl(member);
  if (!party) return { ok: false, reason: "not-in-a-party" };
  party.release(memberIdOf(member), member);
  await settleAfterDeparture(party);
  return { ok: true };
}

async function kickImpl(
  captain: Stuff,
  targetId: string,
): Promise<PartySimpleResult> {
  const party = activePartyOfImpl(captain);
  if (!party) return { ok: false, reason: "not-in-a-party" };
  if (!party.isCaptain(memberIdOf(captain))) {
    return { ok: false, reason: "not-the-captain" };
  }
  if (targetId === memberIdOf(captain)) {
    return { ok: false, reason: "cannot-kick-self" };
  }
  if (!party.isMember(targetId)) return { ok: false, reason: "not-a-member" };
  const target = resolveMember(targetId);
  party.release(
    targetId,
    target && MixinApi.isPartyMember(target) ? target : null,
  );
  await settleAfterDeparture(party);
  return { ok: true };
}

/**
 * Settle a party after `Party.release` ran a departure: the empty-party
 * terminus (ad-hoc → destructed; durable → dormant) + persist + change
 * fan-out. Shared by leave / kick / stand-down. The roster removal and
 * captain succession are the party's own transition (`release`), not
 * repeated here.
 */
async function settleAfterDeparture(party: Party): Promise<void> {
  if (party.size() === 0) {
    if (party.isDurable()) {
      party.setCaptainId(""); // persists dormant + empty
      await persistParty(party);
      fireChange(party);
    } else {
      fireChange(party);
      StuffApi.destruct(party); // ad-hoc evaporates
    }
    return;
  }
  await persistParty(party);
  fireChange(party);
}

async function disbandImpl(captain: Stuff): Promise<PartySimpleResult> {
  const party = activePartyOfImpl(captain);
  if (!party) return { ok: false, reason: "not-in-a-party" };
  if (!party.isCaptain(memberIdOf(captain))) {
    return { ok: false, reason: "not-the-captain" };
  }
  const path = party.getIdentityPath();
  // The party's chat closes with it (N4) — read-only, kept at its path.
  if (party.getChannelRef()) await SubjectApi.closeFor(party.getChannelRef());
  // Stand every online member down (their pointer, the party acting).
  for (const id of [...party.getMemberIds()]) {
    const m = resolveMember(id);
    if (m && MixinApi.isPartyMember(m)) party.dismiss(m);
  }
  if (party.isDurable() && path) {
    const rec = (await PartyRecord.find<PartyRecord>({ path }))[0];
    if (rec) {
      try {
        await rec.delete();
      } catch {
        /* already gone */
      }
    }
  }
  StuffApi.destruct(party);
  return { ok: true };
}

async function transferImpl(
  captain: Stuff,
  newCaptainId: string,
): Promise<PartySimpleResult> {
  const party = activePartyOfImpl(captain);
  if (!party) return { ok: false, reason: "not-in-a-party" };
  if (!party.isCaptain(memberIdOf(captain))) {
    return { ok: false, reason: "not-the-captain" };
  }
  if (!party.isMember(newCaptainId)) {
    return { ok: false, reason: "not-a-member" };
  }
  party.setCaptainId(newCaptainId);
  await persistParty(party);
  return { ok: true };
}

async function setSideImpl(
  captain: Stuff,
  side: string,
): Promise<PartySimpleResult> {
  const party = activePartyOfImpl(captain);
  if (!party) return { ok: false, reason: "not-in-a-party" };
  if (!party.isCaptain(memberIdOf(captain))) {
    return { ok: false, reason: "not-the-captain" };
  }
  party.setCombatSide(side);
  await persistParty(party);
  return { ok: true };
}

async function setFormationImpl(
  captain: Stuff,
  name: string,
): Promise<PartySimpleResult> {
  const party = activePartyOfImpl(captain);
  if (!party) return { ok: false, reason: "not-in-a-party" };
  if (!party.isCaptain(memberIdOf(captain))) {
    return { ok: false, reason: "not-the-captain" };
  }
  // ⭐ A formation document's PATH (the controller named it), or — for a
  // script or a fixture — a word or a trailing part of the path naming one
  // alone (paths W4). Resolving it loads it, so a mid-fight switch is live
  // by its next beat (the beat's consult is a sync read).
  const ref = name.trim();
  if (!ref) return { ok: false, reason: "unknown-formation" };
  const named = await PartyApi.formations().pathNamed(ref);
  if (named.kind !== "one") return { ok: false, reason: "unknown-formation" };
  const path = named.one.path;
  party.setFormationPath(path);
  await persistParty(party);
  fireChange(party);
  // The formation shift is a leadership act — the captain banks a
  // `command` deed (fire-and-forget; a failed mint never blocks the
  // switch). Advancement never imports party — the dep is one-way.
  if (MixinApi.isAdvancing(captain))
    void captain.creditDeed({
    discipline: "command",
    difficulty: "standard",
    outcome: "success",
  }).catch(() => {});
  return { ok: true };
}

async function assignRoleImpl(
  captain: Stuff,
  role: string,
  targetId: string,
): Promise<PartySimpleResult> {
  const party = activePartyOfImpl(captain);
  if (!party) return { ok: false, reason: "not-in-a-party" };
  if (!party.isCaptain(memberIdOf(captain))) {
    return { ok: false, reason: "not-the-captain" };
  }
  if (!party.isMember(targetId)) return { ok: false, reason: "not-a-member" };
  const formationPath = party.getFormationPath();
  if (!formationPath) return { ok: false, reason: "no-formation" };
  const roles = formationRolesAt(formationPath);
  // ⭐ A role of the formation's own vocabulary, by the one rule.
  const named = GrammarApi.nameAmong(role, roles.map((r) => ({ value: r, keywords: [r], title: r })));
  if (named.kind !== 'one') {
    return { ok: false, reason: "unknown-role" };
  }
  const wanted = named.one;
  party.assignRole(targetId, wanted);
  await persistParty(party);
  return { ok: true };
}

async function musterImpl(
  member: Stuff,
  name: string,
): Promise<PartyOpResult> {
  if (!MixinApi.isPartyMember(member)) {
    return { ok: false, reason: "not-a-party-member" };
  }
  const memberId = memberIdOf(member);
  // ⭐ One of YOUR crews, by its chosen name through the one rule (naming
  // overhaul D-C5 rule 6).
  // Your crews by the indexed roster (`parties {memberIds}`), never every crew.
  const records = await PartyRecord.find<PartyRecord>({ memberIds: memberId });
  const named = GrammarApi.nameAmong(name, records.map((r) => ({ value: r, keywords: [r.name.toLowerCase()], title: r.name })));
  const rec = named.kind === 'one' ? named.one : named.kind === 'tie' ? named.tie[0]! : undefined;
  if (!rec) return { ok: false, reason: "no-such-crew" };
  const party = partyAt(rec.path) ?? (await materializeParty(rec));

  // Recall overwrites the current active pointer — the one-active-party
  // rule is the overwrite (a durable crew keeps you on its roster, so
  // the prior party needs no roster-side settling here).
  party.recall(member);
  return { ok: true, party };
}

async function standDownImpl(member: Stuff): Promise<PartySimpleResult> {
  if (!MixinApi.isPartyMember(member) || !member.getActivePartyPath()) {
    return { ok: false, reason: "not-in-a-party" };
  }
  const party = activePartyOfImpl(member);
  // Stand-down semantics differ by lifetime: a **durable** crew keeps you
  // on its roster (dormant — `muster` re-activates), while an **ad-hoc**
  // party has no dormant state, so standing down is simply leaving it.
  if (party) {
    if (party.isDurable()) {
      party.dismiss(member);
    } else {
      party.release(memberIdOf(member), member);
      await settleAfterDeparture(party);
    }
  } else {
    // Janitorial: a stale pointer with no live Party Idea to act — the
    // logic's own arm on the member contract covers this.
    member._setActivePartyPath("");
  }
  return { ok: true };
}
