// AccessLogic — the hot-reloadable logic singleton behind AccessApi.
// (Doc comment on the class below so @internal lands on the reflection.)

import { StoredDocument } from '../../../lib/document/StoredDocument';
import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import type { ReadersAnswer, ReadersChange, ReadersTold, TreeAction } from '../../../api/access';
import type { PrivacyKind } from '../../../lib/social/Privacy';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { StuffApi } from '../../../api/stuff';
import { PlayerApi } from '../../../api/player';
import { OpsPaths, TemplatePaths } from '../../../lib/paths';
import { Stuff } from '../../../lib/stuff/Stuff';
import type AccessRegistry from '../registry/AccessRegistry';
import { DocumentApi } from '../../../api/document';
import type { ReadersSetting } from '../registry/AccessRegistry';
import type { ParcelOwner } from '../../../lib/parcel/ParcelRecord';
import type { Organization } from '../../../lib/employment/Organization';
import { ParcelApi } from '../../../api/parcel';
import { GroupApi } from '../../../api/group';
import { MixinApi } from '../../../api/mixin';
import { GrammarApi } from '../../../api/grammar';
import { Mixins } from '../../../lib/mixin';
import { Template } from '../../../lib/stuff/Template';
import { ExecutionContextApi } from '../../../api/execution-context';
import { ProxyApi } from '../../../api/proxy';
import { DiagnosticApi } from '../../../api/diagnostics';
import { ModerationApi } from '../../../api/moderation';
import { EmploymentApi } from '../../../api/employment';
import { Refusal, type RefusalFacts } from '../../../lib/errors';
import type { TokenScope } from '../../../lib/identity/AccessToken';

const REGISTRY_PATH = TemplatePaths.accessRegistry;

const AccessApiCallers = SecurityPolicies.FromModule('/api/access#AccessApi'
);

/**
 * Resolve the Registry without forcing a clone. In production the
 * Registry is cloned by `AppBootstrap`, so this returns it cheaply. In
 * test harnesses without a live Registry it returns `null` — the public
 * predicates use the fallback-decision option to choose permit vs deny
 * per-method. Module-level cache mirrors the former
 * `AccessApi.#registryRef`; it survives the logic singleton's
 * `dest`/recreate and is cleared by the reload seam below.
 */
let registryRef: AccessRegistry | null = null;

/** A diagnostic's name for a principal: its identity path, else its class. */
function nameFor(who: unknown): string {
  if (who instanceof Stuff) {
    const path = who.getIdentityPath();
    if (path) return path;
  }
  return (who as { constructor?: { name?: string } } | null)?.constructor?.name ?? 'something';
}
/**
 * The two legs of a data read (privacy-holes D4): the named system, or an
 * actor whose identity path is one of the owners. Nobody acting is
 * neither. Module-private so both statics share it without a self-call.
 */
function isReaderOf(owners: readonly string[]): boolean {
  if (ExecutionContextApi.actingSystem() !== null) return true;
  const actor = ExecutionContextApi.getActor();
  if (!(actor instanceof Stuff)) return false;
  const id = actor.getIdentityPath();
  return id !== null && owners.includes(id);
}

/* ───────────────────── readers (privacy-holes D2, D3) ───────────────────── */

/** Where the readers settings are filed — always public: who may read a path is not secret. */
const READERS_BRANCH = '/platform/readers';

/** The home `path` lies at or under (`/home/<key>`), else null — the one self-home rule, read for the branch too. */
function homeAt(path: string): string | null {
  const owner = ParcelApi.selfHomeOwnerOf(`${path}/`);
  return owner?.kind === 'player' ? owner.templatePath : null;
}

/** The last segment of an identity path — a player's home key. */
function leafOf(identityPath: string): string {
  return identityPath.split('/').filter(Boolean).pop() ?? '';
}

/** Is `identityPath` the member whose home is `home`? */
function isHomeMember(identityPath: string, home: string): boolean {
  return ParcelApi.homePathFor(identityPath) === home;
}

/** Identity match for a player owner, in either stored form (identity path or self-home). */
function ownsAsPlayer(identityPath: string, owner: ParcelOwner & { kind: 'player' }): boolean {
  if (owner.templatePath === identityPath) return true;
  const home = homeAt(owner.templatePath);
  return home !== null && isHomeMember(identityPath, home);
}

/** A path's readers as the rule reads them — the answer before it is put into names. */
type ReadersRule = Omit<ReadersAnswer, 'told'>;

/** The setting that governs `path`, or null — none filed, or no registry standing. */
async function settingFor(path: string): Promise<ReadersSetting | null> {
  await applyClaimReaders();
  const reg = lookupRegistry();
  return reg ? reg.readersSettingFor(path) : null;
}

/**
 * ⭐ The readers a pack's title claims state, not yet filed (bodies D153):
 * at boot the installer runs before the document kinds are resident (the
 * Api needs stand after it), so a claim's setting cannot be filed when the
 * claim is granted. Kept here, and filed by the first readers read once
 * the kinds stand (the boot's Api needs, before the manifest: before any
 * player can ask).
 */
const pendingClaimReaders = new Map<string, 'private' | 'public'>();

/** One filing of the pending claims at a time (a filing reads the readers itself). */
const claimFiling: { running: Promise<void> | null } = { running: null };

/** File the pending claims' readers — each only where its extent has no setting of its own. */
async function applyClaimReaders(): Promise<void> {
  if (pendingClaimReaders.size === 0 || claimFiling.running !== null) return;
  if (DocumentApi.kinds().byName('readers') === null) return;
  claimFiling.running = (async () => {
    if (lookupRegistry() === null) registryRef = await StuffApi.singleton<AccessRegistry>(REGISTRY_PATH);
    for (const [path, mode] of [...pendingClaimReaders]) {
      pendingClaimReaders.delete(path);
      if ((await lookupRegistry()?.readersSettingFor(path))?.path === path) continue;
      const set = await setReadersImpl(path, { mode }, true);
      if (set instanceof Refusal) throw set;
    }
  })();
  try {
    await claimFiling.running;
  } finally {
    claimFiling.running = null;
  }
}

/**
 * ⭐ A path's readers (D2): the nearest setting, else the default —
 * private at or under `/home/<key>` (held by that member), public
 * everywhere else, `/home` itself included.
 */
async function readersOfImpl(path: string): Promise<ReadersRule> {
  if (isOpsPath(path)) return opsReadersOf(path);
  const home = homeAt(path);
  const setting = await settingFor(path);
  // ⭐ A home is its member's alone (D89): a setting filed ABOVE
  // `/home/<key>` (a stale `/home` row) never governs inside a home.
  if (setting !== null && (home === null || homeAt(setting.path) === home)) {
    return { mode: setting.mode, from: setting.path, allow: setting.allow, holder: setting.holder };
  }
  if (home !== null) {
    return { mode: 'private', from: null, allow: [], holder: { kind: 'player', templatePath: home } };
  }
  return { mode: 'public', from: null, allow: [], holder: null };
}

/* ─────────────── a kept record — read by its seat (paths D7) ─────────────── */

/**
 * ⭐ Does `path` hold a KEPT record (a kind declared `filed: kept` — a
 * hire)? Its readers are its keeper's (P23): the keeper files them with
 * the record, nobody widens them afterwards, and an organization that holds
 * it reads it by its SEAT — the appointing authority — never by its people.
 */
async function holdsKeptRecord(path: string): Promise<boolean> {
  const doc = await StoredDocument.findByPath(path);
  return doc !== null && DocumentApi.kinds().byName(doc.getKind())?.filedBy() === 'kept';
}

/* ─────────────────── `/ops` — read by its seat (archive D18) ─────────────────── */

/** Is `path` at or under `/ops` — a pen outside the game? */
function isOpsPath(path: string): boolean {
  return path === OpsPaths.Root || path.startsWith(`${OpsPaths.Root}/`);
}

/** The title covering an `/ops` path: its extent and holder, or null. */
async function opsTitleOf(path: string): Promise<{ extent: string; holder: ParcelOwner } | null> {
  const parcel = await ParcelApi.coveringParcelOf(path);
  const holder = parcel?.getOwner() ?? null;
  return parcel && holder ? { extent: parcel.getExtent(), holder } : null;
}

/**
 * ⭐ An `/ops` path's readers (archive D18): private by rule, held by its
 * TITLE (never an ancestor organization's path), and governed only by a
 * setting filed at or under the extent of that title — so a setting at
 * `/ops` or `/ops/archive` never opens the Archivist's share.
 */
async function opsReadersOf(path: string): Promise<ReadersRule> {
  const title = await opsTitleOf(path);
  const setting = await settingFor(path);
  if (
    setting !== null &&
    title !== null &&
    (setting.path === title.extent || setting.path.startsWith(`${title.extent}/`))
  ) {
    return { mode: setting.mode, from: setting.path, allow: setting.allow, holder: title.holder };
  }
  return { mode: 'private', from: null, allow: [], holder: title?.holder ?? null };
}

/**
 * Does `actor` hold the SEAT an organization answers to? Under `/ops` an
 * organization's documents are its seat's alone — not its staff's, and not
 * the proprietor test, which carries the Prime Minister's override (the
 * mirror of the home rule, which never asks title for the same reason).
 */
async function seatHolds(actor: Stuff, holder: ParcelOwner & { kind: 'organization' }): Promise<boolean> {
  const org = await organizationAt(holder.templatePath);
  const authority = org?.getAppointingAuthority() ?? null;
  return authority !== null && (await EmploymentApi.holdsAuthority(actor, authority));
}

/** The organization standing at `templatePath` — stood up by its own path (D2). */
async function organizationAt(templatePath: string): Promise<(Stuff & Organization) | null> {
  const org = await StuffApi.singleton<Stuff>(templatePath);
  return MixinApi.isOrganization(org) ? org : null;
}

/** Does the holder of a private path read it (D3)? Its people, by kind. */
async function holderReads(actor: Stuff, identityPath: string, holder: ParcelOwner): Promise<boolean> {
  if (holder.kind === 'player') return ownsAsPlayer(identityPath, holder);
  if (holder.kind === 'organization') {
    const org = await organizationAt(holder.templatePath);
    return org !== null && (await org.opensBooksTo(actor));
  }
  if (holder.kind === 'office') return holdsOfficeOf(actor, holder.office);
  return GroupApi.isMember(identityPath, holder.path);
}

/** Does `actor` hold the office `office` (the vacancy rule included)? Fails closed. */
async function holdsOfficeOf(actor: Stuff, office: string): Promise<boolean> {
  // Lazy: the compact Api reaches access at load.
  const { CompactApi } = await import('../../../api/compact');
  try {
    return await CompactApi.holdsOffice(actor, office);
  } catch {
    return false;
  }
}

/** Is an allow entry a person (an Avatar's identity path) rather than a group? */
function isPersonEntry(entry: string): boolean {
  return PlayerApi.isAvatarIdentityPath(entry);
}

/** Is `identityPath` named by an `allow` entry — itself, or a group it belongs to? */
async function allowAdmits(identityPath: string, allow: readonly string[]): Promise<boolean> {
  for (const entry of allow) {
    if (isPersonEntry(entry)) {
      if (entry === identityPath) return true;
    } else if (await GroupApi.isMember(identityPath, entry)) {
      return true;
    }
  }
  return false;
}

/**
 * ⭐⭐ The one read rule (D3). The settings' branch first (so loading the
 * settings cannot recurse), then the system, then the mode; a private path
 * admits its holder, an allow entry, and — for a home — an inspecting seat.
 * ⭐ **A home is its member's alone:** under `/home/<key>` the holder is the
 * member and title (`canAtPath`) is never asked, so the `/home` root's
 * holder reads nothing inside a home.
 */
async function mayReadImpl(path: string): Promise<boolean> {
  if (path === READERS_BRANCH || path.startsWith(`${READERS_BRANCH}/`)) return true;
  if (ExecutionContextApi.actingSystem() !== null) return true;
  // A folder under `/ops` is not a pen: with no document of its own anyone
  // may read (list) it, so the pens' names are public (archive D59). Its
  // readers rule stays the pens' default, which a setting there starts from.
  if (isOpsPath(path) && (await StoredDocument.findByPath(path)) === null) return true;
  const readers = await readersOfImpl(path);
  if (readers.mode === 'public') return true;
  const actor = ExecutionContextApi.getActor();
  if (!(actor instanceof Stuff)) return false;
  const id = actor.getIdentityPath();
  if (!id) return false;
  const home = homeAt(path);
  if (home !== null) {
    if (isHomeMember(id, home)) return true;
  } else if (
    readers.holder?.kind === 'organization' &&
    (isOpsPath(path) || (readers.from !== null && (await holdsKeptRecord(readers.from))))
  ) {
    // `/ops` (archive D18) and a kept record's own setting (paths D7): the
    // organization's seat reads, never its staff.
    if (await seatHolds(actor, readers.holder)) return true;
  } else if (readers.holder !== null && (await holderReads(actor, id, readers.holder))) {
    return true;
  }
  if (await allowAdmits(id, readers.allow)) return true;
  // ⭐ The inspection leg (D12): a seat inspecting this home, asked only
  // once every other leg has failed — a member's own reads and public reads
  // never touch moderation.
  // The moderation record keys a home by its member's character id (its last segment).
  return home !== null && (await ModerationApi.inspecting(home.slice(home.lastIndexOf('/') + 1)));
}

/**
 * Who holds `path`, computed when its readers are set (D2): at or under
 * `/home/<key>` that member; else the nearest ancestor that is an
 * organization's own path; else the title (`ParcelApi.ownerOf`).
 */
async function holderAt(path: string): Promise<ParcelOwner | null> {
  const home = homeAt(path);
  if (home !== null) return { kind: 'player', templatePath: home };
  // Under `/ops` the holder is the title's, never an ancestor organization's (archive D18).
  if (isOpsPath(path)) return (await opsTitleOf(path))?.holder ?? null;
  for (let at = path; at.length > 1; at = at.slice(0, at.lastIndexOf('/')) || '/') {
    if ((await Template.findByPath(at)) === null) continue;
    if (MixinApi.hasMixin(await StuffApi.classForRef(at), Mixins.Organization)) {
      return { kind: 'organization', templatePath: at };
    }
  }
  return ParcelApi.ownerOf(path);
}

/**
 * Who holds `path` — or, when the lookup itself fails (a row whose class
 * will not resolve, a title read that throws), the asker's plain refusal:
 * a path whose holder cannot be found is held by nobody they can show. The
 * failure is the code's, so it goes to the diagnostics store, never
 * swallowed (P3).
 */
async function holderOrRefusal(path: string): Promise<ParcelOwner | null | Refusal> {
  try {
    return await holderAt(path);
  } catch (err) {
    await DiagnosticApi.record({
      path: null,
      severity: 'error',
      message: `AccessApi.setReaders: the holder of ${path} could not be found: ${err instanceof Error ? err.message : String(err)}`,
      stack: err instanceof Error ? (err.stack ?? null) : null,
    });
    return new Refusal('title-not-held', { path });
  }
}

/**
 * May `actor` set the readers `holder` holds (D2)? The member (for a home,
 * nobody else); an organization's proprietor; an office's holder; for a
 * group, whoever holds the pen at the GROUP's own path (paths D5 — never
 * the roll's own members; a group path held by another group, that group's
 * members); a player who
 * holds it. No wizard leg, and no leg for the `/home` root.
 */
async function maySetReaders(
  actor: Stuff,
  identityPath: string,
  holder: ParcelOwner | null,
  path: string,
): Promise<boolean> {
  if (holder === null) return false;
  if (holder.kind === 'player') return ownsAsPlayer(identityPath, holder);
  // Under `/ops` the same seat test as reading (archive D18).
  if (holder.kind === 'organization' && isOpsPath(path)) return seatHolds(actor, holder);
  if (holder.kind === 'organization') {
    const org = await organizationAt(holder.templatePath);
    return org !== null && (await org.hasProprietor(actor));
  }
  if (holder.kind === 'office') return holdsOfficeOf(actor, holder.office);
  const pen = await ParcelApi.ownerOf(holder.path);
  if (pen === null) return false;
  // One level deep, as `canMutateZone` reads it: never a roll's own members.
  if (pen.kind === 'group') return pen.path !== holder.path && GroupApi.isMember(identityPath, pen.path);
  return maySetReaders(actor, identityPath, pen, holder.path);
}

/** The shape of a provider's group reference: `<source>:<id>`. */
const GROUP_REF = /^[a-z][a-z-]*:\S+$/;

/** Does the grouping facade resolve `ref` — a provider for its source answers its members? */
async function groupRefResolves(ref: string): Promise<boolean> {
  try {
    await GroupApi.membersOf(ref);
    return true;
  } catch (err) {
    // @quiet a ref no provider answers names no group: the caller refuses it as nobody named.
    void err;
    return false;
  }
}

/**
 * A group kept at a path, named by the person setting readers — a path (`~/…`
 * their home) or the shortest trailing part naming one of theirs
 * (`GroupApi.named`, paths D5). Null when none.
 */
async function groupRefNamed(word: string): Promise<string | null> {
  const named = await GroupApi.named(word);
  return named.ok ? named.facts.path : null;
}

/**
 * What `--allow <word>` stores (D2): a person in the world, by their identity
 * path; else a group by path or suffix, by its path; else null (nobody by
 * that name).
 */
async function allowEntryFor(word: string): Promise<string | null> {
  // ⭐ Generalized (floor D22): a person's identity path, or any provider's
  // group reference the grouping facade resolves (`party:`, `contacts:`,
  // `mql:`), is stored as it is given.
  if (PlayerApi.isAvatarIdentityPath(word)) return word;
  if (GROUP_REF.test(word) && (await groupRefResolves(word))) return word;
  const person = PlayerApi.findAvatarByName(word);
  const id = person?.getIdentityPath();
  if (id) return id;
  return groupRefNamed(word);
}

/**
 * The index of the `allow` entry whose name answers `word` (D2, the
 * group roster's member-by-name precedent): a person in the world, a group by path or suffix,
 * or an absent person by their last recorded name — so an absent person can
 * still be taken off. -1 when nothing answers.
 */
async function deniedIndex(allow: readonly string[], word: string): Promise<number> {
  if (allow.includes(word)) return allow.indexOf(word);
  const online = PlayerApi.findAvatarByName(word)?.getIdentityPath();
  if (online && allow.includes(online)) return allow.indexOf(online);
  const group = await groupRefNamed(word);
  if (group !== null && allow.includes(group)) return allow.indexOf(group);
  // An absent person by their last recorded name, through the one rule (D-C5 rule 6).
  const entries: Array<{ value: number; keywords: string[]; title: string }> = [];
  for (let i = 0; i < allow.length; i++) {
    const entry = allow[i]!;
    if (!PlayerApi.isAvatarIdentityPath(entry)) continue;
    const name = await PlayerApi.storedNameOf(leafOf(entry));
    if (name !== null) entries.push({ value: i, keywords: [name.toLowerCase()], title: name });
  }
  const answer = GrammarApi.nameAmong(word.trim(), entries);
  return answer.kind === 'one' ? answer.one : -1;
}

/** What a setting change did: the readers after it, and the entries its allow and deny named. */
interface ReadersSet {
  rule: ReadersRule;
  /** What the path followed once an `inherit` cleared its own setting; null without one. */
  followed: ReadersRule | null;
  allowed: string | null;
  denied: string | null;
}

/**
 * ⭐ Set a path's readers (D2). Whoever is acting is the setter; only the
 * holder may. A world refusal is ANSWERED (the caller words it), a path that
 * is not one is thrown. `inherit` beside another change clears the folder's
 * own setting first, then files the rest over what it now follows (D42).
 */
async function setReadersImpl(
  rawPath: string,
  change: ReadersChange,
  byMaker = false,
  keptRecord = false,
): Promise<ReadersSet | Refusal> {
  const path = normalBranch(rawPath, 'setReaders');
  // Nobody holds the root of the tree, nor `/home` above every home: their
  // readers are nobody's to set (D89) — a setting there would open homes.
  if (path === '/' || path === '/home') return new Refusal('title-not-held', { path });
  const reg = lookupRegistry();
  if (!reg) throw new Error('AccessApi.setReaders: the access registry is not standing');
  const actor = ExecutionContextApi.getActor();
  const id = actor instanceof Stuff ? actor.getIdentityPath() : null;
  const holder = await holderOrRefusal(path);
  if (holder instanceof Refusal) return holder;
  // ⭐ The code that just made a subject here sets its readers (floor S20):
  // the same change the holder would make, with no holder acting.
  if (!byMaker && (!(actor instanceof Stuff) || !id || !(await maySetReaders(actor, id, holder, path)))) {
    return new Refusal('title-not-held', { path });
  }
  // ⭐ A kept record's readers are its keeper's (paths D7, P23): its holder
  // may not widen or clear them; the keeper's own setting starts from
  // nobody, never from what the folder above lets in.
  // (`keptRecord`: the kept transport, setting a record's readers in the
  // turn that files it — before the record is written, so it is never
  // readable by more than its keeper says, not even for a moment.)
  const kept = keptRecord || (await holdsKeptRecord(path));
  if (kept && !byMaker) return new Refusal('readers-kept-record', { path });
  let followed: ReadersRule | null = null;
  if (change.inherit === true) {
    await reg.storeReadersSetting(path, null);
    followed = await readersOfImpl(path);
    if (change.mode === undefined && change.allow === undefined && change.deny === undefined) {
      return { rule: followed, followed, allowed: null, denied: null };
    }
  }
  // A folder's first setting starts from what it followed, so allowing one
  // more reader keeps the ones its parent already let in.
  const current = await readersOfImpl(path);
  const mode = change.mode ?? current.mode;
  const allow = kept ? [] : [...current.allow];
  let allowed: string | null = null;
  let denied: string | null = null;
  if (change.allow !== undefined) {
    if (mode === 'public') return new Refusal('readers-already-public', { path });
    allowed = await allowEntryFor(change.allow);
    if (allowed === null) return new Refusal('readers-nobody-named', { name: change.allow });
    if (!allow.includes(allowed)) allow.push(allowed);
  }
  if (change.deny !== undefined) {
    const at = await deniedIndex(allow, change.deny);
    if (at < 0) return new Refusal('readers-nobody-named', { name: change.deny });
    denied = allow[at]!;
    allow.splice(at, 1);
  }
  await reg.storeReadersSetting(path, { mode, allow, holder });
  return { rule: await readersOfImpl(path), followed, allowed, denied };
}

/**
 * A branch of the tree as typed, without its trailing slash — or a thrown
 * defect: the command layer resolves a relative path before it asks (D40).
 */
function normalBranch(rawPath: string, act: string): string {
  if (!rawPath.startsWith('/')) {
    throw new TypeError(`AccessApi.${act}: '${rawPath}' is not a branch of the tree`);
  }
  return rawPath.length > 1 ? rawPath.replace(/\/+$/, '') || '/' : rawPath;
}

/* ───────────────── readers, by name (privacy-holes W2) ───────────────── */

/** A person by identity path: their body's name when here, else their last record's; null for neither. */
async function personNamed(identityPath: string): Promise<string | null> {
  const key = leafOf(identityPath);
  const here = PlayerApi.findAvatarByPlayerId(key);
  if (here) return here.getName() || here.getPresentation();
  return PlayerApi.storedNameOf(key);
}

/**
 * A group by its ref, as a line names it: a group kept at a path is `the
 * group <path>` — `~/…` under the asker's own home (the requirements'
 * transcript: *the group ~/groups/stargazers*); a provider's group, null.
 */
function groupNamed(ref: string): string | null {
  if (!ref.startsWith('/')) return null;
  const actor = ExecutionContextApi.getActor();
  const home = ParcelApi.homePathFor(actor instanceof Stuff ? actor.getIdentityPath() : null);
  const shown = home !== null && ref.startsWith(`${home}/`) ? `~${ref.slice(home.length)}` : ref;
  return `the group ${shown}`;
}

/** One allow entry by name — a person's or a group's; `someone` for one whose record is gone (D43). */
async function entryNamed(entry: string): Promise<string> {
  const name = isPersonEntry(entry) ? await personNamed(entry) : groupNamed(entry);
  return name ?? 'someone';
}

/** Who holds the path, as the asker is told: themselves, or the holder by kind and name (D43). */
async function holderTold(holder: ParcelOwner | null): Promise<ReadersTold['holder']> {
  if (holder === null) return null;
  if (holder.kind === 'player') {
    const actor = ExecutionContextApi.getActor();
    const id = actor instanceof Stuff ? actor.getIdentityPath() : null;
    if (id && ownsAsPlayer(id, holder)) return { kind: 'you', name: '' };
    // ⭐ A home's holder is never named to anyone else (D97): the answer
    // would map a home's key to a person. A player holding title elsewhere
    // (the identity-path form) is named, as a title holder is.
    if (homeAt(holder.templatePath) !== null) return { kind: 'person', name: 'its member' };
    return { kind: 'person', name: (await personNamed(holder.templatePath)) ?? 'someone' };
  }
  if (holder.kind === 'organization') {
    const org = await organizationAt(holder.templatePath);
    // ⭐ An organization an office appoints is held by its SEAT (finalize
    // #19; archive D19's `holderWords`): *the Archivist (Wren)*, never a
    // "proprietor and staff" it does not have.
    const authority = org?.getAppointingAuthority() ?? null;
    if (authority?.kind === 'office') {
      const { CompactApi } = await import('../../../api/compact');
      return { kind: 'person', name: await CompactApi.seatWords(authority.office) };
    }
    return { kind: 'organization', name: org === null ? holder.templatePath : org.getName() || org.getPresentation() };
  }
  if (holder.kind === 'office') {
    const { CompactApi } = await import('../../../api/compact');
    return { kind: 'person', name: await CompactApi.seatWords(holder.office) };
  }
  return { kind: 'group', name: await GroupApi.nameOf(holder.path) };
}

/** The folder a path's readers come from once its own setting is gone: its nearest setting, else its home, else its parent. */
function followedBy(path: string, from: string | null): string {
  if (from !== null) return from;
  const home = homeAt(path);
  if (home !== null) return home;
  return path.slice(0, path.lastIndexOf('/')) || '/';
}

/** Put a rule's answer into names, for whoever is asking. */
async function toldOf(
  path: string,
  rule: ReadersRule,
  followed: ReadersRule | null,
  allowed: string | null,
  denied: string | null,
): Promise<ReadersAnswer> {
  return {
    ...rule,
    told: {
      holder: await holderTold(rule.holder),
      allowed: await Promise.all(rule.allow.map(entryNamed)),
      followed: followed === null ? null : { folder: followedBy(path, followed.from), mode: followed.mode },
      allowedName: allowed === null ? null : await entryNamed(allowed),
      deniedName: denied === null ? null : await entryNamed(denied),
    },
  };
}

function lookupRegistry(): AccessRegistry | null {
  if (registryRef) return registryRef;
  const reg = StuffApi.findByTemplatePath<AccessRegistry>(REGISTRY_PATH);
  if (reg) registryRef = reg;
  return reg ?? null;
}

/**
 * AccessLogic — the hot-reloadable logic singleton behind
 * {@link AccessApi}.
 *
 * Lives at `/platform/idea/api/access`. Holds the registry-resolution + predicate
 * orchestration; the durable state (cached refs, wizard playerId Set)
 * lives on the pinned `/platform/idea/registry/AccessRegistry`, whose methods are gated to
 * admit this logic singleton (`FromTemplate('/platform/idea/api/access')`) as well
 * as the Api module. Each method is gated
 * `FromModule('/api/access#AccessApi')` (the Api is the only caller;
 * internal sub-logic is in module-private free functions, so there are
 * no intra-singleton self-calls).
 *
 * ## ⚠⚠ Every predicate here FAILS CLOSED when the Registry is absent
 *
 * `lookupRegistry()` returns null before `/platform/idea/registry/AccessRegistry` is
 * registered — during early boot, and in any test that does not stand
 * one up. Five of these predicates used to answer **`true`** in that
 * window, undocumented, while `isAuthor` alone answered `false`.
 *
 * A missing authority is not a grant. `isWizard` is the code-trust
 * axis — it gates `eval`, `reload`, source-tree writes and the
 * executable code-naming fields on a content template — so an
 * unanswerable question resolving to *yes* is the worst available
 * default, and it made the most dangerous door in the system the one
 * that opened when the lock was missing.
 *
 * ⚠ The cost is real and is the reason it was ever written the other
 * way: a test that exercises a wizard-gated path now has to stand up a
 * Registry, or assert the refusal. That is the correct direction — a
 * test that passed only because the gate was absent was not testing the
 * gate.
 *
 * @internal
 */
@Unshadowable
export class AccessLogic extends ApiLogic {
  /** See {@link AccessApi.requireActor}. */
  @CallSecurity(AccessApiCallers)
  public requireActor(claimed: Stuff | null, act: string): void {
    // Claiming nobody asks for the least: a site that must not accept
    // nobody refuses it itself (D6).
    if (claimed == null) return;
    // The system acts for anyone, and the frame says so (D3).
    if (ExecutionContextApi.actingSystem() !== null) return;
    const actor = ExecutionContextApi.getActor();
    if (actor != null && ProxyApi.identityOf(actor) === ProxyApi.identityOf(claimed)) return;
    // ⭐ A lie (or code with nobody acting naming somebody). Tell the code's
    // keeper — fire and forget, a diagnostic never blocks the refusal — and
    // refuse out loud.
    const path = ExecutionContextApi.getActingCodePath();
    const by = actor == null ? 'nobody' : nameFor(actor);
    void DiagnosticApi.record({
      path,
      channel: 'call-security',
      severity: 'error',
      message: `${act}: ${by} claimed to act for ${nameFor(claimed)}`,
    }).catch(() => undefined);
    throw new Refusal('not-acting-for', { claimed });
  }

  /** See {@link AccessApi.isReader}. */
  @CallSecurity(AccessApiCallers)
  public isReader(owners: readonly string[]): boolean {
    return isReaderOf(owners);
  }

  /** See {@link AccessApi.requireReader}. */
  @CallSecurity(AccessApiCallers)
  public requireReader(owners: readonly string[], reason: string, facts: RefusalFacts = {}): void {
    if (!isReaderOf(owners)) throw new Refusal(reason, facts);
  }

  /** See {@link AccessApi.requireShown}. */
  @CallSecurity(AccessApiCallers)
  public requireShown(subject: string, kind: PrivacyKind): void {
    if (isReaderOf([subject])) return;
    const live = StuffApi.findByIdentityPath(subject)[0];
    if (live === undefined) {
      // A player away: no live setting to ask, so only they and the system read.
      if (PlayerApi.isAvatarIdentityPath(subject)) throw new Refusal('standing-not-yours', {});
      return;
    }
    if (live.getPlayerId() === null) return;
    if (MixinApi.isPrivacy(live) && live.showsTo(kind)) return;
    throw new Refusal(`${kind}-kept-private`, { subject: live.getPresentation() });
  }

  /**
   * See {@link AccessApi.homesOpenTo}. With no registry standing nothing is
   * shared, and a member's own home is theirs.
   */
  @CallSecurity(AccessApiCallers)
  public async homesOpenTo(person: Stuff | null): Promise<string[] | null> {
    if (person !== null && (await ModerationApi.moderates(person.stuffId))) return null;
    const own = person === null ? null : ParcelApi.homePathFor(person.getIdentityPath());
    await applyClaimReaders();
    const shared = (await lookupRegistry()?.homesWithReaders()) ?? [];
    return [...new Set([...(own !== null ? [own] : []), ...shared])];
  }

  /**
   * See {@link AccessApi.readersOf}. With no registry standing (early boot,
   * a unit test) no setting is known and every path answers its default.
   */
  @CallSecurity(AccessApiCallers)
  public async readersOf(path: string): Promise<ReadersAnswer> {
    const branch = normalBranch(path, 'readersOf');
    return toldOf(branch, await readersOfImpl(branch), null, null, null);
  }

  /** See {@link AccessApi.setReaders}. */
  @CallSecurity(AccessApiCallers)
  public async setReaders(path: string, change: ReadersChange): Promise<ReadersAnswer | Refusal> {
    const set = await setReadersImpl(path, change);
    if (set instanceof Refusal) return set;
    return toldOf(normalBranch(path, 'setReaders'), set.rule, set.followed, set.allowed, set.denied);
  }

  /** See {@link AccessApi.setReadersFor}. */
  @CallSecurity(AccessApiCallers)
  public async setReadersFor(path: string, change: ReadersChange, keptRecord = false): Promise<void> {
    const set = await setReadersImpl(path, change, true, keptRecord);
    if (set instanceof Refusal) throw set;
  }

  /** See {@link AccessApi.setReadersForClaim}: the claim's mode, where the extent has no setting of its own. */
  @CallSecurity(AccessApiCallers)
  public async setReadersForClaim(extent: string, mode: 'private' | 'public'): Promise<void> {
    pendingClaimReaders.set(normalBranch(extent, 'setReadersForClaim'), mode);
    await applyClaimReaders();
  }

  /** See {@link AccessApi.mayRead}. */
  @CallSecurity(AccessApiCallers)
  public async mayRead(path: string): Promise<boolean> {
    return mayReadImpl(path);
  }

  /** See {@link AccessApi.can}. */
  @CallSecurity(AccessApiCallers)
  public async can(
    subject: Stuff | null,
    action: string,
    resource: Stuff | null
  ): Promise<boolean> {
    if (subject === null) return false;
    const reg = lookupRegistry();
    // ⚠⚠ FAIL CLOSED. See the note above the class.
    if (!reg) return false;
    if (!PlayerApi.isAvatarStuff(subject)) return false;
    return reg.can(subject, action, resource);
  }

  /** See {@link AccessApi.canAtPath}. */
  @CallSecurity(AccessApiCallers)
  public async canAtPath(
    subject: Stuff | null,
    action: TreeAction,
    path: string
  ): Promise<boolean> {
    if (subject === null) return false;
    const reg = lookupRegistry();
    // ⚠⚠ FAIL CLOSED. See the note above the class.
    if (!reg) return false;
    if (!PlayerApi.isAvatarStuff(subject)) return false;
    return reg.canAtPath(subject, action, path);
  }

  /** See {@link AccessApi.mayWriteAllAs}: {@link canAtPath} for many paths, each owner asked once. */
  @CallSecurity(AccessApiCallers)
  public async canAtPaths(
    subject: Stuff | null,
    action: TreeAction,
    paths: readonly string[],
  ): Promise<Set<string>> {
    if (subject === null) return new Set();
    const reg = lookupRegistry();
    // ⚠⚠ FAIL CLOSED. See the note above the class.
    if (!reg) return new Set();
    if (!PlayerApi.isAvatarStuff(subject)) return new Set();
    return reg.canAtPaths(subject, action, paths);
  }

  /** See {@link AccessApi.canMutateZone}. */
  @CallSecurity(AccessApiCallers)
  public async canMutateZone(
    subject: Stuff | null,
    zone: Stuff
  ): Promise<boolean> {
    if (subject === null) return false;
    const reg = lookupRegistry();
    // ⚠⚠ FAIL CLOSED. See the note above the class.
    if (!reg) return false;
    if (!PlayerApi.isAvatarStuff(subject)) return false;
    return reg.canMutateZone(subject, zone);
  }

  /** See {@link AccessApi.agentRefusal}. */
  @CallSecurity(AccessApiCallers)
  public agentRefusal(need: TokenScope | null, path: string | null): Refusal | null {
    return ExecutionContextApi.getActingAgent()?.refusal(need, path) ?? null;
  }

  /** See {@link AccessApi.heldExtents}. */
  @CallSecurity(AccessApiCallers)
  public async heldExtents(subject: Stuff | null): Promise<string[]> {
    if (subject === null) return [];
    const reg = lookupRegistry();
    if (!reg) return [];
    return reg.heldExtents(subject);
  }

  /** See {@link AccessApi.isWizard}. */
  public async isWizard(subject: Stuff | null): Promise<boolean> {
    if (subject === null) return false;
    const reg = lookupRegistry();
    // ⚠⚠ FAIL CLOSED. See the note above the class.
    if (!reg) return false;
    if (!PlayerApi.isAvatarStuff(subject)) return false;
    return reg.isWizard(subject);
  }

  /** See {@link AccessApi.isArchwizard}. */
  @CallSecurity(AccessApiCallers)
  public async isArchwizard(subject: Stuff | null): Promise<boolean> {
    if (subject === null) return false;
    const reg = lookupRegistry();
    // ⚠⚠ FAIL CLOSED. See the note above the class.
    if (!reg) return false;
    if (!PlayerApi.isAvatarStuff(subject)) return false;
    return reg.isArchwizard(subject);
  }

  /** See {@link AccessApi.setWizardMembership}. */
  @CallSecurity(AccessApiCallers)
  public async setWizardMembership(
    playerId: string,
    makeWizard: boolean
  ): Promise<boolean> {
    const reg = lookupRegistry();
    if (!reg) return false;
    return reg.setWizardMembership(playerId, makeWizard);
  }

  /** See {@link AccessApi.reseedSystemGroups}. */
  @CallSecurity(AccessApiCallers)
  public async reseedSystemGroups(): Promise<void> {
    const reg = lookupRegistry();
    if (!reg) return;
    await reg.reseedSystemGroups();
  }


  /** See {@link AccessApi.resolveSourceFolderZone}. */
  @CallSecurity(AccessApiCallers)
  public async resolveSourceFolderZone(
    sourcePath: string
  ): Promise<Stuff | null> {
    const reg = lookupRegistry();
    if (!reg) return null;
    return reg.resolveSourceFolderZone(sourcePath);
  }

  /** See {@link AccessApi._resetRegistryRefForReload}. */
  @CallSecurity(AccessApiCallers)
  public _resetRegistryRefForReload(): void {
    registryRef = null;
  }
}
