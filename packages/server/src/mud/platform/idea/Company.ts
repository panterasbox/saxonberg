/**
 * Company — ⭐ **a business with owners**: a {@link BusinessEntity}
 * composing `CapTableMixin` (the institutions slate's cap table). Renamed
 * from `PersistentBusiness` by persistence-model D6, because it keeps no
 * record: a business is not a container, so it does not keep one.
 *
 * ⭐⭐ Its cap table is HISTORY, filed as a paper (`cap-table`, in the
 * business's own branch through `DocumentApi.saveAsBusiness`) after every
 * sale, gift or transfer, and read back as the company stands up — its
 * hydration source. The authored `capTable:` is the table until a paper
 * exists. Two ways a company stands up:
 *
 *   - **an authored row** (the Hesper's company, the Kittiwake's), through
 *     `StuffApi.singleton`;
 *   - **a minted company** (a smack's, `<seed>/<serial>`), cloned by the
 *     ship that owns it, which files its first paper when it founds it.
 *
 * Ships are the first consumer; nothing here is ship-specific.
 *
 * ⭐ Two facts are the CLASS's, because they are true of every company
 * (idea-rows D14): a company's **owners appoint its officers** when the row
 * names no other authority, and a hand taken on **starts work at once**.
 * A row states either only to say otherwise.
 */

import BusinessEntity from './Business';
import { CapTableMixin, type CapTableData } from '../../lib/employment/CapTable';
import { DocumentApi } from '../../api/document';
import { Refusal } from '../../lib/errors';
import type { Stuff } from '../../lib/stuff/Stuff';
import type { PrincipalRef } from '../../lib/employment/Authority';
import type { HydrationSource, HydrateOutcome } from '../../lib/persistence/PersistenceSlice';

export default class Company extends CapTableMixin(BusinessEntity) {
  /** A hand a company takes on starts work at once (5 of 5 shipped rows). */
  public override startsShiftOnHire = true;

  /**
   * A company is owned through its cap table, so its owners appoint when the
   * row names no other authority.
   */
  public override getAppointingAuthority(): PrincipalRef | null {
    const stated = super.getAppointingAuthority();
    if (stated) return stated;
    const self = this.getOrganizationPath();
    return self === '' ? null : { kind: 'owners', organization: self };
  }

  /**
   * What the world remembers of who owns it: its filed `cap-table` paper.
   * `required: false` — an unreachable store (early boot, every unit test)
   * is a recorded skip, and the authored table stands.
   */
  static hydrationSource: HydrationSource = { name: 'documents (cap-table)', required: false };

  static async hydrateFromSource(host: Stuff): Promise<HydrateOutcome> {
    if (!(host instanceof Company)) return { status: 'skipped', reason: 'not-its-kind' };
    try {
      const doc = await DocumentApi.read(host.capTablePaperPath());
      const table = (doc?.getData() as { capTable?: CapTableData | null } | undefined)?.capTable;
      if (table !== undefined) host.capTable = table;
      return { status: 'hydrated' };
    } catch (err) {
      // ⭐ A cap table its holder closed SAYS so (privacy-holes W1): the
      // refusal is the answer, not an unreachable store.
      if (err instanceof Refusal) throw err;
      // ⚠ Otherwise never throw: a throw unregisters the half-built company.
      return { status: 'unreachable', reason: String(err) };
    }
  }
}
