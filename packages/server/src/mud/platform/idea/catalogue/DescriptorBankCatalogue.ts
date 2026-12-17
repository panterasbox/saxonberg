/**
 * DescriptorBankCatalogue — the singleton that serves the `descriptor-bank`
 * documents (any pack's `content/descriptor-banks/`), reached as
 * `MagicApi.descriptorBanks()`. What a bank IS: `lib/identification/DescriptorBank.ts`.
 *
 * ⭐ The `NameBankCatalogue` shape: a bank is named by its path, read the
 * first time an item cites it (`Identifiable.setDescriptorClass`, the
 * row's and the restore's door) and kept, so the render — which is sync,
 * inside `getPresentation` and the merge ripple — finds it resident.
 *
 * ⚠ An edit's go-live re-reads a RESIDENT bank rather than dropping it:
 * a dropped bank would leave every item citing it rendering its authored
 * short description until something cited it again. The memoized
 * descriptors are dropped with it (`Appearance.clearMemo`), or the old pool
 * would keep answering.
 */

import { DocumentCatalogue } from '../../../lib/document/DocumentCatalogue';
import { DescriptorBank } from '../../../lib/identification/DescriptorBank';
import { Appearance } from '../../../lib/identification/Appearance';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import { DocumentApi } from '../../../api/document';

export default class DescriptorBankCatalogue extends DocumentCatalogue<DescriptorBank> {
  /** A reference catalogue everyone reads (the commons): every look at an unidentified item. */
  static boundaryRole: BoundaryRole = 'commons';

  protected readonly kind = 'descriptor-bank';

  /**
   * Read one bank's data. Prose is trimmed and an empty part dropped —
   * what the retired installer stored, so a bank reads the same as a
   * document as it did as a row. The key is the path's leaf.
   */
  public parse(data: Record<string, unknown>, path: string): DescriptorBank {
    const bank = new DescriptorBank();
    bank.path = path;
    bank.key = path.slice(path.lastIndexOf('/') + 1);
    bank.primary = this.words(data.primary);
    bank.secondary = this.words(data.secondary);
    bank.primaryAxis = typeof data.primaryAxis === 'string' ? data.primaryAxis : '';
    bank.secondaryAxis = typeof data.secondaryAxis === 'string' ? data.secondaryAxis : '';
    bank.unidentifiedLong = typeof data.unidentifiedLong === 'string' ? data.unidentifiedLong.trim() : '';
    const details = data.unidentifiedDetails;
    if (details && typeof details === 'object' && !Array.isArray(details)) {
      for (const [k, v] of Object.entries(details as Record<string, unknown>)) {
        if (typeof v === 'string' && v.trim().length > 0) bank.unidentifiedDetails[k] = v.trim();
      }
    }
    return bank;
  }

  private words(value: unknown): string[] {
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
  }

  /** The go-live: forget `paths` (every bank when omitted), and re-read the resident ones that still exist. */
  public override async forget(paths?: readonly string[]): Promise<void> {
    const resident = new Set(this.resident().map((bank) => bank.path));
    const touched = (paths ?? [...resident]).filter((path) => resident.has(path));
    super.forget(paths);
    Appearance.clearMemo();
    for (const path of touched) {
      const doc = await DocumentApi.read(path);
      if (doc && doc.getKind() === this.kind) this.remember(path, this.parse(doc.getData(), path));
    }
  }
}
