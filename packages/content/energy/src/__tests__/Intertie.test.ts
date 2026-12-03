/**
 * Intertie (power-utility W1, S3) — ⭐ **where a place imports power**.
 *
 * The claims:
 *  - it is a kernel `PowerSource` (the grid narrows on the protocol);
 *  - its output is its whole contract, its rate is its import price, and its
 *    money leaves the realm (`beyond`);
 *  - `analyze power` on it reads the requirements' transcript, word for word;
 *  - changing its contract tells a standing grid at once (D7's source event).
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import {
  makeStuff,
  makeStuffAtPath,
} from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import Intertie from '../thing/Intertie';
import GridCatalogue, { GRID_CATALOGUE_PATH } from '../idea/GridCatalogue';

/** The goods yards' tie, as the requirements word it. */
function upCountry(): Intertie {
  return makeStuff(() => {
    const t = new Intertie();
    t.setShortDescription('up-country intertie');
    t.setRegister('definite');
    t.setContractedW(250_000);
    t.setImportPrice(0.08);
    return t;
  }) as Intertie;
}

describe('the intertie is a power source', () => {
  beforeEach(() => StuffApi.clearAll());
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('⭐ narrows as a PowerSource, delivering its whole contract', async () => {
    const tie = upCountry();
    expect(MixinApi.isPowerSource(tie)).toBe(true);
    expect(await tie.outputW(0)).toBe(250_000);
    expect(await tie.capacityW(0)).toBe(250_000);
  });

  it('⭐ its rate is its import price, and the money leaves the realm', () => {
    const tie = upCountry();
    expect(tie.getRate()).toBe(0.08);
    expect(tie.getImportPrice()).toBe(0.08);
    expect(tie.powerPayee()).toEqual({ kind: 'beyond' });
  });

  it('⭐ its supply report is the transcript', async () => {
    const report = await upCountry().supplyReport(0);
    expect(report.lines).toEqual([
      'The up-country intertie: contracted for 250 kW, carrying 0 kW now.',
      'Power through it is bought at 0.08 zorkmids a kWh, and the money leaves the realm.',
    ]);
    expect(report.state).toBeNull();
  });

  it('a limited tie reads its new contract', async () => {
    const tie = upCountry();
    tie.setContractedW(10_000);
    expect(await tie.outputW(0)).toBe(10_000);
    expect((await tie.supplyReport(0)).lines[0]).toBe(
      'The up-country intertie: contracted for 10 kW, carrying 0 kW now.',
    );
  });

  it('refuses a contract that is not a number of watts', () => {
    const tie = upCountry();
    expect(() => tie.setContractedW(-1)).toThrow(/watts/);
    expect(() => tie.setContractedW(Number.NaN)).toThrow(/watts/);
  });

  it('⭐ a changed contract tells a standing grid to re-read its sources', () => {
    const cat = makeStuffAtPath(
      () => new GridCatalogue(),
      GRID_CATALOGUE_PATH,
    ) as GridCatalogue;
    const refresh = vi
      .spyOn(GridCatalogue.prototype, 'refreshSources')
      .mockResolvedValue(undefined);
    upCountry().setContractedW(5_000);
    expect(refresh).toHaveBeenCalled();
    expect(cat).toBeDefined();
  });
});
