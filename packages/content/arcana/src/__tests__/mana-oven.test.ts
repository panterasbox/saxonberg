/**
 * ManaOven: an oven that is hot while its supply answers
 * and dark when it does not, with no fuel, no smoke and no air wanted; and it
 * is what a craft asks of a heat.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { BiomeApi } from '@saxonberg/server/mud/api/biome';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { ExecutionContextApi } from '@saxonberg/server/mud/api/execution-context';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import Location from '@saxonberg/server/mud/lib/place/Location';
import CartesianZone from '@saxonberg/server/mud/platform/idea/zone/CartesianZone';
import { Creature } from '@saxonberg/server/mud/lib/creature/Creature';
import { makeStuff, stampTemplatePathForTest } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import ManaMain from '../thing/ManaMain';
import ManaCell from '../thing/ManaCell';
import ManaOven from '../thing/ManaOven';

const MAIN = '/world/test/thing/oven-main';

let main: ManaMain;
let oven: ManaOven;
let room: Location;

beforeEach(() => {
  installV1QuantityMarshallers();
  StuffApi.clearAll();
  WorldClockApi._resetForTesting();
  main = makeStuff(() => new ManaMain());
  stampTemplatePathForTest(main, MAIN);
  main.setCapacityTau(100000);
  main.installChargeReserve();
  room = makeStuff(() => new Location());
  room.setExtent(2);
  makeStuff(() => new CartesianZone()).addLocation(room, 0, 0, 0);
  oven = makeStuff(() => new ManaOven());
  oven.setMainsRef(MAIN);
  oven.setCapacityTau(200);
  oven.installChargeReserve();
  oven.spendCharge(200);
  oven.setBurnTemperatureK(700);
  oven.setMaxBurnPowerW(9000);
  oven.lit = true;
  ContainmentApi.move(oven as never, room as never);
});
afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
  StuffApi.clearAll();
});

describe('the mana oven', () => {
  it('⭐ holds its heat off the line, and a craft finds it', () => {
    const cook = makeStuff(() => new Creature());
    ContainmentApi.move(cook as never, room as never);
    expect(MixinApi.isBurner(oven) && MixinApi.isContainer(oven) && MixinApi.isPlacing(oven)).toBe(true);
    expect(oven.isLit()).toBe(true);
    expect(oven.getTemperature().rawValue()).toBe(700);
    expect(cook.reachableHeatK()).toBe(700);
    expect(oven.getStoredTau()).toBe(200);
    expect(oven.fireLook()).toBe('There is no fire in it, only heat.');
  });

  it('⭐ dark when the supply is, in the supply’s own words, and alight again by itself', () => {
    oven.getTemperature();
    main.setClosed(true);
    expect(oven.isLit()).toBe(false);
    expect(oven.fuelRemaining()).toBe(0);
    expect(oven.getEmittedFlux().rawValue()).toBe(0);
    expect(oven.fireLook()).toBe('It is dark — it has been shut off.');
    main.setClosed(false);
    main.setSevered(true);
    expect(oven.fireLook()).toBe('It is dark — the line is broken.');
    main.setSevered(false);
    expect(oven.isLit()).toBe(true);
    expect(oven.getTemperature().rawValue()).toBe(700);
  });

  it('a cell in the bay runs it with the line down, until the cell is spent', () => {
    main.setClosed(true);
    const cell = makeStuff(() => new ManaCell());
    cell.setCapacityTau(50);
    cell.installChargeReserve();
    oven.occupy(cell as never, 'battery');
    expect(oven.isLit()).toBe(true);
    cell.spendCharge(cell.getStoredTau());
    expect(oven.isLit()).toBe(false);
  });

  it('⭐ a spent cell left in the bay does not stand between it and a live line', () => {
    const cell = makeStuff(() => new ManaCell());
    cell.setCapacityTau(50);
    cell.installChargeReserve();
    oven.occupy(cell as never, 'battery');
    expect(oven.getSupplyMode()).toBe('cell');
    cell.spendCharge(cell.getStoredTau());
    expect(oven.getSupplyMode()).toBe('main');
    expect(oven.isLit()).toBe(true);
    // …and with the line down too, it is a spent cell and says so.
    main.setClosed(true);
    oven.spendCharge(oven.getStoredTau());
    expect(oven.getSupplyMode()).toBe('cell');
    expect(oven.isLit()).toBe(false);
  });

  it('⭐ keeping hot costs; put out it owes nothing, and a read inside a held world bills nothing', () => {
    let now = 1000;
    vi.spyOn(WorldClockApi, 'getNow').mockImplementation(() => Quantity.of(now, 's'));
    vi.spyOn(WorldClockApi, 'toRealSeconds').mockImplementation((s) => s);
    main.setClosed(true);
    oven.receiveCharge(200);
    oven.standbyWatts = 1500;
    oven.reconcileStandby();
    const full = oven.getStoredTau();
    now += 600;
    const release = ExecutionContextApi.holdWorldStill('a test walk');
    try {
      oven.isLit();
      oven.fireLook();
      expect(oven.getStoredTau()).toBe(full);
    } finally {
      release();
    }
    oven.reconcileStandby();
    const left = oven.getStoredTau();
    expect(left).toBeLessThan(full);
    oven.lit = false;
    oven.reconcileStandby();
    now += 600;
    oven.reconcileStandby();
    expect(oven.getStoredTau()).toBe(left);
    // Lit again, the time it stood cold is not on the bill.
    oven.lit = true;
    oven.reconcileStandby();
    expect(oven.getStoredTau()).toBe(left);
  });

  it('no smoke, no bad air, no fuel to put in, and no flame for a gas to find', () => {
    const before = BiomeApi.resolveAtmosphereContentsFor(room as never).map((c) => [c.type, c.amount]);
    oven.exhaustTick(3600);
    expect(BiomeApi.resolveAtmosphereContentsFor(room as never).map((c) => [c.type, c.amount])).toEqual(before);
    expect(oven.stoke(makeStuff(() => new Creature()))).toEqual({ ok: false, reason: 'no-bed' });
    expect(oven.isFlameEnclosed()).toBe(true);
    // …so air gone bad does not put it out (`FireChemistry`: a heat that wants none).
    expect(oven.drawsAir()).toBe(false);
    oven.setDraught(0);
    expect(oven.getHeldTemperatureK()).toBe(700);
  });
});
