/**
 * Credential — the unified credential value-object family.
 *
 * A **credential is data, not a class.** Where the engine once grew a new
 * mixin (and a new app + physical-card pair) for every
 * credential concept — `PaymentCredentialMixin`, `TravelCredentialMixin` —
 * a new credential *kind* is now a new record type held in one
 * {@link CredentialWalletMixin}. The wallet is a dumb keyed store; these
 * records carry the kind-specific **authorization** state and the pure
 * predicate that reads it. **Affordance** (the verbs holding a credential
 * lights up) lives on the *holder* (the wallet app / the card), not here —
 * the two jobs are deliberately separated.
 *
 * Each record serializes itself to a plain {@link SerializedCredential} the
 * wallet round-trips through persistence (the `data.credentials` array), and
 * reconstructs via {@link Credential.fromData}. Session-durable in v1: the
 * wallet update is re-cloned each login, so a payment credential's links are
 * re-established by `openAccount` on relog and the travel set resets to its
 * born-with floor.
 */

import { Money } from "../banking/Money";
import { AppApi } from "../../api/app";
import { AppSettingKeys } from "../config/AppSettings";

/**
 * The credential kinds a wallet can hold. ⚠ A closed list in code: a new
 * kind is a class here, not rows (the Exchange build's recorded gap).
 */
export type CredentialKind = "payment" | "travel" | "key" | "license";

/** Validation array companion to {@link CredentialKind}. */
export const CREDENTIAL_KINDS: readonly CredentialKind[] = [
  "payment",
  "travel",
  "key",
  "license",
];

/** A credential with no explicit cap admits any amount (the implant default). */
export const UNCAPPED = -1;

/**
 * The born-with registration floor — the nodes every fresh travel
 * credential starts registered for, so a realm's interchange and social
 * hub are universally reachable by design (a hub may have no foot path
 * to the rest of the world).
 *
 * ⭐ **Authored data, read at mint** (TPA reform D12/AC22). This was
 * three `/world/**` paths hard-coded here — a content path in
 * `packages/server/src/mud/lib/`, which is precisely what the pack cut
 * exists to remove. Which of a realm's stops are universally reachable
 * is a realm decision; the values live in a realm pack (`test-fixtures` in a test
 * world), and the seeded
 * literal is EMPTY so a kernel with no teleport pack has an empty floor
 * and is correct rather than broken.
 */
function bornWithTravelNodes(): string[] {
  let raw = "";
  try {
    raw = AppApi.setting(AppSettingKeys.fasttravelBornWithNodes) || "";
  } catch {
    return []; // settings unwarmed (unit fixtures) — an empty floor
  }
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/**
 * The serialized form of a credential — a plain object the wallet stores in
 * its `data.credentials` array and rebuilds from on hydrate. Kind-specific
 * fields are optional; {@link Credential.fromData} reads only the ones its
 * kind owns.
 */
export interface SerializedCredential {
  kind: CredentialKind;
  // payment
  linkedAccounts?: string[];
  activeAccount?: string;
  spendCap?: number;
  frozen?: boolean;
  // travel
  registered?: string[];
  // key (the keychain: bearer key entries + master technologies)
  keys?: { keyway: string; technology: string }[];
  masterTechs?: string[];
  // license (the app licenses a line holds — the Exchange build)
  licenses?: LicenseEntry[];
}

/**
 * Base value-object: every credential knows its kind and serializes itself.
 * Not a `Stuff` — a plain value object owned by the wallet, so its mutation
 * surface is ordinary methods (no proxy / persistence reflection here).
 */
export abstract class Credential {
  abstract readonly kind: CredentialKind;

  /** The storable plain-object form (round-trips through the wallet). */
  abstract toData(): SerializedCredential;

  /** Mint a fresh, default-state credential of `kind`. */
  static mint(kind: CredentialKind): Credential {
    switch (kind) {
      case "payment":
        return new PaymentCredential();
      case "travel":
        return new TravelCredential();
      case "key":
        return new KeyCredential();
      case "license":
        return new LicenseCredential();
      default:
        throw new Error(`Credential.mint: unknown kind ${String(kind)}`);
    }
  }

  /** Reconstruct the right record subclass from its serialized form. */
  static fromData(row: SerializedCredential): Credential {
    switch (row.kind) {
      case "payment":
        return PaymentCredential.fromData(row);
      case "travel":
        return TravelCredential.fromData(row);
      case "key":
        return KeyCredential.fromData(row);
      case "license":
        return new LicenseCredential(row);
      default:
        throw new Error(
          `Credential.fromData: unknown kind ${String(row.kind)}`,
        );
    }
  }
}

/**
 * The on-ledger payment credential: a set of linked accounts, an
 * active-account pointer, a per-credential spend cap, and a frozen flag. The
 * credential **authorizes** a charge against its routing account; the
 * **risk ladder** (cash bearer / body-bound implant / freezable card) is
 * expressed by where the record lives and by `freeze` + `spendCap`. Over-cap
 * or frozen is refused — the diegetic limit, never a fee.
 */
export class PaymentCredential extends Credential {
  readonly kind = "payment" as const;

  /** The accounts this credential may route from. */
  private _linkedAccounts: Set<string> = new Set();
  /** The default routing account (one of the linked set), or "". */
  private _activeAccount = "";
  /** Per-credential spend cap in minor units; UNCAPPED = no limit. */
  private _spendCap: number = UNCAPPED;
  /** Report-lost flag — a frozen credential authorizes nothing. */
  private _frozen = false;

  static fromData(row: SerializedCredential): PaymentCredential {
    const c = new PaymentCredential();
    c._linkedAccounts = new Set(row.linkedAccounts ?? []);
    c._activeAccount = row.activeAccount ?? "";
    c._spendCap = row.spendCap ?? UNCAPPED;
    c._frozen = row.frozen ?? false;
    return c;
  }

  toData(): SerializedCredential {
    return {
      kind: this.kind,
      linkedAccounts: [...this._linkedAccounts],
      activeAccount: this._activeAccount,
      spendCap: this._spendCap,
      frozen: this._frozen,
    };
  }

  /** Link an account this credential may route from; first becomes active. */
  linkAccount(accountId: string): void {
    this._linkedAccounts.add(accountId);
    if (!this._activeAccount) this._activeAccount = accountId;
  }

  /**
   * Unlink an account. If it was the active one, the active pointer moves
   * to the first remaining linked account (or clears). The inverse of
   * {@link linkAccount} — what leaving a purchasing position does to the
   * house account it had put in the wallet.
   */
  unlinkAccount(accountId: string): void {
    this._linkedAccounts.delete(accountId);
    if (this._activeAccount === accountId) {
      const [next] = this._linkedAccounts;
      this._activeAccount = next ?? "";
    }
  }

  /** Whether `accountId` is linked to this credential. */
  hasAccount(accountId: string): boolean {
    return this._linkedAccounts.has(accountId);
  }

  /** A copy of the linked-account set. */
  getLinkedAccounts(): ReadonlySet<string> {
    return new Set(this._linkedAccounts);
  }

  /** The account a default (no-override) payment routes from, or null. */
  getActiveAccount(): string | null {
    return this._activeAccount || null;
  }

  /** Set the active account (must be linked). Throws if not linked. */
  setActiveAccount(accountId: string): void {
    if (!this._linkedAccounts.has(accountId)) {
      throw new Error(
        `PaymentCredential.setActiveAccount: ${accountId} is not linked`,
      );
    }
    this._activeAccount = accountId;
  }

  /** The per-credential spend cap (UNCAPPED = no limit). */
  getSpendCap(): number {
    return this._spendCap;
  }

  setSpendCap(minor: number): void {
    this._spendCap = minor;
  }

  /** Whether the credential is frozen (report-lost). */
  isFrozen(): boolean {
    return this._frozen;
  }

  setFrozen(frozen: boolean): void {
    this._frozen = frozen;
  }

  /** True iff this credential may clear `amount` (not frozen, within cap). */
  authorize(amount: Money): boolean {
    if (this._frozen) return false;
    if (this._spendCap !== UNCAPPED && amount.minor > this._spendCap) {
      return false;
    }
    return true;
  }
}

/**
 * The fast-travel credential: a registered-node set plus the
 * register/authorize surface. A node's network identity is its own
 * singleton template path; the registered set is a set of those paths. Every
 * credential is born with the authored `fasttravel.bornWithNodes` floor
 * registered, the documented exception to "reach a node before you can
 * travel to it"; the floor is preserved across hydration (saved entries
 * union on top, never clearing it).
 */
export class TravelCredential extends Credential {
  readonly kind = "travel" as const;

  /** The allowed-node set, seeded with the born-with floor. */
  private _registered: Set<string> = new Set(bornWithTravelNodes());

  static fromData(row: SerializedCredential): TravelCredential {
    const c = new TravelCredential();
    c._registered = new Set([
      ...bornWithTravelNodes(),
      ...(row.registered ?? []),
    ]);
    return c;
  }

  toData(): SerializedCredential {
    return { kind: this.kind, registered: [...this._registered] };
  }

  /** Record a node (by its singleton path) as an allowed destination. */
  register(ref: string): void {
    this._registered.add(ref);
  }

  /** Remove a node from the allowed set. Returns whether it was present. */
  unregister(ref: string): boolean {
    return this._registered.delete(ref);
  }

  /** Is this node an allowed destination? */
  isRegistered(ref: string): boolean {
    return this._registered.has(ref);
  }

  /** Readability alias for {@link isRegistered}. */
  authorize(ref: string): boolean {
    return this._registered.has(ref);
  }

  /** A copy of the allowed-node set. */
  getRegistered(): ReadonlySet<string> {
    return new Set(this._registered);
  }
}

/** One bearer key entry: the keyway token it turns + the lock technology it
 *  fits (a brass key won't work a keycard reader). */
export interface KeyEntry {
  keyway: string;
  technology: string;
}

/**
 * The **keychain** credential: a bag of **bearer** key entries (each a keyway
 * token + a lock technology) plus a set of **master** technologies. It opens a
 * lock iff it holds a matching entry — or a master for that technology. This
 * is the same record whether it lives in the implant keychain (the born-with
 * wallet) or on a physical `Key` Thing (a card carrying one entry) — the door
 * check finds either through the reachable-wallet scan.
 *
 * Bearer, not credentialed: possession *is* access (no issuer ledger). A lock
 * is revoked by **re-keying** (a fresh keyway) so the old entry silently stops
 * matching — see `docs/subsystems/…`. Session-durable in v1 (the physical key
 * Thing persists with its holder; the implant keychain re-floors on relog).
 */
export class KeyCredential extends Credential {
  readonly kind = "key" as const;

  /** Bearer key entries this keychain holds. */
  private _keys: KeyEntry[] = [];
  /** Technologies this keychain is a MASTER for (opens any such lock). */
  private _masterTechs: Set<string> = new Set();

  static fromData(row: SerializedCredential): KeyCredential {
    const c = new KeyCredential();
    c._keys = (row.keys ?? []).map((k) => ({
      keyway: k.keyway,
      technology: k.technology,
    }));
    c._masterTechs = new Set(row.masterTechs ?? []);
    return c;
  }

  toData(): SerializedCredential {
    return {
      kind: this.kind,
      keys: this._keys.map((k) => ({ ...k })),
      masterTechs: [...this._masterTechs],
    };
  }

  /** Add a bearer key (idempotent on the keyway+technology pair). */
  addKey(keyway: string, technology: string): void {
    if (
      !this._keys.some(
        (k) => k.keyway === keyway && k.technology === technology,
      )
    ) {
      this._keys.push({ keyway, technology });
    }
  }

  /** Grant master access to a whole lock technology (a super's ring). */
  addMaster(technology: string): void {
    this._masterTechs.add(technology);
  }

  /** Remove every bearer entry for `keyway` (returns whether any was held). */
  removeKey(keyway: string): boolean {
    const before = this._keys.length;
    this._keys = this._keys.filter((k) => k.keyway !== keyway);
    return this._keys.length !== before;
  }

  /**
   * The core match: does this keychain open a lock with `keyway`+`technology`?
   * A master for the technology opens it; otherwise a bearer entry must match
   * BOTH the keyway and the technology (a brass key can't turn a keycard lock).
   */
  authorize(keyway: string, technology: string): boolean {
    if (this._masterTechs.has(technology)) return true;
    return this._keys.some(
      (k) => k.keyway === keyway && k.technology === technology,
    );
  }

  /** A copy of the bearer entries (for display / audit). */
  getKeys(): readonly KeyEntry[] {
    return this._keys.map((k) => ({ ...k }));
  }

  /** The master technologies this keychain covers. */
  getMasterTechnologies(): ReadonlySet<string> {
    return new Set(this._masterTechs);
  }
}

/** How a license is held: once and kept, or for a term that renews. */
export type HeldLicenseKind = "owned" | "subscription";

/** One app license a line holds (the Exchange build). */
export interface LicenseEntry {
  /** The store listing it was bought from — the listing document's path (`/world/terminus/apps/testbed-notes`; paths W4). */
  listing: string;
  /** The App row it licenses. */
  app: string;
  /** Owned (never lapses) or a subscription. */
  kind: HeldLicenseKind;
  /** A subscription: paid through this game second. */
  paidThroughS?: number;
}

/** Whether a license is in hand: none bought, held, or a subscription past its term. */
export type LicenseState = "none" | "held" | "lapsed";

/**
 * The **licenses** a line holds (the Exchange build, aether-devices-slate
 * § 12.2a): one entry per listing bought. A sale is a license because
 * copying costs nothing — uninstalling keeps it, so reinstalling is free.
 * An owned license never lapses; a subscription is paid through a game
 * second and lapses after it, leaving the app installed but refusing until
 * it is renewed. The renewal itself is the person's (`HasLineMixin.renewDue`);
 * this record only knows dates.
 */
export class LicenseCredential extends Credential {
  readonly kind = "license" as const;

  private _licenses: Map<string, LicenseEntry> = new Map();

  /** A fresh record, or one rebuilt from its serialized row. */
  constructor(row?: SerializedCredential) {
    super();
    for (const l of row?.licenses ?? []) {
      if (typeof l?.listing !== "string" || typeof l.app !== "string") continue;
      const kind: HeldLicenseKind = l.kind === "subscription" ? "subscription" : "owned";
      this._licenses.set(l.listing, {
        listing: l.listing,
        app: l.app,
        kind,
        ...(kind === "subscription" && typeof l.paidThroughS === "number" ? { paidThroughS: l.paidThroughS } : {}),
      });
    }
  }

  toData(): SerializedCredential {
    return { kind: this.kind, licenses: [...this._licenses.values()].map((l) => ({ ...l })) };
  }

  /** Grant (or replace) the license for `listing`. */
  grant(entry: LicenseEntry): void {
    this._licenses.set(entry.listing, { ...entry });
  }

  /** Strike the license for `listing` — a purchase claimed it and did not clear (money-sweep D3). */
  revoke(listing: string): void {
    this._licenses.delete(listing);
  }

  /** The license bought from `listing`, or undefined. */
  get(listing: string): LicenseEntry | undefined {
    const l = this._licenses.get(listing);
    return l ? { ...l } : undefined;
  }

  /** The license for the App row `app`, or undefined. */
  forApp(app: string): LicenseEntry | undefined {
    for (const l of this._licenses.values()) if (l.app === app) return { ...l };
    return undefined;
  }

  /** Is the license for `listing` held, lapsed, or never bought — at game second `nowS`? */
  stateOf(listing: string, nowS: number): LicenseState {
    const l = this._licenses.get(listing);
    if (!l) return "none";
    if (l.kind === "owned") return "held";
    return (l.paidThroughS ?? 0) > nowS ? "held" : "lapsed";
  }

  /** Set a subscription's paid-through second (a renewal; the stage seam for a lapse). */
  setPaidThrough(listing: string, paidThroughS: number): boolean {
    const l = this._licenses.get(listing);
    if (!l || l.kind !== "subscription") return false;
    l.paidThroughS = paidThroughS;
    return true;
  }

  /** The subscriptions past their term at `nowS`, by listing. */
  due(nowS: number): string[] {
    return [...this._licenses.values()]
      .filter((l) => l.kind === "subscription" && (l.paidThroughS ?? 0) <= nowS)
      .map((l) => l.listing);
  }

  /** Every license held, as a copy. */
  getLicenses(): readonly LicenseEntry[] {
    return [...this._licenses.values()].map((l) => ({ ...l }));
  }
}
