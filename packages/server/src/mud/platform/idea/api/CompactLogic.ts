// CompactLogic — the hot-reloadable logic singleton behind CompactApi.
// (Doc comment on the class below so @internal lands on the reflection.)

import { ApiLogic } from "../../../lib/stuff/ApiLogic";
import { CallSecurity, Unshadowable } from "../../../lib/security/decorators";
import { SecurityPolicies } from "../../../lib/security/SecurityPolicies";
import { Stuff } from "../../../lib/stuff/Stuff";
import { StuffApi } from "../../../api/stuff";
import { SecurityApi } from "../../../api/security";
import { StandingApi } from "../../../api/standing";
import { ParcelApi } from "../../../api/parcel";
import { GroupApi } from "../../../api/group";
import { SubjectApi } from "../../../api/subject";
import { PlayerApi } from "../../../api/player";
import { ExecutionContextApi } from "../../../api/execution-context";
import { EmploymentApi } from "../../../api/employment";
import { MixinApi } from "../../../api/mixin";
import type { Organization } from "../../../lib/employment/Organization";
import type { PrincipalRef } from "../../../lib/employment/Authority";
import type Avatar from "../../../lib/character/Avatar";

type OrganizationStuff = Stuff & Organization;
import { TemplatePaths, TemplatePathPrefixes } from "../../../lib/paths";
import { User } from "../../../lib/identity/User";
import { Refusal } from "../../../lib/errors";
import { VoteApi } from "../../../api/vote";
import { PersistableApi } from "../../../api/persistable";
import { Mixins } from "../../../lib/mixin";
import type { Office, BodyOfficeRoster } from "../../../lib/governance/Office";
import type {
  OfficeHolderResult,
  OfficeAssignResult,
  OfficeVacateResult,
  OfficeRefusal,
} from "../../../lib/governance/Office";
import type OfficeRegistry from "../registry/OfficeRegistry";
import { CommandApi } from "../../../api/command";
import { EventApi } from "../../../api/event";
import { Events, type OfficeChangedEvent } from "../../../lib/events";
import { WorldClockApi } from "../../../api/worldclock";
import { Mml } from "../../../api/mml";
import { AppApi } from "../../../api/app";
import { AppSettingKeys } from "../../../lib/config/AppSettings";
import type {
  CommitteeView,
  CommitteeChannelView,
  CompactCharacterView,
  CompactPublicFace,
} from "../../../api/compact";

const CompactApiCallers = SecurityPolicies.FromModule(
  "/api/compact#CompactApi"
);

// ───────────────────────── the office half ─────────────────────────
// (merged from the retired OfficeLogic — the Compact's seats)

const OFFICE_REGISTRY_PATH = TemplatePaths.officeRegistry;

/**
 * Avatar-shaped sniff: only Avatar instances carry a non-empty
 * playerId. NPCs and props fail closed without touching the Registry.
 */
function playerIdOfQuick(subject: Stuff): string | null {
  const id = subject.getPlayerId();
  return id && id.length > 0 ? id : null;
}

/**
 * Resolve the OfficeRegistry without forcing a clone. In production it
 * is cloned by `AppBootstrap`; in test harnesses without a live
 * Registry the office predicates fail **closed** (a missing Registry
 * means "we cannot prove this player holds office" — failing open would
 * silently grant office authority).
 */
let officeRegistryRef: OfficeRegistry | null = null;
function lookupOfficeRegistry(): OfficeRegistry | null {
  if (officeRegistryRef) return officeRegistryRef;
  const reg = StuffApi.findByTemplatePath<OfficeRegistry>(
    OFFICE_REGISTRY_PATH
  );
  if (reg) officeRegistryRef = reg;
  return reg ?? null;
}

/** The seat whose holder answers for the executive, and appoints its seats. */
const PRIME_MINISTER = "/compact/offices/prime-minister";
/** The seat the Prime Minister may not also hold (Art. VI.5: two hands). */
const ARCHIVIST = "/compact/offices/archivist";

// ─────────────────────── the Compact character ───────────────────────
// (front-page-sources D1–D6) Every account takes part in the Compact
// through one character. The designation is one field on the account's
// own `User` row, read through `User.compactCharacterId()`.

/**
 * The account behind `subject`: the body's own account pointer, else the
 * account of the session driving it (a `Login` has no body, only a
 * session), else — a body with a durable id and nobody connected — the
 * account row that lists it. An anonymous session has no account.
 */
async function accountOf(subject: Stuff): Promise<User | null> {
  if (PlayerApi.isAvatarStuff(subject)) {
    const own = SecurityApi.projectAcross(subject, undefined, () => subject.getUser());
    if (own) return own.anonymous ? null : own;
  }
  if (MixinApi.isHasInteractive(subject)) {
    for (const interactive of subject.getInteractives()) {
      const user = interactive.getUser();
      return user.anonymous ? null : user;
    }
  }
  const playerId = playerIdOfQuick(subject);
  return playerId === null ? null : accountOfPlayer(playerId);
}

/** The account row that lists `playerId` (the live body's pointer first). */
async function accountOfPlayer(playerId: string): Promise<User | null> {
  // Read across: asked from inside a circle, the body of record stands outside.
  const body = PlayerApi.findAvatarByPlayerId(playerId);
  const live = body && SecurityApi.projectAcross(body, undefined, () => body.getUser());
  if (live && !live.anonymous) return live;
  const [row] = await User.find<User>({ playerIds: playerId });
  return row ?? null;
}

/** A character's name: its body's while it is here, else its record's. */
/**
 * A character's FULL name — what the roster card, `player`, `standing` and
 * the front page's host line all print. ⚠ Live or not, the same words: the
 * stored given name alone (`storedNameOf`) left an offline Compact
 * character as *Odile* where a resident one read *Odile Marsh* (W7 drive).
 */
async function characterName(playerId: string): Promise<string> {
  return (await PlayerApi.nameInFullOf(playerId)) ?? playerId;
}

/** The durable subject key a character's standing is under. */
function identityPathOf(playerId: string): string {
  return `${TemplatePathPrefixes.avatar}${playerId}`;
}

/** The office a reference names (a path, or a Compact key), through the one door (the registry), or null. */
async function officeOf(ref: string): Promise<Office | null> {
  return (await lookupOfficeRegistry()?.office(ref)) ?? null;
}

/** Every office under `bodyPath` (the Compact's), in the roster's order, through the registry. */
async function everyOffice(bodyPath: string = COMPACT): Promise<Office[]> {
  return (await lookupOfficeRegistry()?.offices(bodyPath)) ?? [];
}

/** The Compact's root: its offices at `/compact/offices`, its declaration at `/compact`. */
const COMPACT = "/compact";
/** The guilds' root: a guild's body sits at `/guild/<name>` (paths D6). */
const GUILD_ROOT = "/guild";

/** The kinds `--in` names a roll of offices by: a body's, or a polity's (the Compact). */
const OFFICE_ROLL_KINDS = ["body", "polity"] as const;

/**
 * ⭐ Where `office … --in <word>` lists and seats (paths D10): nothing typed
 * is the Compact; a path is itself; any other word is found among the
 * bodies' and polities' paths by its last segment, as the floor's `--in`
 * is (`GrammarApi.pathAmong`), refused by the floor's own rows when it
 * names none or several. Its name heads the roster (`Moderators' Guild`).
 */
async function rollNamed(typed: string | undefined): Promise<{ path: string; name: string }> {
  const word = (typed ?? "").trim().replace(/\/+$/, "");
  if (word === "") return { path: COMPACT, name: "Compact" };
  const { DocumentApi } = await import("../../../api/document");
  const { GrammarApi } = await import("../../../api/grammar");
  let path = word;
  if (!word.startsWith("/")) {
    const leaf = word.split("/").pop() ?? word;
    const paths: string[] = [];
    for (const kind of OFFICE_ROLL_KINDS) {
      for (const d of await DocumentApi.findByKey(kind, "word", { eq: leaf.toLowerCase() })) paths.push(d.getPath());
    }
    const named = GrammarApi.pathAmong(word, paths);
    if (named.kind === "none") throw new Refusal("floor-no-such-body", { word });
    if (named.kind !== "one") throw new Refusal("floor-body-ambiguous", { word, paths: [...named.tie].sort().join(", ") });
    path = named.one;
  }
  const doc = await DocumentApi.read(path);
  if (!doc || !(OFFICE_ROLL_KINDS as readonly string[]).includes(doc.getKind())) throw new Refusal("floor-no-such-body", { word });
  const name = doc.getData().name;
  return { path, name: typeof name === "string" && name !== "" ? name : path };
}

/**
 * ⭐ The one check of who may hold a seat (paths D10): `/compact` declares
 * one Compact character per account (Offices Act 2.2), so a seat or office
 * under it goes to an account's Compact character alone; outside it (a
 * guild's office) any player's character may hold it. `null` when they
 * may. Asked once, at every seating: an appointment, an election's, the
 * harness's.
 *
 * @nothing the player may hold the seat: it is not under `/compact`, the
 *   Compact's polity reserves nothing, or theirs is the Compact character
 *   it is reserved for.
 */
async function seatRefusal(path: string, playerId: string): Promise<OfficeRefusal | null> {
  // ⭐ P29 (finalize #8): the rule is the Compact's, read from `/compact`'s
  // own polity and nowhere else — a polity document is plain content, so one
  // saved lower down by whoever holds a pen under `/compact` must not loosen
  // it, and a seat outside `/compact` (a guild's) is not under it at all.
  // Only `/compact` is read (it is public), so a seating under a private
  // path never meets an ancestor its actor may not read.
  if (path !== COMPACT && !path.startsWith(`${COMPACT}/`)) return null;
  const { DocumentApi } = await import("../../../api/document");
  const doc = await DocumentApi.read(COMPACT);
  if (doc === null || doc.getKind() !== "polity" || doc.getData().holders !== "compact-character") return null;
  const account = playerId.length > 0 ? await accountOfPlayer(playerId) : null;
  if ((account?.compactCharacterId() ?? null) === playerId) return null;
  // ⛔ Never the account's Compact character's name: that would link
  // two characters to one account for the person assigning (D10a).
  return { ok: false, reason: "office-needs-compact-character", facts: { name: await characterName(playerId) } };
}

/**
 * ⭐ The lock (D4): why the account's Compact character may not change now,
 * or `null` when it may. Seated in an APPOINTED office (the Prime
 * Minister's seat, held by rule, follows the designation, so it is not a
 * lock) — or the account holding a position on an open vote of the
 * floor, whose ballot names this character as whose standing weighs it
 * (floor D14).
 * The future character-deletion act asks the same question (D2).
 *
 * @nothing no seat and no open vote holds the designation: there is no
 * lock to name, and the caller goes on to designate.
 */
async function compactLockOf(playerId: string, accountKey: string): Promise<Refusal | null> {
  const name = await characterName(playerId);
  const reg = lookupOfficeRegistry();
  if (reg) {
    for (const office of await everyOffice()) {
      if (office.isElected()) continue;
      const held = await reg.holderOf(office.getPath());
      if (held.kind === "seated" && held.holderPlayerId === playerId) {
        return new Refusal("compact-seated", {
          name,
          office: office.getDisplayName(),
        });
      }
    }
  }
  // ⭐ Only "does it hold one" leaves the vote substrate — never which, or how.
  if (await VoteApi.holdsOpenPosition(accountKey)) return new Refusal("compact-vote-open", { name });
  return null;
}

/**
 * ⭐ D6 — after a designation every live object for the account agrees.
 * `Avatar.user` is a runtime pointer, and two sessions (or a body already
 * in the world when a second login connected) can each hold their own
 * `User` object for one account, so the new value is stamped on all of
 * them — the account's bodies, and the sessions driving them.
 */
function restampLiveAccounts(saved: User, also: Stuff): void {
  const users = new Set<User>();
  const collect = (holder: Stuff): void => {
    if (PlayerApi.isAvatarStuff(holder)) {
      const own = holder.getUser();
      if (own) users.add(own);
    }
    if (MixinApi.isHasInteractive(holder)) {
      for (const interactive of holder.getInteractives()) {
        users.add(interactive.getUser());
      }
    }
  };
  collect(also);
  for (const id of saved.playerIds) {
    const body = PlayerApi.findAvatarByPlayerId(id);
    if (body) collect(body);
  }
  for (const user of users) {
    if (user === saved) continue;
    if (String(user._id ?? "") !== String(saved._id ?? "")) continue;
    // A body in the world since before a character was made holds a copy that
    // does not list it: the copy takes the account's characters first, or the
    // new one is refused as a stranger's after the choice is already saved.
    user.playerIds = [...saved.playerIds];
    if (saved.compactPlayerId !== undefined) {
      user.setCompactCharacter(saved.compactPlayerId);
    }
  }
}

async function compactCharacterOfImpl(
  subject: Stuff | null
): Promise<CompactCharacterView | null> {
  if (subject === null) return null;
  const user = await accountOf(subject);
  const playerId = user?.compactCharacterId() ?? null;
  if (playerId === null) return null;
  return { playerId, name: await characterName(playerId) };
}

async function designateImpl(
  subject: Stuff,
  target: string
): Promise<CompactCharacterView | Refusal> {
  const user = await accountOf(subject);
  if (!user || user.playerIds.length === 0) {
    return new Refusal("compact-no-account", {});
  }
  if (!user.playerIds.includes(target)) {
    return new Refusal("compact-not-yours", { name: target });
  }
  const name = await characterName(target);
  const current = user.compactCharacterId();
  if (current === target) return new Refusal("compact-unchanged", { name });
  if (current !== null) {
    const lock = await compactLockOf(current, `account:${String(user._id ?? "")}`);
    if (lock) return lock;
  }
  // ⭐ Before the pointer moves, not at the save: the account object is the
  // session's own and outlives a circle, where the save is refused.
  SecurityApi.assertFieldMutation(subject, "designate");
  user.setCompactCharacter(target);
  await user.save();
  restampLiveAccounts(user, subject);
  // (Make and Play are the account's — every character's lines count, so
  // nothing moves when the Compact character does; standing plan W1.)
  // The capital ledger answers the account's holders to its Compact
  // character: a new one carries the account's capital (capital-faucet D4).
  await StandingApi.accountChanged(String(user._id ?? ""));
  console.info(
    `[CompactLogic] account ${String(user._id ?? "")} took part in the Compact as ${target} (was ${current ?? "none"})`
  );
  return { playerId: target, name };
}

/**
 * ⭐ D10 — a seat goes only to whom the polity over it admits (`seatRefusal`:
 * under /compact, an account's Compact character). Shared by the verb's
 * narrow entry and its test twin, so the harness cannot seat what the game
 * would refuse. The registry's `assign` stays a write.
 */
async function seatImpl(
  reg: OfficeRegistry,
  playerId: string,
  office: Office
): Promise<OfficeAssignResult> {
  const id = playerId.trim();
  const refused = await seatRefusal(office.getPath(), id);
  if (refused) return refused;
  return reg.assign(id, office.getPath());
}

/** The refusal for an office reference that names no office. */
async function noSuchOffice(officeRef: string): Promise<OfficeRefusal> {
  return {
    ok: false,
    reason: "no-such-name",
    facts: {
      what: officeRef,
      noun: "office",
      offered: (await everyOffice()).map((o) => o.getDisplayName()).join(", "),
    },
  };
}

/**
 * ⭐ D5 — who may seat or empty `office`, asked of the acting character:
 * an elected seat is nobody's to appoint (`office-elected`); otherwise
 * only whoever may exercise the office that seats it
 * (`office-not-appointer`). `null` when the actor may.
 *
 * @nothing the actor holds the appointing office: there is no refusal,
 * and the act goes on.
 */
async function appointerRefusal(
  reg: OfficeRegistry,
  office: Office
): Promise<OfficeRefusal | null> {
  if (office.isElected()) {
    return { ok: false, reason: "office-elected", facts: { office: office.getDisplayName() } };
  }
  return (await appointingOffice(reg, office)) === null
    ? {
        ok: false,
        reason: "office-not-appointer",
        facts: { appointer: await appointerWords(reg, office) },
      }
    : null;
}

/**
 * The appointer through which the acting character may seat `office` now —
 * the first of its appointers they may exercise (the Sergeant at Arms: a
 * seated Speaker, else the Prime Minister; the Guild Clerk: the Guild
 * Master) — in words, or null.
 */
async function appointingOffice(reg: OfficeRegistry, office: Office): Promise<string | null> {
  const actor = ExecutionContextApi.getActor();
  const actorId = actor instanceof Stuff ? playerIdOfQuick(actor) : null;
  if (actorId === null) return null;
  for (const ref of await reg.appointersNow(office.getPath())) {
    if (!(await reg.holdsOffice(actorId, ref))) continue;
    // A body's seat (`<body>:<house>`) is named by its title; an office by its name.
    return ref.includes(":") ? reg.appointerWords(office.getPath()) : ((await officeOf(ref))?.getDisplayName() ?? ref);
  }
  return null;
}

/** Who seats `office` now, in words — its first appointer able to (`office-not-appointer`'s fact). */
async function appointerWords(reg: OfficeRegistry, office: Office): Promise<string> {
  return reg.appointerWords(office.getPath());
}

/** The name of the body an office belongs to, when it is not the Compact's — the act's line names it — or undefined. */
async function bodyNameOf(office: Office): Promise<string | undefined> {
  const bodyPath = office.getBodyPath();
  if (bodyPath === COMPACT) return undefined;
  const { DocumentApi } = await import("../../../api/document");
  const name = (await DocumentApi.read(bodyPath))?.getData().name;
  return typeof name === "string" && name !== "" ? name : bodyPath;
}

/**
 * The verb's act (D5), in this order: no such office → an elected seat →
 * the actor does not hold the appointing office → the two-hands rule (the
 * Prime Minister may not also hold the Archivist's seat) → the target is
 * not its account's Compact character → the write.
 */
async function assignOfficeImpl(
  playerId: string,
  officeRef: string
): Promise<OfficeAssignResult> {
  const reg = lookupOfficeRegistry();
  const office = await officeOf(officeRef);
  if (!reg || !office) return noSuchOffice(officeRef);
  const refused = await appointerRefusal(reg, office);
  if (refused) return refused;
  const by = (await appointingOffice(reg, office)) ?? "";
  const id = playerId.trim();
  // (A Prime Minister is always an account's Compact character, so asking
  // two hands before the Compact-character check refuses the same people.)
  if (office.getPath() === ARCHIVIST) {
    const pm = await reg.holderOf(PRIME_MINISTER);
    if (pm.kind === "seated" && pm.holderPlayerId === id) {
      return { ok: false, reason: "office-two-hands", facts: {} };
    }
  }
  const result = await seatImpl(reg, id, office);
  if (result.ok && result.changed) {
    await announce(office.getBodyPath(), office.getPath(), id, "office-ticker-appointed", {
      appointer: by,
      name: await characterName(id),
      office: office.getDisplayName(),
    });
  }
  if (!result.ok) return result;
  const body = await bodyNameOf(office);
  return body === undefined ? { ...result, appointer: by } : { ...result, appointer: by, body };
}

/**
 * ⭐ Floor D27, paths D9 — a house seats the winner of its election: every
 * seat is the body's own, kept by its election's record, which the floor
 * writes once this answers. Here the one check (`seatRefusal` over the
 * body's path: a Speaker of the Compact's legislature must be their
 * account's Compact character; a guild's Guild Master need not) and the
 * announcement with the elected-seating row — the one emitter of
 * `Events.OfficeChanged`, as for every office change (E5, P17), keyed
 * `<body path>:<house>`.
 */
async function seatElectedImpl(
  bodyPath: string,
  houseKey: string,
  playerId: string,
  electedBy: string,
  seatTitle: string,
  seatName: string
): Promise<OfficeAssignResult> {
  const id = playerId.trim();
  const refused = await seatRefusal(bodyPath, id);
  if (refused) return refused;
  await announce(bodyPath, `${bodyPath}:${houseKey}`, id, "office-ticker-elected", {
    body: electedBy,
    name: await characterName(id),
    office: seatName,
    seat: seatTitle,
  });
  return { ok: true, changed: true, priorHolderId: null };
}

/**
 * ⭐ Is an office change under `bodyPath` the realm's news (finalize #3)?
 * The requirements: *an office changing hands anywhere is one global
 * announcement* — a guild's, a Compact office, a Speaker. ⚠ P29 / D214:
 * the realm's crawl is the realm's, and a body is plain content anyone with
 * a pen may write — a body a player declares at their home would otherwise
 * put its own office and seat names on every on-air host's crawl. So the
 * announcement is the realm's institutions' alone: the Compact's bodies and
 * the guilds' (`/guild/<name>`, a root only a charter titles).
 */
function announcedRealmWide(bodyPath: string): boolean {
  return bodyPath === COMPACT || bodyPath.startsWith(`${COMPACT}/`) || bodyPath.startsWith(`${GUILD_ROOT}/`);
}

/**
 * ⭐ D6 — an office changed hands: word the ticker's line from its row and
 * put it on the world-wide bus (the owner: *"this is something that should
 * go out far and wide"*). The appointment act's alone — the harness's
 * seats announce nothing. A row that does not word throws (`CourtLogic`'s
 * precedent): a silent announcement would be a lie by omission.
 */
async function announce(
  bodyPath: string,
  office: string,
  holderPlayerId: string | null,
  row: "office-ticker-appointed" | "office-ticker-vacant" | "office-ticker-elected",
  facts: Record<string, string>
): Promise<void> {
  if (!announcedRealmWide(bodyPath)) return;
  const worded = await CommandApi.wordReason(row, facts);
  if (worded === null) throw new Error(`CompactLogic: the row '${row}' did not word`);
  const event: OfficeChangedEvent = {
    office,
    holderPlayerId,
    line: Mml.stripTags(worded.line.toString()),
    at: WorldClockApi.getNow().rawValue(),
  };
  EventApi.emit(Events.OfficeChanged, event);
}

/**
 * The verb's vacate (D5): no such office → an elected seat → the actor
 * does not hold the appointing office → already vacant → the write.
 */
async function vacateOfficeImpl(officeRef: string): Promise<OfficeVacateResult> {
  const reg = lookupOfficeRegistry();
  const office = await officeOf(officeRef);
  if (!reg || !office) return noSuchOffice(officeRef);
  const refused = await appointerRefusal(reg, office);
  if (refused) return refused;
  const prior = await reg.vacate(office.getPath());
  if (prior === null) {
    return { ok: false, reason: "office-already-vacant", facts: { office: office.getDisplayName() } };
  }
  await announce(office.getBodyPath(), office.getPath(), null, "office-ticker-vacant", { office: office.getDisplayName() });
  return { ok: true, priorHolderId: prior, dutiesWith: await appointerWords(reg, office) };
}

/** A day, in ms: an account's age is real time, never game time. */
const DAY_MS = 86_400_000;

/**
 * ⭐ D14 — the jury pool is account tenure (the Court Act, Schedule S.1):
 * the subject's account (a guest and an NPC have none) is old enough. With
 * `court.juryTenure` unset, old enough means as old as the oldest account
 * — at launch, one juror; set to `N`, at least `N` days old.
 */
async function inJuryPoolImpl(subject: Stuff | null): Promise<boolean> {
  if (subject === null) return false;
  const account = await accountOf(subject);
  if (!account || account.anonymous || !account._id) return false;
  const created = account.createdAt.getTime();
  const raw = AppApi.setting(AppSettingKeys.courtJuryTenure).trim();
  if (/^\d+$/.test(raw)) return Date.now() - created >= Number(raw) * DAY_MS;
  const [oldest] = await User.find<User>({}, { sort: { createdAt: 1 }, limit: 1 });
  return oldest !== undefined && created <= oldest.createdAt.getTime();
}

/**
 * ⭐ D8 — a seat in words: *the Archivist (Wren)*; vacant and appointed,
 * *the Archivist (vacant — duties with the Prime Minister)*; vacant and
 * elected, *the Speaker of the Capital House (vacant)*; an unknown key,
 * the key.
 */
async function seatWordsImpl(officeRef: string): Promise<string> {
  const office = await officeOf(officeRef);
  const reg = lookupOfficeRegistry();
  if (!office || !reg) return officeRef;
  const seat = `the ${office.getDisplayName()}`;
  const held = await reg.holderOf(office.getPath());
  if (held.kind === "seated") return `${seat} (${await characterName(held.holderPlayerId)})`;
  if (held.kind === "vacant" && held.dutiesWith !== null) {
    return `${seat} (vacant — duties with the ${await appointerWords(reg, office)})`;
  }
  return `${seat} (vacant)`;
}

/**
 * ⭐ D11 — the public face of the account behind `playerId`: its Compact
 * character's name, and only that (the show's host line). `null` when the
 * account has no character or its character has no recorded name.
 * ⛔ Nothing here can carry a credential.
 */
async function publicFaceOfImpl(
  playerId: string
): Promise<Pick<CompactPublicFace, "name"> | null> {
  const account = await accountOfPlayer(playerId);
  const compact = account?.compactCharacterId() ?? null;
  if (compact === null) return null;
  const name = await characterName(compact);
  if (!name || name === compact) return null;
  return { name };
}

/**
 * The face of an office's holder (front-page-sources masthead): the
 * holder's character name and the seat's display name. A seat is only ever
 * held by a Compact character, so the name is that character's.
 */
async function publicFaceOfOfficeImpl(
  officeRef: string
): Promise<CompactPublicFace | null> {
  const office = await officeOf(officeRef);
  const reg = lookupOfficeRegistry();
  if (!office || !reg) return null;
  const held = await reg.holderOf(office.getPath());
  if (held.kind !== "seated") return null;
  const name = await characterName(held.holderPlayerId);
  if (!name || name === held.holderPlayerId) return null;
  const face: CompactPublicFace = { name, seat: office.getDisplayName() };
  if (held.byDefault) face.acting = true;
  const avatar = await characterAvatar(held.holderPlayerId);
  if (avatar) face.avatar = avatar;
  return face;
}

/**
 * The avatar image a character chose (`PersonaMixin.avatarImage`, a media
 * key) — live when the body is loaded, else its stored field; never loads it.
 */
async function characterAvatar(playerId: string): Promise<string | null> {
  const live = PlayerApi.findAvatarByPlayerId(playerId);
  if (live) return live.getAvatarImage();
  const stored = await PersistableApi.storedField(identityPathOf(playerId), Mixins.Persona, "avatarImage");
  return typeof stored === "string" && stored ? stored : null;
}

// ──────────────────────── the committee half ───────────────────────

/**
 * The committee over `path`, derived from parcel title: the group
 * holding title IS the committee (all committees are groups,
 * structurally); a player-held subdivision has none. Never throws —
 * `null` is the normal no-committee result.
 */
async function committeeOfImpl(path: string): Promise<CommitteeView | null> {
  if (path.length === 0) return null;
  const owner = await ParcelApi.ownerOf(path);
  // Untitled ground has no committee (content-packs wave 3).
  if (owner === null) return null;
  if (owner.kind === "organization") {
    const parcel = await ParcelApi.coveringParcelOf(path);
    const org = StuffApi.findByTemplatePath(owner.templatePath);
    return {
      kind: "organization",
      name: org?.getPresentation() ?? owner.templatePath,
      templatePath: owner.templatePath,
      subdivisionPath: parcel?.getExtent() ?? "",
    };
  }
  if (owner.kind !== "group") return null;
  const parcel = await ParcelApi.coveringParcelOf(path);
  return {
    kind: "group",
    name: owner.path.slice(owner.path.lastIndexOf("/") + 1),
    groupRef: owner.path,
    subdivisionPath: parcel?.getExtent() ?? "",
  };
}

/** The resident organization behind an organization-arm committee, or null. */
function organizationOf(
  committee: CommitteeView & { kind: "organization" }
): OrganizationStuff | null {
  const org = StuffApi.findByTemplatePath(committee.templatePath);
  return org && MixinApi.isOrganization(org) ? org : null;
}

/** Is the organization headed by the committee over its own extent? The head question then has no answer: its staff are the committee. */
async function headsItself(committee: CommitteeView & { kind: "organization" }, authority: PrincipalRef | null): Promise<boolean> {
  if (authority?.kind !== "committee") return false;
  if (authority.parcel === committee.subdivisionPath) return true;
  const above = await ParcelApi.ownerOf(authority.parcel);
  return above?.kind === "organization" && above.templatePath === committee.templatePath;
}

/** Does `player` sit on the committee over `path`? */
async function sitsOnImpl(player: Stuff, path: string): Promise<boolean> {
  const committee = await committeeOfImpl(path);
  if (!committee) return false;
  if (committee.kind === "organization") {
    // Staff or head — the organization's own chart is the roster.
    const org = organizationOf(committee);
    if (!org) return false;
    if (org.employs(player)) return true;
    const authority = org.getAppointingAuthority();
    // ⚠ An organization whose authority is the committee over its OWN
    // extent would be asking this question again forever: the head
    // question has no answer, so only the staff count. Compared by
    // RESOLVING the authority's parcel, not by string: a fixture (or a
    // sparse title tree) can name the extent one way and cover it
    // another, and the loop it opened ran the heap out.
    if (await headsItself(committee, authority)) return false;
    return EmploymentApi.holdsAuthority(player, authority);
  }
  // ⛔ No backstop (wizard-axis D18, owner 2026-11-05): *"no one should
  // 'sit on every committee'."* Holding an office — the Prime Minister's
  // included — seats nobody on a committee.
  // A committee's membership is its group, or an organization's chart.
  // ⭐ Committees are PLAYERS ONLY (economic bootstrap, doctrine 2): an
  // NPC is never a member, whatever a group document says.
  if (!PlayerApi.isAvatarStuff(player)) return false;
  // A group's uniform member key is the IDENTITY path
  // (`/platform/agent/Avatar/<playerId>` — the provider's keyspace, the
  // `group` verb's write, the installer's NPC enrollment, and every
  // other reader). This read used to pass the bare playerId, which
  // matched nothing a verb ever wrote: a seated committee was invisible
  // to the committee predicate.
  const memberKey = player.getIdentityPath();
  if (!memberKey) return false;
  return GroupApi.isMember(memberKey, committee.groupRef);
}

/** Who sits on the committee over `path`: an organization's people signed in, or a group's members. */
async function membersOnImpl(path: string): Promise<Stuff[]> {
  const committee = await committeeOfImpl(path);
  if (!committee) return [];
  if (committee.kind === "organization") {
    const org = organizationOf(committee);
    if (!org) return [];
    // Its people who are signed in: those it has on record, those its roster
    // names, and whoever could head it — found from its own side, then asked.
    const authority = org.getAppointingAuthority();
    const people = new Set([
      ...EmploymentApi.employeesOf(org.getOrganizationPath()),
      ...org.getRosterAssignments().map((a) => a.assignee),
      ...((await headsItself(committee, authority)) ? [] : await EmploymentApi.couldHold(authority)),
    ]);
    const out: Avatar[] = [];
    for (const identity of people) {
      const who = PlayerApi.connectedAvatarAt(identity);
      if (who !== null && (org.employs(who) || (await EmploymentApi.holdsAuthority(who, authority)))) out.push(who);
    }
    // In the order they came in, as `who` lists them.
    return out.sort((a, b) => a.getSlotSince() - b.getSlotSince());
  }
  return GroupApi.membersOf(committee.groupRef);
}

/**
 * ⭐ The committee channel's path (the floor build, G2):
 * `/compact/committees/<name>`, the committee's name as one path word.
 */
function channelPathFor(committee: CommitteeView): string {
  const leaf = committee.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `/compact/committees/${leaf || 'committee'}`;
}

/**
 * CompactLogic — the hot-reloadable logic singleton behind
 * {@link CompactApi}: the Compact's (the meta institution's) single
 * facade. Two halves: the **office face** (merged from the retired
 * `OfficeLogic` — durable state stays on `/platform/idea/registry/OfficeRegistry`, whose
 * methods admit this singleton; the no-registry path fails CLOSED,
 * because failing open would silently grant office authority) and the
 * **committee reads** — pure derive-on-read over parcel title +
 * grouping + chat. It owns no storage of its own. Internal sub-logic
 * lives in module-private free functions; each public method carries
 * the `FromModule` gate.
 *
 * @internal
 */
@Unshadowable
export class CompactLogic extends ApiLogic {
  /** See {@link CompactApi.committeeOf}. */
  @CallSecurity(CompactApiCallers)
  public async committeeOf(path: string): Promise<CommitteeView | null> {
    return committeeOfImpl(path);
  }

  /** See {@link CompactApi.isCommitteeMember}. */
  @CallSecurity(CompactApiCallers)
  public async isCommitteeMember(
    player: Stuff,
    path: string
  ): Promise<boolean> {
    // An organization's chart stands in the field; who sits on it is a read.
    return SecurityApi.projectAcross(null, undefined, () => sitsOnImpl(player, path), this);
  }

  /** See {@link CompactApi.committeeMembersOf}. */
  @CallSecurity(CompactApiCallers)
  public async committeeMembersOf(path: string): Promise<Stuff[]> {
    return SecurityApi.projectAcross(null, undefined, () => membersOnImpl(path), this);
  }

  /** See {@link CompactApi.committeeChannelOf}. */
  @CallSecurity(CompactApiCallers)
  public async committeeChannelOf(
    path: string
  ): Promise<CommitteeChannelView | null> {
    const committee = await committeeOfImpl(path);
    if (!committee || committee.kind === "organization") return null;
    const channelPath = channelPathFor(committee);
    return (await SubjectApi.subjectAt(channelPath)) ? { name: channelPath } : null;
  }

  // ─────────────────────── the office face ───────────────────────

  /** See {@link CompactApi.officeHolderOf}. */
  @CallSecurity(CompactApiCallers)
  public async officeHolderOf(officeRef: string): Promise<OfficeHolderResult> {
    const reg = lookupOfficeRegistry();
    if (!reg) return { kind: "unknown", office: officeRef };
    return reg.holderOf(officeRef);
  }

  /** See {@link CompactApi.officeExercisers}. */
  @CallSecurity(CompactApiCallers)
  public async officeExercisers(officeRef: string): Promise<string[]> {
    const reg = lookupOfficeRegistry();
    return reg ? (await reg.officeExercisers(officeRef)).map((id) => `/platform/agent/Avatar/${id}`) : [];
  }

  /** See {@link CompactApi.holdsOffice}. */
  @CallSecurity(CompactApiCallers)
  public async holdsOffice(
    subject: Stuff | null,
    officeRef: string
  ): Promise<boolean> {
    if (subject === null) return false;
    const reg = lookupOfficeRegistry();
    if (!reg) return false;
    const playerId = playerIdOfQuick(subject);
    if (playerId === null) return false;
    return reg.holdsOffice(playerId, officeRef);
  }

  /** See {@link CompactApi.charterBeneficiary}. */
  @CallSecurity(CompactApiCallers)
  public async charterBeneficiary(): Promise<{ userId: string } | null> {
    const reg = lookupOfficeRegistry();
    return reg ? reg.charterBeneficiary() : null;
  }

  /** See {@link CompactApi.officesOf}. */
  @CallSecurity(CompactApiCallers)
  public async officesOf(subject: Stuff | null): Promise<string[]> {
    if (subject === null) return [];
    const reg = lookupOfficeRegistry();
    if (!reg) return [];
    const playerId = playerIdOfQuick(subject);
    if (playerId === null) return [];
    return reg.officesOf(playerId);
  }

  /** See {@link CompactApi.inJuryPool}. */
  @CallSecurity(CompactApiCallers)
  public async inJuryPool(subject: Stuff | null): Promise<boolean> {
    return inJuryPoolImpl(subject);
  }

  /** See {@link CompactApi.seatWords}. */
  @CallSecurity(CompactApiCallers)
  public async seatWords(officeRef: string): Promise<string> {
    return seatWordsImpl(officeRef);
  }

  /** See {@link CompactApi.office}. */
  @CallSecurity(CompactApiCallers)
  public async office(officeRef: string): Promise<Office | null> {
    return officeOf(officeRef);
  }

  /** See {@link CompactApi.offices}. */
  @CallSecurity(CompactApiCallers)
  public async offices(inBody?: string): Promise<Office[]> {
    return everyOffice((await rollNamed(inBody)).path);
  }

  /** See {@link CompactApi.officeRoster}. */
  @CallSecurity(CompactApiCallers)
  public async officeRoster(inBody?: string): Promise<BodyOfficeRoster> {
    const roll = await rollNamed(inBody);
    const reg = lookupOfficeRegistry();
    if (!reg) return { ...roll, seats: [], offices: [] };
    return reg.bodyRoster(roll.path, roll.name);
  }

  /** See {@link CompactApi.compactCharacterOf}. */
  @CallSecurity(CompactApiCallers)
  public async compactCharacterOf(
    subject: Stuff | null
  ): Promise<CompactCharacterView | null> {
    return compactCharacterOfImpl(subject);
  }

  /** See {@link CompactApi.designateCompactCharacter}. */
  @CallSecurity(CompactApiCallers)
  public async designateCompactCharacter(
    subject: Stuff,
    playerId: string
  ): Promise<CompactCharacterView | Refusal> {
    return designateImpl(subject, playerId);
  }

  /** See {@link CompactApi.assignOffice}. */
  @CallSecurity(CompactApiCallers)
  public async assignOffice(
    playerId: string,
    officeRef: string
  ): Promise<OfficeAssignResult> {
    return assignOfficeImpl(playerId, officeRef);
  }

  /** See {@link CompactApi.seatElected}. */
  @CallSecurity(CompactApiCallers)
  public async seatElected(
    bodyPath: string,
    houseKey: string,
    playerId: string,
    electedBy: string,
    seatTitle: string,
    seatName: string
  ): Promise<OfficeAssignResult> {
    return seatElectedImpl(bodyPath, houseKey, playerId, electedBy, seatTitle, seatName);
  }

  /**
   * See {@link CompactApi.assignOfficeForTest}: the Compact-character
   * check and the write — no appointer, no announcement.
   */
  @CallSecurity(CompactApiCallers)
  public async assignOfficeForTest(
    playerId: string,
    officeRef: string
  ): Promise<OfficeAssignResult> {
    const reg = lookupOfficeRegistry();
    const office = await officeOf(officeRef);
    if (!reg || !office) return noSuchOffice(officeRef);
    return seatImpl(reg, playerId, office);
  }

  /** See {@link CompactApi.publicFaceOf}. */
  @CallSecurity(CompactApiCallers)
  public async publicFaceOf(
    playerId: string
  ): Promise<Pick<CompactPublicFace, "name"> | null> {
    return publicFaceOfImpl(playerId);
  }

  /** See {@link CompactApi.publicFaceOfOffice}. */
  @CallSecurity(CompactApiCallers)
  public async publicFaceOfOffice(officeRef: string): Promise<CompactPublicFace | null> {
    return publicFaceOfOfficeImpl(officeRef);
  }

  /** See {@link CompactApi.vacateOffice}. */
  @CallSecurity(CompactApiCallers)
  public async vacateOffice(officeRef: string): Promise<OfficeVacateResult> {
    return vacateOfficeImpl(officeRef);
  }

  /** See {@link CompactApi.vacateSeatsOf}. */
  @CallSecurity(CompactApiCallers)
  public async vacateSeatsOf(playerIds: readonly string[]): Promise<number> {
    const reg = lookupOfficeRegistry();
    if (!reg || playerIds.length === 0) return 0;
    const pids = new Set(playerIds);
    let vacated = 0;
    const roll = await rollNamed(undefined);
    for (const row of (await reg.bodyRoster(roll.path, roll.name)).offices) {
      if (row.holderPlayerId && pids.has(row.holderPlayerId) && (await reg.vacate(row.path)) !== null) vacated++;
    }
    return vacated;
  }

  /** See {@link CompactApi.vacateOfficeForTest}: the write alone. */
  @CallSecurity(CompactApiCallers)
  public async vacateOfficeForTest(officeRef: string): Promise<boolean> {
    const reg = lookupOfficeRegistry();
    if (!reg) return false;
    return (await reg.vacate(officeRef)) !== null;
  }

  /** See {@link CompactApi._resetOfficeRegistryRefForReload}. */
  @CallSecurity(CompactApiCallers)
  public _resetOfficeRegistryRefForReload(): void {
    officeRegistryRef = null;
  }

  /** See {@link CompactApi.ensureCommitteeChannel}. */
  @CallSecurity(CompactApiCallers)
  public async ensureCommitteeChannel(
    path: string
  ): Promise<CommitteeChannelView | null> {
    const committee = await committeeOfImpl(path);
    // An organization's channel is its own concern — none minted here.
    if (!committee || committee.kind === "organization") return null;
    const channelPath = channelPathFor(committee);
    if (await SubjectApi.subjectAt(channelPath)) return { name: channelPath };
    // The mint is an act: no acting command → no mint (reads stay pure).
    if (!ExecutionContextApi.getCurrentCommandContext()?.commandGiver) return null;
    // A subject the Compact keeps for the committee: chat lit, private, read
    // by the committee's group (D22).
    await SubjectApi.makeFor(
      channelPath,
      { title: `${committee.name}-committee`, surfaces: { 'open-chat': {} } },
      { mode: 'private', allow: [committee.groupRef] },
    );
    return { name: channelPath };
  }
}
