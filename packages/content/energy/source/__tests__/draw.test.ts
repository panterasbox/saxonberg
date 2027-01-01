/**
 * The draw (power-utility S10, D4–D6) — ⭐ **an appliance draws its rated
 * figure only while it runs, and never past its premises' posture.**
 *
 * The claims, per composer:
 *  - a switched appliance posts its rated draw while on, nothing while off;
 *  - the intake pump states no draw and draws its posture's ceiling (D6);
 *  - a charger draws while a battery on it is not full, never when carried;
 *  - a cold store draws its rated figure times its compressor's duty (D5);
 *  - `drawNowW` is the posted draw while powered and 0 while not — the
 *    posted draw (what is asked of the feeder) does not fall with supply.
 *
 * The meter is forced through the GridPowered private seam (the
 * test precedent the retired ElectricLight test set).
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { AppApi } from '@saxonberg/server/mud/api/app';
import { AppSettingKeys } from '@saxonberg/server/mud/lib/config/AppSettings';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import Tool from '@saxonberg/server/mud/platform/thing/Tool';
import { makeStuff } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import SwitchedAppliance from './switched-appliance';
import ElectricPump from '../thing/ElectricPump';
import Charger from '../thing/Charger';
import ColdStore from '../thing/ColdStore';
import Phone from '@saxonberg/server/mud/platform/thing/Phone';

/** Force the resolved meter: a band, a node, live or not. */
function meter(thing: object, band: string, live: boolean): void {
  const p = thing as {
    _resolved: boolean;
    _powerBand: string;
    _powerNodeRef: string | null;
    _gridCatalogue: unknown;
  };
  p._resolved = true;
  p._powerBand = band;
  p._powerNodeRef = 'main:avenue';
  p._gridCatalogue = {
    energizedAtSync: () => live,
    lineLiveSync: (power: { band: string }) => power.band !== 'off-grid' && live,
  };
}

beforeEach(() => {
  StuffApi.clearAll();
  vi.spyOn(AppApi, 'setting').mockImplementation((k: string) =>
    k === AppSettingKeys.energyBandIndustrialW
      ? '60000'
      : k === AppSettingKeys.energyBandCommercialW
        ? '12000'
        : k === AppSettingKeys.energyBandDomesticW
          ? '3000'
          : '',
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('drawNowW — per composer', () => {
  it('⭐ a switched appliance posts its rated draw while on, nothing while off', () => {
    const l = makeStuff(() => new SwitchedAppliance());
    meter(l, 'commercial', true);
    l.setDrawW(60);
    expect(l.postedDrawW()).toBe(0); // a switch starts off
    l.setOn(true);
    expect(l.postedDrawW()).toBe(60);
    expect(l.drawNowW()).toBe(60);
    expect(l.meterLineKey()).toBe(l.getTemplatePath() ?? l.stuffId);
  });

  it('⭐ unpowered, it draws nothing — but still asks its rated draw of the feeder', () => {
    const l = makeStuff(() => new SwitchedAppliance());
    meter(l, 'commercial', false);
    l.setDrawW(60);
    l.setOn(true);
    expect(l.drawNowW()).toBe(0);
    expect(l.postedDrawW()).toBe(60);
  });

  it('⭐ the intake pump states no draw and draws its posture (D6)', () => {
    const p = makeStuff(() => new ElectricPump());
    const packing = makeStuff(() => new Tool());
    packing.setCapabilities(['packing']);
    ContainmentApi.move(packing, p);
    meter(p, 'industrial', true);
    expect(p.getDrawW()).toBe(0);
    expect(p.postedDrawW()).toBe(0); // switched off
    p.setOn(true);
    expect(p.postedDrawW()).toBe(60_000);
    expect(p.drawNowW()).toBe(60_000);
  });

  it('a draw never passes the posture ceiling', () => {
    const l = makeStuff(() => new SwitchedAppliance());
    meter(l, 'domestic', true);
    l.setDrawW(5_000);
    l.setOn(true);
    expect(l.postedDrawW()).toBe(3_000);
  });

  it('a charger with nothing on it wants no power', () => {
    const c = makeStuff(() => new Charger());
    meter(c, 'commercial', true);
    c.setDrawW(10);
    expect(c.wantsPower()).toBe(false);
    expect(c.drawNowW()).toBe(0);
  });

  it('a charger draws while a battery on it is not full, not once it is', () => {
    const c = makeStuff(() => new Charger());
    meter(c, 'commercial', true);
    c.setDrawW(10);
    const phone = makeStuff(() => new Phone());
    phone.setCapacityWh(12);
    phone.setChargeFraction(0.5);
    vi.spyOn(c, 'getPlaced').mockReturnValue([phone] as never);
    // It rests in a place (on its floor): plugged in.
    vi.spyOn(c, 'getContainer').mockReturnValue({ isPlace: () => true } as never);
    expect(c.wantsPower()).toBe(true);
    expect(c.drawNowW()).toBe(10);
    phone.setChargeFraction(1);
    expect(c.wantsPower()).toBe(false);
  });

  it('⭐ a charger kept anywhere but a place — on a shop\'s shelf, carried — is not plugged in', () => {
    const c = makeStuff(() => new Charger());
    meter(c, 'commercial', true);
    c.setDrawW(10);
    const phone = makeStuff(() => new Phone());
    phone.setCapacityWh(12);
    phone.setChargeFraction(0.5);
    vi.spyOn(c, 'getPlaced').mockReturnValue([phone] as never);
    vi.spyOn(c, 'getContainer').mockReturnValue({ isPlace: () => false } as never);
    expect(c.isPluggedIn()).toBe(false);
    expect(c.wantsPower()).toBe(false);
    expect(c.drawNowW()).toBe(0);
    expect(c.stateLine()).toBe('It is not plugged in.');
  });

  it('⭐ a cold store draws its rated figure times its compressor’s duty (D5)', () => {
    const f = makeStuff(() => new ColdStore());
    meter(f, 'commercial', true);
    f.setDrawW(150);
    vi.spyOn(f, 'climateDuty').mockReturnValue(0.4);
    expect(f.postedDrawW()).toBeCloseTo(60, 6);
    vi.mocked(f.climateDuty).mockReturnValue(1);
    expect(f.drawNowW()).toBe(150);
  });

  it('⚠ a negative draw is refused loudly', () => {
    const l = makeStuff(() => new SwitchedAppliance());
    expect(() => l.setDrawW(-1)).toThrow(/0 or more/);
  });
});

