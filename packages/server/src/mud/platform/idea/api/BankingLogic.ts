// BankingLogic — the hot-reloadable logic singleton behind BankingApi.
// (Doc comment on the class below so @internal lands on the reflection.)

import { ApiLogic } from "../../../lib/stuff/ApiLogic";
import { CallSecurity, Unshadowable } from "../../../lib/security/decorators";
import { law, LawClause } from "../../../lib/governance/LawBinding";
import { SecurityPolicies } from "../../../lib/security/SecurityPolicies";
import LedgerEntry from "../../../lib/banking/LedgerEntry";
import type {
  LedgerKind,
  PnlCategory,
  ProfitAndLoss,
  ReconcileResult,
  FullReconcileResult,
  BootAuditReport,
  EscrowHoldResult,
  HeldWageRequest,
  HeldWagePaid,
  WageAsideRequest,
  WageSetAside,
  MoneyPlaces,
} from "../../../lib/banking/LedgerEntry";
import AccountBalance, { type AccountEntry } from "../../../lib/banking/AccountBalance";
import SupplyAggregate from "../../../lib/banking/SupplyAggregate";
import { Account } from "../../../lib/banking/Account";
import { ENGINE_RULES, RETURNED_RIGHT, SALES_TAX_RIGHT, type CoffersRight } from "../../../lib/banking/CoffersRight";
import { Money } from "../../../lib/banking/Money";
import type { Cash } from "../../../lib/banking/Cash";
import { BankTransaction } from "../../../lib/banking/Transaction";
import type { LedgerLeg } from "../../../lib/banking/Transaction";
import type { Bank } from "../../../lib/banking/Bank";
import type { Business } from "../Business";
import type { Terms } from "../../../lib/banking/Terms";
import { GrammarApi } from "../../../api/grammar";
import BankApp from "../BankApp";
import type {
  BankAnswer,
  CoffersAct,
  CoffersAsked,
  CoffersBook,
  CoffersLine,
  CoffersRefusal,
  CoffersView,
} from "../../../api/banking";
import type { PaymentCredential } from "../../../lib/credential/Credential";
import type { CredentialWallet } from "../../../lib/credential/CredentialWallet";
import PaymentCard from "../../thing/PaymentCard";
import type {
  Charge,
  SettlementMethod,
  SettlementReceipt,
  SettleQuote,
} from "../../../lib/banking/Charge";
import { Refusal } from "../../../lib/errors";
import { SpatialZone } from "../../../lib/zone/SpatialZone";
import { Zone } from "../../../lib/zone/Zone";
import { SecurityError } from "../../../lib/security/errors";
import { AppApi } from "../../../api/app";
import { AddressApi } from "../../../api/address";
import { ParcelApi } from "../../../api/parcel";
// The own-Api self-import (the PressLogic precedent): a free function
// here has no dispatched frame, so it re-enters through the face to
// acquire one before the registry-wide read.
import { BankingApi } from "../../../api/banking";
import type { DrawResult, IndemnifyRequest, IndemnifyResult } from "../../../api/banking";
import { AppSettingKeys } from "../../../lib/config/AppSettings";
import { WorldClockApi } from "../../../api/worldclock";
import { PersistApi } from "../../../api/persist";
import { TrackedApi, type TrackedDeclaration } from "../../../api/tracked";
import {
  ExecutionContextApi,
  OMNI_SCOPE,
} from "../../../api/execution-context";
import { ContainmentApi } from "../../../api/containment";
import { StackableApi } from "../../../api/stackable";
import { MixinApi } from "../../../api/mixin";
import { MqlApi } from "../../../api/mql";
import { StuffApi } from "../../../api/stuff";
import { PlayerApi } from "../../../api/player";
import { AccessApi } from "../../../api/access";
import { GroupApi } from "../../../api/group";
import { ContractApi } from "../../../api/contract";
import { TemplatePaths } from "../../../lib/paths";
import { Property } from "../../../lib/stuff/Propertied";
import { Stuff } from "../../../lib/stuff/Stuff";
import type { CommandGiver } from "../../../lib/command/CommandGiver";
import type { Container } from "../../../lib/spatial/Container";
import type { Containable } from "../../../lib/spatial/Containable";
import type { Stackable } from "../../../lib/stuff/Stackable";
import { Currency } from "../../../lib/banking/Currency";
import { SecurityApi } from '../../../api/security';
import { SerialQueue } from "../../../lib/SerialQueue";
import { Mixins } from "../../../lib/mixin";
import type { SnapshotCensus } from "../../../api/persistable";

const BankingApiCallers = SecurityPolicies.FromModule("/api/banking#BankingApi",
);
/** The F4 bank face (Bank hosts) forwards here as the branch. */
const BankCallers = SecurityPolicies.AnyOf(
  BankingApiCallers,
  SecurityPolicies.AllOf(
    SecurityPolicies.FromModule("/platform/thing/BankCounter", { includeSubclasses: true }),
    SecurityPolicies.SelfSubject(0),
  ),
);

/**
 * The custodian-restamp seam is also callable by the `CentralBank`
 * singleton's onCreate (the boot()-retirement shape): the restamp
 * logic stays HERE (entangled with the module's account internals),
 * the manifest home runs it after warming the two read caches.
 */
const BankingBootCallers = SecurityPolicies.AnyOf(
  BankingApiCallers,
  SecurityPolicies.FromTemplate("/platform/idea/CentralBank"),
);

/** The tracked accounts and branches — this logic's own reads and writes. */
const BankingLogicOnly = SecurityPolicies.FromModule(
  "/platform/idea/api/BankingLogic#BankingLogic",
);

/** Persistence is a no-op unless Mongo is connected (tests, pre-boot). */
function active(): boolean {
  return PersistApi.isConnected();
}

/** Monotonic per-process counter making each transaction id unique. */
let txSeq = 0;

/* ───────────── sandbox: the scoped balance overlay ─────────────
 *
 * Conservation is scope-aware (sandbox build): a circle session's money
 * legs write STAMPED `bank_ledger` rows (the PM policy seam), but the
 * rebuildable caches (`bank_accounts` / `bank_supply`) are SHADOW(skip)
 * — never touched from circle context. In-circle balances instead live
 * in this per-scope in-memory overlay, replayed leg-by-leg by
 * `postTransaction` — "derive from events" with session lifetime. The
 * overlay is cleared at circle reap (`discardScopeOverlay`); a restart
 * clears it trivially (sessions are runtime state; the sweeper discards
 * the stamped rows). Field context never reads or writes it.
 */
const scopedBalanceOverlay: Map<string, Map<string, number>> = new Map();

/** The current circle scope, with omni collapsed to null. */
function currentCircleScope(): string | null {
  const scope = ExecutionContextApi.getCircleScope();
  return scope === OMNI_SCOPE ? null : scope;
}

function bumpScopedBalance(
  scope: string,
  accountId: string,
  delta: number,
): void {
  let perScope = scopedBalanceOverlay.get(scope);
  if (!perScope) {
    perScope = new Map();
    scopedBalanceOverlay.set(scope, perScope);
  }
  perScope.set(accountId, (perScope.get(accountId) ?? 0) + delta);
}

/**
 * The balance read every internal precondition uses: the warmed field
 * cache, plus — under circle scope only — the session's overlay delta.
 * Field reads never see circle money; circle reads see field balance ∪
 * their own session's plays.
 */
function balanceMinor(accountId: string): number {
  const base = accountEntry(accountId)?.balance ?? 0;
  const scope = currentCircleScope();
  if (scope === null) return base;
  return base + (scopedBalanceOverlay.get(scope)?.get(accountId) ?? 0);
}

/** The Governor's seat — who may override and retire by hand (D7). */
const GOVERNOR_OFFICE = "central-bank-governor";

/**
 * ⭐ The reserve's hand-typed doors check the SEAT where the money moves
 * (money-sweep D7), not only at the verb: the acting author must hold the
 * Governor's office — the call `requiresGovernor` makes. `required: false`
 * is the harness arm of `retire` (a system root, no person acting); a
 * person acting there still needs the seat.
 */
async function assertGovernorSeat(op: string, required: boolean): Promise<void> {
  const actor = ExecutionContextApi.getActingAuthor() as Stuff | null;
  if (actor === null && !required) return;
  // Lazy: BankingLogic loads ahead of the Compact (the EmploymentApi precedent).
  const { CompactApi } = await import("../../../api/compact");
  if (actor === null || !(await CompactApi.holdsOffice(actor, GOVERNOR_OFFICE))) {
    throw new SecurityError(
      `BankingLogic.${op}: only the Governor of the Central Bank, acting, may ${op}`,
      { methodName: op, policyName: "GovernorSeat" },
    );
  }
}

/**
 * Derive the acting principal's durable `templatePath` from the dispatched
 * execution context — NEVER a caller-supplied value (the gated-Api rule;
 * memory: *gated-api-actor-from-context*). Falls back to `'system'` for an
 * unattributable context (a boot-time / scheduled / forced frame) so a
 * ledger row always names *someone*.
 */
function actingActorKey(): string {
  const principal = ExecutionContextApi.getActor() as {
    getIdentityPath?(): string | null;
  } | null;
  return principal?.getIdentityPath?.() ?? "system";
}

/**
 * ⭐ WHO owns an account — a person's identity path or an institution's
 * path, read off the warmed account index (tropes D6: the ledger names
 * people, not accounts). `''` for a sentinel or an account the index has
 * not seen saved. Sync: never an await on the posting path.
 */
function partyOf(accountId: string): string {
  if (Account.isSentinel(accountId)) return "";
  return accountEntry(accountId)?.row.owner ?? "";
}

/**
 * ⭐⭐ **May whoever is acting read the books of `owners`?** (privacy-holes
 * D6.) The owner themselves or the system (`AccessApi.isReader`), else —
 * when an owner is a live organization — one of its people
 * (`opensBooksTo`: a seat or the proprietor). Anyone else is refused
 * `accounts-not-yours`, a line that never names whose account it is. An
 * owner the index does not know (`''`) admits only the system.
 */
async function requireBooksReader(owners: readonly string[]): Promise<void> {
  const known = owners.filter((o) => o !== "");
  if (AccessApi.isReader(known)) return;
  const actor = ExecutionContextApi.getActor();
  if (actor instanceof Stuff) {
    for (const owner of known) {
      const live = StuffApi.findByIdentityPath(owner)[0];
      if (live && MixinApi.isOrganization(live) && (await live.opensBooksTo(actor))) return;
    }
  }
  throw new Refusal("accounts-not-yours");
}

/** Is `accountId` some ground's coffers, the treasury's included? Sync, off the index. */
function isCoffers(accountId: string): boolean {
  return isCoffersOwner(partyOf(accountId));
}

/**
 * ⭐ One leg between two accounts, for `party` — the person at the far end —
 * when they keep no account (alpha-money D6, D7). Where payer and payee are
 * one piece of ground's coffers this IS the out-and-straight-back line; no
 * caller asks which it is. Any other account paying itself is still refused.
 */
function legBetween(
  from: string,
  to: string,
  amount: Money,
  category: PnlCategory,
  memo: string,
  party?: string | null,
): LedgerLeg {
  const named = party && (from === to ? isCoffers(from) : partyOf(to) !== party);
  return { currency: amount.currency, from, to, amount: amount.minor, category, memo, ...(named ? { toParty: party } : {}) };
}

/** What `legs` really take out of `accountId`: a line that comes straight back takes nothing. */
function outflowOf(accountId: string, legs: readonly LedgerLeg[]): number {
  return legs.reduce((sum, l) => sum + (l.from === accountId && l.to !== accountId ? l.amount : 0), 0);
}

/** The owner of `accountId` — the warmed index first, else its stored row. */
async function ownerOfAccount(accountId: string): Promise<string> {
  return partyOf(accountId) || ((await accountByIdImpl(accountId))?.owner ?? "");
}

/**
 * ⭐ What the tracked index holds of one account, or undefined for one no row
 * stands for (and for every account while there is no database). Sync: the
 * posting path never awaits a round trip to learn a balance or a currency.
 */
function accountEntry(accountId: string): AccountEntry | undefined {
  if (!active()) return undefined;
  return TrackedApi.value(BankingLogic.ACCOUNTS, accountId);
}

/** Both account indexes standing — awaited wherever an act can still await. */
async function accountsStanding(): Promise<void> {
  if (!active()) return;
  await TrackedApi.ready(BankingLogic.ACCOUNTS);
  await TrackedApi.ready(BankingLogic.ACCOUNTS_BY_OWNER);
}

/** The accounts under one of `ACCOUNTS_BY_OWNER`'s keys, as fresh rows. */
async function accountsUnder(key: string): Promise<AccountBalance[]> {
  if (!active()) return [];
  await accountsStanding();
  const out: AccountBalance[] = [];
  for (const id of TrackedApi.members(BankingLogic.ACCOUNTS_BY_OWNER, key)) {
    const row = accountRow(id);
    if (row !== null) out.push(row);
  }
  return out;
}

/** One account's row, built from what the index holds of it. */
function accountRow(accountId: string): AccountBalance | null {
  const entry = accountEntry(accountId);
  if (entry === undefined) return null;
  const r = new AccountBalance();
  if (entry.row._id) r._id = entry.row._id;
  r.accountId = accountId;
  r.owner = entry.row.owner;
  r.bank = entry.row.bank;
  r.bankPath = entry.row.bankPath;
  r.corpoKey = entry.row.corpoKey;
  r.isPrimary = entry.row.isPrimary;
  r.isActive = entry.row.isActive;
  r.balance = entry.balance;
  r.currency = entry.currency;
  return r;
}

/**
 * ⚠ **A currency-less row throws**: the world never runs on money whose
 * currency nobody knows. At boot this fails fast and harmlessly — the deploy
 * order is stop → migrate → deploy → start.
 */
function mustHaveCurrency(r: AccountBalance): AccountBalance {
  if (r.currency) return r;
  throw new Error(
    `BankingLogic: account '${r.accountId}' has no currency — ` +
      `this database predates the currency build and must be migrated ` +
      `first (packages/server/scripts/migrate-currency.ts --apply)`,
  );
}

/** The keys an account sits under: everybody's, its owner's, and its owner's at its bank. */
function keysOfAccount(row: { owner: string; bank: string }): readonly string[] {
  return ["", `o:${row.owner}`, `ob:${row.owner}|${row.bank}`];
}

/**
 * ⭐ Save an account's row and keep both indexes current — the ONE way an
 * account row is written. The balance the index holds stays: a posting keeps
 * it fresher than any row an earlier read handed out. `posted` says this row
 * IS the posting (or its repair), so its balance and currency are the new
 * ones; a row the index has never seen brings its own.
 */
async function saveAccount(row: AccountBalance, posted = false): Promise<void> {
  await row.save();
  const held = posted ? undefined : accountEntry(row.accountId);
  keepAccount(row, held?.balance ?? row.balance, held?.currency || row.currency);
}

/** Write one account into both indexes. */
function keepAccount(row: AccountBalance, balance: number, currency: string): void {
  TrackedApi.set(BankingLogic.ACCOUNTS, row.accountId, { balance, currency, row: row.meta() });
  TrackedApi.set(BankingLogic.ACCOUNTS_BY_OWNER, row.accountId, keysOfAccount(row));
}

/** Take one account out of both indexes (its row is deleted). */
function dropAccount(accountId: string): void {
  TrackedApi.drop(BankingLogic.ACCOUNTS, accountId);
  TrackedApi.drop(BankingLogic.ACCOUNTS_BY_OWNER, accountId);
}

/** Read every row again into both indexes — the nightly wipe emptied them. */
async function rewarmAccounts(): Promise<void> {
  if (!active()) return;
  await accountsStanding();
  const gone = new Set(TrackedApi.members(BankingLogic.ACCOUNTS_BY_OWNER));
  for (const e of await BankingLogic.ACCOUNTS.rebuild()) {
    const { key, value } = e as { key: string; value: AccountEntry };
    gone.delete(key);
    TrackedApi.set(BankingLogic.ACCOUNTS, key, value);
    TrackedApi.set(BankingLogic.ACCOUNTS_BY_OWNER, key, keysOfAccount(value.row));
  }
  for (const accountId of gone) dropAccount(accountId);
}

/** Find every account owned by `ownerKey`. */
function accountsOfImpl(ownerKey: string): Promise<AccountBalance[]> {
  return accountsUnder(`o:${ownerKey}`);
}

/** The `ownerKey`'s account at the `bank` institution, or null. */
async function accountAtImpl(
  ownerKey: string,
  bank: string,
): Promise<AccountBalance | null> {
  return (await accountsUnder(`ob:${ownerKey}|${bank}`))[0] ?? null;
}

/** Resolve an account row by its durable id, or null. */
async function accountByIdImpl(
  accountId: string,
): Promise<AccountBalance | null> {
  if (!active()) return null;
  await accountsStanding();
  return accountRow(accountId);
}

/**
 * Open the acting owner's account at a branch — idempotent (returns the
 * existing account id if one is already open here). The first account an
 * owner opens is their primary (the receive-by-identity default). Records
 * the bank's corpo affiliation on the row (readable via the corpo
 * substrate). The actor is the context-derived author, never a parameter.
 */
async function openAccountImpl(
  bank: string,
  corpoKey: string,
  currency: string,
): Promise<string> {
  if (!active()) {
    throw new Error("BankingLogic.openAccount: no persistence connection");
  }
  const owner = actingActorKey();
  return inOpeningTurn(owner, () => openAccountWithin(owner, bank, corpoKey, currency));
}

/** {@link openAccountImpl} in the owner's turn ({@link inOpeningTurn}). */
async function openAccountWithin(
  owner: string,
  bank: string,
  corpoKey: string,
  currency: string,
): Promise<string> {
  assertMayBank(owner, bank);
  const owned = await accountsOfImpl(owner);
  // An account is single-currency, so `(bank, currency)` is the identity: a
  // holder with zorkmid and scrip accounts at one bank has two rows.
  const already = owned.find(
    (a) => a.bank === bank && a.currency === currency,
  );
  if (already) {
    // Re-open by an existing holder: the wallet credential is
    // session-durable, so a returning player's implant carries an
    // unlinked payment record — `bank open` doubles as the re-link.
    autoLinkToWallet(ExecutionContextApi.getActor() as Stuff | null, already.accountId);
    return already.accountId;
  }

  const row = new AccountBalance();
  row.accountId = SecurityApi.uuid();
  row.owner = owner;
  row.bank = bank;
  row.corpoKey = corpoKey;
  row.isPrimary = owned.length === 0;
  row.isActive = true;
  row.balance = 0;
  row.currency = currency;
  await saveAccount(row);
  // Auto-register the new account onto the owner's implant wallet (the
  // implant links all the owner's accounts; first opened becomes active).
  autoLinkToWallet(ExecutionContextApi.getActor() as Stuff | null, row.accountId);
  // ⭐ No opening float (economic bootstrap D9). The till used to be
  // stocked by a MINT paired with a credit to the branch — an authored
  // faucet. A till fills from deposits now, and a withdrawal past what it
  // holds is refused "till low", which is honest.
  return row.accountId;
}

/**
 * The default custodian bank (an institution key) — read from the
 * `banking.defaultCustodianBank` AppSetting **only** (the yaml is the
 * single source of the value; no code default, per the AppSettings
 * doctrine). Empty when unwarmed/unseeded — every custodian consumer
 * then refuses rather than inventing a bank; the shared banking test
 * harness supplies the real seeded value.
 */
function defaultCustodianBankImpl(): string {
  try {
    return AppApi.setting(AppSettingKeys.bankingDefaultCustodianBank) || "";
  } catch {
    return "";
  }
}

/** `bank` (an institution key) → its first live branch, or null. */
function branchOfImpl(bank: string): (Stuff & Bank) | null {
  if (!bank) return null;
  for (const branch of TrackedApi.members(BankingLogic.BRANCHES, bank)) {
    if (MixinApi.isBank(branch)) return branch;
  }
  return null;
}

/**
 * The every-account-names-a-real-custodian rule: a `bank` (institution
 * key) is a valid custodian iff it is the central bank (state accounts
 * only), the default custodian bank, or an institution with a live
 * branch. Rejects `""` (an account held *nowhere*) and any string that
 * names no real institution — a non-bank "custodian" is no custodian: no
 * Terms, no cash ops, nobody accountable if the books are disputed. The Land
 * Bank is one, for ground ({@link assertMayBank} says who may use it).
 */
function isRealCustodian(bank: string): boolean {
  if (!bank) return false;
  if (bank === Account.CENTRAL_BANK_INSTITUTION || bank === Account.LAND_BANK_INSTITUTION) return true;
  if (bank === defaultCustodianBankImpl()) return true;
  return branchOfImpl(bank) !== null;
}

/**
 * The owner key of the coffers of the ground at `extent`. ⛔ Throws for the
 * treasury: its coffers are the account it has already, and a key for them
 * here would open a second one.
 */
function coffersOwnerFor(extent: string): string {
  if (!extent.startsWith("/") || extent === Account.TREASURY_OWNER) {
    throw new RangeError(`BankingLogic: '${extent}' has no coffers of this kind`);
  }
  return `${Account.COFFERS_PREFIX}${extent}`;
}

/** Is `owner`'s account some ground's coffers — the treasury's included? ⚠ Never told by the bank: coffers move. */
function isCoffersOwner(owner: string): boolean {
  return owner === Account.TREASURY_OWNER || owner.startsWith(Account.COFFERS_PREFIX);
}

/**
 * ⭐ May `owner` have an account at `bank`? Asked by both functions that
 * open one. The Land Bank keeps ground's coffers and nothing else, and the
 * treasury's one account is at the Central Bank. Code that asks otherwise is
 * wrong, so it throws; a person who asks is answered at the door.
 */
function assertMayBank(owner: string, bank: string): void {
  const treasury = owner === Account.TREASURY_OWNER;
  const refused = treasury
    ? bank !== Account.CENTRAL_BANK_INSTITUTION
    : bank === Account.LAND_BANK_INSTITUTION && !isCoffersOwner(owner);
  if (!refused) return;
  throw new SecurityError(
    treasury
      ? `BankingLogic: the treasury's account is kept at the Central Bank, not at '${bank}'`
      : `BankingLogic: the Land Bank keeps the coffers of ground, and '${owner}' is not ground`,
    { methodName: "openAccount", policyName: "MayBank" },
  );
}

/**
 * Ensure a **venue** account exists (owner = the venue's durable path, not
 * an acting principal — a resource identity), creating a primary one if
 * absent. The bar's P&L account: lazily created on first banking interaction
 * at the venue (order / pnl / payroll), so no boot seeder is needed.
 * `bank` (an institution key) must name a real custodian
 * ({@link isRealCustodian}) — an account is never held nowhere.
 */
async function ensureVenueAccountImpl(
  ownerPath: string,
  bank: string,
  corpoKey: string,
  currency: string,
): Promise<string> {
  if (!active()) {
    throw new Error("BankingLogic.ensureVenueAccount: no persistence");
  }
  if (!isRealCustodian(bank)) {
    throw new Error(
      `BankingLogic.ensureVenueAccount: '${bank}' is not a real ` +
        `custodian (the CB, the default custodian bank, or an institution ` +
        `with a live branch)`,
    );
  }
  return inOpeningTurn(ownerPath, () => ensureVenueAccountWithin(ownerPath, bank, corpoKey, currency));
}

/** {@link ensureVenueAccountImpl} in the owner's turn ({@link inOpeningTurn}). */
async function ensureVenueAccountWithin(
  ownerPath: string,
  bank: string,
  corpoKey: string,
  currency: string,
): Promise<string> {
  const owned = await accountsOfImpl(ownerPath);
  const existing = owned.find((a) => a.bank === bank) ?? owned[0];
  if (existing) return existing.accountId;
  assertMayBank(ownerPath, bank);
  const row = new AccountBalance();
  row.accountId = SecurityApi.uuid();
  row.owner = ownerPath;
  row.bank = bank;
  row.corpoKey = corpoKey;
  row.isPrimary = true;
  row.isActive = true;
  row.balance = 0;
  row.currency = currency;
  await saveAccount(row);
  // ⭐ It opens on NOTHING (economic bootstrap D9). Opening capital used to
  // be minted here — an authored number becoming money, the faucet
  // `lint:no-authored-faucet` now refuses. A business's capital is the
  // TREASURY'S ADVANCE: a 0% loan the employment seam asks the contract
  // face for on a history-less account (`ContractApi.openingAdvance`),
  // funded from what the perpetual rule bought, filed under the business's
  // branch. The ledger says who got what; nothing here does.
  return row.accountId;
}

/** One piece's worth of `currency`'s coin, in minor units (D5: the list's one entry). */
function pieceMinor(currency: string): number {
  return Currency.soleDenomination(currency).valueMinor;
}

/**
 * ⭐ The cash stacks of one currency `holder` has: what every payment, count
 * and conversion reads (#486). Somebody has what is in their hands, their
 * pockets and their bags, nearest first; a till, a jar or a vault has what
 * lies in it. Filtered to one currency: a payer holding two pays in the one
 * the charge names, and a till pays out only its own money.
 */
function cashStacks(
  holder: Stuff & Container,
  currency: string,
): (Stuff & Stackable & Cash)[] {
  const out: (Stuff & Stackable & Cash)[] = [];
  for (const item of holder.isAgent() ? holder.getCarriedContents() : holder.getContents()) {
    if (MixinApi.isCash(item) && item.getCurrency() === currency) out.push(item);
  }
  return out;
}

/** A cash stack, as the conversions handle it. */
type CashStack = Stuff & Stackable & Cash;

/**
 * Coin taken out of a holder by one conversion (money-sweep D4): which
 * stacks it came off and how many pieces each — what a failed posting puts
 * back. A stack the take emptied stands at quantity ZERO (accounted, worth
 * nothing) until the conversion settles.
 */
interface CoinTake {
  holder: Stuff & Container;
  currency: string;
  parts: Array<{ stack: CashStack; pieces: number }>;
}

/**
 * ⭐ Take exactly `value` (minor units) of `currency`'s coin out of `from`
 * in ONE synchronous block (D4): every stack it draws on is lowered before
 * anything awaits. One coin at the ledger's unit makes any amount, so the
 * only "no" is not holding enough — null, and nothing was touched.
 */
function takeCoin(from: Stuff & Container, value: number, currency: string): CoinTake | null {
  const per = pieceMinor(currency);
  if (value <= 0 || value % per !== 0) return null;
  const stacks = cashStacks(from, currency);
  let need = value / per;
  if (stacks.reduce((sum, c) => sum + c.getQuantity(), 0) < need) return null;
  const parts: CoinTake["parts"] = [];
  for (const stack of stacks) {
    if (need <= 0) break;
    const pieces = Math.min(stack.getQuantity(), need);
    if (pieces <= 0) continue;
    stack.setQuantity(stack.getQuantity() - pieces);
    parts.push({ stack, pieces });
    need -= pieces;
  }
  return { holder: from, currency, parts };
}

/** Take `pieces` off ONE stack (a deposit names its stack), synchronously; null when it holds fewer. */
function takeFromStack(stack: CashStack, pieces: number): CoinTake | null {
  const container = MixinApi.isContainable(stack) ? stack.getContainer() : null;
  if (!container || stack.isDestroyed() || stack.getQuantity() < pieces || pieces <= 0) return null;
  stack.setQuantity(stack.getQuantity() - pieces);
  return { holder: container, currency: stack.getCurrency(), parts: [{ stack, pieces }] };
}

/**
 * A posting failed: put the take back — onto the stacks it came off, in the
 * same tick the failure is caught. A stack destroyed meanwhile is re-made in
 * the holder (the only await, and only then).
 */
async function restoreCoin(take: CoinTake): Promise<void> {
  let lost = 0;
  for (const { stack, pieces } of take.parts) {
    if (stack.isDestroyed()) lost += pieces;
    else stack.setQuantity(stack.getQuantity() + pieces);
  }
  if (lost > 0) raiseCoin(await receivingStack(take.holder, take.currency, lost), lost, take.holder);
}

/**
 * The take's posting landed: a stack it emptied leaves the world. It is at
 * zero — accounted — so its destruct posts no write-off.
 */
function settleTake(take: CoinTake): void {
  for (const { stack } of take.parts) discardIfEmpty(stack);
}

/**
 * A cash stack at zero leaves the world (accounted: no write-off). A till's
 * stack leaves through the disbursement window — the one removal of vault
 * coin `canRemoveContainable` permits.
 */
function discardIfEmpty(stack: CashStack): void {
  if (stack.isDestroyed() || stack.getQuantity() !== 0) return;
  throughTill(stack, () => StuffApi.destruct(stack));
}

/**
 * Run `fn` — which takes `stack` out of where it sits — through a till's
 * disbursement window when it sits in one (till security: a loose removal
 * of vault coin is vetoed; the banking doors open the window).
 */
function throughTill(stack: CashStack, fn: () => void): void {
  const where = MixinApi.isContainable(stack) ? stack.getContainer() : null;
  const till = where !== null && MixinApi.isBank(where) ? where : null;
  till?._beginDisbursing();
  try {
    fn();
  } finally {
    till?._endDisbursing();
  }
}

/**
 * ⭐ A stack ready to receive `pieces` of `currency`'s coin for `into` —
 * prepared BEFORE the ledger moves (D4), and worth nothing until
 * {@link raiseCoin} hands it over. A receiver that cannot take that much
 * refuses here, before any posting.
 *
 * ⭐ It is nowhere meanwhile (#486). It used to go in empty: an empty stack is
 * like nothing, so in somebody's hands it took a hand of its own, and never
 * met the purse they had.
 */
async function receivingStack(into: Stuff & Container, currency: string, pieces: number): Promise<CashStack> {
  const row = Currency.of(currency).coinRow;
  const coin = await StuffApi.clone(row);
  if (!MixinApi.isCash(coin)) {
    throw new Error(`BankingLogic.receivingStack: ${row} is not cash`);
  }
  if (coin.isDestroyed()) {
    throw new Error(`BankingLogic.receivingStack: the fresh stack at ${row} was destroyed while it was cloned`);
  }
  const good = coin as CashStack & Containable;
  coin.setCurrency(currency);
  coin.setQuantity(pieces);
  const refused = ContainmentApi.arrivalRefusal(good, into) !== null;
  // Somebody who carries puts it down where they stand, and so must stand somewhere.
  const nowhere = MixinApi.isCarrying(into) && into.getEnclosingPlace() === null && into.wouldSetDown(good) !== null;
  coin.setQuantity(0);
  if (refused || nowhere) {
    StuffApi.destruct(coin);
    throw new Refusal("cannot-hold-coin");
  }
  return coin;
}

/**
 * Hand over a prepared stack worth `pieces`, synchronously — the coin half of a
 * conversion the ledger has just recorded. It folds into the same money where
 * it lands, so there is one stack of it in one place: a till's, or the purse
 * somebody has in a hand or a pocket. Returns the stack that holds the coin now.
 */
function raiseCoin(stack: CashStack, pieces: number, into: Stuff & Container): CashStack {
  const currency = stack.getCurrency();
  stack.setQuantity(pieces);
  ContainmentApi.move(stack as CashStack & Containable, into);
  return stack.isDestroyed() ? (cashStacks(into, currency)[0] ?? stack) : stack;
}

/**
 * ⭐⭐ Ledger → coin, whole or nothing (D4): the receiving stack is prepared
 * before the posting; a failed posting leaves no coin (the empty stack
 * goes); a posting that lands is followed by the coin in the same tick,
 * inside the posting's section. A receiver gone while it posted (a
 * sign-out, the stack folded away) has the posting undone in that section —
 * money never moves without its coin, and nothing throws after it moved.
 */
async function payOutCoin(
  into: Stuff & Container,
  amount: Money,
  kind: "transfer" | "withdraw" | "mint",
  legs: LedgerLeg[],
  right: CoffersRight | null,
): Promise<CashStack> {
  if (amount.minor <= 0 || amount.minor % pieceMinor(amount.currency) !== 0) {
    throw new Error(`BankingLogic: ${amount.render()} is not a whole number of coins`);
  }
  const cleared = await clearCoffers(kind, legs, right);
  const pieces = amount.minor / pieceMinor(amount.currency);
  const stack = await receivingStack(into, amount.currency, pieces);
  let landed: CashStack | null;
  try {
    landed = await postings.run(amount.currency, async () => {
      await postWithin(cleared);
      if (!stack.isDestroyed() && !into.isDestroyed()) {
        return raiseCoin(stack, pieces, into);
      }
      const back = legs.map((leg) => ({ ...leg, from: leg.to, to: leg.from, memo: `${leg.memo ?? ""} (undone)` }));
      await postWithin(new Cleared(UNDO_KIND[kind], back, null));
      return null;
    });
  } catch (err) {
    discardIfEmpty(stack);
    throw err;
  }
  if (landed === null) {
    throw new Error(`BankingLogic: ${amount.render()} in coin had nobody to go to — the posting was undone`);
  }
  return landed;
}

/** The posting that undoes each kind {@link payOutCoin} posts: the same legs, reversed. */
const UNDO_KIND = { transfer: "transfer", withdraw: "deposit", mint: "drain" } as const;

/** The value of `currency`'s coin `holder` has ({@link cashStacks}), in minor units. */
function cashOnHand(holder: Stuff & Container, currency: string): number {
  let total = 0;
  for (const stack of cashStacks(holder, currency)) total += stack.getValueMinor();
  return total;
}

/** An amount typed in a currency's units (`5`, `0.5`) in minor units; null when finer than a hundredth. */
function unitsToMinor(units: number, currency: string): number | null {
  const scaled = units * Currency.of(currency).minorPerUnit;
  const minor = Math.round(scaled);
  return Number.isFinite(scaled) && Math.abs(scaled - minor) < 1e-6 ? minor : null;
}

/**
 * ⭐ Short of coin, worded the one way everywhere (money-sweep PG4(e)):
 * *"That's ⊙2.00 — you have ⊙1.00."*
 */
function shortOfCoin(holder: Stuff & Container, amount: Money): Refusal {
  return new Refusal("insufficient-coin", {
    amount: amount.renderSignFixed(),
    have: Money.of(cashOnHand(holder, amount.currency), amount.currency).renderSignFixed(),
  });
}

/** A branch whose till cannot hand `amount` over in coin — the row's words. */
function tillLow(amount: Money): Refusal {
  return new Refusal("withdraw-till-low", { amount: amount.render() }, {
    message: `BankingLogic.withdraw: the branch can't cover ${amount.render()} in cash right now (till low)`,
  });
}

/* ─────────────────────── Terms · fees · royalty ─────────────────────── */

/** Game seconds in one calendar day (the quota window; DefaultCalendar). */
const GAME_SECONDS_PER_DAY = 86_400;

/** The corpo royalty rate (fraction of each fee → the corpo treasury). */
function royaltyRate(): number {
  try {
    const raw = Number(AppApi.setting(AppSettingKeys.bankingCorpoRoyaltyRate));
    return Number.isFinite(raw) && raw > 0 ? Math.min(1, raw) : 0;
  } catch {
    return 0;
  }
}

/**
 * The branch's operating account — where fee income lands and wages pay from
 * (one P&L). Resolved via the Business operating at the branch (the bar's
 * `getAccountPath()` precedent) so the bank's income + wages share an account;
 * a bare bank falls back to a branch-keyed venue account. EmploymentApi is
 * dynamically imported to dodge the banking↔employment module cycle (the
 * DiagnosticApi precedent).
 */
async function resolveBranchAccountImpl(
  bank: Stuff & Bank,
  currency: string,
): Promise<string> {
  const bankPath = bank.getBankPath();
  const corpoKey = bank.getCorpoKey();
  let ownerPath = bankPath;
  let houseless: string | null = null;
  const institution = bank.getBank();
  try {
    const { EmploymentApi } = await import("../../../api/employment");
    // `ensureOperatorAt` stands the branch Business up lazily (off its
    // operatingLocations) so fee income + wages + the opening float all share
    // the one account keyed on the Business path.
    const business = await EmploymentApi.ensureOperatorAt(bankPath);
    if (business) ownerPath = business.getAccountPath();
    // ⭐ A branch whose house names no bank of its own is paid from its
    // ground's coffers, as `operatingAccountOf` answers for any house. Not
    // asked THROUGH it: that lends a new company its opening advance, and
    // this is asked in the middle of somebody's withdrawal.
    if (business && !business.getBanksAt()) houseless = ownerPath;
  } catch {
    // No employment engine available (unit tests / pre-boot) → branch-keyed.
  }
  const coffers = houseless === null ? null : await coffersOfImpl(houseless);
  if (coffers !== null) return coffers.accountId;
  return ensureVenueAccountImpl(
    ownerPath,
    institution,
    corpoKey,
    currency,
  );
}

/**
 * The corpo's own treasury — a well-known account keyed on `corpoKey`, held at
 * `bank` (the corpo's own bank; intra-bank, 1:1 clean). The mirror of
 * {@link ensureVenueAccountImpl}; created lazily so the corpo has income from
 * the first fee. The corpo `Idea` stays pure data — this is an account it owns.
 */
async function ensureCorpoTreasuryImpl(
  corpoKey: string,
  bank: string,
  currency: string,
): Promise<string> {
  return ensureVenueAccountImpl(`corpo:${corpoKey}`, bank, corpoKey, currency);
}

/**
 * ⭐ Float a branch's till from the bank's OWN money when it cannot cover
 * `amount`: the branch's account first, then its corpo's treasury. Each is
 * a `transfer` from that account to the branch's TILL account
 * (`till:<bankPath>`, the `corpo:` precedent — an account an institution
 * holds for itself), and the coin is issued into the vault against it
 * (money-sweep D9). Supply-neutral and identity-neutral: vault coin is
 * backed on-ledger by the till account, exactly as deposited coin is by its
 * depositors' balances — so it stays out of the audit's identity, and the
 * float no longer reads as a shortfall (it used to be a `withdraw` leg,
 * which took the money off the ledger and put it where the identity does
 * not count). Rounded up to the `banking.tillFloatQuantum` (a branch orders
 * cash in round sums).
 */
async function floatTillImpl(bank: Stuff & Bank, amount: Money): Promise<void> {
  let short = amount.minor - bank.getTillLiquidity().minor;
  if (short <= 0) return;
  // The quantum is a dial in whole zorkmids; the shortfall is minor (D14).
  const quantum = BankingApi.money(Math.max(1, dialNumber(AppSettingKeys.bankingTillFloatQuantum) || 500)).minor;
  short = Math.ceil(short / quantum) * quantum;
  const vault = bank as unknown as Stuff & Container;
  const sources = [
    await resolveBranchAccountImpl(bank, amount.currency).catch(() => null),
    bank.getCorpoKey()
      ? await ensureCorpoTreasuryImpl(bank.getCorpoKey(), bank.getBank(), amount.currency).catch(() => null)
      : null,
  ];
  let till: string | null = null;
  for (const accountId of sources) {
    if (accountId === null || short <= 0) continue;
    // One coin at the ledger's unit (D5): any amount floats exactly.
    const take = Math.min(short, balanceMinor(accountId));
    if (take <= 0) continue;
    till ??= await ensureVenueAccountImpl(
      `till:${bank.getBankPath()}`,
      bank.getBank(),
      bank.getCorpoKey(),
      amount.currency,
    );
    const to = till;
    // Whole or nothing (D4): the receiving stack is in the vault before the
    // ledger moves, and raised only once the transfer has posted.
    await payOutCoin(vault, Money.of(take, amount.currency), "transfer", [
      {
        currency: amount.currency,
        from: accountId,
        to,
        amount: take,
        memo: "till float",
        category: "float",
      },
    ], { by: "engine", cause: "till" });
    short -= take;
  }
}

/* ─────────── the treasury · the reserve's two rules · the override ─────────── */

/**
 * The treasury's account id — the ONE state account, owned by
 * `/compact/executive/organization/treasury` and custodied at the Central Bank (only an organ of
 * the polity banks at the CB). Opened on first touch, on nothing; the
 * perpetual rule fills it. Economic bootstrap D9.
 */
async function treasuryAccountIdImpl(currency: string): Promise<string> {
  return ensureVenueAccountImpl(
    Account.TREASURY_OWNER,
    Account.CENTRAL_BANK_INSTITUTION,
    "",
    currency,
  );
}

/**
 * ⭐⭐ The account that IS the coffers of the ground at `extent` (alpha-money
 * D1), opened on nothing at first touch. The treasury's ground has the
 * treasury's own account, where it is kept already; every other starts at
 * the Land Bank. ⚠ Found by owner, never by bank: its holder may have moved
 * it, and it is the same account.
 */
async function coffersAccountOf(extent: string, currency: string): Promise<string> {
  if (extent === Account.TREASURY_OWNER) return treasuryAccountIdImpl(currency);
  return ensureVenueAccountImpl(coffersOwnerFor(extent), Account.LAND_BANK_INSTITUTION, "", currency);
}

/** See {@link BankingApi.coffersOf}. */
async function coffersOfImpl(path: string): Promise<CoffersView | null> {
  const { extent } = ParcelApi.coffersOf(path);
  if (extent === null) return null;
  const accountId = await coffersAccountOf(extent, BankingApi.compactCurrency());
  return { extent, accountId, bank: (await accountByIdImpl(accountId))?.bank ?? "" };
}

/**
 * ⭐⭐ Where money sent to `key` lands (alpha-money D6). Somebody with an
 * account — a player, a company, an institution — is paid into it; a player
 * with none is paid in coin (null). ⭐ Nobody else keeps an account: a house
 * with no bank of its own, and a person who is not a player, are paid into
 * the coffers of the ground. A person's is the ground they work on: `at`,
 * the house this is paid for work at, else the first house that employs
 * them, else the ground their own path lies on. Null on ground nobody holds.
 */
async function receivingAccountOfImpl(key: string, at?: string): Promise<string | null> {
  const live = StuffApi.findByIdentityPath(key).find((s) => !s.isDestroyed());
  // A house that names no bank pays from its ground, whatever it once had of its own.
  if (live && MixinApi.isBusiness(live) && !live.getBanksAt()) return (await coffersOfImpl(key))?.accountId ?? null;
  const owned = await accountsOfImpl(key);
  const own = (owned.find((a) => a.isPrimary) ?? owned[0])?.accountId ?? null;
  if (own !== null || !key || PlayerApi.isAvatarIdentityPath(key)) return own;
  const who = live ?? (await StuffApi.singleton<Stuff>(key).catch(() => null)); // @quiet a key with no row is no one to ask
  if (who && MixinApi.isBusiness(who) && who.getBanksAt()) {
    const { EmploymentApi } = await import("../../../api/employment");
    return EmploymentApi.operatingAccountOf(who);
  }
  const worksAt = who && MixinApi.isEmployed(who) ? who.getActiveEmployments()[0]?.organizationPath : undefined;
  return (await coffersOfImpl(at ?? worksAt ?? key))?.accountId ?? null;
}

/**
 * The account the house at `key` is ALREADY paid from, or null: a company's if
 * it has opened one, else its ground's coffers. It opens no company's account,
 * which would lend it its advance.
 */
async function standingAccountOfImpl(key: string): Promise<string | null> {
  const house = StuffApi.findByIdentityPath(key).find((s) => !s.isDestroyed());
  if (!house || !MixinApi.isBusiness(house) || !house.getBanksAt()) return (await coffersOfImpl(key))?.accountId ?? null;
  const owned = await accountsOfImpl(key);
  return (owned.find((a) => a.isPrimary) ?? owned[0])?.accountId ?? null;
}

/** `key`, if money paid into `accountId` is money paid to them: a caller may not name whom it likes. */
async function paidThrough(accountId: string, key: string | undefined): Promise<string | undefined> {
  if (!key || partyOf(accountId) === key) return undefined;
  return (await receivingAccountOfImpl(key)) === accountId ? key : undefined;
}

/**
 * ⭐ The coffers what `payer` spends here comes straight back to, or null
 * (alpha-money D6). Somebody who is not a player has no money of their own:
 * they pay out of the coffers of the ground they work on, and only into those
 * same coffers. So the bar's people eat at the bar, and buy nothing next door.
 *
 * ⭐ Or into nobody's, for a ride: a purse moves only when a player is at one
 * end, and a carter riding the travel network with the bar's gin has none at
 * either. It is a line in his own ground's book, and no money of the Compact's.
 */
async function comesBackTo(payer: Stuff, payeeAccountId: string, category?: PnlCategory): Promise<string | null> {
  const who = payer.getIdentityPath();
  if (!who || PlayerApi.isAvatarStuff(payer) || !isCoffers(payeeAccountId)) return null;
  const own = await receivingAccountOfImpl(who);
  return own !== null && (own === payeeAccountId || (category === "fare" && isCoffers(own))) ? own : null;
}

/** A dial read as a non-negative number, 0 if unset/pre-warm. */
function dialNumber(key: string): number {
  try {
    const raw = Number(AppApi.setting(key));
    return Number.isFinite(raw) && raw > 0 ? raw : 0;
  } catch {
    return 0;
  }
}

/** Σ amount over the treasury's `mint` legs of `category` (the lane's outstanding). */
async function laneOutstandingImpl(
  currency: string,
  category: PnlCategory,
): Promise<number> {
  if (!active()) return 0;
  // A warmed running sum per lane (kept by every mint / drain post) —
  // never a scan of the ledger, which grows with every keeper's beat.
  return SupplyAggregate.cachedLane(currency, category);
}

export interface PerpetualReconcile {
  currency: string;
  activeMembers: number;
  target: number;
  outstanding: number;
  minted: number;
}

/**
 * ⭐ **The perpetual rule** — lane two, permanent money for the state
 * (economic bootstrap D9). The treasury issues a perpetual — a claim the
 * state pays on forever and never redeems — and the reserve buys it by
 * rule: `reserve.stagedFloat + reserve.moneyPerActiveMember × active
 * members`. If what it has bought so far is short of that, it buys the
 * difference: one `mint` leg, ISSUANCE → the treasury, category
 * `perpetual`, memo the float and the member count it was computed from.
 * It never redeems. Runs on every treasury touch — observe-first, no
 * scheduler — and a member can read the Schedule and predict it, which is
 * the test for a rule versus an act.
 *
 * ⭐ The STAGED FLOAT (front-page D31; owner, 2026-12-23: *"Seed the
 * treasury."*) is the term that holds with nobody active: a reset world's
 * first treasury touch — the bar's stand-up asking for its opening advance
 * — buys it, so the advance is lent at boot. Bought once per world, by the
 * same rule and through the same door: the lane's outstanding is the
 * ledger's running sum, so a restart finds the target already met and buys
 * nothing, and a reset (the ledger wiped) buys it again. Money Act 3.1.
 */
async function reconcilePerpetualImpl(
  currency: string,
): Promise<PerpetualReconcile> {
  const perMember = Math.floor(dialNumber(AppSettingKeys.reserveMoneyPerActiveMember));
  const float = Math.floor(dialNumber(AppSettingKeys.reserveStagedFloat));
  const activeMembers = await PlayerApi.activeMemberCount();
  // The dials are whole zorkmids; the target is minor (D14).
  const target = BankingApi.money(float).minor + BankingApi.money(perMember).minor * activeMembers;
  // ⚠ Check-then-mint is one section of the ledger's order (D1): two
  // treasury touches at once must not both read the same shortfall and
  // both buy it.
  return postings.run(currency, async () => {
    const outstanding = await laneOutstandingImpl(currency, "perpetual");
    let minted = 0;
    if (active() && target > outstanding) {
      const treasury = await treasuryAccountIdImpl(currency);
      minted = target - outstanding;
      await postWithin(new Cleared("mint", [
        {
          currency,
          from: Account.ISSUANCE,
          to: treasury,
          amount: minted,
          memo: `perpetual: the staged float ${float} + ${activeMembers} active member(s) at ${perMember} (Money Act 3.1)`,
          category: "perpetual",
        },
      ], null));
      console.info(
        `BankingLogic: the perpetual rule bought ${minted} ${currency} (minor) for the treasury — ` +
          `the staged float ${float} + ${activeMembers} active member(s) at ${perMember} (Money Act 3.1)`,
      );
    }
    return { currency, activeMembers, target, outstanding: outstanding + minted, minted };
  });
}

/**
 * ⭐ **The window** — lane one, temporary money for credit (economic
 * bootstrap D9/D12). A chartered bank that has made a secured loan
 * presents the paper here and receives an advance against it: one `mint`
 * leg, ISSUANCE → the bank's account, category `window`, memo the
 * contract. The haircut and the rate are the contract face's (the caller
 * passes the advance already cut); this is the faucet lint's one
 * lending mint. `windowRepayImpl` is its reversal: when the borrower
 * repays the bank, the bank repays the reserve and the money is
 * extinguished — a `drain`, same category, same memo.
 */
async function windowAdvanceImpl(
  bankAccountId: string,
  amount: Money,
  contractId: string,
): Promise<void> {
  if (amount.minor <= 0) return;
  // ⭐ Shut for the alpha (money-sweep W10; owner, 2026-12-16: bank credit
  // off). The loan's own door (`issueLoan`, rung 1) refuses first, in
  // words; reaching here with the window shut is a caller's bug, thrown.
  if (dialNumber(AppSettingKeys.reserveWindowOpen) <= 0) {
    throw new Error(`BankingLogic.windowAdvance: the reserve's window is shut (reserve.windowOpen) — ${contractId}`);
  }
  await postTransaction("mint", [
    {
      currency: amount.currency,
      from: Account.ISSUANCE,
      to: bankAccountId,
      amount: amount.minor,
      memo: `window: ${contractId}`,
      category: "window",
    },
  ], null);
}

/**
 * ⭐ Returns what it DRAINED (money-sweep Q4): as much of `amount` as the
 * bank's account holds, read and posted in one posting section, so two
 * repayments landing at once never both read the same balance. The caller
 * keeps whatever was not drained on its record — the bank's debt to the
 * reserve (PG5) — rather than letting it vanish.
 */
async function windowRepayImpl(
  bankAccountId: string,
  amount: Money,
  contractId: string,
): Promise<number> {
  if (amount.minor <= 0) return 0;
  return postings.run(amount.currency, async () => {
    const minor = Math.min(amount.minor, balanceMinor(bankAccountId));
    if (minor <= 0) return 0;
    await postWithin(new Cleared("drain", [
      {
        currency: amount.currency,
        from: bankAccountId,
        to: Account.ISSUANCE,
        amount: minor,
        memo: `window: ${contractId}`,
        category: "window",
      },
    ], null));
    return minor;
  });
}

/** What the coffers `accountId` is are called, mid-sentence (*Dave's Bar*), or null for anybody's own account. */
async function coffersNameOf(accountId: string): Promise<string | null> {
  const owner = partyOf(accountId);
  return isCoffersOwner(owner) ? groundName(owner.replace(Account.COFFERS_PREFIX, "")) : null;
}

/**
 * The Governor's **emergency override** — the ONE hand-typed number left
 * (economic bootstrap D9). A `mint` into a named account, category
 * `override`, memo the reason, actor the officer from context: the ledger
 * records it as the officer's act, the dashboard prints overrides
 * outstanding as its own line, and `lint:no-authored-faucet` allowlists
 * exactly this site. A member reading the Schedule could not have
 * predicted it — which is why it is a person's act and the record says so.
 * Answers whose coffers it went into, where it did, for the line that says so:
 * they may not be those of the house or the place that was named.
 */
async function overrideImpl(
  toAccountId: string,
  amount: Money,
  reason: string,
): Promise<string | null> {
  if (amount.minor <= 0) {
    throw new Error("BankingLogic.override: amount must be positive");
  }
  if (!reason.trim()) {
    throw new Error("BankingLogic.override: an override needs a reason on the record");
  }
  await postTransaction("mint", [
    {
      currency: amount.currency,
      from: Account.ISSUANCE,
      to: toAccountId,
      amount: amount.minor,
      memo: reason.trim(),
      category: "override",
    },
  ], null);
  return coffersNameOf(toAccountId);
}

/**
 * ⭐ The Governor's **retirement** — the override's exact inverse
 * (test-world-lifecycle D10, owner ruling 2026-11-20). A `drain` from a named
 * account back to the reserve, category `retire`, memo the reason, actor the
 * officer from context, so the money supply falls by the amount and the
 * ledger records it as the officer's act. Until it existed the reserve could
 * only mint by hand; a supply inflated by mistake (or by a test run) can now
 * be corrected on the record. ⛔ Never partial: an amount the account cannot
 * cover is REFUSED (`retire-over-balance`) and nothing posts.
 */
async function retireImpl(
  fromAccountId: string,
  amount: Money,
  reason: string,
): Promise<void> {
  if (amount.minor <= 0) {
    throw new Refusal("reserve-bad-amount", { amount: String(amount.minor) });
  }
  if (!reason.trim()) {
    throw new Error("BankingLogic.retire: a retirement needs a reason on the record");
  }
  const held = balanceMinor(fromAccountId);
  if (held < amount.minor) {
    throw new Refusal("retire-over-balance", {
      amount: amount.render(),
      balance: Money.of(held, amount.currency).render(),
    });
  }
  await postTransaction("drain", [
    {
      currency: amount.currency,
      from: fromAccountId,
      to: Account.ISSUANCE,
      amount: amount.minor,
      memo: reason.trim(),
      category: "retire",
    },
  ], { by: "governor" });
}

/**
 * **Appropriate** — the Minister of Finance spends from the treasury's
 * account to a named destination (economic bootstrap D9): one
 * `appropriation` leg, treasury → where money sent to the payee lands. The
 * perpetual rule reconciles first (a treasury touch); the floor refuses
 * a spend the account cannot cover. Answers whose coffers it went into, as
 * {@link overrideImpl} does.
 *
 * ⭐⭐ The treasury and nobody else's (alpha-money N4): `from` names a piece of
 * ground, and what any other ground holds is not the state's to spend
 * (Money Act 1.3), which the Minister is told.
 */
async function appropriateImpl(
  toOwnerKey: string,
  amount: Money,
  memo: string,
  opts?: { from?: string },
): Promise<string | null> {
  if (amount.minor <= 0) {
    throw new Error("BankingLogic.appropriate: amount must be positive");
  }
  if (opts?.from !== undefined) {
    const extent = ParcelApi.coffersOf(opts.from).extent ?? opts.from;
    if (extent !== Account.TREASURY_OWNER) throw new Refusal("appropriate-another-ground", { ground: await groundName(extent) });
  }
  await reconcilePerpetualImpl(amount.currency);
  const treasury = await treasuryAccountIdImpl(amount.currency);
  // ⭐ A company that has never traded has its account opened by the shipped
  // door, its advance with it (hiring D12), rather than refused the money.
  const to = await receivingAccountOfImpl(toOwnerKey);
  if (!to) {
    throw new Error(`BankingLogic.appropriate: ${toOwnerKey} has no account to receive into`);
  }
  // Somebody the treasury pays already: nothing would change hands.
  if (to === treasury) throw new Refusal("coffers-elsewhere", { ground: "the treasury", member: "yes" });
  if (balanceMinor(treasury) < amount.minor) {
    throw new Error(
      `BankingLogic.appropriate: the treasury holds less than ${amount.render()}`,
    );
  }
  await postTransaction("appropriation", [
    {
      currency: amount.currency,
      from: treasury,
      to,
      amount: amount.minor,
      memo,
      category: "appropriation",
    },
  ], { by: "minister" });
  touchEstateOfAccount(to);
  return coffersNameOf(to);
}

/**
 * **Disburse** — cash genesis as a WITHDRAWAL (economic bootstrap D9): one
 * `withdraw` leg from a real account to the cash bridge, plus the coin
 * into `into`. Supply-neutral, floor-checked. Its consumers: the Arrival
 * Note's principal (treasury → the newcomer's hands) and a wage paid in
 * coin. (A till's float is NOT this: coin in a vault is out of the audit's
 * identity, so it is a transfer to the branch's till account — see
 * {@link floatTillImpl}.) `issueCash` — the mint — survives for the
 * banking test harness only.
 */
async function disburseImpl(
  accountId: string,
  into: Stuff & Container,
  amount: Money,
  category: PnlCategory,
): Promise<Stuff> {
  if (amount.minor <= 0) {
    throw new Error("BankingLogic.disburse: amount must be positive");
  }
  if (balanceMinor(accountId) < amount.minor) {
    throw new Error(
      `BankingLogic.disburse: ${accountId} holds less than ${amount.render()}`,
    );
  }
  // Whole or nothing (D4): the stack is in `into` before the ledger moves.
  return payOutCoin(into, amount, "withdraw", [
    {
      currency: amount.currency,
      from: accountId,
      to: Account.CASH_BRIDGE,
      amount: amount.minor,
      memo: "disbursement",
      category,
    },
  ], { by: "engine", cause: category === "arrival" ? "arrival" : "wage" });
}

export interface PriceIndex {
  /** The basket counters that answered (template paths). */
  counters: string[];
  /** The mean of ask ÷ base over every priced key, as a whole percentage of base (100 = par). */
  percent: number;
  /** Per-key lines, for the Gazette's copy. */
  lines: Array<{ counter: string; key: string; ask: number; base: number }>;
}

/**
 * ⭐ The price index — inflation you can see (economic bootstrap D20). For
 * each counter named in `reserve.indexBasket`, every priced key's current
 * ask divided by its authored base; the index is the mean ratio as a
 * whole-number percentage of base. An index over NPC shops' posted asks is
 * journalism, never an oracle: a shop following a stocking rule is still a
 * party posting a price. A basket nobody stocks reads par.
 */
async function priceIndexImpl(): Promise<PriceIndex> {
  const raw = (() => {
    try {
      return AppApi.setting(AppSettingKeys.reserveIndexBasket) || "";
    } catch {
      return "";
    }
  })();
  const counters = raw.split(",").map((s) => s.trim()).filter((s) => s.length > 0);
  const lines: PriceIndex["lines"] = [];
  // ⭐ The basket NAMES its counters, and computing the index stands each
  // one up (the scan sweep, 2026-10-14). It used to read only the counters
  // somebody had already loaded. In parallel: the reader is waiting.
  // ⚠ A counter is its shop's prop and not a Singleton class, so a counter
  // stood up here before its shop loads is one the shop mints again. Both
  // basket shops are booted today, so the counters are resident; where
  // uniqueness lives (the class, the caller, the row) is the open question
  // recorded in scan-sweep-slate's Left list.
  const stood = await Promise.all(
    counters.map((path) => StuffApi.singleton(path).catch(() => null)),
  );
  for (const [i, path] of counters.entries()) {
    const counter = stood[i];
    if (!counter || !MixinApi.isPricedOffer(counter)) continue;
    for (const key of counter.pricedKeys()) {
      const base = counter.basePriceFor(key);
      const ask = counter.priceFor(key);
      if (base === null || ask === null || base <= 0) continue;
      lines.push({ counter: path, key, ask, base });
    }
  }
  const percent =
    lines.length === 0
      ? 100
      : Math.round((lines.reduce((n, l) => n + l.ask / l.base, 0) / lines.length) * 100);
  return { counters, percent, lines };
}

/**
 * A creditor funds a borrower — one `advance` leg, real→real, floor-
 * checked (economic bootstrap D2/D12): a bank's loan, the treasury's
 * opening advance, a working-capital draw. Returns the transaction id
 * for the contract event that records it.
 */
async function advanceImpl(
  fromAccountId: string,
  toAccountId: string,
  amount: Money,
  memo: string,
): Promise<string> {
  if (amount.minor <= 0) {
    throw new Error("BankingLogic.advance: amount must be positive");
  }
  if (balanceMinor(fromAccountId) < amount.minor) {
    throw new Error(
      `BankingLogic.advance: ${fromAccountId} holds less than ${amount.render()}`,
    );
  }
  return postTransaction("advance", [
    {
      currency: amount.currency,
      from: fromAccountId,
      to: toAccountId,
      amount: amount.minor,
      memo,
      category: "advance",
    },
  ], { by: "engine", cause: "advance" });
}

/**
 * ⭐ The share of an inflow taken for the payee's creditors (economic
 * bootstrap D12) — asked of the contract face at every `settle`, and
 * appended to the charge's splits so the ONE transaction conserves. After
 * it posts, each split is recorded on its loan.
 */
async function withRepaymentSplits(
  charge: Charge,
  tax: SaleTax,
): Promise<{ charge: Charge; repayments: Array<{ contractId: string; amount: number }> }> {
  if (!charge.payeeAccountId || charge.amount.minor <= 0) return { charge, repayments: [] };
  const existing = charge.splits ?? [];
  const existingTotal = existing.reduce((s, x) => s + x.amount.minor, 0);
  // ⭐ The tax the payee remits from this inflow stays with the payee: a
  // creditor's share is of what is left (issue #128 — a repayment that
  // took the whole sale left the tax to overdraw the shop).
  const net = charge.amount.minor - existingTotal - tax.minor;
  if (net <= 0) return { charge, repayments: [] };
  const splits = await ContractApi.repaymentSplitsFor(charge.payeeAccountId, net);
  if (splits.length === 0) return { charge, repayments: [] };
  const repayments = new Map<string, number>();
  for (const sp of splits) repayments.set(sp.contractId, (repayments.get(sp.contractId) ?? 0) + sp.amount.minor);
  return {
    charge: { ...charge, splits: [...existing, ...splits.map(({ contractId: _c, ...rest }) => rest)] },
    repayments: [...repayments].map(([contractId, amount]) => ({ contractId, amount })),
  };
}

/**
 * A shop pays its supplier for a terms good that sold (economic
 * bootstrap D11): one `payment` leg, the shop's account → the supplier's,
 * category `terms` — the shop's P&L reads it as cogs, the supplier's as
 * sales, and the ladder's rung-1 gate counts it as a completed term. No
 * ownership check: the buyer's own transaction already cleared and the
 * verb pays AS the house; the floor still applies.
 */
/**
 * ⭐ ESCHEAT (economic bootstrap D17): a real account's balance, or a part
 * of it, to the treasury — kind `escheat`, category `escheat` (the
 * estate passing) or `recovery` (an open note recovered from the balance
 * that secured it). Real → real, conserving; posted as the state. `min`
 * of the balance is the caller's arithmetic — this refuses only an
 * amount the account does not hold.
 */
async function escheatImpl(
  fromAccountId: string,
  amount: Money,
  category: "escheat" | "recovery",
  memo: string,
): Promise<string> {
  if (amount.minor <= 0) {
    throw new Error("BankingLogic.escheat: amount must be positive");
  }
  if (balanceMinor(fromAccountId) < amount.minor) {
    throw new Error(
      `BankingLogic.escheat: ${fromAccountId} holds less than ${amount.render()}`,
    );
  }
  const treasury = await treasuryAccountIdImpl(amount.currency);
  return postTransaction("escheat", [
    {
      currency: amount.currency,
      from: fromAccountId,
      to: treasury,
      amount: amount.minor,
      memo,
      category,
    },
  ], null);
}

/**
 * ⭐ RECLAIM (economic bootstrap D17): unclaimed property paid back by the
 * treasury to the member who returned, or passed to a beneficiary — kind
 * `repayment`, category `unclaimed`. The treasury cannot refuse: the
 * perpetual rule reconciles first, so the floor is met.
 */
async function reclaimImpl(
  toAccountId: string,
  amount: Money,
  memo: string,
): Promise<string> {
  if (amount.minor <= 0) {
    throw new Error("BankingLogic.reclaim: amount must be positive");
  }
  await reconcilePerpetualImpl(amount.currency);
  const treasury = await treasuryAccountIdImpl(amount.currency);
  if (balanceMinor(treasury) < amount.minor) {
    throw new Error(
      `BankingLogic.reclaim: the treasury holds less than ${amount.render()}`,
    );
  }
  return postTransaction("repayment", [
    {
      currency: amount.currency,
      from: treasury,
      to: toAccountId,
      amount: amount.minor,
      memo,
      category: "unclaimed",
    },
  ], { by: "engine", cause: "unclaimed" });
}

async function payTermsImpl(
  shopAccountId: string,
  supplierAccountId: string,
  amount: Money,
  memo: string,
  category: "terms" | "utility",
  payeeKey?: string,
): Promise<string> {
  if (amount.minor <= 0) {
    throw new Error("BankingLogic.payTerms: amount must be positive");
  }
  // Paid to somebody on the same ground it comes straight back, and the line
  // says whom it went to: the seller, or whoever's act it was.
  const party = (await paidThrough(supplierAccountId, payeeKey)) ?? (shopAccountId === supplierAccountId ? actingActorKey() : null);
  const legs = [legBetween(shopAccountId, supplierAccountId, amount, category, memo, party)];
  // ⭐ The world's no, worded (privacy-holes Risk 2): a caller that may not
  // read the payer's balance attempts the charge and is answered here.
  if (balanceMinor(shopAccountId) < outflowOf(shopAccountId, legs)) {
    throw new Refusal("insufficient-funds", { amount: amount.render() });
  }
  return postTransaction("payment", legs, { by: "engine", cause: category === "utility" ? "utility" : "supplier" });
}

export interface ReserveDashboard {
  currency: string;
  activeMembers: number;
  moneyPerActiveMember: number;
  supply: number;
  perpetualOutstanding: number;
  windowOutstanding: number;
  overridesOutstanding: number;
  /** What the Governor has retired to the reserve by hand, on the record (a positive sum). */
  retiredOnRecord: number;
  treasuryBalance: number;
}

/**
 * The Governor's three numbers, per currency and never totaled: money per
 * active member (the issuance rule's own input, read back from supply),
 * the two lanes' outstanding, the overrides on the record, and the
 * treasury's balance. The default rate and the price index are the
 * contract face's and the index read's — the dashboard composes them.
 */
async function reserveDashboardImpl(currency: string): Promise<ReserveDashboard> {
  const perpetual = await reconcilePerpetualImpl(currency);
  const treasury = await treasuryAccountIdImpl(currency);
  const supply = SupplyAggregate.cachedSupply(currency);
  return {
    currency,
    activeMembers: perpetual.activeMembers,
    moneyPerActiveMember:
      perpetual.activeMembers > 0 ? Math.floor(supply / perpetual.activeMembers) : supply,
    supply,
    perpetualOutstanding: perpetual.outstanding,
    windowOutstanding: await laneOutstandingImpl(currency, "window"),
    overridesOutstanding: await laneOutstandingImpl(currency, "override"),
    retiredOnRecord: -(await laneOutstandingImpl(currency, "retire")),
    treasuryBalance: balanceMinor(treasury),
  };
}

/**
 * Charge a conserved fee: debit `customerAccountId` by `feeMinor`, splitting a
 * royalty off the top to the affiliated corpo's treasury (the rest to the
 * branch operating account). Both legs are pure real-account movement (a
 * `transfer`, category `fee`) → the branch P&L as income, the corpo treasury
 * accumulating from the first transaction, the customer's statement a line.
 * A zero fee (Goodkin's near-state) is a no-op; a self-fee (customer == branch)
 * is skipped. Caller must have ensured the customer holds the fee.
 */
async function chargeFeeImpl(
  bank: Stuff & Bank,
  customerAccountId: string,
  feeMinor: number,
  memo: string,
): Promise<void> {
  const legs = await feeLegsImpl(bank, customerAccountId, feeMinor, memo);
  if (legs.length > 0) await postTransaction("transfer", legs, null);
}

/**
 * {@link chargeFeeImpl}'s legs, resolved but not posted — for a posting that
 * carries its own fee (a withdrawal: the fee and the coin in one
 * transaction). Empty for a zero fee or a self-fee.
 */
async function feeLegsImpl(
  bank: Stuff & Bank,
  customerAccountId: string,
  feeMinor: number,
  memo: string,
): Promise<LedgerLeg[]> {
  if (feeMinor <= 0) return [];
  // The fee rides the customer's own money: a fee in currency X must reach a
  // branch account AND a corpo treasury in X, or the leg crosses and throws.
  const customerCurrency = accountEntry(customerAccountId)?.currency ?? "";
  const branchAccount = await resolveBranchAccountImpl(bank, customerCurrency);
  if (branchAccount === customerAccountId) return [];
  const corpoKey = bank.getCorpoKey();
  const rate = royaltyRate();
  let royalty = 0;
  // NOTE: declared above the treasury resolve — a fee in currency X must
  // reach a branch account AND a corpo treasury in X, or the leg crosses
  // and postTransaction throws.
  let treasury: string | null = null;
  if (corpoKey && rate > 0) {
    royalty = Math.floor(feeMinor * rate);
    if (royalty > 0) {
      treasury = await ensureCorpoTreasuryImpl(
        corpoKey,
        bank.getBank(),
        customerCurrency,
      );
      // A treasury that resolves to the branch itself (or the customer) can't
      // take a distinct royalty leg — fold it back into the branch share.
      if (treasury === branchAccount || treasury === customerAccountId) {
        royalty = 0;
        treasury = null;
      }
    }
  }
  const legs: LedgerLeg[] = [];
  const toBranch = feeMinor - royalty;
  if (toBranch > 0) {
    legs.push({
    currency: customerCurrency,
      from: customerAccountId,
      to: branchAccount,
      amount: toBranch,
      category: "fee",
      memo,
    });
  }
  if (royalty > 0 && treasury) {
    legs.push({
    currency: customerCurrency,
      from: customerAccountId,
      to: treasury,
      amount: royalty,
      category: "fee",
      memo,
    });
  }
  return legs;
}

/**
 * Why `accountId` may not withdraw `amount` (plus `fee`) under `terms` and
 * today's `cap` — thrown as the {@link Refusal} that words it, or nothing.
 * Asked before the till is floated and again inside the posting's section.
 */
async function withdrawRefusal(
  accountId: string,
  terms: Terms,
  amount: Money,
  fee: number,
  cap: number,
): Promise<void> {
  const balance = balanceMinor(accountId);
  if (balance < amount.minor + fee) {
    const words =
      `your balance is under ${amount.render()}` +
      (fee > 0 ? ` (plus a fee of ${Money.of(fee, amount.currency).render()})` : "");
    throw new Refusal(
      "withdraw-over-balance",
      // ⚠ An absent fee is OMITTED, never "": Liquid reads "" as true
      // (the W8 drive read "(plus a fee of )").
      { amount: amount.render(), ...(fee > 0 ? { fee: Money.of(fee, amount.currency).render() } : {}) },
      { message: `BankingLogic.withdraw: ${words}` },
    );
  }
  // Minimum-balance floor (Terms) — a withdrawal can't drop you below it.
  if (balance - amount.minor - fee < terms.getMinBalance()) {
    const minimum = Money.of(terms.getMinBalance(), amount.currency).render();
    throw new Refusal("withdraw-below-minimum", { minimum }, {
      message: `BankingLogic.withdraw: that would drop you below the minimum of ${minimum}`,
    });
  }
  // Common-pool guard (anti-grief): a per-account daily cash cap so one
  // actor can't drain the shared till to deny others. Derive-on-read over
  // the ledger; per-account, never collective (a bank run is a feature);
  // over the cap → refuse and push onto the ledger (card/transfer). Scales
  // with standing (Circle → higher cap).
  if (cap > 0) {
    const already = await withdrawnTodayImpl(accountId);
    if (already + amount.minor > cap) {
      const limit = Money.of(cap, amount.currency).render();
      const drawn = Money.of(already, amount.currency).render();
      throw new Refusal("withdraw-over-limit", { limit, drawn }, {
        message:
          `BankingLogic.withdraw: that exceeds today's cash limit of ${limit} ` +
          `(you've drawn ${drawn}) — pay by card or transfer instead`,
      });
    }
  }
}

/**
 * Cash withdrawn from `accountId` **this game-day** — a derive-on-read sum
 * over the append-only ledger's `withdraw` legs since the day boundary (no
 * stored counter, no scheduler; Law-2 clean). The common-pool till guard reads
 * this against the per-account cap.
 */
async function withdrawnTodayImpl(accountId: string): Promise<number> {
  const dayStart =
    Math.floor(WorldClockApi.getNow().rawValue() / GAME_SECONDS_PER_DAY) *
    GAME_SECONDS_PER_DAY;
  const rows = await entriesForImpl(accountId);
  let total = 0;
  for (const r of rows) {
    // The coin leg only — a withdrawal's fee rides the same transaction, and
    // an undone deposit is filed as the deposit it was.
    if (
      r.kind === "withdraw" &&
      r.category === "withdraw" &&
      r.fromAccount === accountId &&
      r.toAccount === Account.CASH_BRIDGE &&
      r.at >= dayStart
    ) {
      total += r.amount;
    }
  }
  return total;
}

/**
 * Circle membership is a corpo loyalty program — an attribute of the *member*
 * (the player), NOT of any one bank account. It lives as a plain saved boolean
 * prop on the member, keyed `<corpoKey>.circle` (e.g. `goodkin.circle`), via the
 * general `PropertiedMixin` every Creature carries. The write chokepoint
 * (`enrollCircle`) is the security boundary; the prop itself is ungated state,
 * consistent with how the codebase persists per-Avatar props.
 */
function circleProp(corpoKey: string): Property<boolean> {
  return Property.of<boolean>(`${corpoKey}.circle`);
}

/** Whether `member` belongs to `corpoKey`'s Circle (reads the saved prop). */
function isCircleMember(member: Stuff | null, corpoKey: string): boolean {
  if (!member || !MixinApi.isPropertied(member)) return false;
  return member.getProp(circleProp(corpoKey)) === true;
}

/**
 * The per-account daily cash-withdrawal cap. Circle members (of the account's
 * corpo) get the raised one — read off the withdrawing `member`, not the row.
 */
function withdrawalCapFor(account: AccountBalance, member: Stuff | null): number {
  const key = isCircleMember(member, account.corpoKey || "")
    ? AppSettingKeys.bankingWithdrawalDailyCapCircle
    : AppSettingKeys.bankingWithdrawalDailyCap;
  try {
    const raw = Number(AppApi.setting(key));
    // The dial is whole zorkmids; the cap is minor (D14).
    return Number.isFinite(raw) && raw > 0 ? BankingApi.money(Math.floor(raw)).minor : 0;
  } catch {
    return 0;
  }
}

/**
 * The wire fee (minor units) a transfer levies, read off the *source* bank's
 * Terms: intra-bank (same branch) is free; cross-*bank* same-corpo costs the
 * wire fee; cross-*corpo* costs the heavier cross-corpo fee. ⭐ Into the Land
 * Bank is free: a tip to one of the bar's people cost what was tipped while
 * they banked beside the payer, and it lands in their ground's coffers now.
 */
async function transferFeeFor(
  from: AccountBalance,
  to: AccountBalance | null,
): Promise<number> {
  if (!to || from.bank === to.bank || to.bank === Account.LAND_BANK_INSTITUTION) return 0;
  const sourceBank = branchOfImpl(from.bank);
  if (!sourceBank) return 0;
  const terms = sourceBank.getTerms();
  const crossCorpo = (from.corpoKey || "") !== (to.corpoKey || "");
  return crossCorpo ? terms.getCrossCorpoFee() : terms.getWireFee();
}

/**
 * The actor's routing payment credential (line-first via the MQL `~person`
 * pool's on-person-first ordering — the person's line at the Exchange when a
 * carrier shows it, then carried cards). A **frozen** credential is skipped
 * — a revoked card is not a usable routing credential, so a reissued card is
 * found in its place even while the dead one is still carried.
 *
 * ⭐ Of several, the one made out to THEM first: a purchasing
 * hand carries the house's card beside its own, and somebody else's found on the way.
 *
 * ⭐ `reader` (the Exchange build, D4): a terminal that a restricted carrier
 * shows the line to (a TPA node reads a travel card) names itself, and the
 * line shown to it is tried first.
 */
function reachableCredential(actor: Stuff, reader?: Stuff | null): PaymentCredential | null {
  const shown = (s: Stuff): PaymentCredential | undefined =>
    MixinApi.isCredentialWallet(s) ? s.presentCredential("payment", reader ?? null) : undefined;
  const cards = MqlApi.resolveMany("~person", {
    // The settling actor is a Character (a CommandGiver); the static
    // type at this seam is only `Stuff`.
    commandGiver: actor as Stuff & CommandGiver,
    scope: "~person",
  }).stuff.flatMap((s) => {
    const pay = shown(s);
    return pay && !pay.isFrozen() ? [pay] : [];
  });
  const who = actor.getIdentityPath();
  const own = who ? cards.find((c) => [...c.getLinkedAccounts()].some((id) => partyOf(id) === who)) : undefined;
  // Else one that draws on something, whoever's: it is what they would show.
  return own ?? cards.find((c) => c.getActiveAccount() !== null) ?? cards[0] ?? null;
}

/**
 * The payment credential an ISSUER writes (the Exchange build, D4): a
 * person's line, directly — the Exchange issues, no carrier is involved —
 * else (an NPC) the card in reach. Keeps the line after.
 */
function issuedPaymentCredential(actor: Stuff): { cred: PaymentCredential | null } {
  if (MixinApi.isHasLine(actor)) {
    // The bank issues: the person's own wallet, no carrier needed. It rides
    // the body's snapshot; the link is rebuilt from the accounts at login.
    return { cred: actor.ensureCredential("payment") };
  }
  return { cred: reachableCredential(actor) };
}

/** What the Land Bank answers to. */
const LAND_BANK_NAMED = { value: Account.LAND_BANK_INSTITUTION, keywords: [Account.LAND_BANK_INSTITUTION, "land bank"], title: "the Land Bank" };

/** The bank that would have a person, and the street its branch is on, where one stands to say. */
async function aBankForPeople(): Promise<Record<string, string>> {
  const bank = defaultCustodianBankImpl();
  const branch = branchOfImpl(bank);
  const street = branch === null ? null : await AddressApi.resolveLocalityFor(branch);
  return bank === "" ? {} : { bank: GrammarApi.cap(bank), ...(street === null ? {} : { street: street.getName() }) };
}

/**
 * ⭐ Which bank a `bank` verb means (the Exchange build, D9): a bank NAMED
 * (`at goodkin`) among the counter here and the bank apps on the acting
 * person's line; else the counter here, as it always meant; else the one
 * bank app; two apps and no name refuses `bank-which`, naming them — `bank`
 * never picks between two banks. The app needs only the institution key, so
 * no branch has to be loaded.
 *
 * ⭐ The Land Bank keeps no person's money (Money Act 1.3), so one who names it
 * is told so, and who would have them.
 */
async function bankForImpl(word: string | undefined, counter: (Stuff & Bank) | null): Promise<BankAnswer> {
  if (word !== undefined && GrammarApi.nameAmong(word, [LAND_BANK_NAMED]).kind === "one") {
    return { ok: false, reason: "land-bank-for-ground", facts: await aBankForPeople() };
  }
  const actor = ExecutionContextApi.getActor() as Stuff | null;
  // A person's line is their own (a `HasLine` is the apps' host); only the
  // apps a carrier shows count.
  const line = actor !== null && MixinApi.isHasLine(actor) && actor.lineReach(null).ok() ? actor : null;
  const apps: string[] = [];
  // ⭐ An app whose works are down or whose license has lapsed does not bank
  // (#191): the line's own answer, asked here as the dispatcher asks it.
  const refused = new Map<string, Refusal>();
  for (const a of line?.getHostedApps() ?? []) {
    if (!(a instanceof BankApp) || apps.includes(a.getBank())) continue;
    apps.push(a.getBank());
    const why = line!.appRefusal(a);
    if (why !== null) refused.set(a.getBank(), why);
  }
  const byApp = (bank: string): BankAnswer => {
    const why = refused.get(bank);
    return why ? { ok: false, reason: why.reason, facts: why.facts as Record<string, string> } : { ok: true, bank, counter: null };
  };
  const list = (keys: string[]): string =>
    keys.length <= 1 ? (keys[0] ?? "") : `${keys.slice(0, -1).join(", ")} and ${keys[keys.length - 1]}`;
  if (word !== undefined && word.trim() !== "") {
    // ⭐ The one naming rule (naming overhaul D-C5): the bank by its key.
    const banks = [...new Set([...(counter ? [counter.getBank()] : []), ...apps])];
    const answer = GrammarApi.nameAmong(
      word,
      banks.map((key) => ({ value: key, keywords: [key, key.replace(/-/g, " ")], title: key })),
    );
    if (answer.kind === "one") {
      const bank = answer.one;
      if (counter !== null && counter.getBank() === bank) return { ok: true, bank, counter };
      return byApp(bank);
    }
    if (answer.kind === "tie") return { ok: false, reason: "bank-which", facts: { banks: list(answer.tie) } };
    return { ok: false, reason: "bank-unknown", facts: { bank: word.trim(), banks: list(banks) } };
  }
  if (counter !== null) return { ok: true, bank: counter.getBank(), counter };
  if (apps.length === 1) return byApp(apps[0]!);
  if (apps.length > 1) return { ok: false, reason: "bank-which", facts: { banks: list(apps) } };
  return { ok: false, reason: "no-bank-here", facts: {} };
}

/** Link a freshly-opened account onto the owner's line (best-effort). */
function autoLinkToWallet(actor: Stuff | null, accountId: string): void {
  if (!actor) return;
  const { cred } = issuedPaymentCredential(actor);
  if (cred) cred.linkAccount(accountId);
}

/**
 * ⭐ The cash leg's preconditions (first-hour W0) — the total `amount` comes
 * to in coin (exactly the amount: one coin at the ledger's unit, D5), when
 * `payer` holds that much; else null. `settle`'s cash leg and every quote ask
 * this one function.
 */
function cashLegTotal(payer: Stuff, amount: Money): number | null {
  if (!MixinApi.isContainer(payer)) return null;
  return cashOnHand(payer, amount.currency) >= amount.minor ? amount.minor : null;
}

/**
 * ⭐ The credential leg's synchronous preconditions (first-hour W0): the
 * credential may clear `amount` (not frozen, within its cap) and its routing
 * account holds it. `settle`'s credential leg and every quote ask this.
 * Coffers paying into themselves (`payee`) need hold nothing.
 */
function credentialLegClears(cred: PaymentCredential, account: string, amount: Money, payee: string | null): boolean {
  return cred.authorize(amount) && (balanceMinor(account) >= amount.minor || (account === payee && isCoffers(account)));
}

/**
 * ⭐ Could the acting principal settle `amount` now — by its routing
 * credential's balance, or by coin on hand? The question `settle` answers
 * by trying; asked first so a service nobody can pay for is refused
 * before it is performed (repair P1). Read-only. `reader` is the terminal
 * the credential is shown to, as on a `Charge`. ⚠ It asks what `settle` asks
 * ({@link clearingLeg}), whose card it is with the rest: an easier question here was
 * a service done for a card the settlement then refused. `payee` is the
 * account it would be paid into, for what would come straight back.
 */
async function canSettleImpl(amount: Money, reader: Stuff | null, payee: string | null): Promise<boolean> {
  const payer = ExecutionContextApi.getActor() as Stuff | null;
  return payer !== null && (await clearingLeg(payer, amount, reader, payee)) !== null;
}

/**
 * ⭐ Which leg `settle` would clear `amount` by, and what it would take
 * (first-hour W0) — the credential first, then coin, as every caller that
 * falls back tries them. Null when neither would clear. Read-only.
 */
async function quoteSettleImpl(payer: Stuff, amount: Money, reader: Stuff | null, payee: string | null): Promise<SettleQuote | null> {
  // ⭐ Only the person acting reads their own money (#260): a board pushed to
  // several readers prices nobody's purse but the actor's.
  const actor = ExecutionContextApi.getActor() as Stuff | null;
  const who = payer.getIdentityPath() ?? "";
  if (PlayerApi.isAvatarIdentityPath(who) && actor?.stuffId !== payer.stuffId) return null;
  const by = await clearingLeg(payer, amount, reader, payee);
  return by === null ? null : { by, pays: amount };
}

/**
 * ⭐ The leg `payer` would clear `amount` by — the credential when it would
 * clear (not frozen, within its cap, its account holding it), else coin in
 * hand — or null when neither would. Read without acting: the quote asks
 * it, and `settle`'s `any` kind chooses by it BEFORE anything posts
 * (money-sweep W4), so the choice is made once and never retried. ⭐ Somebody
 * whose money comes straight back ({@link comesBackTo}) needs neither.
 */
async function clearingLeg(
  payer: Stuff,
  amount: Money,
  reader: Stuff | null,
  payee: string | null,
  category?: PnlCategory,
): Promise<SettleQuote["by"] | null> {
  if (payee !== null && (await comesBackTo(payer, payee, category)) !== null) return "credential";
  const cred = reachableCredential(payer, reader);
  const account = cred?.getActiveAccount() ?? null;
  if (
    cred &&
    account &&
    credentialLegClears(cred, account, amount, payee) &&
    !(await frozenReasonOf(account)) &&
    !(await cardDeclines(payer, account))
  ) {
    return "credential";
  }
  return cashLegTotal(payer, amount) === null ? null : "cash";
}

/**
 * ⭐ Coin carried on `holder` (first-hour W0), as cash settlement counts
 * it — what a person has on them. A player's answers only to that player
 * (and the system), as `balanceOf` does.
 */
function cashOnHandImpl(holder: Stuff): Money {
  const who = holder.getIdentityPath();
  if (who && PlayerApi.isAvatarIdentityPath(who)) AccessApi.requireReader([who], "accounts-not-yours");
  const currency = BankingApi.compactCurrency();
  const minor = MixinApi.isContainer(holder) ? cashOnHand(holder, currency) : 0;
  return Money.of(minor, currency);
}

/**
 * The uniform settlement primitive: one Charge, one method-as-parameter,
 * polymorphic underneath (cash = coin handover off the governed ledger;
 * credential = a ledger debit/credit routed through the owning corpo bank).
 * Returns a receipt the scene reads to name what was tapped.
 */
async function settleImpl(
  asked: Charge,
  how: SettlementMethod,
): Promise<SettlementReceipt> {
  const payer = ExecutionContextApi.getActor() as Stuff | null;
  if (!payer) throw new Refusal("no-payer");
  const original = await paidToGround(asked);
  const payee = original.payeeAccountId || null;
  // ⭐⭐ `any` (money-sweep W4): the leg is CHOSEN, once, before anything
  // posts — the credential when it would clear, else coin. A chosen leg that
  // refuses or throws is never followed by the other: a card posting that
  // threw after it posted must not be paid a second time in coin. With
  // neither clearing, the refusal says which it was: not their card, or short of coin.
  let method: ChosenMethod;
  if (how.kind === "any") {
    const by = await clearingLeg(payer, original.amount, original.reader ?? null, payee, original.category);
    if (by === null) throw await settleRefusalFor(payer, original.amount, original.reader ?? null);
    method = { kind: by };
  } else {
    method = how;
  }
  // ⭐⭐ Coffers paying into themselves (alpha-money D7, D8): nothing changed
  // hands, so nobody has a share of it — no tax, no creditor, no commission.
  // A consignor whose good it was is still paid.
  if (method.kind === "credential" && payee !== null && isCoffers(payee)) {
    const back = await comesBackTo(payer, payee, original.category);
    if (back !== null || (await routingAccountOf(payer, method, original.reader ?? null)) === payee) {
      // A ride's shares come back whole with the rest of it.
      const splits = back !== null && back !== payee ? [] : (original.splits ?? []).filter((s) => s.category !== "commission");
      // Somebody feeding themselves is not buying stock: what they have may cost the ground nothing.
      if (back !== null && splits.some((s) => s.accountId !== payee) && (await cardDeclines(payer, payee))) {
        throw shortOfCoin(payer as Stuff & Container, original.amount);
      }
      return settleLegs(payer, { ...original, payeeAccountId: back ?? payee, splits, taxableMinor: 0 }, method, NO_TAX, back);
    }
  }
  // ⭐ The payee's creditors take their share of this inflow as rider
  // splits inside the same transaction (economic bootstrap D12).
  // ⭐ The sale's tax is read ONCE, here, before anything posts (finalize
  // #12): every step below — the creditors' share, the splits' bound, the
  // tax legs — reads the same rate, whatever a `setAt` does meanwhile.
  const tax = await saleTaxOf(original);
  const { charge, repayments } = await withRepaymentSplits(original, tax);
  const receipt = await settleLegs(payer, charge, method, tax, null);
  for (const r of repayments) {
    await ContractApi.recordRepayment(r.contractId, r.amount, receipt.txId ?? "");
  }
  if (charge.payeeAccountId) touchEstateOfAccount(charge.payeeAccountId);
  for (const sp of charge.splits ?? []) touchEstateOfAccount(sp.accountId);
  return receipt;
}

/** How a charge clears once the leg is chosen: never `any`. */
type ChosenMethod = Exclude<SettlementMethod, { kind: "any" }>;
type CardMethod = Extract<SettlementMethod, { kind: "credential" }>;

/** A charge nothing is taxed on. */
const NO_TAX: SaleTax = { minor: 0, localShare: 0, at: null };

/**
 * ⭐ Coin paid into the hands of somebody who is not a player is paid into
 * the coffers of the ground they work on (alpha-money D6) — asked here, so
 * no caller asks who it is paying. A till, a jar, a player: as named.
 */
async function paidToGround(charge: Charge): Promise<Charge> {
  const hand = charge.payeeContainer as Stuff | undefined;
  if (!hand || !active() || PlayerApi.isAvatarStuff(hand) || !MixinApi.isEmployed(hand)) return charge;
  const who = hand.getIdentityPath();
  const to = who ? await receivingAccountOfImpl(who) : null;
  if (!who || to === null) return charge;
  const { payeeContainer: _hand, ...rest } = charge;
  return { ...rest, payeeAccountId: to, payeeKey: who };
}

/** The account a credential payment by `payer` would leave, or null — the override bank's, else the card's active one. */
async function routingAccountOf(
  payer: Stuff,
  method: CardMethod,
  reader: Stuff | null,
): Promise<string | null> {
  if (method.fromBank) return (await accountAtImpl(actingActorKey(), method.fromBank))?.accountId ?? null;
  return reachableCredential(payer, reader)?.getActiveAccount() ?? null;
}

/** {@link settleImpl}'s posting. `ownGround` is the coffers a person with no purse pays out of, and into. */
async function settleLegs(
  payer: Stuff,
  charge: Charge,
  method: ChosenMethod,
  tax: SaleTax,
  ownGround: string | null,
): Promise<SettlementReceipt> {
  // ⭐ The sale's tax rides its own posting (money-sweep W4): legs from the
  // payee's account, read before any coin is taken. A coin handover to a
  // till posts nothing, so it can carry no tax — asking it to is a defect.
  const taxLegs = tax.minor > 0 ? await salesTaxLegs(charge.payeeAccountId, tax, charge.amount.currency) : [];
  if (taxLegs.length > 0 && method.kind === "cash" && charge.payeeContainer) {
    throw new Error("BankingLogic.settle: a coin handover to a till posts nothing, so it cannot carry a sale's tax");
  }

  if (method.kind === "cash") {
    if (!MixinApi.isContainer(payer)) {
      throw new Refusal("cannot-hold-coin");
    }
    // ⭐ One coin at the ledger's unit (D5): coin pays the amount exactly.
    const cashTotal = charge.amount.minor;
    const currency = charge.amount.currency;
    const payerC = payer as Stuff & Container;
    if (cashOnHand(payerC, currency) < cashTotal) throw shortOfCoin(payerC, charge.amount);
    // Off-ledger handover to a physical receiver (a till, a person's hand):
    // coin → coin in one synchronous block (D4), the receiving stack
    // prepared first.
    if (charge.payeeContainer) {
      const pieces = cashTotal / pieceMinor(currency);
      const into = await receivingStack(charge.payeeContainer, currency, pieces);
      const take = takeCoin(payerC, cashTotal, currency);
      if (!take) {
        discardIfEmpty(into);
        throw shortOfCoin(payerC, charge.amount);
      }
      raiseCoin(into, pieces, charge.payeeContainer);
      settleTake(take);
      return { method: "cash" };
    }
    // No physical receiver: bank the coin instantly across the cash bridge
    // and settle on-ledger to `payeeAccountId` (+ any splits). Supply-neutral
    // — the coin is consumed, the equal value credited on-ledger. Used where
    // the payee has no local till (a global TPA operating-budget account), so
    // a cash fare's city+TPA split still holds (D12 cash bridge).
    if (!charge.payeeAccountId) {
      throw new Refusal("needs-payee");
    }
    const cashSplits = charge.splits ?? [];
    const cashSplitTotal = cashSplits.reduce((s, x) => s + x.amount.minor, 0);
    if (
      cashSplitTotal > charge.amount.minor - tax.minor ||
      cashSplitTotal > cashTotal
    ) {
      throw new Refusal("splits-exceed");
    }
    const bridgeLegs: LedgerLeg[] = [];
    const bridgeMain = cashTotal - cashSplitTotal;
    const party = await paidThrough(charge.payeeAccountId, charge.payeeKey);
    if (bridgeMain > 0) {
      bridgeLegs.push(
        legBetween(Account.CASH_BRIDGE, charge.payeeAccountId, Money.of(bridgeMain, currency), charge.category ?? "sales", charge.reason, party),
      );
    }
    for (const sp of cashSplits) {
      bridgeLegs.push({
        currency,
        from: Account.CASH_BRIDGE,
        to: sp.accountId,
        amount: sp.amount.minor,
        category: sp.category ?? "other",
        memo: charge.reason,
      });
    }
    bridgeLegs.push(...taxLegs);
    // ⭐⭐ Coin → ledger, whole or nothing (D4): the coin is taken FIRST, in
    // one block; a posting that fails puts it back in the tick it is caught.
    const take = takeCoin(payerC, cashTotal, currency);
    if (!take) throw shortOfCoin(payerC, charge.amount);
    let txId: string;
    try {
      txId = await postTransaction("deposit", bridgeLegs, null);
    } catch (err) {
      await restoreCoin(take);
      throw err;
    }
    settleTake(take);
    return { method: "cash", accountId: charge.payeeAccountId, txId };
  }

  const routingAccount = ownGround ?? (await cardClears(payer, charge, method));
  const splits = charge.splits ?? [];
  const splitTotal = splits.reduce((s, x) => s + x.amount.minor, 0);
  if (splitTotal > charge.amount.minor - tax.minor) {
    throw new Refusal("splits-exceed");
  }
  const legs: LedgerLeg[] = [];
  const mainAmount = charge.amount.minor - splitTotal;
  // Money that comes straight back went out for the one who spent it.
  const spender = actingActorKey();
  const party = routingAccount === charge.payeeAccountId ? spender : await paidThrough(charge.payeeAccountId, charge.payeeKey);
  if (mainAmount > 0) {
    legs.push(
      legBetween(routingAccount, charge.payeeAccountId, Money.of(mainAmount, charge.amount.currency), charge.category ?? "sales", charge.reason, party),
    );
  }
  for (const sp of splits) {
    const back = sp.accountId === routingAccount ? spender : null;
    legs.push(legBetween(routingAccount, sp.accountId, sp.amount, sp.category ?? "other", charge.reason, back));
  }
  if (balanceMinor(routingAccount) < outflowOf(routingAccount, legs)) {
    throw new Refusal("insufficient-funds", { amount: charge.amount.render() });
  }
  legs.push(...taxLegs);
  const right: CoffersRight = { by: "seat", duty: "stock", good: charge.good, priceMinor: charge.amount.minor };
  // A person's good that the place has no call to buy: the card says no, and whoever keeps the ground is told why.
  if (charge.good && drawnFrom(legs).includes(routingAccount)) {
    const party = actingParty();
    const why = await lacksRight(right, party, "payment", legs, routingAccount);
    if (why !== null) throw new Refusal("house-card-declined", {}, { message: refusedOutOf(routingAccount, "payment", why, party).message });
  }
  const txId = await postTransaction("payment", legs, right);
  const corpoKey = (await accountByIdImpl(routingAccount))?.corpoKey ?? "";
  return { method: "credential", accountId: routingAccount, corpoKey, txId };
}

/** The account `payer`'s card pays this charge from, every reason it would not thrown first. */
async function cardClears(
  payer: Stuff,
  charge: Charge,
  method: CardMethod,
): Promise<string> {
  const cred = reachableCredential(payer, charge.reader ?? null);
  if (!cred)
    throw new Error("BankingLogic.settle: you have no payment credential");
  const routingAccount = await routingAccountOf(payer, method, charge.reader ?? null);
  if (!routingAccount) {
    throw new Error(
      method.fromBank
        ? "BankingLogic.settle: no account at the override bank"
        : "BankingLogic.settle: the credential has no active account",
    );
  }
  if (!cred.authorize(charge.amount)) {
    throw new Error(
      "BankingLogic.settle: the credential declined (frozen or over its cap)",
    );
  }
  // Somebody else's card, or a house's they don't buy for — a refusal the
  // player reads (its row), never an engine error.
  if (await cardDeclines(payer, routingAccount)) {
    throw new Refusal("house-card-declined");
  }
  const frozen = await frozenReasonOf(routingAccount);
  if (frozen) throw new Error(`BankingLogic.settle: ${frozen}`);
  return routingAccount;
}

/**
 * Pay a wage from an employer account to a worker — the P&L's labor line. A
 * `wage`/`wages` posting; *who* is employed is authored (out of scope). ⭐ A
 * worker who is not a player is paid into the coffers of the ground they work
 * on (`at`, the house): where the house pays from those, the wage goes out and
 * comes straight back, and clears with nothing in them. Throws if the worker
 * has nowhere to be paid or the employer is short.
 */
/**
 * ⭐ A credit LANDED on `accountId` — the estate touch (economic bootstrap
 * D16): when the account is a member's, their estate is read, and past the
 * long clock it passes. Fire-and-forget on purpose: the credit is posted
 * either way, and an estate read must never fail a wage or a sale.
 */
function touchEstateOfAccount(accountId: string): void {
  void (async () => {
    const row = await accountByIdImpl(accountId);
    const owner = row?.owner ?? "";
    if (!owner || !PlayerApi.isAvatarIdentityPath(owner)) return;
    await PlayerApi.touchEstate(owner);
  })().catch((err) => console.warn(`BankingLogic: the estate touch failed for ${accountId}: ${String(err)}`));
}

async function payWageImpl(
  employerAccountId: string,
  workerKey: string,
  amount: Money,
  category: PnlCategory = "wages",
  memo = "wage",
  at?: string,
): Promise<void> {
  const workerAccount = await receivingAccountOfImpl(workerKey, at);
  if (!workerAccount) {
    throw new Error("BankingLogic.payWage: the worker has no account");
  }
  // ⭐ The employer must hold the wage (economic bootstrap D3/D18): the
  // floor is structural, and a wage the house cannot cover is a
  // working-capital draw the employment seam takes FIRST, or a refusal the
  // proprietor reads and an arrears line on the book — never a balance
  // driven red against no creditor. The deficit model this used to serve
  // is gone with the subsidy that covered it.
  const legs = [legBetween(employerAccountId, workerAccount, amount, category, memo, workerKey)];
  if (active() && balanceMinor(employerAccountId) < outflowOf(employerAccountId, legs)) {
    throw new Error(
      `BankingLogic.payWage: the employer holds less than ${amount.render()}`,
    );
  }
  await postTransaction("wage", legs, { by: "engine", cause: category === "damages" ? "damages" : "wage" });
  touchEstateOfAccount(workerAccount);
}

/**
 * ⭐ A house pays for what it ruined (cleanliness D26) — the `payWage`
 * body under the `damages` line, refused rather than thrown:
 *
 * - ⛔ **never to its own hands** — a payee who holds a seat at the paying
 *   house could `order wash` their own cheap jumper, boil it, and be paid
 *   the cover out of the till;
 * - the house must hold it;
 * - the payee must have an account (a cash customer is told the house owes
 *   them; the deed on the hand records it).
 */
async function indemnifyImpl(req: IndemnifyRequest): Promise<IndemnifyResult> {
  if (!active()) return { ok: false, reason: "no-persistence" };
  if (req.amount.minor <= 0) return { ok: false, reason: "nothing-owed" };
  // ⭐ Shut for the alpha (money-sweep W10; owner, 2026-12-16: insurance
  // payouts off): the house pays no cover, and the verb says so.
  if (dialNumber(AppSettingKeys.bankingIndemnityOpen) <= 0) return { ok: false, reason: "cover-shut" };
  try {
    const { EmploymentApi } = await import("../../../api/employment");
    if (EmploymentApi.employeesOf(req.housePath).includes(req.payeeKey)) {
      return { ok: false, reason: "self-dealing" };
    }
  } catch {
    // No employment engine (unit tests / pre-boot): no seats to hold.
  }
  const payee = await receivingAccountOfImpl(req.payeeKey);
  if (payee !== req.houseAccountId && balanceMinor(req.houseAccountId) < req.amount.minor) {
    return { ok: false, reason: "house-short" };
  }
  if (payee === null) return { ok: false, reason: "no-account" };
  await payWageImpl(
    req.houseAccountId,
    req.payeeKey,
    req.amount,
    "damages",
    req.memo,
  );
  return { ok: true };
}

/* ─────────────────── escrow · draw · custodian restamp ─────────────────── */

/**
 * Hold `amount` for a contract: issuer account → the per-contract escrow
 * account (a REAL row — `reconcile` counts held funds throughout). Refuses
 * (a value, not a throw) on a short issuer balance: no credit, anywhere.
 * The escrow row is created with registry fields (owner =
 * `contract:<contractId>`, custodian = the default commercial bank) — never
 * `applyDelta`'s bare auto-create.
 */
async function escrowHoldImpl(
  fromAccountId: string,
  contractId: string,
  amount: Money,
): Promise<EscrowHoldResult> {
  if (!active()) {
    throw new Error("BankingLogic.escrowHold: no persistence connection");
  }
  if (amount.minor <= 0) {
    throw new Error("BankingLogic.escrowHold: amount must be positive");
  }
  const legs = [legBetween(fromAccountId, Account.escrowAccountFor(contractId), amount, "escrow", `escrow hold ${contractId}`)];
  // Posted by the seat that buys, or by the house's own orders; held when the
  // job is claimed, it is the claimant acting, and the contract's word it is.
  const actor = ExecutionContextApi.getActor() as Stuff | null;
  const right: CoffersRight =
    actor !== null && (await buysOn(actor, fromAccountId)) ? { by: "seat", duty: "stock" } : { by: "engine", cause: "posted-job" };
  const cleared = await clearCoffers("escrow-hold", legs, right);
  // ⚠ The balance check, the escrow row's first creation and the hold are
  // one section of the ledger's order (D1).
  return postings.run(amount.currency, () => escrowHoldWithin(fromAccountId, contractId, amount, cleared));
}

/** {@link escrowHoldImpl}'s body — inside the currency's {@link postings} section. */
async function escrowHoldWithin(
  fromAccountId: string,
  contractId: string,
  amount: Money,
  cleared: Cleared,
): Promise<EscrowHoldResult> {
  await accountsStanding();
  if (balanceMinor(fromAccountId) < amount.minor) {
    return { ok: false, reason: "insufficient-funds" };
  }
  await openEscrowWithin(fromAccountId, contractId, amount.currency);
  return { ok: true, txId: await postWithin(cleared) };
}

/** The escrow account `contractId` is held in, standing: opened at the first hold. Inside {@link postings}. */
async function openEscrowWithin(fromAccountId: string, contractId: string, currency: string): Promise<void> {
  const escrowId = Account.escrowAccountFor(contractId);
  if (await accountByIdImpl(escrowId)) return;
  // Custody follows the issuer: the escrow account lives at the bank
  // custodying the FUNDING account — *your* bank holds *your* stake (and
  // is pre-positioned as a party for the future escrow-as-a-bank-product
  // seam on Terms). The default is the last resort for a legacy funding
  // row with no recorded custodian, and for a stake out of ground's
  // coffers: the Land Bank keeps those and no escrow.
  const funding = await accountByIdImpl(fromAccountId);
  const custodian =
    funding?.bank && funding.bank !== Account.LAND_BANK_INSTITUTION && isRealCustodian(funding.bank)
      ? funding.bank
      : defaultCustodianBankImpl();
  if (!custodian) {
    throw new Error(
      "BankingLogic: no custodian resolvable for the escrow " +
        "account (the funding account names no bank and no default is " +
        "seeded)",
    );
  }
  const row = new AccountBalance();
  row.accountId = escrowId;
  row.owner = `contract:${contractId}`;
  row.bank = custodian;
  row.corpoKey = "";
  row.isPrimary = false;
  row.isActive = true;
  row.balance = 0;
  row.currency = currency;
  await saveAccount(row);
}

/**
 * Move held funds out of a contract's escrow account (`escrow-release` →
 * the contractor / `escrow-revert` → the issuer). Throws when the escrow
 * balance is short — an over-release is a programmatic invariant breach
 * (the contract logic must never release more than it held), and the
 * per-contract account makes it throw instead of silently robbing another
 * contract's stake (why escrow is not pooled).
 */
async function escrowMoveImpl(
  kind: "escrow-release" | "escrow-revert",
  contractId: string,
  toAccountId: string,
  amount: Money,
  payeeKey?: string,
): Promise<string> {
  const escrowId = Account.escrowAccountFor(contractId);
  if (active() && balanceMinor(escrowId) < amount.minor) {
    throw new Error(
      `BankingLogic.${kind}: escrow for ${contractId} holds less than ` +
        `${amount.render()} (over-release)`,
    );
  }
  const party = await paidThrough(toAccountId, payeeKey);
  return postTransaction(kind, [legBetween(escrowId, toAccountId, amount, "escrow", `${kind} ${contractId}`, party)], null);
}

/**
 * Close a contract's escrow account: assert the balance is zero (every
 * terminal transition released or reverted the full stake first), then
 * delete the `bank_accounts` row + warm-cache entry. The append-only ledger
 * legs remain the permanent record — the row is a rebuildable cache, and
 * live escrow rows scale with *open* contracts only. Idempotent (a missing
 * row is a no-op).
 */
async function escrowCloseImpl(contractId: string): Promise<void> {
  if (!active()) return;
  const escrowId = Account.escrowAccountFor(contractId);
  const row = await accountByIdImpl(escrowId);
  if (!row) return;
  if (row.balance !== 0) {
    throw new Error(
      `BankingLogic.escrowClose: escrow for ${contractId} still holds ` +
        `${row.balance} minor units`,
    );
  }
  await row.delete();
  dropAccount(escrowId);
}

/* ─────────── a shift's wage, held (alpha-money D9) ─────────── */

/** What a worker's shift at a house is held under: one at a time, as they work one at a time there. */
const SHIFT_HOLD = "shift:";
const shiftHoldId = (house: string, worker: string): string => `${SHIFT_HOLD}${house}|${worker}`;

/** Who the owner of an escrow account is held for, when it is a shift's; null for anybody else's account. */
function workerHeldFor(owner: string): string | null {
  return owner.startsWith(`contract:${SHIFT_HOLD}`) ? owner.slice(owner.lastIndexOf("|") + 1) : null;
}

/** What every row of one shift's hold is marked with, so that a reader can tell it from the next one's. */
const shiftMemo = (since: number): string => `a shift from ${since}`;

/** See {@link BankingApi.setWageAside}. */
async function setWageAsideImpl(req: WageAsideRequest): Promise<WageSetAside> {
  if (!active()) throw new Error("BankingLogic.setWageAside: no persistence connection");
  const currency = BankingApi.compactCurrency();
  const id = shiftHoldId(req.house, req.worker);
  const escrowId = Account.escrowAccountFor(id);
  // ⚠ What is held, what there is to hold, and whether the shift still stands
  // are read where nothing can post between: an end that is settling has the
  // next place in this line, and a shift that has ended holds nothing more.
  return postings.run(currency, async () => {
    await accountsStanding();
    const held = balanceMinor(escrowId);
    if (!req.stands()) return { covered: false, heldMinor: held };
    const most = held + balanceMinor(req.fromAccountId);
    const covered = most >= req.throughMinor;
    const upTo = covered ? req.throughMinor : Math.min(req.earnedMinor, most);
    if (upTo <= held) return { covered, heldMinor: held };
    await openEscrowWithin(req.fromAccountId, id, currency);
    const legs = [legBetween(req.fromAccountId, escrowId, Money.of(upTo - held, currency), "wages", shiftMemo(req.since))];
    await postWithin(await clearCoffers("escrow-hold", legs, { by: "engine", cause: "wage" }));
    return { covered, heldMinor: upTo };
  });
}

/** See {@link BankingApi.payHeldWage}. */
async function payHeldWageImpl(req: HeldWageRequest): Promise<HeldWagePaid> {
  const currency = BankingApi.compactCurrency();
  const escrowId = Account.escrowAccountFor(shiftHoldId(req.house, req.worker));
  if (!active()) return { paidMinor: 0, inCoin: false, keptMinor: 0 };
  // What was not worked goes back first, so that what is left is the worker's,
  // whoever comes for it and whenever: a stop between the two loses nothing.
  await postings.run(currency, async () => {
    await accountsStanding();
    const rest = balanceMinor(escrowId) - req.earnedMinor;
    if (rest <= 0) return;
    const leg = legBetween(escrowId, req.restToAccountId, Money.of(rest, currency), "wages", shiftMemo(req.since));
    await postWithin(new Cleared("escrow-revert", [leg], null));
  });
  const earned = Money.of(balanceMinor(escrowId), currency);
  let inCoin = false;
  if (earned.minor > 0) {
    const account = await receivingAccountOfImpl(req.worker);
    if (account !== null) {
      await postTransaction("wage", [legBetween(escrowId, account, earned, "wages", "wage")], null);
      touchEstateOfAccount(account);
    } else if (req.coinTo !== null) {
      await payOutCoin(req.coinTo, earned, "withdraw", [legBetween(escrowId, Account.CASH_BRIDGE, earned, "wages", "wage")], null);
      inCoin = true;
    } else {
      return { paidMinor: 0, inCoin: false, keptMinor: earned.minor };
    }
  }
  await postings.run(currency, async () => {
    if (balanceMinor(escrowId) === 0) await escrowCloseImpl(shiftHoldId(req.house, req.worker));
  });
  return { paidMinor: earned.minor, inCoin, keptMinor: 0 };
}

/**
 * Pay the proprietor's **draw** — business account → the proprietor's
 * primary, kind `draw` (take-home is not a wage; the leg kind is the tax
 * wedge's future hook). Unlike `payWage` (red-by-design — the deficit
 * model), the draw is **solvency-checked**: a proprietor pocketing from an
 * insolvent business is exactly what the distinct kind exists to expose.
 */
/**
 * ⭐ The FREEZE (economic bootstrap D16): why an outflow from `accountId`
 * is refused, or null. A member's account whose estate is dormant or
 * escheated pays nobody; a house's account whose house is closed pays
 * nobody. Credits always land — this is asked only where money LEAVES on
 * somebody's say-so (withdraw, transfer, draw, a settled charge), never
 * at the chokepoint, because the estate's own passage (an escheat leg, a
 * repayment split) must still move it.
 */
async function frozenReasonOf(accountId: string): Promise<string | null> {
  const row = await accountByIdImpl(accountId);
  const owner = row?.owner ?? "";
  if (!owner) return null;
  if (PlayerApi.isAvatarIdentityPath(owner)) {
    const state = await PlayerApi.estateStateOf(owner);
    return state === "active" ? null : `the account is frozen — its holder is ${state}`;
  }
  if (StuffApi.findByIdentityPath(owner).some((s) => MixinApi.isBusiness(s) && s.isClosed())) {
    return "the house is closed — its keeper is away";
  }
  return null;
}

/**
 * ⭐ Why `payer`, who can clear `amount` by no leg, is refused, in one row's words:
 * the card they show is somebody else's, else they are short of coin. ⛔ A card that
 * is not theirs is said to be so whatever is behind it: *short* of one and not of
 * another would tell a finder what its owner has.
 */
async function settleRefusalFor(payer: Stuff, amount: Money, reader: Stuff | null): Promise<Refusal> {
  if (!MixinApi.isContainer(payer)) return new Refusal("cannot-hold-coin");
  const account = reachableCredential(payer, reader)?.getActiveAccount() ?? null;
  return account && (await cardDeclines(payer, account)) ? new Refusal("house-card-declined") : shortOfCoin(payer, amount);
}

/**
 * ⭐⭐ **A card is made out to one person** (money-sweep Q3 for
 * the house's) — DERIVED at the moment it is presented, never a field on the card:
 * the account knows its owner. It pays for that owner, or for somebody who buys for
 * the house that owns it (a `purchases` seat, or its proprietor — `buysFor`): a
 * company's own account, or the coffers a house on that ground pays from. A card
 * lifted off a corpse, found on a floor or handed to a friend pays nothing.
 */
async function cardDeclines(payer: Stuff, accountId: string): Promise<boolean> {
  const owner = (await accountByIdImpl(accountId))?.owner ?? "";
  // No such account: there is nothing in it, and that is what refuses.
  if (!owner || owner === payer.getIdentityPath()) return false;
  return !(await buysOn(payer, accountId));
}

/** Does `person` buy for a house that pays from `accountId`: a company's own account, or the coffers of its ground? */
async function buysOn(person: Stuff, accountId: string): Promise<boolean> {
  return (await housesPaidFrom(person, accountId)).length > 0;
}

/** The houses `person` buys for that pay from `accountId`. */
async function housesPaidFrom(person: Stuff, accountId: string): Promise<(Stuff & Business)[]> {
  if (!MixinApi.isEmployed(person)) return [];
  const owner = partyOf(accountId);
  const out: (Stuff & Business)[] = [];
  for (const house of await person.buysFor()) {
    if (house.getIdentityPath() === owner || (await standingAccountOfImpl(house.getAccountPath())) === accountId) out.push(house);
  }
  return out;
}

async function payDrawImpl(
  businessAccountId: string,
  proprietorKey: string,
  amount: Money,
): Promise<DrawResult> {
  if (amount.minor <= 0) {
    throw new Error("BankingLogic.payDraw: amount must be positive");
  }
  // Every refusal before the post, as a reason (C32 — the verb used to
  // pick its words by regex on a thrown sentence).
  if (await frozenReasonOf(businessAccountId)) {
    return { ok: false, reason: "frozen" };
  }
  if (
    active() &&
    balanceMinor(businessAccountId) < amount.minor
  ) {
    return { ok: false, reason: "business-short" };
  }
  const drawAccount = await receivingAccountOfImpl(proprietorKey);
  if (!drawAccount) {
    return { ok: false, reason: "no-account" };
  }
  await postTransaction("draw", [legBetween(businessAccountId, drawAccount, amount, "draw", "proprietor draw", proprietorKey)], null);
  return { ok: true };
}

/**
 * The idempotent boot restamp (the custodian rule, applied to legacy
 * rows): a cache-field fill, never a money movement — balances and
 * conservation are untouched. Migrates pre-institution rows (`bankPath`
 * branch paths → `bank` institution keys), moves the `treasury` (the
 * legislature's fisc, the sole state account) to the CB, and sends
 * anything still custodied nowhere to the default custodian — the last
 * resort where no relationship is derivable.
 *
 * ⓘ It used to re-own a legacy raw `tpa` accumulator to the Teleport
 * Authority Business, which was the ONE piece of TPA knowledge left in
 * the kernel. Deleted rather than moved (TPA reform W2/§10): it was
 * self-described migration, there are no users and no data, and the
 * kernel has no business knowing the Teleport Authority exists.
 */
async function restampCustodiansImpl(): Promise<void> {
  if (!active()) return;
  await accountsStanding();
  const custodian = defaultCustodianBankImpl();
  for (const row of await AccountBalance.find<AccountBalance>({})) {
    if (Account.isEscrowAccount(row.accountId)) continue;
    let dirty = false;
    // Legacy migration (pre-institution-keying): a row that recorded the
    // branch counter's templatePath in `bankPath` maps to the institution
    // — the CB path → the CB; a live branch at that path → its bank key;
    // else the default (v1 has one commercial bank, so every legacy
    // commercial row is its). A cache-field fill, never a money movement.
    if (!row.bank && row.bankPath) {
      if (row.bankPath === "/platform/idea/CentralBank") {
        row.bank = Account.CENTRAL_BANK_INSTITUTION;
      } else {
        const branch = StuffApi.findByTemplatePath<Stuff & Bank>(row.bankPath);
        row.bank =
          branch && MixinApi.isBank(branch) ? branch.getBank() : custodian;
      }
      row.bankPath = "";
      dirty = true;
    }
    // The treasury (the sole state account, `/compact/executive/organization/treasury`'s) banks
    // at the CB — stamped so at opening (economic bootstrap D9).
    if (row.owner === Account.TREASURY_OWNER) {
      if (row.bank !== Account.CENTRAL_BANK_INSTITUTION) {
        row.bank = Account.CENTRAL_BANK_INSTITUTION;
        dirty = true;
      }
      if (dirty) await saveAccount(row);
      continue;
    }
    // Anything still custodied nowhere goes to the default — the last
    // resort where no relationship is derivable. An unseeded default
    // (no `banking.defaultCustodianBank`) leaves the row for a later
    // boot rather than inventing a bank.
    if (!row.bank && custodian) {
      row.bank = custodian;
      dirty = true;
    }
    if (dirty) await saveAccount(row);
  }
}

/**
 * The path a sale's law is read at (paths D13): the locality covering the
 * venue — the tree that decides whose law covers the ground — or `''` (the
 * realm's) when there is no venue or nothing covers it.
 */
async function lawPlaceOf(at: Stuff | null | undefined): Promise<string> {
  if (!at) return "";
  return (await AddressApi.resolveLocalityFor(at))?.getTemplatePath() ?? "";
}

/**
 * A dial read at the sale's place (`AppApi.settingAt`), as a positive number,
 * or 0 — the {@link dialNumber} shape, place-scoped.
 */
async function dialNumberAt(key: string, place: string): Promise<number> {
  try {
    const raw = Number(await AppApi.settingAt(key, place));
    return Number.isFinite(raw) && raw > 0 ? raw : 0;
  } catch {
    return 0; // AppSettings not warmed — the realm's absent rate, as `dialNumber` reads it
  }
}

/** A sale's tax, resolved once per sale (see {@link saleTaxOf}). */
interface SaleTax {
  /** The tax on the sale's taxable amount, in minor units (0: none). */
  minor: number;
  /** `banking.localTaxShare` where the sale is made — the share a locality's own treasury takes. */
  localShare: number;
  /** The venue the sale is made at — whose locality's treasury takes the share. */
  at: Stuff | null;
}

/**
 * ⭐ The sales tax on a charge's taxable amount at the rate in force where
 * the sale is made (`taxAt`, the venue — Treasury and Credit Act 1.1, S.1
 * with its local value, paths W9), and the local share, read ONCE per sale
 * (finalize #12) — one rule for `settle`'s reserve, its splits' bound and
 * the tax legs.
 */
async function saleTaxOf(charge: Charge): Promise<SaleTax> {
  const taxable = charge.taxableMinor ?? 0;
  const at = charge.taxAt ?? null;
  if (taxable <= 0) return { minor: 0, localShare: 0, at };
  const place = await lawPlaceOf(at);
  const rate = await dialNumberAt(AppSettingKeys.bankingSalesTaxRate, place);
  const minor = rate <= 0 ? 0 : Math.floor(taxable * rate);
  const localShare = minor > 0 && at !== null ? Math.min(1, await dialNumberAt(AppSettingKeys.bankingLocalTaxShare, place)) : 0;
  return { minor, localShare, at };
}

/**
 * ⭐ The sales tax on a sale's taxable `taxableMinor`, as LEGS of the sale's
 * own posting (money-sweep W4, #278): from the seller's account to the
 * treasury at the authored, inert rate — seller-collected, so it shows in
 * the seller's P&L as a `tax` line. One transaction id carries the sale and
 * its tax; there is no second posting to half-fail. Empty when the rate is
 * absent.
 *
 * ⭐ `sale.at` (the venue fixture) lets the tax **split** (energy build D12): when
 * the sale's covering locality holds its own treasury,
 * `banking.localTaxShare` of the tax lands there and the rest at the realm —
 * two `tax` legs; no `at`, or a locality with no treasury of its own → the
 * whole tax to the realm, one leg. Conserving either way.
 */
async function salesTaxLegs(
  sellerAccountId: string,
  sale: SaleTax,
  currency: string,
): Promise<LedgerLeg[]> {
  const tax = sale.minor;
  const at = sale.at;
  if (tax <= 0) return [];
  // ⭐ To the treasury's real account — `/compact/executive/organization/treasury`'s, at the CB
  // (economic bootstrap D9) — never a raw string id nobody owns.
  const realmTreasury = await treasuryAccountIdImpl(currency);
  let localAcct: string | null = null;
  if (at) {
    try {
      localAcct = await AddressApi.localityOwnTreasuryAccountId(at, currency);
    } catch {
      localAcct = null;
    }
  }
  if (!localAcct || localAcct === realmTreasury) {
    return [{ currency, from: sellerAccountId, to: realmTreasury, amount: tax, category: "tax", memo: "sales tax" }];
  }
  const localTax = Math.floor(tax * sale.localShare);
  const realmTax = tax - localTax;
  const legs: LedgerLeg[] = [];
  if (localTax > 0) {
    legs.push({ currency, from: sellerAccountId, to: localAcct, amount: localTax, category: "tax", memo: "sales tax (local)" });
  }
  if (realmTax > 0) {
    legs.push({ currency, from: sellerAccountId, to: realmTreasury, amount: realmTax, category: "tax", memo: "sales tax" });
  }
  return legs;
}

/**
 * Mint physical cash into the world — the central-bank cash faucet (the only
 * way coins come into existence beyond a withdrawal). Supply grows by
 * `amount` (mint issuance → cash bridge, no account touched), and a Coin
 * stack of that value appears in `into`. The genesis of circulating cash.
 */
async function issueCashImpl(
  into: Stuff & Container,
  amount: Money,
  category: PnlCategory = "float",
): Promise<Stuff> {
  if (amount.minor <= 0) {
    throw new Error("BankingLogic.issueCash: amount must be positive");
  }
  // Whole or nothing (D4): the stack is in `into` before the ledger moves.
  return payOutCoin(into, amount, "mint", [
    {
      currency: amount.currency,
      from: Account.ISSUANCE,
      to: Account.CASH_BRIDGE,
      amount: amount.minor,
      memo: "cash issuance",
      category,
    },
  ], null);
}

/**
 * Σ value of live coin of `currency`, split vault vs circulating, and how much
 * of what circulates is on a player — in hand, or in anything they carry. Coin
 * born in a circle is the circle's money and is not counted (money-sweep D9).
 */
function liveCoinOf(currency: string): {
  circulating: number;
  onPlayers: number;
  vault: number;
} {
  let circulating = 0;
  let onPlayers = 0;
  let vault = 0;
  for (const coin of StuffApi.findAllByTemplatePath(Currency.of(currency).coinRow)) {
    if (!MixinApi.isCash(coin)) continue;
    // First: a circle's object answers nothing else to a field read.
    if (coin.getCircleScope() !== null) continue;
    if (coin.getCurrency() !== currency) continue;
    const container = MixinApi.isContainable(coin)
      ? (coin.getContainer() as unknown as Stuff | null)
      : null;
    if (container && MixinApi.isBank(container)) {
      vault += coin.getValueMinor();
      continue;
    }
    circulating += coin.getValueMinor();
    if (MixinApi.isContainable(coin) && coin.getContainerChain().some((c) => PlayerApi.isAvatarStuff(c))) {
      onPlayers += coin.getValueMinor();
    }
  }
  return { circulating, onPlayers, vault };
}

/** What the records hold of one currency's coin — and the first thing that could not be read. */
interface SnapshotCoin {
  total: number;
  /** How much of `total` is in players' own records: somebody signed out, with coin on them. */
  onPlayers: number;
  /** Why some coin could not be valued (an unreadable record), else null. */
  unreadable: string | null;
}

/** A plain JSON object (a record's state, a slice, an entry), or null. */
function asObject(node: unknown): Record<string, unknown> | null {
  return node !== null && typeof node === "object" && !Array.isArray(node)
    ? (node as Record<string, unknown>)
    : null;
}

/** One layer's captured fields (`state[key].fields`), or null. */
function sliceFields(state: Record<string, unknown>, key: string): Record<string, unknown> | null {
  return asObject(asObject(state[key])?.fields);
}

/**
 * Σ value of coin captured in records whose host is NOT standing.
 *
 * ⚠⚠ A record is a COPY of state that may also be live: its host's coin is
 * then already counted by {@link liveCoinOf}. Residency is the record's own
 * `(scope, owner)` — one live dorm room no longer hides its siblings' coin
 * (money-sweep D9; it used to be judged by scope alone).
 *
 * A coin is an entry whose captured state carries the {@link Cash} layer —
 * the class composed `Cash` when it was captured — and its value is read
 * from THAT entry's own fields only (currency and piece on the Cash layer,
 * the count on the Stackable layer), never the first such field a nested
 * scan happens to find. Coin in a bank's vault is backed on-ledger and not
 * counted, as live. Anything that cannot be valued is reported, not
 * guessed: the audit posts nothing on an unreadable record.
 */
function snapshotCoinOf(currency: string, census: SnapshotCensus): SnapshotCoin {
  let total = 0;
  let onPlayers = 0;
  let unreadable: string | null = null;
  const fail = (where: string, why: string): void => {
    unreadable ??= `the record ${where} ${why}`;
  };
  // What a state holds — directly inside a bank's state is its vault.
  const visitState = (state: Record<string, unknown>, where: string): void => {
    const vault = Mixins.Bank in state;
    for (const slice of Object.values(state)) visitNode(slice, vault, where);
  };
  const visitEntry = (entry: Record<string, unknown>, inVault: boolean, where: string): void => {
    const state = asObject(entry.state);
    if (state === null) return fail(where, `holds an entry (${String(entry.templatePath)}) with no state`);
    if (Mixins.Cash in state) {
      const cash = sliceFields(state, Mixins.Cash);
      const stack = sliceFields(state, Mixins.Stackable);
      const quantity = stack?.quantity;
      if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 0) {
        return fail(where, `holds coin with no count`);
      }
      if (quantity === 0) return; // an accounted stack: worth nothing (D4)
      const of = cash?.currency;
      if (typeof of !== "string" || !Currency.has(of)) {
        return fail(where, `holds coin of no currency it can name`);
      }
      if (of !== currency || inVault) return;
      // A stamped stack names its piece; one captured before the stamp is
      // the list's one entry (D5).
      const piece = cash?.denomination;
      const valueMinor = typeof piece === "number" && piece > 0 ? piece : Currency.soleDenomination(of).valueMinor;
      if (!Currency.of(of).denominations.some((d) => d.valueMinor === valueMinor)) {
        return fail(where, `holds coin of a piece ${of} does not list (${valueMinor})`);
      }
      total += valueMinor * quantity;
      return;
    }
    visitState(state, where);
  };
  // Any node inside a slice: a content entry (`{templatePath, state}`) is
  // visited as one; a nested host's `{ref}` keeps its own record.
  const visitNode = (node: unknown, inVault: boolean, where: string): void => {
    if (Array.isArray(node)) {
      for (const child of node) visitNode(child, inVault, where);
      return;
    }
    const obj = asObject(node);
    if (obj === null) return;
    if (typeof obj.templatePath === "string" && obj.state !== undefined) return visitEntry(obj, inVault, where);
    for (const value of Object.values(obj)) visitNode(value, inVault, where);
  };
  for (const record of census.records) {
    if (census.residentNow(record.scope, record.owner)) continue;
    const where = `${record.scope} (${record.owner})`;
    const state = asObject(record.state);
    if (state === null) {
      fail(where, "has no state it can read");
      continue;
    }
    const before = total;
    visitState(state, where);
    if (PlayerApi.isAvatarIdentityPath(record.scope)) onPlayers += total - before;
  }
  return { total, onPlayers, unreadable };
}

/**
 * ⭐ All the coin there is, standing and saved, read in ONE tick — and why it
 * may not be all of it. The boot audit and the Governor's count both ask this,
 * so there is one reckoning. `unproved`: a record was missed or could not be
 * valued. `moved`: a restore or a record write ran under the census, so a purse
 * may have been read twice, or not at all.
 */
function coinOf(
  currency: string,
  census: SnapshotCensus,
): { live: ReturnType<typeof liveCoinOf>; saved: SnapshotCoin; unproved: string | null; moved: boolean } {
  const live = liveCoinOf(currency);
  const saved = snapshotCoinOf(currency, census);
  const unproved =
    census.records.length !== census.counted
      ? `the snapshot scan read ${census.records.length} of ${census.counted} records`
      : saved.unreadable;
  return { live, saved, unproved, moved: !census.stillQuiet() };
}

/**
 * The conservation audit for ONE currency: top-down supply vs bottom-up
 * (Σ balances + Σ circulating coin). A sync read over the warmed caches +
 * the live coin instances.
 *
 * ⚠ **Circulating-value only, and honest about it.** It cannot see coin in
 * `holder_snapshots` (a logged-out player's cash) and it excludes vault
 * float, so `balanced` is a *circulating*-value identity, not a total-value
 * one. Use {@link fullReconcileImpl} wherever the question is actually "is
 * the money right?"; this stays sync for the paths that cannot await.
 */
function reconcileImpl(currency: string): ReconcileResult {
  const supply = SupplyAggregate.cachedSupply(currency);
  const { places, overdraft } = accountTotals(currency);
  const accountTotal = foundIn(places);
  const { circulating: circulatingCoin } = liveCoinOf(currency);
  return {
    currency,
    supply,
    accountTotal,
    circulatingCoin,
    cashInExistence: supply - accountTotal,
    overdraft,
    balanced: supply === accountTotal + circulatingCoin,
  };
}

/** Every place money can be, added up. */
function foundIn(places: MoneyPlaces): number {
  return places.coffers + places.players + places.jobs + places.elsewhere;
}

/**
 * ⭐ Which of the four an account's money is in (alpha-money D12). Exactly one,
 * told by whose it is: the treasury's account is coffers like any ground's, and
 * nothing else is. A company's own, a corporation's and a till's are elsewhere.
 */
function placeOfAccount(accountId: string, owner: string): keyof MoneyPlaces {
  if (isCoffersOwner(owner)) return "coffers";
  if (PlayerApi.isAvatarIdentityPath(owner)) return "players";
  if (Account.isEscrowAccount(accountId)) return "jobs";
  return "elsewhere";
}

/**
 * What every account in `currency` holds, by place, and what they owe: Σ of the
 * NEGATIVE balances as a positive number — the world's outstanding overdraft.
 *
 * ⭐ Why the overdraft is told apart: an account allowed to go negative is a
 * second mint the Governor does not control. A total NETS, so the supply
 * report cancels the two halves and reads zero while that money sits in
 * workers' pockets, ready to spend (a live drive found a world with a reported
 * supply of 0 and 599 zorkmids circulating). Conservation still holds
 * arithmetically; what breaks is the meaning of "money supply".
 *
 * Reads every account, because every account is the answer.
 */
function accountTotals(currency: string): { places: MoneyPlaces; overdraft: number } {
  const places: MoneyPlaces = { coffers: 0, players: 0, jobs: 0, elsewhere: 0 };
  let overdraft = 0;
  if (!active()) return { places, overdraft };
  for (const id of TrackedApi.members(BankingLogic.ACCOUNTS_BY_OWNER)) {
    const held = accountEntry(id);
    if (held === undefined || held.currency !== currency) continue;
    places[placeOfAccount(id, held.row.owner)] += held.balance;
    if (held.balance < 0) overdraft -= held.balance;
  }
  return { places, overdraft };
}

/** The census of every record — the spine's read, asked lazily (the banking ↔ persistence module cycle). */
async function takeCensus(): Promise<SnapshotCensus> {
  const { PersistableApi } = await import("../../../api/persistable");
  return PersistableApi.snapshotCensus();
}

/**
 * The **complete** conservation audit for one currency — the follow-the-money
 * instrument. Adds the two reservoirs the sync read cannot see: vault float
 * and coin captured in `holder_snapshots`.
 *
 * `supply === accountTotal + circulatingCoin + snapshotCoin` is the identity
 * that actually holds; anything else is a gauge with a hole in it, and an
 * audit run against a leaky gauge proves nothing. ⚠ A read, not a proof:
 * only the boot audit ({@link bootAuditImpl}) acts on one.
 *
 * ⭐ It says "missing" out loud, so it must not say it of money in the middle
 * of a movement. The count is one tick inside the currency's {@link postings}
 * section, where no posting is half-applied; and a count that does not agree
 * is taken again from the start, since coin just lowered may still be waiting
 * on its posting and a record may have moved under the read.
 */
async function fullReconcileImpl(currency: string): Promise<FullReconcileResult> {
  await accountsStanding();
  for (let attempt = 1; ; attempt++) {
    const census = active() ? await takeCensus() : null;
    const { result, moved } = await postings.run(currency, () => countAll(currency, census));
    const out = result.outcome === "missing" || result.outcome === "surplus";
    if (out && attempt < COUNT_ATTEMPTS) continue;
    if (out && moved) {
      result.outcome = "unproved";
      result.unproved = "a restore or a record write moved under the snapshot read";
    }
    reportCount(result);
    return result;
  }
}

/** How often a count that does not agree is taken before it is believed. */
const COUNT_ATTEMPTS = 3;

/** One count of everything, in one tick: {@link fullReconcileImpl}'s body. */
function countAll(currency: string, census: SnapshotCensus | null): { result: FullReconcileResult; moved: boolean } {
  const base = reconcileImpl(currency);
  const coin = census === null ? null : coinOf(currency, census);
  const live = coin?.live ?? liveCoinOf(currency);
  const saved = { total: coin?.saved.total ?? 0, onPlayers: coin?.saved.onPlayers ?? 0 };
  // ⚠⚠ VAULT COIN IS REPORTED BUT NOT ADDED. Every coin in a vault got
  // there by a DEPOSIT, whose `deposit` leg credited the depositor's balance
  // 1:1, or by a FLOAT, whose `transfer` credited the branch's till account
  // (money-sweep D9) — so the vault is already represented on the ledger by
  // those balances (M1 excludes vault cash for the same reason).
  //
  // Saved coin is different in kind: coin captured into `holder_snapshots`
  // has no on-ledger counterpart at all, so it belongs in the identity.
  const { places } = accountTotals(currency);
  const onPlayers = live.onPlayers + saved.onPlayers;
  places.players += onPlayers;
  places.elsewhere += live.circulating + saved.total - onPlayers;
  const found = foundIn(places);
  const unproved = coin?.unproved ?? null;
  return {
    result: {
      ...base,
      vaultCoin: live.vault,
      snapshotCoin: saved.total,
      places,
      found,
      fullyBalanced: base.supply === found,
      surplus: Math.max(0, found - base.supply),
      missing: Math.max(0, base.supply - found),
      outcome:
        unproved !== null ? "unproved" : base.supply === found ? "agrees" : base.supply > found ? "missing" : "surplus",
      unproved,
    },
    moved: coin?.moved ?? false,
  };
}

/** A count that does not agree, or could not be finished, is the operator's to see as well as the Governor's. */
function reportCount(r: FullReconcileResult): void {
  const m = (minor: number): string => Money.of(minor, r.currency).renderSignFixed();
  if (r.outcome === "unproved") {
    console.error(`BankingLogic.fullReconcile: ${r.currency} could not be counted: ${r.unproved}`);
  } else if (r.outcome !== "agrees") {
    console.error(
      `BankingLogic.fullReconcile: ⚠ ${r.currency} DOES NOT AGREE — ${m(r.supply)} put in, ${m(r.found)} found: ` +
        (r.outcome === "surplus" ? `${m(r.surplus)} too much` : `${m(r.missing)} missing`) +
        ` (${JSON.stringify(r.places)})`,
    );
  }
}

/* ─────────────────────────── the boot audit ─────────────────────────── */

/** The last boot audit, per currency — runtime state of this boot (D9). */
const bootAudits = new Map<string, BootAuditReport>();

/**
 * ⭐⭐ **The boot audit** (money-sweep D9; the write-off doctrine's four
 * rules). Once per boot, per currency, inside the currency's posting
 * section so no posting interleaves:
 *
 *  1. **Rebuild** balances and supply from the ledger — the caches are a
 *     copy of the record, so this is a repair of a copy (logged), never a
 *     write-up.
 *  2. **Read every term and PROVE it**: the snapshot scan visited as many
 *     records as the collection counts, every coin entry resolved a
 *     currency and a number, no ledger row lacks a currency, and no
 *     restore or record write moved under the read. Any failure posts
 *     NOTHING and reports `incomplete` with the reason — a write-off is
 *     irreversible, and one computed from a short read destroys money that
 *     exists.
 *  3. **Compare.** Supply above reality → one `drain` from the cash bridge,
 *     category `write-off`, memo `boot audit` (the residual tier). Reality
 *     above supply → post NOTHING, log an error, report `surplus`: an audit
 *     that balanced itself would launder the duplication bug it found.
 *  4. **Report** the time, the residual and the attributed tier (the
 *     `shrinkage` rows since the newest write-off) — `reserve supply`'s
 *     lines.
 *
 * `dryRun` reads and compares and posts, repairs and records nothing — the
 * property test's identity check after every operation.
 */
async function bootAuditImpl(opts: { dryRun?: boolean } = {}): Promise<BootAuditReport[]> {
  const reports: BootAuditReport[] = [];
  for (const record of Currency.all()) {
    let report: BootAuditReport;
    try {
      report = await auditCurrency(record.key, opts.dryRun === true);
    } catch (err) {
      // @quiet not swallowed: an audit that could not finish is INCOMPLETE —
      // recorded with the error, and logged as one below. It never bricks a boot.
      report = {
        currency: record.key, at: Date.now(), outcome: "incomplete", residual: 0, surplus: 0,
        attributed: { count: 0, sum: 0 }, repaired: 0, reason: `the audit failed: ${String(err)}`,
      };
    }
    if (!opts.dryRun) {
      bootAudits.set(record.key, report);
      logBootAudit(report);
    }
    reports.push(report);
  }
  return reports;
}

/** One currency's audit — see {@link bootAuditImpl}. */
async function auditCurrency(currency: string, dryRun: boolean): Promise<BootAuditReport> {
  const report: BootAuditReport = {
    currency,
    at: Date.now(),
    outcome: "incomplete",
    residual: 0,
    surplus: 0,
    attributed: { count: 0, sum: 0 },
    repaired: 0,
    reason: null,
  };
  const incomplete = (reason: string): BootAuditReport => ({ ...report, outcome: "incomplete", reason });
  if (!active()) return incomplete("no persistence");
  return postings.run(currency, async () => {
    // ── 1. the ledger, replayed ──
    const rows = await LedgerEntry.find<LedgerEntry>({});
    const unnamed = rows.find((r) => !r.currency);
    if (unnamed) return incomplete(`ledger row ${unnamed.txId || unnamed._id || "?"} has no currency`);
    const balances = new Map<string, number>();
    let minted = 0;
    let drained = 0;
    const lanes: Record<string, { minted: number; drained: number }> = {};
    let newestWriteOff = -Infinity;
    for (const r of rows) {
      if (r.currency !== currency) continue;
      if (!Account.isSentinel(r.fromAccount)) balances.set(r.fromAccount, (balances.get(r.fromAccount) ?? 0) - r.amount);
      if (!Account.isSentinel(r.toAccount)) balances.set(r.toAccount, (balances.get(r.toAccount) ?? 0) + r.amount);
      if (r.kind === "mint" || r.kind === "drain") {
        const lane = (lanes[r.category] ??= { minted: 0, drained: 0 });
        if (r.kind === "mint") {
          minted += r.amount;
          lane.minted += r.amount;
        } else {
          drained += r.amount;
          lane.drained += r.amount;
        }
      }
      if (r.category === "write-off") newestWriteOff = Math.max(newestWriteOff, r.realAt || 0);
    }
    for (const r of rows) {
      if (r.currency !== currency || r.category !== "shrinkage" || (r.realAt || 0) <= newestWriteOff) continue;
      report.attributed.count += 1;
      report.attributed.sum += r.amount;
    }
    if (!dryRun) report.repaired = await repairCopies(currency, balances, minted, drained, lanes);

    // ── 2. every term, proved ──
    const census = await takeCensus();
    // ⭐ From here to the compare is ONE synchronous block: the residency,
    // the live coin and the quiet check all describe the same instant.
    const { live, saved, unproved, moved } = coinOf(currency, census);
    if (unproved !== null) return incomplete(unproved);
    if (moved) return incomplete("a restore or a record write moved under the snapshot read");

    // ── 3. compare ──
    let accounts = 0;
    for (const balance of balances.values()) accounts += balance;
    const supply = minted - drained;
    const reality = accounts + live.circulating + saved.total;
    if (reality > supply) {
      return { ...report, outcome: "surplus", surplus: reality - supply };
    }
    if (supply === reality) return { ...report, outcome: "balanced" };
    const residual = supply - reality;
    if (!dryRun) {
      await postWithin(new Cleared("drain", [
        {
          currency,
          from: Account.CASH_BRIDGE,
          to: Account.ISSUANCE,
          amount: residual,
          category: "write-off",
          memo: "boot audit",
        },
      ], null));
    }
    return { ...report, outcome: "written-off", residual };
  });
}

/**
 * Step 1's repair: every account row and the supply row made equal to the
 * ledger's replay. Returns how many copies differed; each is logged.
 */
async function repairCopies(
  currency: string,
  balances: ReadonlyMap<string, number>,
  minted: number,
  drained: number,
  lanes: Record<string, { minted: number; drained: number }>,
): Promise<number> {
  let repaired = 0;
  const rows = await AccountBalance.find<AccountBalance>({ currency });
  const seen = new Set<string>();
  for (const row of rows) {
    seen.add(row.accountId);
    const replayed = balances.get(row.accountId) ?? 0;
    const kept = accountEntry(row.accountId)?.balance ?? 0;
    if (row.balance === replayed && kept === replayed) continue;
    console.warn(
      `BankingLogic.bootAudit: account ${row.accountId} read ${row.balance} ` +
        `(cache ${kept}); the ledger says ${replayed} — repaired`,
    );
    row.balance = replayed;
    await saveAccount(row, true);
    repaired += 1;
  }
  for (const [accountId, replayed] of balances) {
    if (seen.has(accountId) || replayed === 0) continue;
    console.warn(`BankingLogic.bootAudit: account ${accountId} has ledger rows (${replayed}) and no account row`);
  }
  const cached = SupplyAggregate.cached(currency);
  if (cached.minted !== minted || cached.drained !== drained) {
    console.warn(
      `BankingLogic.bootAudit: ${currency} supply read ${cached.minted - cached.drained}; ` +
        `the ledger says ${minted - drained} — repaired`,
    );
    const [existing] = await SupplyAggregate.find<SupplyAggregate>({ currency });
    const row = existing ?? new SupplyAggregate();
    row.currency = currency;
    row.minted = minted;
    row.drained = drained;
    row.lanes = lanes;
    await row.save();
    await SupplyAggregate.warm();
    repaired += 1;
  }
  return repaired;
}

/** The audit's own line in the log — an incomplete read and a surplus are errors. */
function logBootAudit(r: BootAuditReport): void {
  const m = (minor: number): string => Money.of(minor, r.currency).renderSignFixed();
  switch (r.outcome) {
    case "balanced":
      console.info(`BankingLogic.bootAudit: ${r.currency} in balance (${r.attributed.count} attributed write-off(s), ${m(r.attributed.sum)})`);
      return;
    case "written-off":
      console.info(`BankingLogic.bootAudit: ${r.currency} — ${m(r.residual)} residual written off (${r.attributed.count} attributed, ${m(r.attributed.sum)})`);
      return;
    case "surplus":
      console.error(`BankingLogic.bootAudit: ⚠ ${r.currency} OUT OF BALANCE — ${m(r.surplus)} more in the world than was ever issued. Not posted — this is a bug.`);
      return;
    case "incomplete":
      console.error(`BankingLogic.bootAudit: ${r.currency} incomplete — nothing written off: ${r.reason ?? "no reason given"}`);
      return;
  }
}

/** A categorized read of one account's ledger — the bar's P&L instrument. */
async function profitAndLossImpl(accountId: string): Promise<ProfitAndLoss> {
  const rows = await entriesForImpl(accountId);
  const lines: Partial<Record<PnlCategory, number>> = {};
  for (const r of rows) {
    // Out and straight back: a line in the book, and no income or cost.
    if (r.cameStraightBack()) continue;
    const income = r.toAccount === accountId;
    const signed = r.deltaFor(accountId);
    // One row, two readings: a `sales` leg is the payee's revenue and the
    // payer's cost of goods. The category is stamped once (the seller's
    // side); the buyer's P&L derives its own line on read.
    const category: PnlCategory =
      !income && (r.category === 'sales' || r.category === 'consignment')
        ? 'cogs'
        : r.category;
    lines[category] = (lines[category] ?? 0) + signed;
  }
  return {
    account: accountId,
    lines,
    balance: balanceMinor(accountId),
  };
}

/** May `asker` be handed a fresh card on this account — their own, or a house's they buy for? */
async function mayReissueOn(accountId: string, asker: Stuff | null): Promise<boolean> {
  const owner = (await accountByIdImpl(accountId))?.owner ?? "";
  if (!owner || asker === null) return false;
  if (owner === actingActorKey()) return true;
  if (PlayerApi.isAvatarIdentityPath(owner)) return false;
  const house = StuffApi.findByTemplatePath(owner);
  return (isCoffersOwner(owner) || (!!house && MixinApi.isBusiness(house))) && !(await cardDeclines(asker, accountId));
}

/**
 * Issue a fresh payment card linked 1:1 to `accountId`, placed in the
 * acting owner's inventory. The reissue path after a report-lost freeze.
 */
async function issueCardImpl(
  accountId: string,
  capMinor: number,
  holder?: Stuff,
): Promise<Stuff & CredentialWallet> {
  const principal = holder ?? (ExecutionContextApi.getActor() as Stuff | null);
  // ⭐ No holder named means a card RE-issued to whoever asks: only on an
  // account that is theirs, or a house's they buy for.
  if (!holder && !(await mayReissueOn(accountId, principal))) {
    throw new Refusal("house-card-declined");
  }
  const card = await StuffApi.clone<PaymentCard>(TemplatePaths.paymentCard);
  const pay = card.ensureCredential("payment");
  pay.linkAccount(accountId);
  pay.setActiveAccount(accountId);
  pay.setSpendCap(capMinor);
  if (principal && MixinApi.isContainer(principal)) {
    // ⭐ A card is a held good — the move titles it to whoever it is
    // issued to and records where it is, or it is gone at the next restart.
    // ⭐ And it is KEPT on you, not held (size and carrying, the drive's
    // open finding): pockets first. Hands-first put every card in a hand,
    // and a purchasing NPC never puts its house card away — one hand gone
    // for good, so a keeper carried one good at a time and every beat's
    // second `get` was refused.
    // W8: the body places it (else it is set down where they stand), and a
    // carrier puts it away at once — a pocket it fits becomes its home.
    const kept = card as unknown as Stuff & Containable;
    ContainmentApi.move(kept, principal);
    if (MixinApi.isCarrying(principal) && principal.tierOf(kept) === 'hand') principal.stow(kept);
  }
  return card as Stuff & CredentialWallet;
}

/**
 * The sealed conservation chokepoint — the **only** code path that writes a
 * {@link LedgerEntry} or mutates an {@link AccountBalance}. It (1) asserts
 * the structural conservation rule (throws on a breach, regardless of
 * connection); (2) — when connected — writes one row per leg, updates each
 * real account's balance + warm cache, and bumps the supply aggregate on
 * mint/drain.
 *
 * A module-private free function rather than an intra-singleton self-call,
 * which the call-security gate would deny (the caller would be
 * `BankingLogic`, not the `BankingApi` the gate allows) — the `RenownLogic`
 * pattern.
 *
 * Returns the minted `txId` (empty when offline — no rows written) so a
 * consumer's own event chain can reference its money legs (the contract
 * events' `txId` link).
 *
 * ⭐⭐ **Ordered** (money-sweep D1): the whole posting — the floor read, the
 * rows, every account's find-or-create, the supply bump — runs as one
 * section of {@link postings}, keyed by the posting's currency, so no two
 * postings of one currency ever interleave. A caller that must read and
 * post as one step (the perpetual rule, an escrow account's first hold)
 * opens its own section and calls {@link postWithin} inside it.
 *
 * ⭐⭐ `right` is never left out: a door says by what right it takes money out
 * of ground's coffers, or `null`, that it takes none ({@link clearCoffers}).
 */
function postTransaction(
  kind: LedgerKind,
  legs: LedgerLeg[],
  right: CoffersRight | null,
  opts: { locality?: string | null } = {},
): Promise<string> {
  const post = (cleared: Cleared): Promise<string> => postings.run(legs[0]?.currency ?? "", () => postWithin(cleared, opts));
  return right === null ? post(new Cleared(kind, legs, null)) : clearCoffers(kind, legs, right).then(post);
}

/* ─────────── by what right money leaves coffers (alpha-money D5) ─────────── */

/**
 * ⭐ A posting, and the right it was cleared under: the only thing
 * {@link postWithin} takes. `null` claims to take nothing out of any ground's
 * coffers, and is refused there if it does; {@link clearCoffers} alone makes
 * one that says more.
 */
class Cleared {
  constructor(
    readonly kind: LedgerKind,
    readonly legs: LedgerLeg[],
    readonly right: string | null,
  ) {}
}

/** What `legs` do to each real account, all told. */
function netOf(legs: readonly LedgerLeg[]): Map<string, number> {
  const net = new Map<string, number>();
  for (const leg of legs) {
    if (!Account.isSentinel(leg.from)) net.set(leg.from, (net.get(leg.from) ?? 0) - leg.amount);
    if (!Account.isSentinel(leg.to)) net.set(leg.to, (net.get(leg.to) ?? 0) + leg.amount);
  }
  return net;
}

/** The coffers `legs` leave with less in them. A sale that pays its own tax leaves none. */
function drawnFrom(legs: readonly LedgerLeg[]): string[] {
  return [...netOf(legs)].filter(([accountId, delta]) => delta < 0 && isCoffers(accountId)).map(([accountId]) => accountId);
}

/** Who is acting, and how: everything a right may ask about the act. */
interface ActingParty {
  person: Stuff | null;
  isPlayer: boolean;
  /** A command somebody's code typed for them: a brain's, a dialogue's. */
  forced: boolean;
  /** It came in on an access token. */
  agent: boolean;
  /** It began with a line a player's own connection sent. */
  played: boolean;
  /** Whose code is running, for whoever reads the refusal. */
  code: string | null;
}

/**
 * ⭐⭐ **The one read of who is acting** (alpha-money D5), at the act. ⚠ It
 * cannot yet tell a line somebody types from a line of a script they started:
 * both are played. What tells them apart is a field HERE, asked by the rights
 * that care; no door passes who is acting, so no door changes.
 */
function actingParty(): ActingParty {
  const actor = ExecutionContextApi.getActor();
  const person = actor instanceof Stuff ? actor : null;
  return {
    person,
    isPlayer: person !== null && PlayerApi.isAvatarStuff(person),
    forced: ExecutionContextApi.getCommandStack().some((c) => c.forced),
    agent: ExecutionContextApi.getActingAgent() !== null,
    played: person !== null && ExecutionContextApi.captureContinuation()?.played === person,
    code: ExecutionContextApi.getActingCodePath(),
  };
}

/** The Minister's seat — who spends the treasury. */
const MINISTER_OFFICE = "minister-of-finance";

/**
 * ⭐⭐ **The one check on money leaving coffers** (alpha-money D5). A posting
 * that leaves no ground's coffers with less passes, whatever it claims: a
 * company's money is not asked about here. Of the rest, whoever is acting must
 * HAVE the right the door says it posts under. ⛔ One with no right, or that
 * fails, is a `SecurityError`, the backstop: the doors a person knocks at ask
 * this first and word their own no. It posts nothing, so asking is free.
 */
async function clearCoffers(kind: LedgerKind, legs: LedgerLeg[], right: CoffersRight | null): Promise<Cleared> {
  await accountsStanding();
  const drawn = drawnFrom(legs);
  if (drawn.length === 0) return new Cleared(kind, legs, null);
  const party = actingParty();
  for (const accountId of drawn) {
    const why = right === null ? "says by no right" : await lacksRight(right, party, kind, legs, accountId);
    if (why !== null) throw refusedOutOf(accountId, kind, why, party);
  }
  return new Cleared(kind, legs, wordFor(right!, party));
}

/** Why `party` may not take these legs out of `accountId` under `right`, or null when they may. */
async function lacksRight(
  right: CoffersRight,
  party: ActingParty,
  kind: LedgerKind,
  legs: readonly LedgerLeg[],
  accountId: string,
): Promise<string | null> {
  const treasury = partyOf(accountId) === Account.TREASURY_OWNER;
  const out = legs.filter((l) => l.from === accountId && l.to !== accountId);
  switch (right.by) {
    case "holder":
      if (treasury) return "the treasury is the Minister of Finance's to spend";
      if (!party.isPlayer || party.forced || party.agent || !party.played) return "its holder is a person, asking for themselves";
      return HOLDER_LACKS[await holderLacks(party, partyOf(accountId).slice(Account.COFFERS_PREFIX.length)) ?? "nothing"];
    case "minister":
      if (!treasury) return "the Minister of Finance spends the treasury, and no other ground's";
      return (await holdsSeat(party, MINISTER_OFFICE)) ? null : "only the Minister of Finance spends the treasury";
    case "governor":
      if (!treasury) return "what ground keeps is not the reserve's to retire";
      return (await holdsSeat(party, GOVERNOR_OFFICE)) ? null : "only the Governor retires money";
    case "seat": {
      if (party.person === null || !(await buysOn(party.person, accountId))) return "nobody acting holds a seat that buys there";
      for (const leg of out) {
        if (leg.category === "transfer") return "a seat buys stock and posts orders, and never pays a person";
        if (await sellsStock(leg.to)) continue;
        if (leg.category !== "consignment" || !right.good) return "a seat buys stock and posts orders, and never pays a person";
        const most = await worthAsStock(party.person, accountId, right.good);
        if (most === null) return "what somebody is selling is bought only where the place is short of it";
        if ((right.priceMinor ?? Infinity) > most) return "its usual supplier sells it for less";
      }
      return null;
    }
    case "engine": {
      const rule = ENGINE_RULES[right.cause];
      if (rule.treasuryOnly && !treasury) return `'${right.cause}' is paid out of the treasury alone`;
      if (!rule.kinds.includes(kind) || out.some((l) => !rule.categories.includes(l.category ?? "other"))) {
        return `a ${kind} is no '${right.cause}'`;
      }
      if (right.cause === "till" && out.some((l) => !partyOf(l.to).startsWith("till:"))) return "a float goes into a branch's own drawer";
      return rule.within.length === 0 || SecurityApi.isWithin(rule.within) ? null : `'${right.cause}' is not this code's to pay`;
    }
  }
}

/** Does the person acting, and nobody's script or brain, hold `office`? */
async function holdsSeat(party: ActingParty, office: string): Promise<boolean> {
  if (party.person === null || party.forced) return false;
  const { CompactApi } = await import("../../../api/compact");
  return CompactApi.holdsOffice(party.person, office);
}

/** What {@link holderLacks} finds, for the log: the doors word it from a row. */
const HOLDER_LACKS = {
  nothing: null,
  "not-holder": "they do not hold that ground",
  "another-yes": "another member has to say yes",
} as const;

/**
 * Why whoever is acting may not take money out of `extent`'s coffers as its holder, or
 * null (alpha-money D4): whoever the title names, whoever heads the
 * organization it names, or any member of the group it names. ⭐ Where more
 * than one could, another of them has to have said yes: that answer is kept by
 * the ask, which W6 builds, and until it does there is none to read.
 */
async function holderLacks({ person }: ActingParty, extent: string): Promise<"not-holder" | "another-yes" | null> {
  const owner = await ParcelApi.ownerOf(extent);
  const who = person?.getIdentityPath() ?? "";
  const no = "not-holder";
  if (owner === null || person === null || !who) return no;
  if (owner.kind === "player") return owner.templatePath === who ? null : no;
  if (owner.kind === "office") {
    const { CompactApi } = await import("../../../api/compact");
    return (await CompactApi.holdsOffice(person, owner.office)) ? null : no;
  }
  let roll: readonly string[];
  if (owner.kind === "group") {
    roll = await GroupApi.rollOf(owner.path);
    if (!roll.includes(who)) return no;
  } else {
    const head = await StuffApi.singleton<Stuff>(owner.templatePath).catch(() => null); // @quiet an organization that cannot stand has no head to ask
    const authority = head && MixinApi.isOrganization(head) ? head.getAppointingAuthority() : null;
    const { EmploymentApi } = await import("../../../api/employment");
    if (!(await EmploymentApi.holdsAuthority(person, authority))) return no;
    const over = authority?.kind === "committee" ? await ParcelApi.ownerOf(authority.parcel) : null;
    // A committee heads it: all of them do. An office, a seat or a person: one.
    roll = authority?.kind !== "committee" ? [who] : over?.kind === "group" ? await GroupApi.rollOf(over.path) : [];
  }
  return roll.length === 1 ? null : "another-yes";
}

/* ─────────── coffers, by hand (alpha-money W5) ─────────── */

/** The coffers the ground at a path pays from, as its people know them. */
interface Pot extends CoffersView {
  /** What they are called, mid-sentence: the house standing there, else the ground. */
  name: string;
  /** Whether the ground at the path has none of its own, and pays from these. */
  elsewhere: boolean;
}

/**
 * The pot the ground at `path` pays from, or null on ground nobody holds, where
 * nobody is a member. ⭐ They are called by the house there that is paid from
 * them and stands on that ground (*Dave's Bar*), else by the ground itself (*the
 * lounge*). Where the coffers are that house's own, its rooms are no other ground.
 */
async function potAt(path: string): Promise<Pot | null> {
  const view = await coffersOfImpl(path);
  if (view === null) return null;
  const { extent } = view;
  const { EmploymentApi } = await import("../../../api/employment");
  const house = EmploymentApi.operatorsAt(StuffApi.findByTemplatePath<Stuff>(path) ?? null).find(
    (b) => !b.getBanksAt() && `${b.getIdentityPath() ?? ""}/`.startsWith(`${extent}/`),
  );
  const own = ParcelApi.coveringParcelOfSync(path)?.extent === extent || house?.getIdentityPath() === extent;
  return { ...view, name: house ? house.label() : await groundName(extent), elsewhere: !own };
}

/** A piece of ground by name, mid-sentence: the place addressed there, else its zone's name, else its path's last part. */
async function groundName(extent: string): Promise<string> {
  if (extent === Account.TREASURY_OWNER) return "the treasury";
  const leaf = (extent.split("/").pop() ?? extent).replace(/-/g, " ");
  const at = await StuffApi.singleton<Stuff>(extent).catch(() => null); // @quiet ground with no row of its own goes by its path
  if (at === null) return leaf;
  // Only the place that IS this ground, at its zone's own address: a lot is not
  // called by its town's name. Asked awaited first: the register of places stands on use.
  await AddressApi.resolveFor(at);
  const place = at instanceof SpatialZone ? AddressApi.findByAddress(at.getAddress() ?? "") : null;
  if (place !== null) return calledAs(place.getName());
  const own = at instanceof Zone ? at.getName() : at.getPresentation();
  return own === "" ? leaf : calledAs(own);
}

/** A place's name mid-sentence: *The Lounge* describes it, and is *the lounge*; *Market Street* is a name. */
function calledAs(name: string): string {
  const bare = GrammarApi.withoutArticle(name);
  return bare === name.trim() ? bare : GrammarApi.phrase(bare.toLowerCase(), "definite").render();
}

/** May `person` read the coffers of `extent`: is it theirs, or are they one of those who hold it? */
async function readsCoffers(person: Stuff | null, extent: string): Promise<boolean> {
  if (person === null) return false;
  const { CompactApi } = await import("../../../api/compact");
  if (extent === Account.TREASURY_OWNER) return CompactApi.holdsOffice(person, MINISTER_OFFICE);
  const owner = await ParcelApi.ownerOf(extent);
  if (owner?.kind === "player") return owner.templatePath === person.getIdentityPath();
  if (owner?.kind === "office") return CompactApi.holdsOffice(person, owner.office);
  return CompactApi.isCommitteeMember(person, extent);
}

const no = (reason: string, facts: Record<string, string | Stuff> = {}): CoffersRefusal => ({ ok: false, reason, facts });

/** What somebody who is no member of `pot`'s ground reads. */
function notMember(pot: Pot): CoffersRefusal {
  return pot.elsewhere ? no("coffers-elsewhere", { ground: pot.name }) : no("coffers-not-member");
}

/** What `pot` holds, as a line of it says: the number alone. */
function potHolds(pot: Pot): string {
  return Money.of(balanceMinor(pot.accountId), BankingApi.compactCurrency()).renderFigure();
}

/** What a sum was typed as, and what for: both in hand, or why not. */
function askedFor(asked: CoffersAsked): { ok: true; amount: Money; why: string } | CoffersRefusal {
  const currency = BankingApi.compactCurrency();
  const typed = asked.amount.trim();
  const minor = typed === "" ? null : unitsToMinor(Number(typed.replace(/,/g, "")), currency);
  if (minor === null || minor <= 0) return no("reserve-bad-amount", { amount: typed });
  const why = asked.why.trim().replace(/^["'](.*)["']$/, "$1").trim();
  return why === "" ? no("coffers-no-reason") : { ok: true, amount: Money.of(minor, currency), why };
}

/** See {@link BankingApi.coffersPut}. */
async function coffersPutImpl(path: string, asked: CoffersAsked): Promise<CoffersAct> {
  const by = ExecutionContextApi.getActor();
  const pot = await potAt(path);
  if (pot === null) return no("coffers-not-member");
  const sum = askedFor(asked);
  if (!sum.ok) return sum;
  const { amount, why } = sum;
  const key = by instanceof Stuff ? by.getIdentityPath() : null;
  if (!(by instanceof Stuff) || !key) throw new Refusal("no-payer");
  let have = 0;
  let from: string | null = null;
  for (const account of (await accountsOfImpl(key)).sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary))) {
    const held = balanceMinor(account.accountId);
    have = Math.max(have, held);
    if (held >= amount.minor && !(await frozenReasonOf(account.accountId))) {
      from = account.accountId;
      break;
    }
  }
  if (from !== null) {
    await postTransaction("transfer", [legBetween(from, pot.accountId, amount, "transfer", why)], null);
  } else {
    const purse = MixinApi.isContainer(by) ? by : null;
    have = Math.max(have, purse === null ? 0 : cashOnHand(purse, amount.currency));
    // ⭐⭐ The coin is taken first, in one block; a posting that fails gives it back (money-sweep D4).
    const take = purse === null ? null : takeCoin(purse, amount.minor, amount.currency);
    if (take === null) return no("coffers-you-have", { have: Money.of(have, amount.currency).renderFigure() });
    try {
      await postTransaction("deposit", [legBetween(Account.CASH_BRIDGE, pot.accountId, amount, "transfer", why)], null);
    } catch (err) {
      await restoreCoin(take);
      throw err;
    }
    settleTake(take);
  }
  return { ok: true, facts: { amount: amount.renderFigure(), why: GrammarApi.asCause(why), ground: pot.name, holds: potHolds(pot) } };
}

/**
 * See {@link BankingApi.coffersTake} and {@link BankingApi.coffersPay}: out of
 * the coffers, to whoever is asking or to `payee`. Every no is said here, before
 * the ledger's own check ({@link clearCoffers}), which still has the last word.
 */
async function coffersOut(path: string, asked: CoffersAsked, payee: Stuff | null): Promise<CoffersAct> {
  const party = actingParty();
  const { person } = party;
  const pot = await potAt(path);
  if (pot === null) return no("coffers-not-member");
  // The treasury is the Minister's to appropriate, and nobody takes from it as its holder.
  const lacks = pot.extent === Account.TREASURY_OWNER ? "not-holder" : await holderLacks(party, pot.extent);
  if (person === null || lacks === "not-holder") return notMember(pot);
  const sum = askedFor(asked);
  if (!sum.ok) return sum;
  const { amount, why } = sum;
  const short = (): CoffersRefusal => no("coffers-hold", { ground: pot.name, holds: potHolds(pot) });
  if (balanceMinor(pot.accountId) < amount.minor) return short();
  if (lacks === "another-yes") return no("coffers-another-yes");
  const to = payee ?? person;
  const account = await receivingAccountOfImpl(to.getIdentityPath() ?? "");
  const leg = legBetween(pot.accountId, account ?? Account.CASH_BRIDGE, amount, "transfer", why, to.getIdentityPath());
  try {
    if (account !== null) {
      await postTransaction("transfer", [leg], { by: "holder", ask: null });
      touchEstateOfAccount(account);
    } else {
      const here = to === person || (MixinApi.isContainable(to) && MixinApi.isContainable(person) && to.getContainer() === person.getContainer());
      if (!here || !MixinApi.isContainer(to)) return no("coffers-no-bank", { payee: to });
      await payOutCoin(to, amount, "withdraw", [leg], { by: "holder", ask: null });
    }
  } catch (err) {
    // Spent by somebody else since it was read: the same answer, with what there is now.
    if (err instanceof Refusal && err.reason === "insufficient-funds") return short();
    throw err;
  }
  return {
    ok: true,
    facts: { ...(payee === null ? {} : { payee }), amount: amount.renderFigure(), why: GrammarApi.asCause(why), ground: pot.name, holds: potHolds(pot) },
  };
}

/** What a category is called when its money came straight back. */
const BACK_WORDS: Partial<Record<PnlCategory, string>> = {
  piecework: "wages",
  sales: "stock",
  terms: "stock",
  consignment: "stock",
};

/** See {@link BankingApi.coffersBook}. */
async function coffersBookImpl(path: string, span: "today" | "all"): Promise<CoffersBook | CoffersRefusal> {
  const pot = await potAt(path);
  if (pot === null) return no("coffers-not-member");
  const actor = ExecutionContextApi.getActor();
  if (!(await readsCoffers(actor instanceof Stuff ? actor : null, pot.extent))) return notMember(pot);
  const today = Math.floor(WorldClockApi.getNow().rawValue() / SECONDS_PER_GAME_DAY) * SECONDS_PER_GAME_DAY;
  const rows = (await entriesForImpl(pot.accountId, span === "today" ? today : null)).sort(
    (a, b) => (a.realAt || 0) - (b.realAt || 0) || (a.at || 0) - (b.at || 0),
  );
  const back = rows.filter((r) => r.cameStraightBack());
  const figure = (minor: number): string => Money.of(minor, BankingApi.compactCurrency()).renderFigure();
  const lines: CoffersLine[] = [];
  // ⭐ A shift is one line on the day's page, whatever hours it was set aside by:
  // what it has taken so far. The book has each of them.
  const shifts = new Map<string, { line: CoffersLine; minor: number }>();
  for (const r of span === "today" ? rows.filter((row) => !row.cameStraightBack()) : rows) {
    const delta = r.deltaFor(pot.accountId);
    const far = delta > 0 ? r.fromParty : r.toParty;
    const line: CoffersLine = {
      at: r.at,
      who: await partyWords(far || (r.actor === "system" ? "" : r.actor)),
      why: r.category === "wages" ? "a shift" : (await r.memoFor(pot.accountId, "book")) || r.category,
      amount: r.cameStraightBack() ? figure(r.amount) : `${delta > 0 ? "+" : ""}${figure(delta)}`,
      act: r.actId,
    };
    const shift = span === "today" && workerHeldFor(far) !== null ? `${far} ${r.memo}` : null;
    const begun = shift === null ? undefined : shifts.get(shift);
    if (begun) {
      begun.minor += delta;
      begun.line.amount = figure(begun.minor);
      continue;
    }
    if (shift !== null) shifts.set(shift, { line, minor: delta });
    lines.push(line);
  }
  return {
    ok: true,
    ground: pot.name,
    elsewhere: pot.elsewhere,
    holds: Money.of(balanceMinor(pot.accountId), BankingApi.compactCurrency()),
    lines,
    back: {
      amount: back.length === 0 ? "" : figure(back.reduce((n, r) => n + r.amount, 0)),
      for: [...new Set(back.map((r) => BACK_WORDS[r.category] ?? r.category))],
    },
  };
}

/** Whoever was at the other end of a line, by name; `''` when nobody was. */
async function partyWords(party: string): Promise<string> {
  if (party === "") return "";
  const worker = workerHeldFor(party);
  if (worker !== null) return partyWords(worker);
  if (isCoffersOwner(party)) return groundName(party.replace(Account.COFFERS_PREFIX, ""));
  if (!party.startsWith("/")) return "";
  const leaf = party.slice(party.lastIndexOf("/") + 1);
  if (PlayerApi.isAvatarIdentityPath(party)) return (await PlayerApi.nameInFullOf(leaf)) ?? "";
  const at = StuffApi.findByIdentityPath(party)[0] ?? (await StuffApi.singleton<Stuff>(party).catch(() => null)); // @quiet somebody who is gone goes by their path
  if (at === null) return leaf.replace(/-/g, " ");
  if (MixinApi.isOrganization(at)) return at.label();
  return MixinApi.isNamed(at) ? at.getNameInFull() || at.getPresentation() : at.getPresentation();
}

/**
 * ⭐ The most a seat of `person`'s may pay out of `accountId` for a good
 * somebody is selling there (alpha-money W5): the usual supplier's price, for a
 * line their house is short of. ⚠ The owner has still to say so; this is the one rule.
 */
async function worthAsStock(person: Stuff, accountId: string, good: Stuff): Promise<number | null> {
  let most: number | null = null;
  for (const house of await housesPaidFrom(person, accountId)) {
    const worth = await house.stockWorth(good);
    if (worth !== null) most = Math.max(most ?? 0, worth);
  }
  return most;
}

/** Does stock or work bought with a place's money go to `accountId`: a house, other coffers, a job's stake? Never a person, never coin. */
async function sellsStock(accountId: string): Promise<boolean> {
  if (Account.isSentinel(accountId)) return false;
  if (Account.isEscrowAccount(accountId) || isCoffers(accountId)) return true;
  const owner = partyOf(accountId);
  if (!owner || PlayerApi.isAvatarIdentityPath(owner)) return false;
  if (owner.startsWith("corpo:")) return true;
  const live = StuffApi.findByIdentityPath(owner)[0] ?? (await StuffApi.singleton<Stuff>(owner).catch(() => null)); // @quiet an owner that cannot stand is no house
  return live !== null && MixinApi.isBusiness(live);
}

/** The refusal, told to whoever keeps the ground as well: one of its own people reads no error. */
function refusedOutOf(accountId: string, kind: LedgerKind, why: string, party: ActingParty): SecurityError {
  const ground = partyOf(accountId).replace(Account.COFFERS_PREFIX, "");
  const who = party.person?.getIdentityPath() ?? "the system";
  const message = `a ${kind} out of the coffers of '${ground}' was refused: ${why} (${who}${party.code ? `, in ${party.code}` : ""})`;
  // Never waited for: this may be thrown inside the ledger's section.
  void import("../../../api/diagnostics")
    .then(({ DiagnosticApi }) => DiagnosticApi.record({ path: ground, channel: "call-security", severity: "warning", message }))
    .catch((err: unknown) => console.warn(`BankingLogic: no diagnostic for a refusal at '${ground}':`, err));
  return new SecurityError(`BankingLogic: ${message}`, { methodName: kind, policyName: "CoffersRight" });
}

/** The right as a row keeps it: whose, for what, and that a hand did not type it. */
function wordFor(right: CoffersRight, party: ActingParty): string {
  if (right.by === "engine") return `engine:${right.cause}`;
  const how = party.agent ? " by token" : party.forced ? " unprompted" : "";
  return (right.by === "seat" ? `seat:${right.duty}` : right.by) + how;
}

/** What a row says of its own leg. */
function rightOn(leg: LedgerLeg, cleared: Cleared): string {
  if (leg.from === leg.to) return RETURNED_RIGHT;
  if (!isCoffers(leg.from)) return "";
  return cleared.right ?? (leg.category === "tax" ? SALES_TAX_RIGHT : "");
}

/**
 * ⭐⭐ **The ledger's order** (money-sweep D1) — one section per currency.
 *
 * Every posting runs inside `postings.run(currency, …)`, so the floor reads
 * a cache no other posting is mid-way through changing, an account's or the
 * supply's first row is created exactly once, and the cache equals the
 * ledger's replay. Per currency, not per account: a posting's legs share one
 * currency (the no-crossing rule), a per-account scheme would need lock
 * ordering across legs, and conservation is already one domain per currency.
 * In process, not a Mongo `$inc`: the world is one process and this is the
 * single writer, and an atomic store write would bypass the persistence
 * manager's save hooks.
 *
 * ⚠ Innermost, always: a section here never awaits another queue, and never
 * calls {@link postTransaction} (it would wait on itself) — it calls
 * {@link postWithin}.
 *
 * ⭐ **An owner's accounts are opened in it too, one at a time** ({@link inOpeningTurn}).
 */
const postings = new SerialQueue();

/**
 * ⭐ `open` in the owner's turn. Whether they have an account is read, and their first
 * is written, across an await: a house whose whole roster stands up at boot is asked
 * for its account by each hand at once, and opened one for each, with its money in one
 * and a purchasing hand's card on another. ⚠ It posts nothing, and never enters itself.
 */
function inOpeningTurn(owner: string, open: () => Promise<string>): Promise<string> {
  return postings.run(`opening:${owner}`, open);
}

/**
 * The body of a posting — ONLY ever called inside a {@link postings} section
 * for the legs' currency (by {@link postTransaction}, or by a caller that
 * holds the section already). See {@link postTransaction}.
 */
async function postWithin(
  cleared: Cleared,
  opts: { locality?: string | null } = {},
): Promise<string> {
  const { kind, legs } = cleared;
  // Conservation is asserted FIRST — a malformed posting throws with or
  // without a DB connection (the contract violation is the same offline).
  BankTransaction.assertConserving(kind, legs);
  // Inside the currency's section, so nothing posts between this and the reads.
  await accountsStanding();

  // ⚠⚠ The ENDPOINT CHECK — the impure half of the no-crossing invariant.
  //
  // assertConserving proves the legs agree with each other; this proves they
  // agree with the ACCOUNTS they touch. Without it a same-currency pair of
  // legs could still move zorkmids into a scrip account, which is an
  // invisible mint by a different door.
  //
  // Reads the tracked index only — never an await per endpoint. A cost on the
  // posting path is a cost someone eventually removes, and this check must
  // never be the thing that gets removed. An account the cache has never seen
  // is NEW (applyDelta is about to create it), so an empty currency adopts
  // the leg's rather than failing.
  for (const leg of legs) {
    for (const endpoint of [leg.from, leg.to]) {
      if (Account.isSentinel(endpoint)) continue;
      const held = accountEntry(endpoint)?.currency;
      if (held && held !== leg.currency) {
        throw new Error(
          `BankingLogic.postTransaction: account '${endpoint}' is denominated ` +
            `in ${held} but the leg is in ${leg.currency} — a leg may never ` +
            `cross currencies (permanent invariant)`,
        );
      }
    }
  }
  // ⭐ Only a piece of ground's coffers pay themselves (alpha-money D7).
  for (const leg of legs) {
    if (leg.from === leg.to && !isCoffers(leg.from)) {
      throw new Error(`BankingLogic.postTransaction: '${leg.from}' is no ground's coffers, and cannot pay itself`);
    }
    // A wage or a supper comes straight back; a gift of the place's money is a gift, whoever it is to.
    if (leg.from === leg.to && leg.category === "transfer") {
      throw refusedOutOf(leg.from, kind, "a seat buys stock and posts orders, and never pays a person", actingParty());
    }
  }
  // ⛔ And nothing leaves them that {@link clearCoffers} has not cleared.
  const drawn = cleared.right === null ? drawnFrom(legs) : [];
  if (drawn.length > 0) throw refusedOutOf(drawn[0]!, kind, "says by no right", actingParty());
  if (!active()) return "";

  // ⭐⭐ THE FLOOR (economic bootstrap D3) — structural, at the chokepoint.
  //
  // No real account goes below zero. Every posting's net effect per
  // paying account is projected against the warmed cache (the circle
  // overlay included) BEFORE any row is written, and a posting that would
  // take one under is refused whole. A wage the house cannot cover is a
  // loan naming a creditor or a refusal the proprietor reads — never a
  // balance driven red against nobody. Callers that refuse gracefully
  // (`settle`, `payDraw`, `payWage`, `disburse`) keep doing so upstream;
  // this is the backstop nothing gets around.
  for (const [accountId, delta] of netOf(legs)) {
    if (delta >= 0) continue;
    const held = balanceMinor(accountId);
    if (held + delta < 0) {
      // A lost race reads like any short balance (money-sweep D1): worded.
      throw new Refusal(
        "insufficient-funds",
        { amount: Money.of(-delta, legs[0]!.currency).render() },
        {
          message:
            `BankingLogic.postTransaction: account '${accountId}' holds ${held} and ` +
            `the posting takes ${-delta} — no account goes below zero (the floor)`,
        },
      );
    }
  }

  // ⭐ What the payers held BEFORE this posting (tropes D6) — read off the
  // same warmed cache the floor just read, once per paying account.
  const heldBefore = new Map<string, number>();
  for (const leg of legs) {
    if (!Account.isSentinel(leg.from) && !heldBefore.has(leg.from)) {
      heldBefore.set(leg.from, balanceMinor(leg.from));
    }
  }
  const act = ExecutionContextApi.getCurrentAct();

  const at = WorldClockApi.getNow().rawValue();
  const realAt = Date.now();
  const actor = actingActorKey();
  const txId = `tx-${realAt.toString(36)}-${(txSeq++).toString(36)}`;
  const locality = opts.locality ?? null;

  // Sandbox: a circle transaction writes its (stamped) ledger rows but
  // NEVER touches the field caches — deltas ride the per-scope overlay
  // instead, and the field supply headline provably excludes them.
  const circleScope = currentCircleScope();

  for (const leg of legs) {
    const row = new LedgerEntry();
    row.kind = kind;
    row.fromAccount = leg.from;
    row.toAccount = leg.to;
    row.amount = leg.amount;
    row.currency = leg.currency;
    row.memo = leg.memo ?? "";
    row.category = leg.category ?? defaultCategory(kind);
    row.actor = actor;
    row.locality = locality;
    row.txId = txId;
    row.at = at;
    row.realAt = realAt;
    row.actId = act?.actId ?? "";
    row.causeId = act?.causeId ?? null;
    row.fromParty = partyOf(leg.from);
    row.toParty = leg.toParty ?? partyOf(leg.to);
    row.heldBefore = heldBefore.get(leg.from) ?? 0;
    row.right = rightOn(leg, cleared);
    await row.save();
    // Out and straight back (alpha-money D7): the line is the whole of it.
    if (leg.from === leg.to) continue;

    if (circleScope !== null) {
      if (!Account.isSentinel(leg.from)) {
        bumpScopedBalance(circleScope, leg.from, -leg.amount);
      }
      if (!Account.isSentinel(leg.to)) {
        bumpScopedBalance(circleScope, leg.to, leg.amount);
      }
      continue;
    }
    if (!Account.isSentinel(leg.from)) {
      await applyDelta(leg.from, -leg.amount, leg.currency);
    }
    if (!Account.isSentinel(leg.to)) {
      await applyDelta(leg.to, leg.amount, leg.currency);
    }
  }

  if (circleScope === null) {
    const { currency, minted, drained, lanes } = BankTransaction.supplyDelta(
      kind,
      legs,
    );
    if (minted !== 0 || drained !== 0) {
      await bumpSupply(currency, minted, drained, lanes);
    }
  }
  return txId;
}

/** The default P&L category for a kind when a leg doesn't override it. */
function defaultCategory(kind: LedgerKind): PnlCategory {
  switch (kind) {
    case "mint":
      return "subsidy";
    case "deposit":
      return "deposit";
    case "withdraw":
      return "withdraw";
    case "wage":
      return "wages";
    case "tax":
      return "tax";
    case "escrow-hold":
    case "escrow-release":
    case "escrow-revert":
      return "escrow";
    case "draw":
      return "draw";
    case "advance":
      return "advance";
    case "repayment":
      return "repayment";
    case "appropriation":
      return "appropriation";
    case "escheat":
      return "escheat";
    default:
      return "other";
  }
}

/**
 * Find-or-create a real account's row, apply a signed delta, keep the cache.
 * Exact only inside the posting's {@link postings} section (first touch).
 */
async function applyDelta(
  accountId: string,
  delta: number,
  currency: string,
): Promise<void> {
  const [existing] = await AccountBalance.find<AccountBalance>({ accountId });
  const row = existing ?? new AccountBalance();
  if (!existing) row.accountId = accountId;
  // A row created inside the transaction adopts the leg's currency; an
  // existing one keeps its own (the endpoint check already proved they agree).
  if (!row.currency) row.currency = currency;
  row.balance += delta;
  await saveAccount(row, true);
}

/**
 * Find-or-create **this currency's** supply row, add the deltas, keep the
 * mirror. Conservation is N independent domains — one row per currency.
 *
 * ⚠⚠ Read-modify-write across an `await`: it is exact only because it runs
 * inside the posting's {@link postings} section. Before that section existed
 * nine businesses opening at one boot posted nine concurrent mints and left
 * six `bank_supply` rows for one currency (#209).
 */
async function bumpSupply(
  currency: string,
  minted: number,
  drained: number,
  lanes: Record<string, { minted: number; drained: number }> = {},
): Promise<void> {
  const [existing] = await SupplyAggregate.find<SupplyAggregate>({
    currency,
  });
  const row = existing ?? new SupplyAggregate();
  if (!existing) row.currency = currency;
  row.minted += minted;
  row.drained += drained;
  const perLane = { ...(row.lanes ?? {}) };
  for (const [category, delta] of Object.entries(lanes)) {
    const cur = perLane[category] ?? { minted: 0, drained: 0 };
    perLane[category] = { minted: cur.minted + delta.minted, drained: cur.drained + delta.drained };
  }
  row.lanes = perLane;
  await row.save();
  await SupplyAggregate.warm();
}

/** All ledger rows touching `accountId` on either side (dedup by `_id`), from game second `sinceS` on. */
async function entriesForImpl(accountId: string, sinceS: number | null = null): Promise<LedgerEntry[]> {
  if (!active()) return [];
  const since = sinceS === null ? {} : { at: { $gte: sinceS } };
  const out = await LedgerEntry.find<LedgerEntry>({ fromAccount: accountId, ...since });
  const incoming = await LedgerEntry.find<LedgerEntry>({ toAccount: accountId, ...since });
  const seen = new Set(out.map((r) => r._id));
  for (const r of incoming) if (!seen.has(r._id)) out.push(r);
  return out;
}

/** Seconds in a game day — the day a leg's game-time `at` falls in. */
const SECONDS_PER_GAME_DAY = 86_400;

/**
 * The account's `category` legs on the game day of its latest one, oldest
 * first (wall clock, then game clock) — a settle's legs.
 */
async function latestDayOfImpl(accountId: string, category: PnlCategory): Promise<LedgerEntry[]> {
  const legs = (await entriesForImpl(accountId)).filter((r) => r.category === category);
  if (legs.length === 0) return [];
  const dayOf = (r: LedgerEntry): number => Math.floor((r.at || 0) / SECONDS_PER_GAME_DAY);
  const latest = Math.max(...legs.map(dayOf));
  return legs
    .filter((r) => dayOf(r) === latest)
    .sort((a, b) => (a.realAt || 0) - (b.realAt || 0) || (a.at || 0) - (b.at || 0));
}

/** Replay the ledger for `accountId` into a balance (the audit read). */
async function rebuildBalanceImpl(accountId: string): Promise<number> {
  const rows = await entriesForImpl(accountId);
  let balance = 0;
  for (const r of rows) {
    balance += r.deltaFor(accountId);
  }
  return balance;
}

/** Rebuild the supply aggregate by a full ledger scan (the audit/repair). */
async function recomputeSupplyImpl(): Promise<void> {
  if (!active()) return;
  const rows = await LedgerEntry.find<LedgerEntry>({});
  // Group the full scan by currency: conservation is N independent domains,
  // so the rebuild produces one row per currency, not one headline.
  const totals = new Map<string, { minted: number; drained: number; lanes: Record<string, { minted: number; drained: number }> }>();
  for (const r of rows) {
    if (r.kind !== "mint" && r.kind !== "drain") continue;
    const currency = r.currency;
    if (!currency) {
      throw new Error(
        `BankingLogic.recomputeSupply: ledger row ${r.txId} has no currency ` +
          `— migrate before rebuilding ` +
          `(packages/server/scripts/migrate-currency.ts --apply)`,
      );
    }
    const seen = totals.get(currency) ?? { minted: 0, drained: 0, lanes: {} };
    const lane = seen.lanes[r.category] ?? { minted: 0, drained: 0 };
    if (r.kind === "mint") {
      seen.minted += r.amount;
      lane.minted += r.amount;
    } else {
      seen.drained += r.amount;
      lane.drained += r.amount;
    }
    seen.lanes[r.category] = lane;
    totals.set(currency, seen);
  }
  const existing = await SupplyAggregate.find<SupplyAggregate>({});
  const byCurrency = new Map(existing.map((r) => [r.currency, r]));
  for (const [currency, { minted, drained, lanes }] of totals) {
    const row = byCurrency.get(currency) ?? new SupplyAggregate();
    row.currency = currency;
    row.minted = minted;
    row.drained = drained;
    row.lanes = lanes;
    await row.save();
  }
  await SupplyAggregate.warm();
}

/**
 * BankingLogic — the hot-reloadable logic singleton behind
 * {@link BankingApi}.
 *
 * Lives at `/platform/idea/api/banking` (a stateless `Stuff` singleton, no backing
 * `Template`); `BankingApi`'s public statics forward here via
 * `StuffApi.singletonSync`. The conservation chokepoint
 * ({@link postTransaction}) and all sub-logic are module-private free
 * functions, so there are no intra-singleton `this.x()` calls to trip the
 * gate. Each public method carries the `FromModule` gate; nothing outside
 * this module constructs a {@link LedgerEntry} or mutates an
 * {@link AccountBalance}.
 *
 * @internal
 */
@Unshadowable
export class BankingLogic extends ApiLogic {
  /**
   * ⭐ **The accounts, by id** (sweep-2 K7): each one's balance, currency and
   * standing, so a balance and a payer are read without a round trip. ⚠ The
   * LEDGER is the truth: this indexes the `bank_accounts` rows a posting
   * writes, and replaying `bank_ledger` reproduces every balance here.
   * Written by {@link saveAccount} after each row's save, dropped when a row
   * is deleted (an escrow closed), read again after the nightly wipe.
   */
  static readonly ACCOUNTS: TrackedDeclaration<string, AccountEntry> = {
    name: "banking.accounts",
    storage: "values",
    feed: { kind: "written" },
    lifetime: "relation",
    async rebuild() {
      return (await AccountBalance.find<AccountBalance>({}))
        .map(mustHaveCurrency)
        .map((r) => ({
          key: r.accountId,
          value: { balance: r.balance, currency: r.currency, row: r.meta() },
        }));
    },
    readers: BankingLogicOnly,
    writers: BankingLogicOnly,
  };

  /**
   * The same accounts by who holds them — `o:<owner>`, `ob:<owner>|<bank>`,
   * and `''` for all of them (the conservation audit sums every one).
   */
  static readonly ACCOUNTS_BY_OWNER: TrackedDeclaration<string> = {
    name: "banking.accountsByOwner",
    storage: "index",
    feed: { kind: "written" },
    lifetime: "relation",
    async rebuild() {
      return (await AccountBalance.find<AccountBalance>({})).map((r) => ({
        member: r.accountId,
        keys: keysOfAccount(r),
      }));
    },
    readers: BankingLogicOnly,
    writers: BankingLogicOnly,
  };

  /**
   * ⭐ **The branches standing, by institution** (sweep-2 K6) — kept current by the
   * counters themselves: one standing up, going, or changing whose it is.
   */
  static readonly BRANCHES: TrackedDeclaration<Stuff> = {
    name: "banking.branches",
    storage: "index",
    feed: {
      kind: "derived",
      from: Mixins.Bank,
      reads: ["BankMixin.bank", "BankMixin.corpoKey"],
      keysOf: (branch) => {
        const bank = MixinApi.isBank(branch) ? branch.getBank() : "";
        return bank === "" ? [] : [bank];
      },
    },
    lifetime: "live",
    rebuild: () => StuffApi.findByMixin(Mixins.Bank).map((member) => ({ member })),
    readers: BankingLogicOnly,
  };

  /**
   * The custodian restamp, run from `CentralBank.onCreate`: it stands the
   * account indexes up first (a currency-less row stops the boot there). Idempotent — a cache-field fill over legacy
   * `bank_accounts` rows; no money moves.
   */
  @CallSecurity(BankingBootCallers)
  public async restampCustodians(): Promise<void> {
    await restampCustodiansImpl();
  }

  /** See {@link BankingApi.branchOf}. */
  @CallSecurity(BankingApiCallers)
  public branchOf(bank: string): (Stuff & Bank) | null {
    return branchOfImpl(bank);
  }

  /** See {@link BankingApi.mint}. */
  @CallSecurity(BankingApiCallers)
  public async mint(
    toAccountId: string,
    amount: Money,
    memo = "",
    category: PnlCategory = "float",
  ): Promise<void> {
    SecurityApi.assertNotFromEval("BankingApi.mint", 'reserve override <amount> to <target> "<reason>"');
    await postTransaction("mint", [
      {
      currency: amount.currency,
        from: Account.ISSUANCE,
        to: toAccountId,
        amount: amount.minor,
        memo,
        category,
      },
    ], null);
  }

  /**
   * See {@link BankingApi.recordShrinkage}. One `drain` leg from the cash
   * bridge to issuance, enqueued in the ledger's order (the coin's destruct
   * is synchronous and cannot wait for it).
   */
  @CallSecurity(BankingApiCallers)
  public recordShrinkage(currency: string, minor: number, where: string): void {
    if (!Number.isInteger(minor) || minor <= 0) return;
    void postTransaction("drain", [
      {
        currency,
        from: Account.CASH_BRIDGE,
        to: Account.ISSUANCE,
        amount: minor,
        category: "shrinkage",
        memo: where ? `destroyed coin, at ${where}` : "destroyed coin",
      },
    ], null).catch((err: unknown) => {
      // Loud, never swallowed: the boot audit's residual is where a write-off
      // that never posted shows up.
      console.error(
        `BankingLogic.recordShrinkage: the write-off of ${Money.of(minor, currency).render()} ` +
          `(${where || "nowhere"}) did not post: ${String(err)}`,
      );
    });
  }

  /** See {@link BankingApi.drain}. */
  @CallSecurity(BankingApiCallers)
  public async drain(
    fromAccountId: string,
    amount: Money,
    memo = "",
    category: PnlCategory = "other",
  ): Promise<void> {
    SecurityApi.assertNotFromEval("BankingApi.drain", 'reserve retire <amount> from <target> "<reason>"');
    if (
      active() &&
      balanceMinor(fromAccountId) < amount.minor
    ) {
      throw new Error(
        `BankingLogic.drain: ${fromAccountId} holds less than ${amount.render()}`,
      );
    }
    await postTransaction("drain", [
      {
        from: fromAccountId,
        to: Account.ISSUANCE,
        amount: amount.minor,
        currency: amount.currency,
        memo,
        category,
      },
    ], { by: "engine", cause: "utility" });
  }

  /** See {@link BankingApi.advance}. */
  @CallSecurity(BankingApiCallers)
  public async advance(
    fromAccountId: string,
    toAccountId: string,
    amount: Money,
    memo: string,
  ): Promise<string> {
    return advanceImpl(fromAccountId, toAccountId, amount, memo);
  }

  /** See {@link BankingApi.escheat}. */
  @CallSecurity(BankingApiCallers)
  public async escheat(
    fromAccountId: string,
    amount: Money,
    category: "escheat" | "recovery",
    memo: string,
  ): Promise<string> {
    return escheatImpl(fromAccountId, amount, category, memo);
  }

  /** See {@link BankingApi.reclaim}. */
  @CallSecurity(BankingApiCallers)
  public async reclaim(toAccountId: string, amount: Money, memo: string): Promise<string> {
    return reclaimImpl(toAccountId, amount, memo);
  }

  /** See {@link BankingApi.payTerms}. */
  @CallSecurity(BankingApiCallers)
  public async payTerms(
    shopAccountId: string,
    supplierAccountId: string,
    amount: Money,
    memo: string,
    category: "terms" | "utility" = "terms",
    payeeKey?: string,
  ): Promise<string> {
    return payTermsImpl(shopAccountId, supplierAccountId, amount, memo, category, payeeKey);
  }

  /** See {@link BankingApi._clearsForTesting}. */
  @CallSecurity(BankingApiCallers)
  public async _clearsForTesting(right: CoffersRight, from: string, to: string, amount: Money): Promise<string> {
    const legs = [legBetween(from, to, amount, "other", "")];
    return (await clearCoffers("transfer", legs, right)).right ?? "";
  }

  /** See {@link BankingApi.standingAccountOf}. */
  @CallSecurity(BankingApiCallers)
  public async standingAccountOf(key: string): Promise<string | null> {
    return standingAccountOfImpl(key);
  }

  /** See {@link BankingApi.receivingAccountOf}. */
  @CallSecurity(BankingApiCallers)
  public async receivingAccountOf(key: string, at?: string): Promise<string | null> {
    return receivingAccountOfImpl(key, at);
  }

  /** See {@link BankingApi.coffersBook}. */
  @CallSecurity(BankingApiCallers)
  public async coffersBook(path: string, span: "today" | "all"): Promise<CoffersBook | CoffersRefusal> {
    return coffersBookImpl(path, span);
  }

  /** See {@link BankingApi.coffersPut}. */
  @CallSecurity(BankingApiCallers)
  public async coffersPut(path: string, asked: CoffersAsked): Promise<CoffersAct> {
    SecurityApi.assertNotFromEval("BankingApi.coffersPut", 'coffers put <amount> "<why>"');
    return coffersPutImpl(path, asked);
  }

  /** See {@link BankingApi.coffersTake}. */
  @CallSecurity(BankingApiCallers)
  public async coffersTake(path: string, asked: CoffersAsked): Promise<CoffersAct> {
    SecurityApi.assertNotFromEval("BankingApi.coffersTake", 'coffers take <amount> "<why>"');
    return coffersOut(path, asked, null);
  }

  /** See {@link BankingApi.coffersPay}. */
  @CallSecurity(BankingApiCallers)
  public async coffersPay(path: string, payee: Stuff, asked: CoffersAsked): Promise<CoffersAct> {
    SecurityApi.assertNotFromEval("BankingApi.coffersPay", 'coffers pay <person> <amount> "<why>"');
    return coffersOut(path, asked, payee);
  }

  /** See {@link BankingApi.coffersOf}. */
  @CallSecurity(BankingApiCallers)
  public async coffersOf(path: string): Promise<CoffersView | null> {
    return coffersOfImpl(path);
  }

  /** See {@link BankingApi.treasuryAccountId}. */
  @CallSecurity(BankingApiCallers)
  public async treasuryAccountId(currency: string): Promise<string> {
    return treasuryAccountIdImpl(currency);
  }

  /** See {@link BankingApi.reconcilePerpetual}. */
  @CallSecurity(BankingApiCallers)
  public async reconcilePerpetual(currency: string): Promise<PerpetualReconcile> {
    return reconcilePerpetualImpl(currency);
  }

  /** See {@link BankingApi.windowAdvance}. */
  @CallSecurity(BankingApiCallers)
  public async windowAdvance(
    bankAccountId: string,
    amount: Money,
    contractId: string,
  ): Promise<void> {
    SecurityApi.assertNotFromEval("BankingApi.windowAdvance", "a bank's secured loan (the contract face)");
    return windowAdvanceImpl(bankAccountId, amount, contractId);
  }

  /** See {@link BankingApi.windowRepay}. */
  @CallSecurity(BankingApiCallers)
  public async windowRepay(
    bankAccountId: string,
    amount: Money,
    contractId: string,
  ): Promise<number> {
    SecurityApi.assertNotFromEval("BankingApi.windowRepay", "the borrower's repayment (the contract face)");
    return windowRepayImpl(bankAccountId, amount, contractId);
  }

  /** See {@link BankingApi.override}. */
  @CallSecurity(BankingApiCallers)
  public async override(
    toAccountId: string,
    amount: Money,
    reason: string,
  ): Promise<string | null> {
    SecurityApi.assertNotFromEval("BankingApi.override", 'reserve override <amount> to <target> "<reason>"');
    await assertGovernorSeat("override", true);
    return overrideImpl(toAccountId, amount, reason);
  }

  /** See {@link BankingApi.retire}. */
  @CallSecurity(BankingApiCallers)
  public async retire(
    fromAccountId: string,
    amount: Money,
    reason: string,
  ): Promise<void> {
    SecurityApi.assertNotFromEval("BankingApi.retire", 'reserve retire <amount> from <target> "<reason>"');
    await assertGovernorSeat("retire", false);
    return retireImpl(fromAccountId, amount, reason);
  }

  /** See {@link BankingApi.appropriate}. */
  @CallSecurity(BankingApiCallers)
  public async appropriate(
    toOwnerKey: string,
    amount: Money,
    memo: string,
    opts?: { from?: string },
  ): Promise<string | null> {
    return appropriateImpl(toOwnerKey, amount, memo, opts);
  }

  /** See {@link BankingApi.disburse}. */
  @CallSecurity(BankingApiCallers)
  public async disburse(
    accountId: string,
    into: Stuff & Container,
    amount: Money,
    category: PnlCategory,
  ): Promise<Stuff> {
    return disburseImpl(accountId, into, amount, category);
  }

  /** See {@link BankingApi.priceIndex}. */
  @CallSecurity(BankingApiCallers)
  public priceIndex(): Promise<PriceIndex> {
    return priceIndexImpl();
  }

  /** See {@link BankingApi.reserveDashboard}. */
  @CallSecurity(BankingApiCallers)
  public async reserveDashboard(currency: string): Promise<ReserveDashboard> {
    return reserveDashboardImpl(currency);
  }

  /** See {@link BankingApi.balanceOf}. Sync warm read. */
  @CallSecurity(BankingApiCallers)
  public balanceOf(accountId: string): Money {
    // ⭐ A PERSON's balance is theirs (privacy-holes D7): stays sync, so it
    // asks only the two sync legs. An institution's reads as before, and the
    // account lookups (which account to pay) are untouched.
    const owner = partyOf(accountId);
    if (PlayerApi.isAvatarIdentityPath(owner)) {
      AccessApi.requireReader([owner], "accounts-not-yours");
    }
    return Money.of(balanceMinor(accountId), BankingApi.compactCurrency());
  }

  /** See {@link BankingApi.discardScopeOverlay}. */
  @CallSecurity(BankingApiCallers)
  public discardScopeOverlay(scope: string): void {
    scopedBalanceOverlay.delete(scope);
  }

  /** See {@link BankingApi.moneySupply}. Sync warm read, per currency. */
  @CallSecurity(BankingApiCallers)
  public moneySupply(currency: string): Money {
    return Money.of(SupplyAggregate.cachedSupply(currency), currency);
  }

  /** See {@link BankingApi.entriesFor}. */
  @CallSecurity(BankingApiCallers)
  public async entriesFor(accountId: string): Promise<LedgerEntry[]> {
    await requireBooksReader([await ownerOfAccount(accountId)]);
    return entriesForImpl(accountId);
  }

  /** See {@link BankingApi.latestDayOf}. */
  @CallSecurity(BankingApiCallers)
  public async latestDayOf(accountId: string, category: PnlCategory): Promise<LedgerEntry[]> {
    await requireBooksReader([await ownerOfAccount(accountId)]);
    return latestDayOfImpl(accountId, category);
  }

  /** See {@link BankingApi.rebuildBalance}. */
  @CallSecurity(BankingApiCallers)
  public async rebuildBalance(accountId: string): Promise<Money> {
    return Money.of(await rebuildBalanceImpl(accountId), BankingApi.compactCurrency());
  }

  /** See {@link BankingApi.recomputeSupply}. */
  @CallSecurity(BankingApiCallers)
  public async recomputeSupply(): Promise<void> {
    return recomputeSupplyImpl();
  }

  /** See {@link BankingApi.rewarm}. */
  @CallSecurity(BankingApiCallers)
  public async rewarm(): Promise<void> {
    await rewarmAccounts();
    await SupplyAggregate.warm();
  }

  /* ───────────────────────── custodial bank ops ───────────────────────── */

  /** See {@link BankingApi.openAccount}. */
  @CallSecurity(BankingApiCallers)
  public async openAccount(
    bank: string,
    corpoKey: string,
    currency: string,
  ): Promise<string> {
    return openAccountImpl(bank, corpoKey, currency);
  }

  /** See {@link BankingApi.myAccountAt}. The actor's account at a bank. */
  @CallSecurity(BankingApiCallers)
  public async myAccountAt(bank: string): Promise<string | null> {
    const account = await accountAtImpl(actingActorKey(), bank);
    return account?.accountId ?? null;
  }

  /** See {@link BankingApi.accountsOf}. Every account the actor holds. */
  @CallSecurity(BankingApiCallers)
  public async accountsOf(): Promise<AccountBalance[]> {
    return accountsOfImpl(actingActorKey());
  }

  /** See {@link BankingApi.accountIdsOf}. Primary first. */
  @CallSecurity(BankingApiCallers)
  public async accountIdsOf(ownerKey: string): Promise<string[]> {
    const owned = await accountsOfImpl(ownerKey);
    return [...owned.filter((a) => a.isPrimary), ...owned.filter((a) => !a.isPrimary)].map((a) => a.accountId);
  }

  /** See {@link BankingApi.primaryAccountIdOf}. Receive-by-identity target. */
  @CallSecurity(BankingApiCallers)
  public async primaryAccountIdOf(ownerKey: string): Promise<string | null> {
    const owned = await accountsOfImpl(ownerKey);
    const primary = owned.find((a) => a.isPrimary) ?? owned[0];
    return primary?.accountId ?? null;
  }

  /** See {@link BankingApi.corpoKeyOf}. The account's recorded affiliation. */
  @CallSecurity(BankingApiCallers)
  public async corpoKeyOf(accountId: string): Promise<string | null> {
    const account = await accountByIdImpl(accountId);
    return account?.corpoKey ?? null;
  }

  /** See {@link BankingApi.ownerKeyOf}. The account's recorded owner key. */
  @CallSecurity(BankingApiCallers)
  public async ownerKeyOf(accountId: string): Promise<string | null> {
    const account = await accountByIdImpl(accountId);
    return account?.owner ?? null;
  }

  /** See {@link BankingApi.bankFor}. */
  @CallSecurity(BankingApiCallers)
  public bankFor(word: string | undefined, counter: (Stuff & Bank) | null): Promise<BankAnswer> {
    return bankForImpl(word, counter);
  }

  /** See {@link BankingApi.linkAccount}. */
  @CallSecurity(BankingApiCallers)
  public linkAccount(actor: Stuff, accountId: string): boolean {
    const { cred } = issuedPaymentCredential(actor);
    if (!cred) return false;
    cred.linkAccount(accountId);
    return true;
  }

  /** See {@link BankingApi.unlinkAccount}. */
  @CallSecurity(BankingApiCallers)
  public unlinkAccount(actor: Stuff, accountId: string): void {
    const { cred } = issuedPaymentCredential(actor);
    if (!cred) return;
    cred.unlinkAccount(accountId);
  }

  /**
   * See {@link Bank.deposit}. Coin → vault, balance credited (1:1).
   * `units` is an amount in the coin's own currency units (`bank deposit 5
   * zorkmids`); absent, the whole stack.
   *
   * ⭐⭐ Whole or nothing (money-sweep D4): the vault's stack is prepared,
   * the coin is taken off the depositor's stack in one block, and THEN the
   * balance is credited; a posting that fails puts the coin back in the tick
   * it is caught, and the vault never receives it.
   */
  @CallSecurity(BankCallers)
  public async deposit(
    bank: Stuff & Bank,
    coinStack: Stuff & Stackable,
    units?: number,
  ): Promise<void> {
    if (!MixinApi.isCash(coinStack)) {
      throw new Error("BankingLogic.deposit: that isn't cash");
    }
    // The bank takes its own money — the currency's own words refuse the rest.
    const takes = BankingApi.compactCurrency();
    if (coinStack.getCurrency() !== takes) {
      const record = Currency.of(takes);
      throw new Refusal("foreign-coin", { unit: record.unit, plural: record.plural });
    }
    // Coin across a counter is coin in your hands — not on the floor.
    const principal = ExecutionContextApi.getActor() as Stuff | null;
    const carried =
      principal !== null &&
      MixinApi.isContainable(coinStack) &&
      coinStack.getContainerChain().includes(principal);
    if (!carried) throw new Refusal("coin-not-in-hand");
    const owner = actingActorKey();
    const account = await accountAtImpl(owner, bank.getBank());
    if (!account) {
      throw new Error("BankingLogic.deposit: no account here — open one first");
    }
    const holder = coinStack.getContainer() as Stuff & Container;
    const per = pieceMinor(takes);
    const value = units === undefined ? coinStack.getValueMinor() : unitsToMinor(units, takes);
    if (value === null || value <= 0 || value % per !== 0) {
      throw new Error(`BankingLogic.deposit: ${String(units)} is not a whole amount of ${takes} coin`);
    }
    const amount = Money.of(value, takes);
    // A sum comes out of whatever coin they have on them, a purse named out of that purse (#486).
    const whole = units === undefined || !MixinApi.isContainer(principal);
    if ((whole ? coinStack.getValueMinor() : cashOnHand(principal, takes)) < value) throw shortOfCoin(whole ? holder : principal, amount);
    const vault = await receivingStack(bank as unknown as Stuff & Container, takes, value / per);
    const take = whole ? takeFromStack(coinStack, value / per) : takeCoin(principal, value, takes);
    if (!take) {
      discardIfEmpty(vault);
      throw shortOfCoin(whole ? holder : principal, amount);
    }
    // ⭐ The vault receives in the tick the posting lands, inside its
    // section; a vault gone while it posted (the branch slept) has the
    // posting undone and the coin goes back.
    let received: boolean;
    try {
      received = await postings.run(account.currency, async () => {
        await postWithin(new Cleared("deposit", [
          {
            from: Account.CASH_BRIDGE,
            to: account.accountId,
            amount: value,
            currency: account.currency,
          },
        ], null));
        if (!vault.isDestroyed() && !bank.isDestroyed()) {
          settleTake(take);
          raiseCoin(vault, value / per, bank as unknown as Stuff & Container);
          return true;
        }
        await postWithin(new Cleared("withdraw", [
          // A deposit undone, not a withdrawal: today's cash limit skips it.
          { currency: account.currency, from: account.accountId, to: Account.CASH_BRIDGE, amount: value, category: "deposit" },
        ], null));
        return false;
      });
    } catch (err) {
      await restoreCoin(take);
      discardIfEmpty(vault);
      throw err;
    }
    if (!received) {
      await restoreCoin(take);
      throw new Error("BankingLogic.deposit: the vault went while the deposit posted — the deposit was undone");
    }
    // The convenience fee (Terms), conserved → branch + corpo royalty. Zero
    // for Goodkin (no-op); charged out of the just-credited balance.
    const fee = bank.getTerms().getTransactionFee();
    if (fee > 0 && balanceMinor(account.accountId) >= fee) {
      await chargeFeeImpl(bank, account.accountId, fee, "deposit fee");
    }
  }

  /** See {@link Bank.withdraw}. Balance → cash, bounded by the till. */
  @CallSecurity(BankCallers)
  public async withdraw(bank: Stuff & Bank, amount: Money): Promise<void> {
    const owner = actingActorKey();
    const account = await accountAtImpl(owner, bank.getBank());
    if (!account) {
      throw new Error("BankingLogic.withdraw: no account here");
    }
    {
      const frozen = await frozenReasonOf(account.accountId);
      if (frozen) throw new Error(`BankingLogic.withdraw: ${frozen}`);
    }
    const terms = bank.getTerms();
    const fee = terms.getTransactionFee();
    const cap = withdrawalCapFor(account, ExecutionContextApi.getActor() as Stuff | null);
    // Refused early, before the till is floated; asked again inside the
    // posting's section, where no other posting can move the balance.
    await withdrawRefusal(account.accountId, terms, amount, fee, cap);
    // ⭐ A branch keeps its OWN reserves in its till (economic bootstrap
    // D9's own consumer of `disburse`, never built until the water-supply
    // walk found a fresh world's till empty for everyone): when the till is
    // short, the branch draws the shortfall from its own balance, then its
    // corpo's treasury — supply-neutral, no mint. Neither holding it, the
    // till stays low, which is still honest.
    await floatTillImpl(bank, amount);
    // The diegetic limit (AC#13): a branch can run low on physical coin even
    // when the account is solvent — bounded by the actual till, not a gate.
    if (bank.getTillLiquidity().minor < amount.minor) {
      throw tillLow(amount);
    }
    const principal = ExecutionContextApi.getActor() as Stuff | null;
    if (!principal || !MixinApi.isContainer(principal)) {
      throw new Error("BankingLogic.withdraw: nowhere to hand the cash");
    }
    // The convenience fee (Terms), conserved → branch + corpo royalty — zero
    // for Goodkin. Resolved here, posted WITH the coin (money-sweep finalize).
    const feeLegs = await feeLegsImpl(bank, account.accountId, fee, "withdrawal fee");
    // One coin at the ledger's unit (D5): a till holding the amount pays it
    // exactly — there is no change to make.
    //
    // ⭐⭐ Whole or nothing (money-sweep D4): the hand's stack is prepared,
    // the till's coin is CLAIMED in one block (a second withdrawal racing
    // this one finds it gone), then — in ONE section of the ledger's order —
    // the limits are asked again, the account is debited the amount and the
    // fee in one transaction, and the coin is handed over in the same tick
    // the posting lands. A posting that fails puts the coin back in the till;
    // a receiver gone while it posted (a sign-out) has the posting undone.
    const bankContainer = bank as unknown as Stuff & Container;
    const pieces = amount.minor / pieceMinor(amount.currency);
    const hand = await receivingStack(principal, amount.currency, pieces);
    const claim = takeCoin(bankContainer, amount.minor, amount.currency);
    if (!claim) {
      discardIfEmpty(hand);
      throw tillLow(amount);
    }
    const coinLeg: LedgerLeg = {
      currency: amount.currency,
      from: account.accountId,
      to: Account.CASH_BRIDGE,
      amount: amount.minor,
    };
    let handed: boolean;
    try {
      handed = await postings.run(amount.currency, async () => {
        await withdrawRefusal(account.accountId, terms, amount, fee, cap);
        await postWithin(new Cleared("withdraw", [coinLeg, ...feeLegs], null));
        if (!hand.isDestroyed() && !principal.isDestroyed()) {
          raiseCoin(hand, pieces, principal);
          // An emptied till stack leaves through the disbursement window.
          settleTake(claim);
          return true;
        }
        await postWithin(new Cleared("deposit", [
          { currency: amount.currency, from: Account.CASH_BRIDGE, to: account.accountId, amount: amount.minor },
        ], null));
        const refund = feeLegs.map((leg) => ({ ...leg, from: leg.to, to: leg.from, memo: `${leg.memo ?? ""} (undone)` }));
        if (refund.length > 0) await postWithin(new Cleared("transfer", refund, null));
        return false;
      });
    } catch (err) {
      await restoreCoin(claim);
      discardIfEmpty(hand);
      throw err;
    }
    if (!handed) {
      await restoreCoin(claim);
      throw new Error("BankingLogic.withdraw: the cash had nobody to go to — the withdrawal was undone");
    }
  }

  /** See {@link BankingApi.transfer}. Balance → balance (conserving). */
  @CallSecurity(BankingApiCallers)
  public async transfer(
    fromAccountId: string,
    toAccountId: string,
    amount: Money,
    memo = "",
    payeeKey?: string,
  ): Promise<void> {
    const from = await accountByIdImpl(fromAccountId);
    if (!from) throw new Error("BankingLogic.transfer: no such source account");
    // You may only transfer from your OWN account (anti-spoof; the actor is
    // context-derived, the source must belong to them).
    if (from.owner !== actingActorKey()) {
      throw new Error("BankingLogic.transfer: that isn't your account");
    }
    {
      const frozen = await frozenReasonOf(fromAccountId);
      if (frozen) throw new Error(`BankingLogic.transfer: ${frozen}`);
    }
    // A wire fee (Terms) on movement/convenience — the only live Goodkin fee.
    // Intra-bank (same branch) is free; cross-*bank* (same corpo) costs the
    // wire fee; cross-*corpo* costs the (heavier) cross-corpo fee — rivalry
    // has a cost. The source bank's schedule prices it. Read before the move
    // so the balance check covers amount + fee.
    const to = await accountByIdImpl(toAccountId);
    const wireFee = await transferFeeFor(from, to);
    if (balanceMinor(fromAccountId) < amount.minor + wireFee) {
      throw new Error(
        `BankingLogic.transfer: balance under ${amount.render()}` +
          (wireFee > 0 ? ` (plus a wire fee of ${Money.of(wireFee, amount.currency).render()})` : ""),
      );
    }
    const party = await paidThrough(toAccountId, payeeKey);
    await postTransaction("transfer", [legBetween(fromAccountId, toAccountId, amount, defaultCategory("transfer"), memo, party)], null);
    if (wireFee > 0) {
      const sourceBank = branchOfImpl(from.bank);
      if (sourceBank) {
        await chargeFeeImpl(sourceBank, fromAccountId, wireFee, "wire fee");
      }
    }
  }

  /* ──────────────── settlement + the credential ladder ──────────────── */

  /**
   * See {@link BankingApi.settle}. The uniform settlement primitive — a
   * sale's money moves here, conserved (the Money Act 2.1, bound).
   */
  @CallSecurity(BankingApiCallers)
  @law(LawClause.MoneyConserved)
  public async settle(
    charge: Charge,
    method: SettlementMethod,
  ): Promise<SettlementReceipt> {
    return settleImpl(charge, method);
  }

  /** See {@link BankingApi.canSettle}. */
  @CallSecurity(BankingApiCallers)
  public canSettle(amount: Money, reader: Stuff | null = null, payee: string | null = null): Promise<boolean> {
    return canSettleImpl(amount, reader, payee);
  }

  /** See {@link BankingApi.settleRefusal}. */
  @CallSecurity(BankingApiCallers)
  public async settleRefusal(amount: Money, reader: Stuff | null = null): Promise<Refusal> {
    const payer = ExecutionContextApi.getActor() as Stuff | null;
    if (!payer) throw new Error("BankingLogic.settleRefusal: nobody is acting");
    return settleRefusalFor(payer, amount, reader);
  }

  /** See {@link BankingApi.quoteSettle}. */
  @CallSecurity(BankingApiCallers)
  public quoteSettle(
    payer: Stuff,
    amount: Money,
    reader: Stuff | null = null,
    payee: string | null = null,
  ): Promise<SettleQuote | null> {
    return quoteSettleImpl(payer, amount, reader, payee);
  }

  /** See {@link BankingApi.cashOnHand}. */
  @CallSecurity(BankingApiCallers)
  public cashOnHand(holder: Stuff): Money {
    return cashOnHandImpl(holder);
  }

  /** See {@link BankingApi.activeCredential}. The actor's routing credential. */
  @CallSecurity(BankingApiCallers)
  public activeCredential(): PaymentCredential | null {
    const actor = ExecutionContextApi.getActor() as Stuff | null;
    return actor ? reachableCredential(actor) : null;
  }

  /** See {@link BankingApi.issueCard}. Issue/reissue a card for an account. */
  @CallSecurity(BankingApiCallers)
  public async issueCard(
    accountId: string,
    capMinor: number,
    holder?: Stuff,
  ): Promise<Stuff & CredentialWallet> {
    return issueCardImpl(accountId, capMinor, holder);
  }

  /* ──────────────── wages + reporting ──────────────── */

  /** See {@link BankingApi.indemnify}. */
  @CallSecurity(BankingApiCallers)
  public async indemnify(req: IndemnifyRequest): Promise<IndemnifyResult> {
    return indemnifyImpl(req);
  }

  /** See {@link BankingApi.payWage}. Employer account → worker (labor line). */
  @CallSecurity(BankingApiCallers)
  public async payWage(
    employerAccountId: string,
    workerKey: string,
    amount: Money,
    category: PnlCategory = "wages",
    memo = "wage",
    at?: string,
  ): Promise<void> {
    return payWageImpl(employerAccountId, workerKey, amount, category, memo, at);
  }

  /** See {@link BankingApi.payDraw}. Business → proprietor, solvency-checked. */
  @CallSecurity(BankingApiCallers)
  public async payDraw(
    businessAccountId: string,
    proprietorKey: string,
    amount: Money,
  ): Promise<DrawResult> {
    return payDrawImpl(businessAccountId, proprietorKey, amount);
  }

  /* ──────────────── escrow (the contract system's agent) ──────────────── */

  /** See {@link BankingApi.escrowHold}. Issuer → the per-contract escrow. */
  @CallSecurity(BankingApiCallers)
  public async escrowHold(
    fromAccountId: string,
    contractId: string,
    amount: Money,
  ): Promise<EscrowHoldResult> {
    return escrowHoldImpl(fromAccountId, contractId, amount);
  }

  /** See {@link BankingApi.escrowRelease}. Escrow → the contractor. */
  @CallSecurity(BankingApiCallers)
  public async escrowRelease(
    contractId: string,
    toAccountId: string,
    amount: Money,
    payeeKey?: string,
  ): Promise<string> {
    const txId = await escrowMoveImpl("escrow-release", contractId, toAccountId, amount, payeeKey);
    touchEstateOfAccount(toAccountId);
    return txId;
  }

  /** See {@link BankingApi.escrowRevert}. Escrow → the issuer. */
  @CallSecurity(BankingApiCallers)
  public async escrowRevert(
    contractId: string,
    toAccountId: string,
    amount: Money,
  ): Promise<string> {
    return escrowMoveImpl("escrow-revert", contractId, toAccountId, amount);
  }

  /** See {@link BankingApi.escrowBalanceOf}. The legibility read (sync). */
  @CallSecurity(BankingApiCallers)
  public escrowBalanceOf(contractId: string): Money {
    return Money.of(
      balanceMinor(Account.escrowAccountFor(contractId)),
      BankingApi.compactCurrency()
    );
  }

  /** See {@link BankingApi.setWageAside}. */
  @CallSecurity(BankingApiCallers)
  public async setWageAside(req: WageAsideRequest): Promise<WageSetAside> {
    return setWageAsideImpl(req);
  }

  /** See {@link BankingApi.payHeldWage}. */
  @CallSecurity(BankingApiCallers)
  public async payHeldWage(req: HeldWageRequest): Promise<HeldWagePaid> {
    return payHeldWageImpl(req);
  }

  /** See {@link BankingApi.wageHeld}. Sync, off the index. */
  @CallSecurity(BankingApiCallers)
  public wageHeld(house: string, worker: string): Money {
    return Money.of(balanceMinor(Account.escrowAccountFor(shiftHoldId(house, worker))), BankingApi.compactCurrency());
  }

  /** See {@link BankingApi.escrowClose}. Assert zero, delete the row. */
  @CallSecurity(BankingApiCallers)
  public async escrowClose(contractId: string): Promise<void> {
    return escrowCloseImpl(contractId);
  }

  /** See {@link BankingApi.defaultCustodianBank}. The custodian default. */
  @CallSecurity(BankingApiCallers)
  public defaultCustodianBank(): string {
    return defaultCustodianBankImpl();
  }

  /** See {@link BankingApi.custodianOf}. An account's custodian bank. */
  @CallSecurity(BankingApiCallers)
  public async custodianOf(accountId: string): Promise<string | null> {
    const row = await accountByIdImpl(accountId);
    return row?.bank || null;
  }

  /** See {@link BankingApi.profitAndLoss}. Categorized ledger read. */
  @CallSecurity(BankingApiCallers)
  public async profitAndLoss(accountId: string): Promise<ProfitAndLoss> {
    await requireBooksReader([await ownerOfAccount(accountId)]);
    return profitAndLossImpl(accountId);
  }

  /** See {@link BankingApi.issueCash}. The central-bank physical cash faucet. */
  @CallSecurity(BankingApiCallers)
  public async issueCash(
    into: Stuff & Container,
    amount: Money,
    category: PnlCategory = "float",
  ): Promise<Stuff> {
    SecurityApi.assertNotFromEval("BankingApi.issueCash", "bank withdraw <amount>");
    return issueCashImpl(into, amount, category);
  }

  /**
   * See {@link BankingApi.reconcile}. The circulating-value audit (sync).
   * ⚠ Blind to vault float and to coin captured in `holder_snapshots` — use
   * {@link fullReconcile} when the question is "is the money right?".
   */
  @CallSecurity(BankingApiCallers)
  public reconcile(currency: string): ReconcileResult {
    return reconcileImpl(currency);
  }

  /** See {@link BankingApi.bootAudit}. */
  @CallSecurity(BankingApiCallers)
  public async bootAudit(opts?: { dryRun?: boolean }): Promise<BootAuditReport[]> {
    return bootAuditImpl(opts);
  }

  /** See {@link BankingApi.lastBootAudit}. */
  @CallSecurity(BankingApiCallers)
  public lastBootAudit(currency: string): BootAuditReport | null {
    return bootAudits.get(currency) ?? null;
  }

  /** See {@link BankingApi.fullReconcile}. The complete audit (async). */
  @CallSecurity(BankingApiCallers)
  public async fullReconcile(currency: string): Promise<FullReconcileResult> {
    await assertGovernorSeat("fullReconcile", false);
    return fullReconcileImpl(currency);
  }

  /** See {@link BankingApi.ensureVenueAccount}. Lazily create a venue account. */
  @CallSecurity(BankingApiCallers)
  public async ensureVenueAccount(
    ownerPath: string,
    bank: string,
    corpoKey: string,
    currency: string,
  ): Promise<string> {
    // ⭐ Coffers open by their own door (`coffersOf`), at their own bank: a
    // caller naming the bank could start a ground's coffers anywhere. The
    // treasury's is found or opened where it is kept, whatever bank is named.
    if (ownerPath === Account.TREASURY_OWNER) return treasuryAccountIdImpl(currency);
    if (isCoffersOwner(ownerPath)) {
      throw new SecurityError(`BankingLogic.ensureVenueAccount: '${ownerPath}' is opened by coffersOf alone`, {
        methodName: "ensureVenueAccount",
        policyName: "MayBank",
      });
    }
    return ensureVenueAccountImpl(ownerPath, bank, corpoKey, currency);
  }

  /** See {@link BankingApi.ensureCorpoTreasury}. The corpo's royalty account. */
  @CallSecurity(BankingApiCallers)
  public async ensureCorpoTreasury(
    corpoKey: string,
    bank: string,
    currency: string,
  ): Promise<string> {
    return ensureCorpoTreasuryImpl(corpoKey, bank, currency);
  }

  // The withdrawal-quota reader (withdrawnTodayImpl) is NOT a public Api
  // method: the quota is read inside withdraw. Module-internal — exposing
  // it would put an internal op on the author surface (callable ==
  // visible == cared-about) with no author consumer.

  /**
   * See {@link BankingApi.enrollCircle}. Enroll `ownerKey`'s account at a
   * `corpoKey`-affiliated bank into the Circle (the recognized-standing perk).
   * Returns whether an account was found (false → the player hasn't opened one
   * yet, so the officer nudges rather than enrolls). The enrollment-tree effect.
   */
  @CallSecurity(BankingApiCallers)
  public async enrollCircle(
    ownerKey: string,
    corpoKey: string,
  ): Promise<boolean> {
    // The gameplay gate: you must have opened an account at this corpo's bank
    // before its Circle will have you (the officer nudges otherwise).
    const accounts = await accountsOfImpl(ownerKey);
    if (!accounts.some((a) => a.corpoKey === corpoKey)) return false;
    // The membership itself rides the *member*, not the account — a saved prop
    // on the player. Resolve the live member Stuff (present in the dialogue) and
    // write it. Persist through the member's own spine save when it offers one
    // (Avatar), matching the old account.save() immediacy; otherwise the next
    // autosave capture carries it (the per-Avatar-prop idiom, e.g. contacts).
    const member = StuffApi.findByTemplatePath<Stuff>(ownerKey);
    if (!member || !MixinApi.isPropertied(member)) return false;
    member.setProp(circleProp(corpoKey), true);
    const savable = member as Stuff & { save?: () => Promise<void> };
    if (typeof savable.save === "function") await savable.save();
    return true;
  }
}
