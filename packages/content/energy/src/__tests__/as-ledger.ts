/**
 * Test seam: run a case as the energy pack's PowerLedger.
 *
 * `ContractApi.writeArrears` / `arrearsOwed` / `arrearsOn` admit only the
 * ledger (the /finalize audit, finding 10), and the ledger's book-keeping
 * methods admit only the grid and itself (finding 9) — so a test that
 * drives the ledger's raw target runs inside a root frame whose caller is
 * a PowerLedger, with the pack's source registered for its module id.
 */

import { it } from 'vitest';
import { fileURLToPath } from 'url';
import { ModuleApi } from '@saxonberg/server/mud/api/module';
import { withRootContext } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import PowerLedger from '../idea/PowerLedger';

const ENERGY_SRC = fileURLToPath(new URL('..', import.meta.url));

/** `it`, run as the ledger. */
export function itAsLedger(name: string, fn: () => Promise<void> | void): void {
  it(name, () => {
    ModuleApi.registerPackSource(ENERGY_SRC, '/system/energy');
    return withRootContext(Object.create(PowerLedger.prototype) as object, 'settle', async () => {
      await fn();
    });
  });
}
