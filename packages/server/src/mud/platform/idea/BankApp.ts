/**
 * BankApp — a bank's app (the Exchange build, eternal-city-slate § 6e): it
 * lends the `bank` verbs for ITS bank, from anywhere your line reaches you.
 *
 * One kernel class so a bank's app is rows: a bank's pack ships an App row
 * on this class naming its institution (`bank: goodkin`) and a listing in
 * the store. Installed, `bank statement` and `bank transfer` answer for that
 * bank away from any counter; cash — `deposit`, `withdraw` — stays at the
 * counter ("There's no bank here"). With two bank apps on your line the verb
 * takes the bank (`bank statement at goodkin`), and at a counter it means
 * that counter's bank, as it always has (`BankingApi.bankFor` decides).
 *
 * A corpo may publish one app or a suite; how it packages them is its own
 * (the owner, 2026-11-29). Holds no state: the accounts are the bank's.
 */

import App from './App';
import type { CommandContributions } from '../../api/command';
import type { FieldMeta } from '../../lib/mixin';

export default class BankApp extends App {
  static fieldMeta: FieldMeta = {
    bank: { persistent: true },
  };

  /** The `bank` verbs, given to the person whose line runs this app. */
  static commandContributions: CommandContributions = {
    self: ['platform/cmd/banking/bank.yaml'],
    peers: [],
    environment: [],
  };

  /** Authored: the institution key this app banks with (`goodkin`). */
  private _bank = '';

  get bank(): string {
    return this._bank;
  }
  set bank(value: string) {
    this.setBank(value);
  }

  /** The institution key this app banks with. */
  getBank(): string {
    return this._bank;
  }

  /** Authored — every bank app names its bank; an empty one is a content defect, refused. */
  setBank(value: string): void {
    const key = typeof value === 'string' ? value.trim() : '';
    if (!key) throw new Error('BankApp: a bank app names its bank (`bank: <institution key>`)');
    this._bank = key;
  }
}
