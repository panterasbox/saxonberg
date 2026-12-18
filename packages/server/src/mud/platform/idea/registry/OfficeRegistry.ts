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
 *   - The **offices** are rows that cite law (`/compact/offices/<key>`,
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
import OfficeCatalogue from '../catalogue/OfficeCatalogue';
import { OfficeHolder } from '../../../lib/governance/OfficeHolder';
import type { VetoResult } from '../../../lib/errors';
import type { EvictionContext } from '../../../lib/stuff/Stuff';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import {
  type Office,
  type OfficeHolderResult,
  type OfficeRosterRow,
  type OfficeAssignResult,
} from '../../../lib/governance/Office';

/** The one seat held by rule while no election has certified a holder. */
const PRIME_MINISTER = 'prime-minister';

/** The office rows' catalogue (loaded on use) — read here and nowhere else. */
function catalogue(): OfficeCatalogue {
  return StuffApi.singletonSync('/platform/idea/catalogue/OfficeCatalogue', () => new OfficeCatalogue());
}

/** The office keyed `key`, or null when no row has it (a key that is not a slug is no office). */
async function officeAt(key: string): Promise<Office | null> {
  const path = OfficeCatalogue.pathOf(key);
  if (path === null) return null;
  const kept = catalogue().peek(path);
  if (kept) return kept;
  const { DocumentApi } = await import('../../../api/document');
  const doc = await DocumentApi.read(path);
  return doc && doc.getKind() === 'office' ? catalogue().ensure(path) : null;
}

/** Every office, in the roster's order: every row in the store, with any already resident. */
async function everyOffice(): Promise<Office[]> {
  await catalogue().all();
  return [...catalogue().resident()].sort(rosterOrder);
}

/**
 * The roster's order, derived from the rows: the elected seats first (the
 * Prime Minister leading, then the Speakers), then the appointed seats; by
 * key within each.
 */
function rosterOrder(a: Office, b: Office): number {
  if (a.isElected() !== b.isElected()) return a.isElected() ? -1 : 1;
  if (a.getKey() === PRIME_MINISTER || b.getKey() === PRIME_MINISTER) return a.getKey() === PRIME_MINISTER ? -1 : 1;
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
    const rawEmail = (process.env.FOUNDER_GOOGLE_EMAIL ?? '').trim();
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

  /**
   * Who holds an office: its row's holder; else, for the Prime Minister's
   * seat, the holder by rule (the founder account's Compact character);
   * else vacant, with the office whose holder carries its duties
   * (`appointedBy`, null for an elected seat).
   */
  @CallSecurity(OfficeApiCallers)
  public async holderOf(officeKey: string): Promise<OfficeHolderResult> {
    return this.resolveHolder(officeKey);
  }

  /**
   * May `playerId` exercise `officeKey`? Its holder may; while the seat is
   * vacant, whoever may exercise an office that carries its duties (see
   * {@link appointersNow}; an elected seat's vacancy has none, so nobody). A
   * seat already walked ends that branch — `appointedBy` should never
   * cycle, and this makes sure of it.
   */
  @CallSecurity(OfficeApiCallers)
  public async holdsOffice(
    playerId: string,
    officeKey: string,
  ): Promise<boolean> {
    const id = (playerId ?? '').trim();
    if (id.length === 0) return false;
    const walked = new Set<string>();
    const queue = [officeKey];
    while (queue.length > 0) {
      const key = queue.shift()!;
      if (walked.has(key)) continue;
      walked.add(key);
      const office = await officeAt(key);
      if (!office) continue;
      const holder = await this.seatedHolder(office);
      if (holder !== null) {
        if (holder === id) return true;
        continue;
      }
      queue.push(...(await this.bearersOf(office)));
    }
    return false;
  }

  /**
   * ⭐ The offices whose holders may seat `officeKey` NOW — and so carry its
   * duties while it is vacant: each office its row's `appointedBy` names
   * that is seated or is itself appointed (its duties go on up), and the
   * Prime Minister's while none of them can — the vacant-office rule (the
   * Sergeant at Arms, seated by the Speakers: standing plan R-G1). Empty for
   * an elected seat or an unknown key.
   */
  @CallSecurity(OfficeApiCallers)
  public async appointersNow(officeKey: string): Promise<string[]> {
    const office = await officeAt(officeKey);
    return office ? this.bearersOf(office) : [];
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
   * Every office `playerId` is seated in. ⚠ Not the vacant seats whose
   * duties fall to it — the roster prints those as vacant.
   */
  @CallSecurity(OfficeApiCallers)
  public async officesOf(playerId: string): Promise<string[]> {
    const id = (playerId ?? '').trim();
    if (id.length === 0) return [];
    const out: string[] = [];
    for (const office of await everyOffice()) {
      const held = await this.resolveHolder(office.getKey());
      if (held.kind === 'seated' && held.holderPlayerId === id) out.push(office.getKey());
    }
    return out;
  }

  /** The office keyed `officeKey`, or null — the one door to an office's definition. */
  @CallSecurity(OfficeApiCallers)
  public async office(officeKey: string): Promise<Office | null> {
    return officeAt(officeKey);
  }

  /** Every office, in the roster's order. */
  @CallSecurity(OfficeApiCallers)
  public async offices(): Promise<Office[]> {
    return everyOffice();
  }

  /** The public transparency surface: every office + its current holder. */
  @CallSecurity(OfficeApiCallers)
  public async roster(): Promise<OfficeRosterRow[]> {
    const out: OfficeRosterRow[] = [];
    for (const office of await everyOffice()) {
      const held = await this.resolveHolder(office.getKey());
      out.push({
        ...office.toRosterRow(),
        holderPlayerId: held.kind === 'seated' ? held.holderPlayerId : null,
        dutiesWith: held.kind === 'vacant' ? held.dutiesWith : null,
      });
    }
    return out;
  }

  // ── Mutations (gated) ──

  /**
   * Upsert the holder row (auditable replace). A write: whether `playerId`
   * MAY be seated, and by whom, is the Compact's question, asked before
   * this (`CompactLogic`).
   */
  @CallSecurity(OfficeApiCallers)
  public async assign(
    playerId: string,
    officeKey: string,
  ): Promise<OfficeAssignResult> {
    const office = await officeAt(officeKey);
    if (!office) {
      return {
        ok: false,
        reason: 'no-such-name',
        facts: {
          what: officeKey,
          noun: 'office',
          offered: (await everyOffice()).map((o) => o.getDisplayName()).join(', '),
        },
      };
    }
    const id = (playerId ?? '').trim();
    if (id.length === 0) {
      return { changed: false, priorHolderId: null, ok: true };
    }
    const existing = await OfficeHolder.findByOfficeKey(office.getKey());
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
    row.officeKey = office.getKey();
    row.holderId = id;
    await row.save();
    // priorHolderId null = the seat was vacant.
    return { changed: true, priorHolderId: null, ok: true };
  }

  /**
   * Delete the holder row: the seat is vacant. Returns the holder it
   * emptied, or `null` when there was no row (already vacant, or an
   * unknown key).
   */
  @CallSecurity(OfficeApiCallers)
  public async vacate(officeKey: string): Promise<string | null> {
    const office = await officeAt(officeKey);
    if (!office) return null;
    const row = await OfficeHolder.findByOfficeKey(office.getKey());
    if (!row || !row._id) return null;
    const prior = row.holderId.length > 0 ? row.holderId : null;
    await row.delete();
    return prior;
  }

  // ── Private helpers (ungated — internal callers route here, never the
  // gated public methods, since an intra-singleton self-call resolves the
  // caller to this Registry, which is outside the office-face allowlist) ──

  /** The holder of `officeKey`, read once (see {@link holderOf}). */
  private async resolveHolder(officeKey: string): Promise<OfficeHolderResult> {
    const office = await officeAt(officeKey);
    if (!office) return { kind: 'unknown', officeKey };
    const key = office.getKey();
    const holder = await this.seatedHolder(office);
    if (holder !== null) return { kind: 'seated', officeKey: key, holderPlayerId: holder };
    return { kind: 'vacant', officeKey: key, dutiesWith: (await this.bearersOf(office))[0] ?? null };
  }

  /** Who sits in `office` — its row's holder, or the Prime Minister's by rule — or null. */
  private async seatedHolder(office: Office): Promise<string | null> {
    const key = office.getKey();
    const row = await OfficeHolder.findByOfficeKey(key);
    if (row && row.holderId.length > 0) return row.holderId;
    return key === PRIME_MINISTER ? this.founderSeatHolder() : null;
  }

  /** See {@link appointersNow} — read one level down, so a cycle cannot loop. */
  private async bearersOf(office: Office): Promise<string[]> {
    const appointers = office.getAppointedBy();
    if (appointers.length === 0) return [];
    const able: string[] = [];
    for (const k of appointers) {
      const appointer = await officeAt(k);
      if (appointer && (!appointer.isElected() || (await this.seatedHolder(appointer)) !== null)) able.push(k);
    }
    if (able.length > 0) return able;
    return office.getKey() === PRIME_MINISTER ? [] : [PRIME_MINISTER];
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
        const live = PlayerApi.findAvatarByPlayerId(playerId)?.getUser();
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
