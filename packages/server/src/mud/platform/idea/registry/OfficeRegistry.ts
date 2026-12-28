/**
 * OfficeRegistry — singleton Idea holding the office-substrate state and
 * behavior. Lives at `/platform/idea/registry/OfficeRegistry`, sibling to `AccessRegistry`
 * and the other singleton registries under `obj/`. The office face of `CompactApi`
 * (`api/compact.ts`, its logic singleton at `/platform/idea/api/compact`)
 * are the only legitimate callers — every public method carries
 * `@CallSecurity(OfficeApiCallers)` so the security gate denies any other
 * module's call. External code that grabs the Registry via
 * `StuffApi.findByTemplatePath` gets a reference but `SecurityError` on
 * any method call. The narrow-entry pattern: one state home (this Stuff),
 * one calling surface (`CompactApi`'s office face), one structurally-enforced path.
 *
 * Modeled on `AccessRegistry`, minus all seeding:
 *
 *   - The **offices** are rows that cite law (`<body>/offices/<key>`, the
 *     Compact's at `/compact/offices/<key>` — paths D10;
 *     the `office` kind, read on use by `OfficeCatalogue` — archive D50);
 *     there is nothing to seed. `onCreate` does **no DB work**: it only
 *     reads the deploy credential env into instance fields.
 *   - **Occupancy is sparse handoffs.** `office_holders` stores one row
 *     per seated office. A seat with no row is **vacant**, and what that
 *     means is the seat's kind (`Office.getAppointedBy`): an appointed
 *     seat's duties rest with the holders of the offices that seat it (the
 *     Prime Minister's while none of them can — `appointersNow`); an
 *     elected seat has none. `assign` upserts the row, `vacate` deletes it.
 *   - ⭐ **One rule, and only one, names the founder: the founder holds the
 *     Prime Minister's seat** — until an election certifies a holder (a
 *     row). The founder's account is recognized by the deploy credential
 *     (`FOUNDER_GOOGLE_EMAIL` and/or `FOUNDER_TWITCH_HANDLE`, resolved
 *     through the Google or Twitch `AccountLink` that holds it) and the seat goes
 *     to that account's **Compact character**. Nothing else in the engine
 *     asks who the founder is: every other authority asks an office. The
 *     credential is the RECOGNIZER only: it is never a label (no email or
 *     handle reaches any output — front-page-sources D9).
 *
 * The founder's ACCOUNT is resolved once: the profile lookup runs until it
 * finds the account's `User`, and its id is kept from then on (a lookup
 * that finds nobody keeps nothing, so an account signing in after boot is
 * recognized at the next check). Its Compact character is read fresh on
 * every check — from a loaded body's live account object, else one read of
 * that `User` row by id — so a designation moves the seat with no write.
 */

import { Idea } from '../../../lib/stuff/Idea';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { User } from '../../../lib/identity/User';
import { PlayerApi } from '../../../api/player';
import { StuffApi } from '../../../api/stuff';
import { SecurityApi } from '../../../api/security';
import OfficeCatalogue from '../catalogue/OfficeCatalogue';
import type BodyCatalogue from '../catalogue/BodyCatalogue';
import type { Body } from '../../../lib/governance/Body';
import { OfficeHolder } from '../../../lib/governance/OfficeHolder';
import type { VetoResult } from '../../../lib/errors';
import type { EvictionContext } from '../../../lib/stuff/Stuff';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import {
  type Office,
  type OfficeHolderResult,
  type OfficeRosterRow,
  type OfficeAssignResult,
  type BodyOfficeRoster,
} from '../../../lib/governance/Office';

/** The one seat held by rule while no election has certified a holder — and the vacancy rule's last bearer, under /compact alone. */
const PRIME_MINISTER_PATH = '/compact/offices/prime-minister';

/** The Compact's root: the Prime Minister carries a vacant office's duties only beneath it (Offices Act 2.3). */
const COMPACT = '/compact';

/** A player's identity path, as a body's seat records its holder. */
const AVATAR = '/platform/agent/Avatar/';

/** The body catalogue (a body's houses and their seats). */
const BODY_CATALOGUE = '/platform/idea/catalogue/BodyCatalogue';

/**
 * Who seats an office, resolved WITHIN its body (paths D10): another office
 * at the body's `offices/` folder, or a seat the body keeps, by its house
 * key. Named as a string by its office's path, or `<body path>:<house>`.
 */
type Appointer =
  | { kind: 'office'; ref: string; office: Office }
  | { kind: 'seat'; ref: string; body: string; house: string; title: string };

/** The office rows' catalogue (loaded on use) — read here and nowhere else. */
function catalogue(): OfficeCatalogue {
  return StuffApi.singletonSync('/platform/idea/catalogue/OfficeCatalogue', () => new OfficeCatalogue());
}

/** The office a reference names (a path, or a Compact key), or null when no row is there. */
async function officeAt(ref: string): Promise<Office | null> {
  const path = OfficeCatalogue.pathOf(ref);
  if (path === null) return null;
  const kept = catalogue().peek(path);
  if (kept) return kept;
  const { DocumentApi } = await import('../../../api/document');
  const doc = await DocumentApi.read(path);
  return doc && doc.getKind() === 'office' ? catalogue().ensure(path) : null;
}

/**
 * Every office under `bodyPath` (`<body>/offices/*`), in the roster's
 * order — or, with none given, every office of every body.
 */
async function everyOffice(bodyPath?: string): Promise<Office[]> {
  await catalogue().all();
  const all = [...catalogue().resident()];
  return (bodyPath === undefined ? all : all.filter((o) => o.getBodyPath() === bodyPath)).sort(rosterOrder);
}

/** The body document at `path`, or null when none is there. */
async function bodyAt(path: string): Promise<Body | null> {
  const { DocumentApi } = await import('../../../api/document');
  const doc = await DocumentApi.read(path);
  if (!doc || doc.getKind() !== 'body') return null;
  return (await StuffApi.singleton<BodyCatalogue>(BODY_CATALOGUE)).ensure(path);
}

/** The player a body's seat holder (an identity path) is, or null. */
function playerOfIdentity(identity: string | null): string | null {
  return identity !== null && identity.startsWith(AVATAR) ? identity.slice(AVATAR.length) : null;
}

/**
 * The roster's order, derived from the rows: the elected seats first (the
 * Prime Minister leading, then the Speakers), then the appointed seats; by
 * key within each.
 */
function rosterOrder(a: Office, b: Office): number {
  if (a.isElected() !== b.isElected()) return a.isElected() ? -1 : 1;
  if (a.getPath() === PRIME_MINISTER_PATH || b.getPath() === PRIME_MINISTER_PATH) return a.getPath() === PRIME_MINISTER_PATH ? -1 : 1;
  return a.getKey().localeCompare(b.getKey());
}

const OfficeRegistryBase = Idea;

// The office face lives on CompactApi (the single meta-institution
// facade), its logic in the /platform/idea/api/compact singleton. Admit both the
// face module and the logic singleton's template path so the Registry's
// methods stay callable only through the Compact's office surface.
const OfficeApiCallers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/api/compact#CompactApi'),
  SecurityPolicies.FromTemplate('/platform/idea/api/compact'),
);

export default class OfficeRegistry extends OfficeRegistryBase {
  /**
   * engine bookkeeping that happens to be Stuff-shaped: a registry holds the framework's own index, not world state anybody stands in.
   *
   * ⭐ Declared, not enumerated. This was one of twenty-seven
   * template-path strings in `api/security.ts`, listed there
   * *"because each is a singleton rather than a class of many"* —
   * which a static on the class makes irrelevant. See
   * `lib/security/BoundaryRole.ts`.
   */
  static boundaryRole: BoundaryRole = 'infrastructure';


  /**
   * Residency veto - a load-bearing process-lifetime singleton is
   * never culled by the self-eviction sweep.
   */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }
  /** The deploy credential's Google email, lowercased (null = unset). */
  private founderGoogleEmail: string | null = null;
  /** The deploy credential's Twitch login, lowercased (null = unset). */
  private founderTwitchLogin: string | null = null;
  /**
   * The founder account's `User` id, once a lookup has found it, and the
   * characters it listed when last read (where a live body is looked for).
   */
  private founderUserId: string | null = null;
  private founderPlayerIds: readonly string[] = [];

  public override async onCreate(_context?: unknown): Promise<void> {
    this.founderUserId = null;
    this.founderPlayerIds = [];
    // host-escape: the deploy's founder credential (FOUNDER_GOOGLE_EMAIL), read once at the registry's boot
    const rawEmail = (process.env.FOUNDER_GOOGLE_EMAIL ?? '').trim();
    // host-escape: the deploy's founder credential (FOUNDER_TWITCH_HANDLE), read once at the registry's boot
    const rawHandle = (process.env.FOUNDER_TWITCH_HANDLE ?? '').trim();
    this.founderGoogleEmail =
      rawEmail.length > 0 ? rawEmail.toLowerCase() : null;
    this.founderTwitchLogin =
      rawHandle.length > 0 ? rawHandle.toLowerCase() : null;
    if (this.founderGoogleEmail === null && this.founderTwitchLogin === null) {
      // Mirrors the absent-WIZARD_PLAYER_IDS degrade: with no credential
      // configured the Prime Minister's seat is vacant until a holder is
      // certified. The deploy contract — set the env to seat it.
      console.warn(
        '[OfficeRegistry] neither FOUNDER_GOOGLE_EMAIL nor ' +
          "FOUNDER_TWITCH_HANDLE is set; the Prime Minister's seat is " +
          'vacant until configured.',
      );
    }
  }

  // ── Occupancy reads (gated) ──
  //
  // ⭐ Every office is named by a reference: its row's PATH, or — for the
  // Compact's, which every caller has always named by key — its key
  // (`archivist` → `/compact/offices/archivist`). Results name it by path.

  /**
   * Who holds an office: its row's holder, or the seat its body keeps (a
   * Speaker's); else, for the Prime Minister's seat, the holder by rule
   * (the founder account's Compact character); else vacant, with whoever
   * carries its duties (null for an elected seat).
   */
  @CallSecurity(OfficeApiCallers)
  public async holderOf(officeRef: string): Promise<OfficeHolderResult> {
    return this.resolveHolder(officeRef);
  }

  /**
   * May `playerId` exercise the office? Its holder may; while the seat is
   * vacant, whoever may exercise what carries its duties (see
   * {@link appointersNow}; an elected seat's vacancy has none, so nobody) —
   * an office of the same body, or the seat the body keeps. A seat already
   * walked ends that branch — `appointedBy` should never cycle, and this
   * makes sure of it.
   */
  @CallSecurity(OfficeApiCallers)
  public async holdsOffice(playerId: string, officeRef: string): Promise<boolean> {
    const id = (playerId ?? '').trim();
    if (id.length === 0) return false;
    return (await this.exercisersOf(officeRef)).includes(id);
  }

  /** ⭐ Every player who may exercise the office now — the same walk, answered from the office's side. */
  @CallSecurity(OfficeApiCallers)
  public async officeExercisers(officeRef: string): Promise<string[]> {
    return this.exercisersOf(officeRef);
  }

  /** The seated holders {@link holdsOffice} walks to, nearest first. */
  private async exercisersOf(officeRef: string): Promise<string[]> {
    const out: string[] = [];
    const walked = new Set<string>();
    const queue = [OfficeCatalogue.pathOf(officeRef) ?? officeRef];
    while (queue.length > 0) {
      const ref = queue.shift()!;
      if (walked.has(ref)) continue;
      walked.add(ref);
      const seat = this.seatOfRef(ref);
      if (seat !== null) {
        const sitting = await this.seatHolder(seat.body, seat.house);
        if (sitting !== null) out.push(sitting);
        continue;
      }
      const office = await officeAt(ref);
      if (!office) continue;
      const holder = await this.seatedHolder(office);
      if (holder !== null) {
        out.push(holder);
        continue;
      }
      queue.push(...(await this.bearersOf(office)).map((x) => x.ref));
    }
    return out;
  }

  /**
   * ⭐ Who may seat the office NOW — and so carries its duties while it is
   * vacant: each appointer its row's `appointedBy` names within its body
   * that is seated or is itself appointed (its duties go on up), and —
   * under /compact alone — the Prime Minister's while none of them can
   * (the vacant-office rule, Offices Act 2.3; standing plan R-G1). Named by
   * path, or a body's seat as `<body path>:<house>`. Empty for an elected
   * seat, an unknown office, or a body's office whose appointer is vacant.
   */
  @CallSecurity(OfficeApiCallers)
  public async appointersNow(officeRef: string): Promise<string[]> {
    const office = await officeAt(officeRef);
    return office ? (await this.bearersOf(office)).map((x) => x.ref) : [];
  }

  /** Who seats the office now, in words (`Prime Minister`, `Guild Master`) — the first of {@link appointersNow}, or its first appointer. */
  @CallSecurity(OfficeApiCallers)
  public async appointerWords(officeRef: string): Promise<string> {
    const office = await officeAt(officeRef);
    if (!office) return '';
    const [first] = await this.bearersOf(office);
    const named = first ?? (await this.appointersOf(office))[0];
    return named === undefined ? '' : this.nameOfAppointer(named);
  }

  /**
   * ⭐ Who RECEIVES the founder's matched-plus-one (founding charter term 3;
   * capital-faucet D11): the founder account's id, or null when no account
   * is the founder's yet. A read of who receives — never a permission: the
   * one rule that asks who someone is stays the Prime Minister's seat.
   */
  @CallSecurity(OfficeApiCallers)
  public async charterBeneficiary(): Promise<{ userId: string } | null> {
    const user = await this.founderAccount();
    return user?._id ? { userId: String(user._id) } : null;
  }

  /**
   * Every office `playerId` is seated in, by path, under every body. ⚠ Not
   * the vacant seats whose duties fall to it — the roster prints those as
   * vacant.
   */
  @CallSecurity(OfficeApiCallers)
  public async officesOf(playerId: string): Promise<string[]> {
    const id = (playerId ?? '').trim();
    if (id.length === 0) return [];
    const out: string[] = [];
    for (const office of await everyOffice()) {
      if ((await this.seatedHolder(office)) === id) out.push(office.getPath());
    }
    return out;
  }

  /** The office a reference names, or null — the one door to an office's definition. */
  @CallSecurity(OfficeApiCallers)
  public async office(officeRef: string): Promise<Office | null> {
    return officeAt(officeRef);
  }

  /** Every office under `bodyPath` (the Compact's when none is given), in the roster's order. */
  @CallSecurity(OfficeApiCallers)
  public async offices(bodyPath: string = COMPACT): Promise<Office[]> {
    return everyOffice(bodyPath);
  }

  /** The public transparency surface: every office under `bodyPath` (the Compact's) + its current holder. */
  @CallSecurity(OfficeApiCallers)
  public async roster(bodyPath: string = COMPACT): Promise<OfficeRosterRow[]> {
    return this.rosterOf(bodyPath);
  }

  /**
   * ⭐ A body's roll of seats (paths D10): the seats its houses keep, each
   * with its holder, then the offices at its `offices/` folder. `name` is
   * the caller's (the body's or the polity's name).
   */
  @CallSecurity(OfficeApiCallers)
  public async bodyRoster(bodyPath: string, name: string): Promise<BodyOfficeRoster> {
    const body = await bodyAt(bodyPath);
    const seats: BodyOfficeRoster['seats'] = [];
    for (const house of body?.getHouses() ?? []) {
      // A seat that IS a Compact office (a Speaker's) is listed with the offices.
      if (house.seat.office !== null) continue;
      seats.push({ house: house.key, title: house.seat.title, holderPlayerId: await this.seatHolder(bodyPath, house.key) });
    }
    return { path: bodyPath, name, seats, offices: await this.rosterOf(bodyPath) };
  }

  // ── Mutations (gated) ──

  /**
   * Upsert the holder row (auditable replace). A write: whether `playerId`
   * MAY be seated, and by whom, is the Compact's question, asked before
   * this (`CompactLogic`).
   */
  @CallSecurity(OfficeApiCallers)
  public async assign(playerId: string, officeRef: string): Promise<OfficeAssignResult> {
    const office = await officeAt(officeRef);
    if (!office) {
      return {
        ok: false,
        reason: 'no-such-name',
        facts: {
          what: officeRef,
          noun: 'office',
          offered: (await everyOffice(COMPACT)).map((o) => o.getDisplayName()).join(', '),
        },
      };
    }
    const id = (playerId ?? '').trim();
    if (id.length === 0) {
      return { changed: false, priorHolderId: null, ok: true };
    }
    const existing = await OfficeHolder.findByPath(office.getPath());
    if (existing) {
      const prior = existing.holderId.length > 0 ? existing.holderId : null;
      if (prior === id) {
        return { changed: false, priorHolderId: prior, ok: true };
      }
      existing.holderId = id;
      await existing.save();
      return { changed: true, priorHolderId: prior, ok: true };
    }
    const row = new OfficeHolder();
    row.path = office.getPath();
    row.holderId = id;
    await row.save();
    // priorHolderId null = the seat was vacant.
    return { changed: true, priorHolderId: null, ok: true };
  }

  /**
   * Delete the holder row: the seat is vacant. Returns the holder it
   * emptied, or `null` when there was no row (already vacant, or an
   * unknown office).
   */
  @CallSecurity(OfficeApiCallers)
  public async vacate(officeRef: string): Promise<string | null> {
    const office = await officeAt(officeRef);
    if (!office) return null;
    const row = await OfficeHolder.findByPath(office.getPath());
    if (!row || !row._id) return null;
    const prior = row.holderId.length > 0 ? row.holderId : null;
    await row.delete();
    return prior;
  }

  // ── Private helpers (ungated — internal callers route here, never the
  // gated public methods, since an intra-singleton self-call resolves the
  // caller to this Registry, which is outside the office-face allowlist) ──

  /** The holder of the office, read once (see {@link holderOf}). */
  private async resolveHolder(officeRef: string): Promise<OfficeHolderResult> {
    const office = await officeAt(officeRef);
    if (!office) return { kind: 'unknown', office: OfficeCatalogue.pathOf(officeRef) ?? officeRef };
    const path = office.getPath();
    const holder = await this.seatedHolder(office);
    if (holder !== null) {
      // ⭐ The founder default (no hand-off row): the seat is held *acting*
      // (front-page W7 — the masthead's *Acting Prime Minister*).
      const byDefault = path === PRIME_MINISTER_PATH && office.getElectedIn() === null && !(await this.handedOff(office));
      return { kind: 'seated', office: path, holderPlayerId: holder, ...(byDefault ? { byDefault: true as const } : {}) };
    }
    return { kind: 'vacant', office: path, dutiesWith: (await this.bearersOf(office))[0]?.ref ?? null };
  }

  /** See {@link roster} — the ungated body both public reads share. */
  private async rosterOf(bodyPath: string): Promise<OfficeRosterRow[]> {
    const out: OfficeRosterRow[] = [];
    for (const office of await everyOffice(bodyPath)) out.push(await this.rosterRow(office));
    return out;
  }

  /** One office's roster row: its identity, its holder, and who carries it while vacant, in words. */
  private async rosterRow(office: Office): Promise<OfficeRosterRow> {
    const holder = await this.seatedHolder(office);
    const duties = holder === null ? ((await this.bearersOf(office))[0] ?? null) : null;
    return {
      ...office.toRosterRow(),
      holderPlayerId: holder,
      dutiesWith: duties?.ref ?? null,
      dutiesWithName: duties === null ? null : this.nameOfAppointer(duties),
      appointerNames: (await this.appointersOf(office)).map((a) => this.nameOfAppointer(a)),
    };
  }

  /**
   * Who sits in `office`: a seat its body keeps (the office row names the
   * body that elects it — a Speaker's, paths D9 — and the body's house whose
   * seat names the office), else its row's holder, else — the Prime
   * Minister's seat — the holder by rule; or null.
   */
  private async seatedHolder(office: Office): Promise<string | null> {
    const electedIn = office.getElectedIn();
    if (electedIn !== null) {
      const house = (await bodyAt(electedIn))?.getHouses().find((h) => h.seat.office === office.getKey()) ?? null;
      return house === null ? null : this.seatHolder(electedIn, house.key);
    }
    const row = await OfficeHolder.findByPath(office.getPath());
    if (row && row.holderId.length > 0) return row.holderId;
    return office.getPath() === PRIME_MINISTER_PATH ? this.founderSeatHolder() : null;
  }

  /** Whether a holder row seats the office (a hand-off), as opposed to the founder default. */
  private async handedOff(office: Office): Promise<boolean> {
    const row = await OfficeHolder.findByPath(office.getPath());
    return row !== null && row.holderId.length > 0;
  }

  /** The player holding a body's seat, or null while it is vacant (the body's own record — `FloorApi.seatHolder`). */
  private async seatHolder(bodyPath: string, houseKey: string): Promise<string | null> {
    const { FloorApi } = await import('../../../api/floor');
    return playerOfIdentity(await FloorApi.seatHolder(bodyPath, houseKey));
  }

  /** A seat reference (`<body path>:<house>`) read back, or null for an office path. */
  private seatOfRef(ref: string): { body: string; house: string } | null {
    const at = ref.lastIndexOf(':');
    return ref.startsWith('/') && at > 0 ? { body: ref.slice(0, at), house: ref.slice(at + 1) } : null;
  }

  /**
   * ⭐ What the office's `appointedBy` names, resolved within its body (paths
   * D10): a key is the office at the body's own `offices/` folder, else the
   * seat of the body's house keyed so. A key that names neither seats
   * nothing.
   */
  private async appointersOf(office: Office): Promise<Appointer[]> {
    const bodyPath = office.getBodyPath();
    const out: Appointer[] = [];
    let body: Body | null | undefined;
    // The body's own offices, from the catalogue (a reader who may not read
    // the body's private path still reads its offices — the roll of offices is
    // public); never a guessed path, which a private path refuses to read.
    let siblings = catalogue().resident().filter((o) => o.getBodyPath() === bodyPath);
    if (office.getAppointedBy().some((k) => !siblings.some((o) => o.getKey() === k))) siblings = await everyOffice(bodyPath);
    for (const key of office.getAppointedBy()) {
      const appointer = siblings.find((o) => o.getKey() === key) ?? null;
      if (appointer) {
        out.push({ kind: 'office', ref: appointer.getPath(), office: appointer });
        continue;
      }
      body ??= await bodyAt(bodyPath);
      const house = body?.getHouses().find((h) => h.key === key) ?? null;
      if (house !== null) out.push({ kind: 'seat', ref: `${bodyPath}:${house.key}`, body: bodyPath, house: house.key, title: house.seat.title });
    }
    return out;
  }

  /** An appointer in words: an office's name, a seat's title. */
  private nameOfAppointer(a: Appointer): string {
    return a.kind === 'office' ? a.office.getDisplayName() : a.title;
  }

  /** See {@link appointersNow} — read one level down, so a cycle cannot loop. */
  private async bearersOf(office: Office): Promise<Appointer[]> {
    const appointers = await this.appointersOf(office);
    if (office.getAppointedBy().length === 0) return [];
    const able: Appointer[] = [];
    for (const a of appointers) {
      if (a.kind === 'seat') {
        if ((await this.seatHolder(a.body, a.house)) !== null) able.push(a);
      } else if (!a.office.isElected() || (await this.seatedHolder(a.office)) !== null) {
        able.push(a);
      }
    }
    if (able.length > 0) return able;
    // ⭐ The Prime Minister carries a vacant office's duties under /compact
    // alone: another body's office waits for its own appointer (paths D10).
    const path = office.getPath();
    if (path === PRIME_MINISTER_PATH || !path.startsWith(`${COMPACT}/`)) return [];
    const pm = await officeAt(PRIME_MINISTER_PATH);
    return pm ? [{ kind: 'office', ref: PRIME_MINISTER_PATH, office: pm }] : [];
  }

  /**
   * ⭐ The one rule that names the founder: the Prime Minister's seat, held
   * by the founder account's Compact character — found from the deploy
   * credential (the profile, then the account that links it) — or `null`
   * while that account has never signed in or has no character. Read per
   * check, so a designation moves the seat with no write.
   */
  private async founderSeatHolder(): Promise<string | null> {
    const user = await this.founderAccount();
    return user?.compactCharacterId() ?? null;
  }
  /**
   * The founder account's `User`, current: a loaded body's live account object when
   * one is here, else the row read by its remembered id, else (nothing
   * remembered yet, or the row is gone) the profile lookup — whose find is
   * remembered only when it finds somebody.
   */
  private async founderAccount(): Promise<User | null> {
    if (this.founderUserId !== null) {
      for (const playerId of this.founderPlayerIds) {
        // Read across: a permission asked in a circle ends here when the
        // founder is in the world.
        const body = PlayerApi.findAvatarByPlayerId(playerId);
        const live = body && SecurityApi.projectAcross(body, undefined, () => body.getUser());
        if (live && !live.anonymous && String(live._id) === this.founderUserId) {
          return this.remember(live);
        }
      }
      const row = await User.findById<User>(this.founderUserId);
      if (row) return this.remember(row);
      this.founderUserId = null;
      this.founderPlayerIds = [];
    }
    const found = await this.founderUser();
    return found ? this.remember(found) : null;
  }

  private remember(user: User): User {
    if (user._id) {
      this.founderUserId = String(user._id);
      this.founderPlayerIds = [...(user.playerIds ?? [])];
    }
    return user;
  }

  /** The account the deploy credential names — the one rule's lookup, shared (archive D53). */
  private async founderUser(): Promise<User | null> {
    return PlayerApi.accountOfLogin({ google: this.founderGoogleEmail, twitch: this.founderTwitchLogin });
  }

  /** Singleton refusal (mirrors RecipeCatalogue / AccessRegistry). */
  public canDestruct(): VetoResult {
    return {
      ok: false,
      reason:
        'OfficeRegistry is a system singleton and cannot be destructed; ' +
        'use forceDestruct (admin-gated) if you really mean it',
    };
  }
}
