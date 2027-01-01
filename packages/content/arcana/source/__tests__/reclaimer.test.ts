/**
 * The reclaimer (sanitation N13, D24): a drain that gives the water back to
 * the house's store and unmakes only the dry solids, at a price derived from
 * the `waste` row under arcane science — on the house's mana line, so with
 * the line shut it takes nothing and a toilet's flush is refused.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { ParcelApi } from '@saxonberg/server/mud/api/parcel';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import Material from '@saxonberg/server/mud/lib/material/Material';
import Receptacle from '@saxonberg/server/mud/platform/thing/Receptacle';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import { WasteLoad } from '@saxonberg/server/mud/lib/supply/WasteSink';
import type { ParcelRecord } from '@saxonberg/server/mud/lib/parcel/ParcelRecord';
import {
  asModule,
  makeStuff,
  makeStuffAtPath,
  stampTemplatePathForTest,
} from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { standSolvent } from '@saxonberg/server/mud/lib/material/__tests__/materials';
import ManaMain from '../thing/ManaMain';
import Reclaimer from '../thing/Reclaimer';

/** ⭐ Only a toilet's flush hands a sink its load (finalize audit). */
const TOILET = '/platform/thing/Toilet';

const MAIN = '/world/test/thing/mana-main';
const CISTERN = '/world/test/thing/cistern';

function standWaste(): void {
  if (StuffApi.findByTemplatePath('/nature/idea/material/organic/waste')) return;
  makeStuffAtPath(() => {
    const m = new Material();
    m.setName('waste');
    m.setDensity(Quantity.of(1050, 'kg/m³'));
    m.setSpecificHeat(Quantity.of(3550, 'J/(kg·K)'));
    return m;
  }, '/nature/idea/material/organic/waste');
}

function world(opts: { closed?: boolean } = {}): { main: ManaMain; cistern: Receptacle; reclaimer: Reclaimer } {
  standSolvent();
  standWaste();
  const main = makeStuff(() => new ManaMain());
  stampTemplatePathForTest(main, MAIN);
  main.setCapacityTau(100000);
  main.setClosed(opts.closed === true);
  const cistern = makeStuff(() => new Receptacle());
  stampTemplatePathForTest(cistern, CISTERN);
  cistern.setInteriorCapacity(Quantity.of(100, 'L'));
  const reclaimer = makeStuff(() => new Reclaimer());
  stampTemplatePathForTest(reclaimer, '/world/test/thing/reclaimer');
  reclaimer.setMainsRef(MAIN);
  reclaimer.setReturnsTo(CISTERN);
  reclaimer.setInteriorCapacity(Quantity.of(5, 'L'));
  reclaimer.setCapacityTau(200);
  reclaimer.installChargeReserve();
  reclaimer.spendCharge(200);
  return { main, cistern, reclaimer };
}

describe('the reclaimer (sanitation W8)', () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    StuffApi.clearAll();
    WorldClockApi._resetForTesting();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    WorldClockApi._resetForTesting();
    StuffApi.clearAll();
  });

  it('is a waste sink, on the mana line', () => {
    const { reclaimer } = world();
    expect(MixinApi.isWasteSink(reclaimer)).toBe(true);
    expect(reclaimer.getSupplyMode()).toBe('main');
    expect(reclaimer.sinkState()).toBeNull();
  });

  it('⭐ the price is derived: dry mass × c(waste) × the rise to ashing ÷ η, at 1 kJ/τ', async () => {
    const { reclaimer } = world();
    // 40 g of dry solids × 3550 J/kg·K × (773 − 293) K ÷ 0.85 = 80.2 kJ → 80.2 τ.
    expect(await reclaimer.priceTau(0.04)).toBeCloseTo((0.04 * 3550 * 480) / 0.85 / 1000, 6);
    expect(await reclaimer.priceTau(0)).toBe(0);
  });

  it('⭐ the water goes back to the store; the dry solids are unmade on the line', async () => {
    const { reclaimer, cistern } = world();
    const load = new WasteLoad({ urineL: 0.4, solidsKg: 0.16, waterL: 9 });
    await asModule(TOILET, () => reclaimer.takeWaste(load));
    // The flush, the urine and the bowel's three-quarters water: 9 + 0.4 + 0.12.
    expect(cistern.getBulkAmount('interior').rawValue()).toBeCloseTo(9.52, 6);
    expect(cistern.getBulkMaterialPath('interior')).toBe('/nature/idea/material/bulk/water');
    // The 40 g of solids were unmade: nothing waits.
    expect(reclaimer.backlogKg()).toBe(0);
  });

  it('⭐ with the line shut it takes nothing: the toilet is told, in the supply\'s words', () => {
    const { reclaimer } = world({ closed: true });
    expect(reclaimer.sinkState()).toBe('off');
  });

  it('what it cannot pay to unmake waits in the backlog, and goes with the next load it can', async () => {
    const { reclaimer, main } = world();
    main.setClosed(true);
    await asModule(TOILET, () => reclaimer.takeWaste(new WasteLoad({ solidsKg: 0.16 })));
    expect(reclaimer.backlogKg()).toBeCloseTo(0.04, 9);
    main.setClosed(false);
    await asModule(TOILET, () => reclaimer.takeWaste(new WasteLoad({ urineL: 0.3 })));
    expect(reclaimer.backlogKg()).toBe(0);
  });

  it('serves the premises under its own parcel, and no other', () => {
    const { reclaimer } = world();
    const lounge = { getExtent: () => '/world/test' } as unknown as ParcelRecord;
    const elsewhere = { getExtent: () => '/world/elsewhere' } as unknown as ParcelRecord;
    vi.spyOn(ParcelApi, 'coveringParcelOfSync').mockImplementation((p: string) =>
      p.startsWith('/world/test') ? lounge : elsewhere,
    );
    expect(reclaimer.serves('/world/test/place/restroom')).toBe(true);
    expect(reclaimer.serves('/world/elsewhere/place/kitchen')).toBe(false);
  });
});
