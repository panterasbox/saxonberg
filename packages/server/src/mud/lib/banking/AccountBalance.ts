/**
 * AccountBalance — one materialized account row in the `bank_accounts`
 * collection: the **account registry** (owner / bank / corpo / primary /
 * active) **and** its materialized balance, folded together (the
 * `RenownStanding` precedent — one collection carries both the key and the
 * derived value).
 *
 * The balance is a **derived cache, never authoritative**: replaying the
 * `bank_ledger` rows for `accountId` reproduces it exactly (the
 * rebuild-from-log invariant), so dropping this collection and replaying
 * the ledger reconstructs every balance. Reads (`BankingApi.balanceOf`) answer
 * from the index `BankingLogic` keeps of these rows (`BankingLogic.ACCOUNTS`,
 * `ACCOUNTS_BY_OWNER`), so the read surface never awaits; every row is written
 * through that logic's `saveAccount`, which keeps the index with it.
 *
 * `accountId` is the durable ledger key (opaque, minted by {@link Account}
 * `newId`); the registry fields carry the friendly identity on top.
 */

import { Document } from "../persistence/Document";
import { Collections } from "../persistence/Collections";
import type { FieldMeta } from "../mixin";

/**
 * An account row's identity and standing, as the read index holds it
 * (db-performance H2) — everything but the balance, which the index keeps
 * beside it, fresher than any row.
 */
export interface AccountMeta {
  _id?: string;
  owner: string;
  bank: string;
  bankPath: string;
  corpoKey: string;
  isPrimary: boolean;
  isActive: boolean;
}

/** One account as the tracked index holds it (`BankingLogic.ACCOUNTS`). */
export interface AccountEntry {
  balance: number;
  currency: string;
  row: AccountMeta;
}

export default class AccountBalance extends Document {
  static collectionName = Collections.BankAccounts;
  static fieldMeta: FieldMeta = {
    accountId: { persistent: true },
    owner: { persistent: true },
    bank: { persistent: true },
    bankPath: { persistent: true },
    corpoKey: { persistent: true },
    isPrimary: { persistent: true },
    isActive: { persistent: true },
    balance: { persistent: true },
    currency: { persistent: true },
  };

  /** Durable, opaque ledger key. */
  accountId = "";
  /** Durable key of the account owner (a `templatePath`). */
  owner = "";
  /**
   * The **bank institution** custodying this account (`goodkin`,
   * `central-bank`, …) — your account exists at the BANK and is
   * serviceable at every branch of it; a branch is a service point, not
   * the account's identity.
   */
  bank = "";
  /**
   * LEGACY (pre-institution-keying): the branch counter's templatePath.
   * Hydrates old rows so the boot restamp can migrate them into `bank`;
   * cleared on migration, empty on every new row. Remove with the
   * terminus-banking build.
   */
  bankPath = "";
  /** The bank's corpo affiliation (resolved at open; readable via corpo). */
  corpoKey = "";
  /** The owner's designated receive-by-identity account. */
  isPrimary = false;
  /** Whether the account is open for operations. */
  isActive = true;
  /** Materialized balance in minor units — derived from the ledger. */
  balance = 0;
  /**
   * The currency this account is denominated in. **An account holds exactly
   * one currency** (a zorkmid account and a scrip account are two accounts,
   * as in real banking) — which is what keeps conservation a one-line
   * per-currency assertion and leaves the scalar `balance` untouched.
   *
   * ⚠ Defaults to `""`, **not** the compact currency: an unmigrated row must
   * hydrate currency-less and be loud. A compact-currency default would make
   * an unmigrated row look correct, which is the silent-revalue failure mode
   * wearing a different hat.
   */
  currency = "";
  // Circle membership (Goodkin's recognized-standing perk) is NOT an account
  // field — it's an attribute of the *member*, held as a `<corpoKey>.circle`
  // saved prop on the player (PropertiedMixin). See BankingLogic.enrollCircle
  // / withdrawalCapFor.

  /** This row's identity and standing — what the index keeps beside the balance. */
  public meta(): AccountMeta {
    return {
      ...(this._id ? { _id: this._id } : {}),
      owner: this.owner,
      bank: this.bank,
      bankPath: this.bankPath,
      corpoKey: this.corpoKey,
      isPrimary: this.isPrimary,
      isActive: this.isActive,
    };
  }
}
