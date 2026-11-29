/**
 * AetherLine — **a person's line at the Exchange**: the one host of their
 * apps and the one holder of their aether credentials (the Exchange build,
 * aether-devices-slate § 12).
 *
 * One per player body, stood up by `HasLineMixin.openLine`, bound to its
 * person (`setAppUser`) for life. Its apps' verbs sit on that person's
 * command line once; whether one RUNS is asked at the match
 * (`HasLineMixin.appRefusal`): does a carrier show the line, are the works
 * up, is the license good.
 *
 * - **Hosting** is `AetherHostMixin` — the installed list and the live apps.
 * - **Credentials** are `CredentialWalletMixin` — the payment link, TPA
 *   clearance, the keychain (and, from the purchase wave, licenses).
 * - **The floor** (`floorApps`, authored on the row) can't be uninstalled:
 *   Messages and the Wallet.
 *
 * ⭐ Its record is the Exchange's, not the body's: a `line` document filed in
 * the Exchange's register through the kernel protocol `LineKeeper` (D1). With
 * no keeper standing it is a session line — the same object, never filed.
 *
 * Row: `/platform/idea/line`. Named `AetherLine`, not `Line`: bare `Line` is
 * taken twice (geometry, cordage); prose says *your line at the Exchange*.
 */

import { Idea } from '../../lib/stuff/Idea';
import { AetherHostMixin } from '../../lib/augmentation/AetherHost';
import { CredentialWalletMixin } from '../../lib/credential/CredentialWallet';
import type { CredentialKind } from '../../lib/credential/Credential';
import type { FieldMeta } from '../../lib/mixin';
import type { Stuff } from '../../lib/stuff/Stuff';
import type { AetherHosted } from '../../lib/augmentation/AetherHosted';
import type { LineRecord } from '../../lib/augmentation/LineKeeper';
import type { Refusal } from '../../lib/errors';
import { TemplatePaths } from '../../lib/paths';

const AetherLineBase = CredentialWalletMixin(AetherHostMixin(Idea));

/** An app's key is the last segment of its row path (`…/app/messages`). */
function keyOf(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

export default class AetherLine extends AetherLineBase {
  static readonly TEMPLATE_PATH = TemplatePaths.line;

  /** A line is born holding an (empty) payment link, a floored travel record and an (empty) keychain. */
  static defaultCredentialKinds: readonly CredentialKind[] = ['payment', 'travel', 'key'];

  static fieldMeta: FieldMeta = {
    floorApps: { persistent: true },
  };

  /** Authored: the app row paths that can't be uninstalled. */
  floorApps: string[] = [];

  getFloorApps(): readonly string[] {
    return this.floorApps;
  }

  /** Is the app keyed `key` on the floor? */
  isFloorApp(key: string): boolean {
    return this.floorApps.some((p) => keyOf(p) === key);
  }

  /** What the Exchange files about this line. */
  record(): LineRecord {
    const user = this.getAppUser();
    return {
      subscriber: user?.getIdentityPath() ?? '',
      installedApps: [...this.getInstalledApps()],
      credentials: this.credentials,
    };
  }

  /**
   * Stand the line up for `person`: restore the filed record (or keep the
   * row's defaults) and relink the payment credential to whatever the
   * person banks with — the accounts are the record.
   */
  async restoreFor(person: Stuff): Promise<void> {
    const id = person.getIdentityPath();
    if (!id) return;
    const { BankingApi } = await import('../../api/banking');
    const pay = this.ensureCredential('payment');
    for (const accountId of await BankingApi.accountIdsOf(id)) pay.linkAccount(accountId);
  }

  /**
   * Why `app` will not run on this line now, beyond reach, or `null`.
   *
   * @nothing nothing on the line stops it.
   */
  appRefusal(_app: Stuff & AetherHosted): Refusal | null {
    return null;
  }

  /** File the record with the Exchange. A session line keeps nothing. */
  async keep(): Promise<void> {
    return;
  }
}
