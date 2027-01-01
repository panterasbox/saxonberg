/**
 * **The depot** — the interface, where a lane touches the local economy.
 *
 *  - ⭐ **AC10's second half**: after a tender the goods are in the
 *    CARRIER'S hands and the shipper is not — custody moved, ownership
 *    did not, and the bill is what says so. That gap is the whole of
 *    what bailment is.
 *  - ⚠ **AC11**: the receipt is a filed RECORD; the bearer object was cut
 *    you can be robbed of; a **registered** one is a record and mints
 *    nothing at all. The asymmetry IS the design.
 *  - and the refusals that keep the desk honest: no carrier, no
 *    destination, nowhere to put it.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { ExecutionContextApi } from '@saxonberg/server/mud/api/execution-context';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import { Idea } from '@saxonberg/server/mud/lib/stuff/Idea';
import { ContainerMixin } from '@saxonberg/server/mud/lib/spatial/Container';
import { ContainableMixin } from '@saxonberg/server/mud/lib/spatial/Containable';
import { makeStuff, makeStuffAtPath } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { Container } from '@saxonberg/server/mud/lib/spatial/Container';
import type { Containable } from '@saxonberg/server/mud/lib/spatial/Containable';
import { EmployedMixin } from '@saxonberg/server/mud/lib/employment/Employed';
import { stampTemplatePathForTest } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import Sheet from '@saxonberg/server/mud/platform/thing/Sheet';
import DepotCounter from '../thing/DepotCounter';
import Warehouse from '../thing/Warehouse';
import WaybillRegistry from '../idea/WaybillRegistry';
import { WAYBILL_REGISTRY_PATH } from '../lib/haulage/ShipmentDesk';
import {
  CARRIER,
  DEPOT,
  business,
  clerk,
  installStore,
} from './haulage-fixtures';
import { TestHarnessApi } from '@saxonberg/server/mud/api/test-harness';

class TestRoom extends ContainerMixin(Idea) {
  static _mixinName = 'HaulageTestRoom';
}
class Crate extends ContainableMixin(Idea) {
  static _mixinName = 'HaulageTestCrate';
}
class Hand extends EmployedMixin(ContainerMixin(ContainableMixin(Idea))) {
  static _mixinName = 'HaulageTestHand';
}

const QUAY = '/world/terminus/coast/estuary/lower-towpath';
const YARD = '/world/terminus/hills/rejection/place/pithead-yard';

/** ⚠ Here rather than in the fixtures — see the note there. */
async function asClerk<T>(fn: () => Promise<T>): Promise<T> {
  return ExecutionContextApi.runRoot(null, 'haulage.test', () => {
    ExecutionContextApi.tagActingAuthor(clerk());
    return fn();
  }, { acting: { boundary: 'test' } }) as Promise<T>;
}

let quay: TestRoom;
let registry: WaybillRegistry;

/** Serve the registry singleton and the businesses by path. */
function installSingletons(): void {
  registry = makeStuffAtPath(
    () => new WaybillRegistry(),
    WAYBILL_REGISTRY_PATH,
  );
  const real = StuffApi.singleton.bind(StuffApi);
  vi.spyOn(StuffApi, 'singleton').mockImplementation(((path: string) => {
    if (path === WAYBILL_REGISTRY_PATH) {
      return Promise.resolve(registry as unknown as Stuff);
    }
    if (path === CARRIER || path === DEPOT) {
      return Promise.resolve(business(path) as unknown as Stuff);
    }
    return real(path);
  }) as typeof StuffApi.singleton);
}

beforeEach(() => {
  installV1QuantityMarshallers();
  StuffApi.clearAll();
  installStore();
  vi.spyOn(WorldClockApi, 'getNow').mockReturnValue(Quantity.of(10_000, 's'));
  quay = makeStuffAtPath(() => new TestRoom(), QUAY);
  installSingletons();
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

function counter(): DepotCounter {
  const c = makeStuff(() => new DepotCounter());
  c.setCarrierPath(CARRIER);
  ContainmentApi.move(c as unknown as Stuff & Containable, quay as unknown as Stuff & Container);
  return c;
}

describe('the shipping desk', () => {
  it('⭐ AC10 — custody moves to the carrier; the shipper is elsewhere', async () => {
    const desk = counter();
    const crate = makeStuff(() => new Crate());
    ContainmentApi.move(crate, quay as unknown as Stuff & Container);

    const out = await asClerk(() =>
      desk.accept({
        goods: crate as unknown as Stuff & Containable,
        destination: YARD,
        shipper: '/platform/agent/Avatar/merchant',
        declaredValueMinor: 120,
      }),
    );
    expect(out.ok).toBe(true);

    // The goods are in the carrier's hands — on the desk, which is the
    // depot's own hold when none is authored…
    expect(crate.getContainer()).toBe(desk);
    // …and the paper is what proves it. Custody moved; OWNERSHIP did
    // not, and nothing here touched a chattel stamp.
    const filed = await registry.freightOf(business(CARRIER));
    expect(filed).toHaveLength(1);
    expect(filed[0]!.from).toBe(QUAY);
    expect(filed[0]!.to).toBe(YARD);
    expect(filed[0]!.shipper).toBe('/platform/agent/Avatar/merchant');
    expect(filed[0]!.via).toBe('ship');
  });

  it('puts goods in the SHED when one is authored', async () => {
    const shed = makeStuffAtPath(
      () => new Warehouse(),
      '/world/terminus/city/goods-yards/thing/warehouse',
    );
    ContainmentApi.move(
      shed as unknown as Stuff & Containable,
      quay as unknown as Stuff & Container,
    );
    const desk = counter();
    desk.setHoldPath('/world/terminus/city/goods-yards/thing/warehouse');
    const crate = makeStuff(() => new Crate());
    ContainmentApi.move(crate, quay as unknown as Stuff & Container);

    await asClerk(() =>
      desk.accept({
        goods: crate as unknown as Stuff & Containable,
        destination: YARD,
        shipper: '/platform/agent/Avatar/merchant',
        declaredValueMinor: 0,
      }),
    );
    expect(crate.getContainer()).toBe(shed);
  });

  it('refuses when it acts for no carrier, or names no destination', async () => {
    const orphan = makeStuff(() => new DepotCounter());
    ContainmentApi.move(
      orphan as unknown as Stuff & Containable,
      quay as unknown as Stuff & Container,
    );
    const crate = makeStuff(() => new Crate());
    ContainmentApi.move(crate, quay as unknown as Stuff & Container);
    const tender = {
      goods: crate as unknown as Stuff & Containable,
      destination: YARD,
      shipper: '/platform/agent/Avatar/merchant',
      declaredValueMinor: 0,
    };
    const noCarrier = await asClerk(() => orphan.accept(tender));
    expect(noCarrier.ok).toBe(false);
    expect(noCarrier.ok === false && noCarrier.reason).toMatch(/no carrier/);

    const desk = counter();
    const noWhere = await asClerk(() =>
      desk.accept({ ...tender, destination: '  ' }),
    );
    expect(noWhere.ok).toBe(false);
    expect(noWhere.ok === false && noWhere.reason).toMatch(/no destination/);
  });

  it('a depot counter is an attendant queue and a desk at once', () => {
    const desk = counter();
    expect(MixinApi.isAttendant(desk as unknown as Stuff)).toBe(true);
    expect(
      MixinApi.isActive(desk as unknown as Stuff, 'ShipmentDeskMixin'),
    ).toBe(true);
  });
});

describe('the warehouse', () => {
  it('⚠ AC11 — the receipt is a RECORD, and there is no object to mint', async () => {
    /*
     * ⭐ AC11 shipped as a bearer/registered split: a `BearerReceipt`
     * Thing you could be robbed of, versus a row naming a person. The
     * object half was CUT, because it was proof of nothing — no
     * `withdraw`, no claim check, nothing anywhere read `receiptPath`
     * back, so holding the slip entitled the holder to nothing and
     * stealing it accomplished nothing. A prop with a strong docstring.
     *
     * The bearer form returns with the act that would give it meaning.
     * Until then the record IS the receipt.
     */
    const shed = makeStuff(() => new Warehouse());
    shed.setBaileePath(DEPOT);
    ContainmentApi.move(
      shed as unknown as Stuff & Containable,
      quay as unknown as Stuff & Container,
    );

    const goods = makeStuff(() => new Crate());
    ContainmentApi.move(goods, quay as unknown as Stuff & Container);
    const filed = await asClerk(() =>
      shed.depositFor(
        goods as unknown as Stuff & Containable,
        '/platform/agent/Avatar/merchant',
      ),
    );
    expect(filed.receiptPath).toMatch(/warehouse-receipts/);
    // Nothing was minted — `deposit` hands back a path and nothing else.
    expect(Object.keys(filed)).toEqual(['receiptPath']);
  });

  it('takes the goods into store and names who they belong to', async () => {
    const shed = makeStuff(() => new Warehouse());
    shed.setBaileePath(DEPOT);
    ContainmentApi.move(
      shed as unknown as Stuff & Containable,
      quay as unknown as Stuff & Container,
    );
    const goods = makeStuff(() => new Crate());
    ContainmentApi.move(goods, quay as unknown as Stuff & Container);

    await asClerk(() =>
      shed.depositFor(
        goods as unknown as Stuff & Containable,
        '/platform/agent/Avatar/brewer',
      ),
    );
    expect(goods.getContainer()).toBe(shed);
    const held = await registry.receiptsOf(business(DEPOT));
    expect(held).toHaveLength(1);
    expect(held[0]!.depositor).toBe('/platform/agent/Avatar/brewer');
  });

  it('⭐ the depositor takes the crate back at the depot, while the warehouseman keeps the book', async () => {
    const shed = makeStuff(() => new Warehouse());
    shed.setBaileePath(DEPOT);
    shed.keeperPositions = ['warehouseman'];
    stampTemplatePathForTest(shed as unknown as Stuff, '/world/terminus/city/goods-yards/thing/warehouse');
    ContainmentApi.move(shed as unknown as Stuff & Containable, quay as unknown as Stuff & Container);
    const crate = makeStuff(() => new Crate());
    stampTemplatePathForTest(crate as unknown as Stuff, '/stuff/thing/crate');
    ContainmentApi.move(crate, quay as unknown as Stuff & Container);
    const brewer = makeStuffAtPath(() => new Hand(), '/platform/agent/Avatar/brewer');
    ContainmentApi.move(brewer as unknown as Stuff & Containable, quay as unknown as Stuff & Container);
    await asClerk(() =>
      shed.depositFor(crate as unknown as Stuff & Containable, '/platform/agent/Avatar/brewer'),
    );
    expect(crate.getContainer()).toBe(shed);

    // Nobody on shift: refused.
    const refused = await asClerk(() => TestHarnessApi.actAs(brewer as unknown as Stuff, () => shed.withdraw(brewer as unknown as Stuff, 'crate')));
    expect(refused).toMatchObject({ ok: false, reason: 'no-keeper' });

    const man = makeStuffAtPath(() => new Hand(), '/platform/agent/Avatar/warehouseman');
    (man as unknown as { employments: unknown }).employments = [
      { organizationPath: DEPOT, positionKey: 'warehouseman', status: 'on-shift', hiredAt: 0, onShiftSince: 0 },
    ];
    ContainmentApi.move(man as unknown as Stuff & Containable, quay as unknown as Stuff & Container);
    const out = await asClerk(() => TestHarnessApi.actAs(brewer as unknown as Stuff, () => shed.withdraw(brewer as unknown as Stuff, 'crate')));
    expect(out.ok).toBe(true);
    expect(crate.getContainer()).toBe(brewer);
    expect(await registry.receiptsOf(business(DEPOT))).toEqual([
      expect.objectContaining({ depositor: '/platform/agent/Avatar/brewer' }),
    ]);
  });

  it('refuses a receipt nobody can redeem', async () => {
    const shed = makeStuff(() => new Warehouse());
    shed.setBaileePath(DEPOT);
    ContainmentApi.move(
      shed as unknown as Stuff & Containable,
      quay as unknown as Stuff & Container,
    );
    const goods = makeStuff(() => new Crate());
    ContainmentApi.move(goods, quay as unknown as Stuff & Container);
    await expect(
      asClerk(() => shed.depositFor(goods as unknown as Stuff & Containable, '')),
    ).rejects.toThrow(/nobody to write the receipt to/);
  });

  it('⚠ a shed that names no bailee refuses — nobody would owe the duty', async () => {
    const orphan = makeStuff(() => new Warehouse());
    ContainmentApi.move(
      orphan as unknown as Stuff & Containable,
      quay as unknown as Stuff & Container,
    );
    const goods = makeStuff(() => new Crate());
    ContainmentApi.move(goods, quay as unknown as Stuff & Container);
    await expect(
      asClerk(() =>
        orphan.depositFor(
          goods as unknown as Stuff & Containable,
          '/platform/agent/Avatar/brewer',
        ),
      ),
    ).rejects.toThrow(/duty of care/);
  });
});

describe('⭐ the bearer receipt', () => {
  const PAPER = '/test/thing/receipt-paper';

  async function bearerShed(): Promise<{ shed: Warehouse; crate: Crate; brewer: Hand; carter: Hand }> {
    const shed = makeStuff(() => new Warehouse());
    shed.setBaileePath(DEPOT);
    shed.keeperPositions = ['warehouseman'];
    shed.terms = { allowancePct: 10, feeMinorPerKg: 0, bearer: true };
    shed.receiptPaper = PAPER;
    stampTemplatePathForTest(shed as unknown as Stuff, '/world/terminus/city/goods-yards/thing/warehouse');
    ContainmentApi.move(shed as unknown as Stuff & Containable, quay as unknown as Stuff & Container);
    const man = makeStuffAtPath(() => new Hand(), '/platform/agent/Avatar/warehouseman');
    (man as unknown as { employments: unknown }).employments = [
      { organizationPath: DEPOT, positionKey: 'warehouseman', status: 'on-shift', hiredAt: 0, onShiftSince: 0 },
    ];
    ContainmentApi.move(man as unknown as Stuff & Containable, quay as unknown as Stuff & Container);
    const brewer = makeStuffAtPath(() => new Hand(), '/platform/agent/Avatar/brewer');
    ContainmentApi.move(brewer as unknown as Stuff & Containable, quay as unknown as Stuff & Container);
    const carter = makeStuffAtPath(() => new Hand(), '/platform/agent/Avatar/carter');
    ContainmentApi.move(carter as unknown as Stuff & Containable, quay as unknown as Stuff & Container);
    const crate = makeStuff(() => new Crate());
    stampTemplatePathForTest(crate as unknown as Stuff, '/stuff/thing/crate');
    ContainmentApi.move(crate, brewer as unknown as Stuff & Container);
    const real = StuffApi.clone.bind(StuffApi);
    vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
      if (path === PAPER) return makeStuff(() => new Sheet()) as never;
      return real(path);
    }) as typeof StuffApi.clone);
    return { shed, crate, brewer, carter };
  }

  const sheetsOf = (h: Hand): Sheet[] =>
    (h as unknown as Stuff & Container).getContents().filter((c): c is Sheet => c instanceof Sheet) as Sheet[];

  it('the keeper hands the depositor a receipt on paper, bound to a frozen edition', async () => {
    const { shed, crate, brewer } = await bearerShed();
    const out = await asClerk(() => shed.deposit(crate as unknown as Stuff & Containable, brewer as unknown as Stuff));
    expect(out.ok).toBe(true);
    const [paper] = sheetsOf(brewer);
    expect(paper).toBeDefined();
    expect(paper!.getBoundTo()).toMatch(/warehouse-receipts\/[^/]+\/editions\//);
    await paper!.refreshMarks(brewer as unknown as Stuff);
    expect(paper!.getMarkText()).toMatch(/BEARER/);
  });

  it('⭐ whoever presents it draws the goods; the depositor without it is refused', async () => {
    const { shed, crate, brewer, carter } = await bearerShed();
    await asClerk(() => shed.deposit(crate as unknown as Stuff & Containable, brewer as unknown as Stuff));
    const [paper] = sheetsOf(brewer);
    ContainmentApi.move(paper as unknown as Stuff & Containable, carter as unknown as Stuff & Container);
    expect(await asClerk(() => TestHarnessApi.actAs(brewer as unknown as Stuff, () => shed.withdraw(brewer as unknown as Stuff, 'crate')))).toMatchObject({
      ok: false,
      reason: 'no-receipt',
    });
    const out = await asClerk(() => TestHarnessApi.actAs(carter as unknown as Stuff, () => shed.withdraw(carter as unknown as Stuff, 'crate')));
    expect(out.ok).toBe(true);
    expect(crate.getContainer()).toBe(carter);
    // Spent: answered so, and the paper stays in hand.
    expect(await asClerk(() => TestHarnessApi.actAs(carter as unknown as Stuff, () => shed.withdraw(carter as unknown as Stuff, 'crate')))).toMatchObject({
      ok: false,
      reason: 'already-settled',
    });
    expect(paper!.getContainer()).toBe(carter);
  });

  it('a hand copy is bound to nothing and presents nothing', async () => {
    const { shed, crate, brewer, carter } = await bearerShed();
    await asClerk(() => shed.deposit(crate as unknown as Stuff & Containable, brewer as unknown as Stuff));
    const copy = makeStuff(() => new Sheet());
    copy.setMarkText('RECEIVED into warehouse: a crate. To be delivered to the BEARER.');
    ContainmentApi.move(copy as unknown as Stuff & Containable, carter as unknown as Stuff & Container);
    expect(await asClerk(() => TestHarnessApi.actAs(carter as unknown as Stuff, () => shed.withdraw(carter as unknown as Stuff, 'crate')))).toMatchObject({
      ok: false,
      reason: 'no-receipt',
    });
  });
});
