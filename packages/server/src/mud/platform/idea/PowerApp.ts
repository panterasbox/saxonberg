/**
 * PowerApp — a utility's app (power-utility D15, re-planned by owner ruling
 * 2026-12-03: *"app, works from anywhere, free from the Exchange"*): it
 * lends the `power` verb — your meter, your order, demand response — from
 * anywhere your line reaches you.
 *
 * One kernel class so a utility's app is rows, as a bank's is (`BankApp`):
 * the view and its controllers are the platform's (a kernel class may never
 * name a pack's view), and the meters are a pack's, behind the kernel
 * `MeterKeeper` protocol. Terminus Power publishes one — an App row on this
 * class in the terminus pack and a free listing in the store.
 *
 * Which premises `power` reads is the keeper's to decide, not the app's:
 * the one you stand in if you may read it, else the one you hold, and
 * `--at` names one of several. Holds no state: the meters are the ledger's.
 */

import App from './App';
import type { CommandContributions } from '../../api/command';

export default class PowerApp extends App {
  /** The `power` verb, given to the person whose line runs this app. */
  static commandContributions: CommandContributions = {
    self: ['platform/cmd/energy/power.yaml'],
    peers: [],
    environment: [],
  };
}
