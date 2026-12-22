/**
 * PowerLedger as the meter keeper (power-utility W3: S17, D10, D15, D18) —
 * ⭐ **the holder reads their meter, posts an order, enrolls; nobody else
 * does; a new holder starts clean; the people inside are told what went
 * out.**
 *
 * The claims:
 *  - `meterFor` answers the holder a worded `MeterView` — each line's draw,
 *    kWh and cost, the order, enrollment, the billing word by the pen rule;
 *  - a non-holder is refused `not-your-meter`, the street `no-meter`;
 *  - ⭐ from anywhere (owner ruling 2026-12-03): the premises you stand in
 *    if it admits you, else the only one you hold, several `which-meter`,
 *    and `--at` names one by its name words (`no-such-premises` when none);
 *  - `placeInOrder` matches a word against the names the appliances posted,
 *    places it, takes it out with `off`, and refuses a word nothing
 *    answers, a place past the end and a place that is not a number;
 *  - `enroll` / `withdraw`, `already-enrolled`, and `no-utility` where no
 *    utility serves the premises;
 *  - a new book reads the claim's seeds once; a new holder clears the
 *    order and enrollment (D18);
 *  - a shed line and a whole-premises shed are told to the people in the
 *    premises' loaded places, and so is their return.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, expect, beforeEach, afterEach, vi } from 'vitest';
import { itAsLedger as it } from './as-ledger';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { AppApi } from '@saxonberg/server/mud/api/app';
import { AppSettingKeys } from '@saxonberg/server/mud/lib/config/AppSettings';
import { ParcelApi } from '@saxonberg/server/mud/api/parcel';
import { AccessApi } from '@saxonberg/server/mud/api/access';
import { DocumentApi } from '@saxonberg/server/mud/api/document';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { MessageApi } from '@saxonberg/server/mud/api/message';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { ContractApi } from '@saxonberg/server/mud/api/contract';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import Place from '@saxonberg/server/mud/lib/stuff/Place';
import { Template } from '@saxonberg/server/mud/lib/stuff/Template';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { ParcelOwner, ParcelRecord } from '@saxonberg/server/mud/lib/parcel/ParcelRecord';
import { makeStuff, makeStuffAtPath } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import PowerLedger, { POWER_LEDGER_PATH } from '../idea/PowerLedger';
import Utility from '../idea/Utility';
import { PowerMeter } from '../lib/PowerMeter';
import SwitchedAppliance from './switched-appliance';
import type { MeterWhere } from '@saxonberg/server/mud/lib/supply/MeterKeeper';
import { ProxyApi } from '@saxonberg/server/mud/api/proxy';
/**
 * ⭐ The ledger's book-keeping methods admit only the grid and the ledger
 * itself (the /finalize audit, finding 9); this test drives them as the
 * ledger would, on its raw target (the `RAW_TARGET` seam).
 */
function trustedLedger(proxy: unknown): PowerLedger {
  return (proxy as Record<symbol, PowerLedger>)[ProxyApi.RAW_TARGET]!;
}


const STORE = '/world/t/store';
const SHOP = '/world/t/store/shop';
const LIGHT = '/world/t/store/thing/shop-light';
const CHARGER = '/world/t/store/thing/charger';
const UTILITY = '/world/t/idea/grid/power';

/** The document store, in memory. */
const store = new Map<string, Record<string, unknown>>();
/** Who holds what, by extent. */
let holders: Record<string, ParcelOwner> = {};
/** Who the title admits. */
let admitted = true;
/** The claim's seeds. */
let claim: { order: string[]; enrolled: boolean } | null = null;

const terminus: ParcelOwner = { kind: 'group', path: '/world/terminus/groups/terminus' };
const alice: ParcelOwner = { kind: 'player', templatePath: '/platform/agent/Avatar/alice' };
const bob: ParcelOwner = { kind: 'player', templatePath: '/platform/agent/Avatar/bob' };

function ledger(): PowerLedger {
  const l = trustedLedger(makeStuffAtPath(() => new PowerLedger(), POWER_LEDGER_PATH));
  l.setRegisterPrefix('/system/energy/ledger');
  l.setRegisterOwner('/system/energy');
  l.setRegisterKind('power-ledger');
  // The grid as the meter reads it (a test stands no catalogue): it plans
  // nothing and carries no premises on its own source.
  l.attachGrid({ redispatch: async () => {}, ownSupplyOf: () => null } as never);
  return l;
}

function utility(pricing: 'moving' | 'free' = 'moving'): Utility {
  const u = makeStuffAtPath(() => new Utility(), UTILITY) as Utility;
  u.setName('Terminus Power');
  u.setPricing(pricing);
  return u;
}

/** An appliance in the shop, resolved on the main and drawing. */
function appliance(path: string, short: string, keywords: string[], drawW: number): SwitchedAppliance {
  const room = (StuffApi.findByTemplatePath(SHOP) as Place | null) ?? (makeStuffAtPath(() => new Place(), SHOP) as Place);
  const l = makeStuffAtPath(() => new SwitchedAppliance(), path) as SwitchedAppliance;
  l.setShortDescription(short);
  l.setKeywords(keywords);
  ContainmentApi.move(l as never, room as never);
  const seam = l as unknown as { _resolved: boolean; _powerBand: string; _powerNodeRef: string | null };
  seam._resolved = true;
  seam._powerBand = 'commercial';
  seam._powerNodeRef = 'main:avenue';
  l.setDrawW(drawW);
  l.setOn(true);
  return l;
}

/** The shop: three shop lights and a charger, posted to a live, priced book. */
async function shop(l: PowerLedger, withUtility = true): Promise<void> {
  for (let i = 0; i < 3; i++) appliance(LIGHT, 'shop light', ['lights', 'light'], 60);
  appliance(CHARGER, 'charger', ['charger'], 10);
  await l.postPlace(SHOP, 1_000);
  l.price(STORE, true, 0.15, 1_000);
  l.serve(STORE, { utility: withUtility ? UTILITY : '', shedLines: [], whole: false }, 1_000);
  l.price(STORE, true, 0.15, 1_000 + 3_600);
}

const giver = (): Stuff => makeStuff(() => new Place()) as unknown as Stuff;

/** Which meter a call means: where the giver stands, and the `--at` words. */
const here = (placePath: string, at = ''): MeterWhere => ({ placePath, at });

/** The extents the giver's titles hold (`AccessApi.heldExtents`). */
let held: string[] = [];

beforeEach(() => {
  StuffApi.clearAll();
  store.clear();
  holders = { [STORE]: alice, [UTILITY]: terminus };
  admitted = true;
  held = [];
  claim = null;
  vi.spyOn(AccessApi, 'heldExtents').mockImplementation(async () => held);
  vi.spyOn(AppApi, 'setting').mockImplementation((k: string) =>
    k === AppSettingKeys.energyBandCommercialW ? '12000' : '',
  );
  vi.spyOn(DocumentApi, 'read').mockImplementation((async (path: string) => {
    const data = store.get(path);
    return data === undefined ? null : { getData: () => structuredClone(data) };
  }) as never);
  vi.spyOn(DocumentApi, 'saveToRegister').mockImplementation((async (
    _reg: unknown,
    path: string,
    data: Record<string, unknown>,
  ) => {
    store.set(path, structuredClone(data));
  }) as never);
  vi.spyOn(ParcelApi, 'powerOf').mockImplementation((path: string) =>
    path.startsWith(STORE)
      ? { band: 'commercial', feeder: 'main:avenue', source: null, parcel: null, premises: STORE }
      : { band: 'off-grid', feeder: '', source: null, parcel: null, premises: null },
  );
  vi.spyOn(ParcelApi, 'ownerOf').mockImplementation(async (path: string) => {
    const hit = Object.keys(holders)
      .filter((e) => path === e || path.startsWith(`${e}/`))
      .sort((a, b) => b.length - a.length)[0];
    return hit === undefined ? null : holders[hit]!;
  });
  vi.spyOn(ParcelApi, 'coveringParcelOfSync').mockImplementation((path: string) =>
    claim === null || path !== STORE
      ? null
      : ({
          getExtent: () => STORE,
          getPowerOrder: () => claim!.order,
          getDemandResponse: () => claim!.enrolled,
        } as unknown as ParcelRecord),
  );
  vi.spyOn(AccessApi, 'canAtPath').mockImplementation(async () => admitted);
  // The giver is who is acting (the controllers pass the command giver).
  vi.spyOn(AccessApi, 'requireActor').mockImplementation(() => undefined);
  // No row at the store's extent: the premises is named by the place you stand in.
  vi.spyOn(Template, 'findByPath').mockResolvedValue(null);
  // The meter is read an hour after the shop's books opened.
  vi.spyOn(WorldClockApi, 'getNow').mockReturnValue({ rawValue: () => 4_600 } as never);
  // The midnight settle's cron is armed on the first load; no clock here.
  vi.spyOn(WorldClockApi, 'cron').mockReturnValue({} as never);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('⭐ the premises, named mid-sentence', () => {
  it('⭐ a titled zone reads as a definite description; a proper name is kept', async () => {
    const l = ledger();
    vi.spyOn(Template, 'findByPath').mockResolvedValue({} as never);
    let title = 'The General Store';
    vi.spyOn(StuffApi, 'singleton').mockImplementation((async () => ({
      getPresentation: () => title,
    })) as never);
    expect(await l.premisesName(STORE, SHOP)).toBe('the general store');
    title = "Hallett's";
    expect(await l.premisesName(STORE, SHOP)).toBe("Hallett's");
  });
});

describe('⭐ power — the meter, as its holder reads it', () => {
  it('⭐ the holder reads each line’s draw, kWh and cost, the order and enrollment', async () => {
    const l = ledger();
    utility();
    await shop(l);
    const answer = await l.meterFor(giver(), here(SHOP));
    expect(answer.ok).toBe(true);
    if (!answer.ok) return;
    const v = answer.facts;
    expect(v.band).toBe('commercial');
    expect(v.feeder).toBe('main:avenue');
    expect(v.utility).toBe('Terminus Power');
    expect(v.supply).toBe('live');
    expect(v.rate).toBe('0.15');
    expect(v.billing).toBe('billed'); // alice holds it; the city holds the utility
    expect(v.drawFigure).toBe('190');
    expect(v.drawUnit).toBe('W');
    expect(v.kWh).toBe('0.2'); // 190 W for an hour
    expect(v.cost).toBe('0.03');
    expect(v.lines).toEqual([
      { label: 'the shop lights', shed: false, drawFigure: '180', drawUnit: 'W', kWh: '0.2', cost: '0.03' },
      { label: 'the charger', shed: false, drawFigure: '10', drawUnit: 'W', kWh: '0.0', cost: '0.00' },
    ]);
    expect(v.order).toEqual([]);
    expect(v.enrolled).toBe(false);
  });

  it('⭐ a credit the utility could not cover is owed — an arrears row the other way — and the meter says so', async () => {
    const l = ledger();
    const u = utility();
    await shop(l);
    vi.spyOn(ContractApi, 'arrearsOwed').mockResolvedValue(null);
    const rows = vi.spyOn(ContractApi, 'arrearsOn').mockResolvedValue([]);
    const before = await l.meterFor(giver(), here(SHOP));
    expect(before.ok && before.facts.credit).toBeNull();
    // ⭐ Read from the row (the utility the debtor, this premises the origin,
    // this holder the creditor), never the book.
    rows.mockImplementation(async (debtor: string, origin: string) =>
      debtor === u.getAccountPath() && origin === STORE
        ? [
            { contractId: 'c1', owedMinor: 6, creditorKey: alice.templatePath },
            // ⚠ The last holder's credit is theirs: never shown to this one.
            { contractId: 'c0', owedMinor: 50, creditorKey: '/platform/agent/Avatar/carol' },
          ]
        : [],
    );
    const answer = await l.meterFor(giver(), here(SHOP));
    expect(answer.ok && answer.facts.credit).toBe('0.06 zorkmids');
    expect(Object.keys(l.bookOf(STORE)!.toData())).not.toContain('creditCarriedMinor');
    expect(Object.keys(l.bookOf(STORE)!.toData())).not.toContain('arrears');
  });

  it('⭐ one pen with the utility: the cost is shown and not billed', async () => {
    const l = ledger();
    utility();
    holders[STORE] = terminus;
    await shop(l);
    const answer = await l.meterFor(giver(), here(SHOP));
    expect(answer.ok && answer.facts.billing).toBe('not-billed');
  });

  it('a utility that makes power free: no cost at all', async () => {
    const l = ledger();
    utility('free');
    await shop(l);
    const answer = await l.meterFor(giver(), here(SHOP));
    expect(answer.ok && answer.facts.billing).toBe('free');
    expect(answer.ok && answer.facts.cost).toBeNull();
    expect(answer.ok && answer.facts.lines.every((x) => x.cost === null)).toBe(true);
  });

  it('⚠ someone the title does not admit: not-your-meter', async () => {
    const l = ledger();
    utility();
    await shop(l);
    admitted = false;
    expect(await l.meterFor(giver(), here(SHOP))).toEqual({
      ok: false,
      reason: '/system/energy/reasons/not-your-meter',
      facts: {},
    });
  });

  it('⚠ outside any premises on a meter: no-meter', async () => {
    const l = ledger();
    expect(await l.meterFor(giver(), here('/world/t/street'))).toEqual({ ok: false, reason: 'no-meter', facts: {} });
    expect(await l.meterFor(giver(), here(''))).toEqual({ ok: false, reason: 'no-meter', facts: {} });
  });
});

describe('⭐ which meter — from anywhere (owner ruling 2026-12-03)', () => {
  const FLAT = '/world/t/flat';
  const PARLOR = '/world/t/flat/parlor';
  const STREET = '/world/t/street';

  /** The store and a flat, both on the main; the street on no meter. */
  function twoPremises(): void {
    holders[FLAT] = alice;
    vi.spyOn(ParcelApi, 'powerOf').mockImplementation((path: string) =>
      path.startsWith(STORE)
        ? { band: 'commercial', feeder: 'main:avenue', source: null, parcel: null, premises: STORE }
        : path.startsWith(FLAT)
          ? { band: 'domestic', feeder: 'main:avenue', source: null, parcel: null, premises: FLAT }
          : { band: 'off-grid', feeder: '', source: null, parcel: null, premises: null },
    );
  }

  /** Admitted at exactly these extents. */
  function admitsAt(extents: string[]): void {
    vi.spyOn(AccessApi, 'canAtPath').mockImplementation(async (_g, _a, path: string) => extents.includes(path));
  }

  it('⭐ (a) standing in a premises you may read: that one, whatever else you hold', async () => {
    const l = ledger();
    utility();
    await shop(l);
    twoPremises();
    held = [STORE, FLAT];
    const answer = await l.meterFor(giver(), here(SHOP));
    // Named by the place you stand in (an untitled test place), not from afar.
    expect(answer.ok && answer.facts.premises).toBe('something');
    expect(answer.ok && answer.facts.band).toBe('commercial');
  });

  it('⭐ (b) away from it — in the street — the one premises you hold, named from afar', async () => {
    const l = ledger();
    utility();
    await shop(l);
    held = ['/home/alice', '/world/t', STORE];
    const answer = await l.meterFor(giver(), here(STREET));
    expect(answer.ok).toBe(true);
    if (!answer.ok) return;
    expect(answer.facts.premises).toBe('store');
    expect(answer.facts.lines.map((x) => x.label)).toEqual(['the shop lights', 'the charger']);
    // Every form reads it: the order and enrollment too.
    expect((await l.placeInOrder(giver(), here(STREET), 'lights', '1')).ok).toBe(true);
    expect((await l.enroll(giver(), here(''))).ok).toBe(true);
    expect(l.bookOf(STORE)!.isEnrolled()).toBe(true);
  });

  it('⭐ (b) standing in somebody else’s premises, holding one: your own', async () => {
    const l = ledger();
    utility();
    await shop(l);
    twoPremises();
    held = [FLAT];
    admitsAt([FLAT]);
    const answer = await l.meterFor(giver(), here(SHOP));
    expect(answer.ok && answer.facts.premises).toBe('flat');
  });

  it('⚠ (c) away from them, holding several: which-meter names them and --at', async () => {
    const l = ledger();
    twoPremises();
    held = [FLAT, STORE];
    expect(await l.meterFor(giver(), here(STREET))).toEqual({
      ok: false,
      reason: '/system/energy/reasons/which-meter',
      facts: { premises: 'flat · store' },
    });
  });

  it('⭐ --at names one of several by its name words, wherever you stand', async () => {
    const l = ledger();
    utility();
    await shop(l);
    twoPremises();
    held = [FLAT, STORE];
    const answer = await l.meterFor(giver(), here(PARLOR, 'store'));
    expect(answer.ok && answer.facts.band).toBe('commercial');
    const flat = await l.meterFor(giver(), here(SHOP, 'flat'));
    expect(flat.ok && flat.facts.band).toBe('domestic');
    expect((await l.enroll(giver(), here(STREET, 'store'))).ok).toBe(true);
  });

  it('⚠ --at that names none you hold: no-such-premises', async () => {
    const l = ledger();
    twoPremises();
    held = [FLAT, STORE];
    expect(await l.meterFor(giver(), here(STREET, 'mill'))).toEqual({
      ok: false,
      reason: '/system/energy/reasons/no-such-premises',
      facts: { word: 'mill' },
    });
  });

  it('⚠ (d) holding none: in somebody else’s, not-your-meter; anywhere else, no-meter', async () => {
    const l = ledger();
    twoPremises();
    admitsAt([]);
    expect(await l.meterFor(giver(), here(SHOP))).toEqual({
      ok: false,
      reason: '/system/energy/reasons/not-your-meter',
      facts: {},
    });
    expect(await l.meterFor(giver(), here(STREET))).toEqual({ ok: false, reason: 'no-meter', facts: {} });
  });

  it('⚠ a held extent that is not itself a metered premises is not a meter you hold', async () => {
    const l = ledger();
    // A parcel under the store with no utility citation of its own: the store is its premises.
    held = [`${STORE}/back-room`, '/world/t'];
    expect(await l.meterFor(giver(), here(STREET))).toEqual({ ok: false, reason: 'no-meter', facts: {} });
  });
});

describe('⭐ a premises on its own source (S11)', () => {
  const COTTAGE = '/world/t/cottage';
  const ROOM = '/world/t/cottage/kitchen';
  const OWN = '/world/t/thing/converter';

  function onItsOwn(l: PowerLedger, backupBecause: 'cut' | null = null): void {
    holders[COTTAGE] = alice;
    vi.spyOn(ParcelApi, 'powerOf').mockImplementation((path: string) =>
      path.startsWith(COTTAGE)
        ? { band: 'domestic', feeder: backupBecause === null ? '' : 'main:avenue', source: OWN, parcel: null, premises: COTTAGE }
        : { band: 'off-grid', feeder: '', source: null, parcel: null, premises: null },
    );
    l.attachGrid({
      redispatch: async () => {},
      ownSupplyOf: (extent: string) =>
        extent === COTTAGE
          ? {
              extent,
              source: OWN,
              reading: { path: OWN, outputW: 380, rate: 0, payee: { kind: 'pen' }, capacityW: 400, label: 'the mana converter', handle: 'the converter' },
              dispatch: null,
              backupBecause,
            }
          : null,
    } as never);
  }

  it('⭐ the meter names its own source in place of the feeder, and nothing prices it', async () => {
    const l = ledger();
    onItsOwn(l);
    const answer = await l.meterFor(giver(), here(ROOM));
    expect(answer.ok).toBe(true);
    if (!answer.ok) return;
    expect(answer.facts.carrier).toBe('own-source');
    expect(answer.facts.ownSource).toEqual({ label: 'the mana converter', making: '380 W', of: '400 W', plural: false });
    expect(answer.facts.utility).toBeNull();
    expect(answer.facts.billing).toBe('free');
    expect(answer.facts.cost).toBeNull();
    expect(l.bookOf(COTTAGE)!.source()).toBe(OWN);
  });

  it('⭐ enroll: no utility serves it — it runs on its own source', async () => {
    const l = ledger();
    onItsOwn(l);
    expect(await l.enroll(giver(), here(ROOM))).toEqual({
      ok: false,
      reason: '/system/energy/reasons/no-utility',
      facts: { premises: expect.any(String) },
    });
  });

  it('⭐ a backup while its line is cut: carried by its source, and the reason why', async () => {
    const l = ledger();
    onItsOwn(l, 'cut');
    const answer = await l.meterFor(giver(), here(ROOM));
    expect(answer.ok && answer.facts.carrier).toBe('backup');
    expect(answer.ok && answer.facts.backupBecause).toBe('cut');
  });

  it('⭐ kWh on its own source are counted on the book, never billed', () => {
    const book = new PowerMeter({ extent: COTTAGE, feeder: '', lastS: 1, ceilingW: 3_000 });
    book.post(ROOM, [{ line: '/l/lamp', label: 'the lamp', count: 1, drawW: 1_000 }], 1);
    book.price(true, null, 1);
    book.accrue(1 + 3_600);
    expect(book.lineToday('/l/lamp').kWh).toBeCloseTo(1, 6);
    // Closed at its midnight: nothing billable in the day it came to.
    book.accrue(86_400);
    expect(book.closedDays().reduce((n, c) => n + c.figures.kWh, 0)).toBeCloseTo(0, 6);
  });
});

describe('⭐ power order', () => {
  it('⭐ a word names a line; it is placed, and the order reads back', async () => {
    const l = ledger();
    utility();
    await shop(l);
    const first = await l.placeInOrder(giver(), here(SHOP), 'lights', '1');
    expect(first).toEqual({
      ok: true,
      facts: { label: 'the shop lights', position: 1, ordinal: 'first', plural: true, order: ['the shop lights'] },
    });
    const second = await l.placeInOrder(giver(), here(SHOP), 'charger', '2');
    expect(second).toEqual({
      ok: true,
      facts: {
        label: 'the charger',
        position: 2,
        ordinal: 'second',
        plural: false,
        order: ['the shop lights', 'the charger'],
      },
    });
    const view = await l.meterFor(giver(), here(SHOP));
    expect(view.ok && view.facts.order).toEqual(['the shop lights', 'the charger']);
  });

  it('`off` takes a line out of the order', async () => {
    const l = ledger();
    utility();
    await shop(l);
    await l.placeInOrder(giver(), here(SHOP), 'lights', '1');
    const out = await l.placeInOrder(giver(), here(SHOP), 'shop-light', 'off');
    expect(out).toEqual({
      ok: true,
      facts: { label: 'the shop lights', position: null, ordinal: '', plural: true, order: [] },
    });
  });

  it('⚠ a word no appliance answers to: no-such-load', async () => {
    const l = ledger();
    utility();
    await shop(l);
    expect(await l.placeInOrder(giver(), here(SHOP), 'freezer', '1')).toEqual({
      ok: false,
      reason: '/system/energy/reasons/no-such-load',
      facts: { word: 'freezer' },
    });
  });

  it('⚠ a place past the end, and a place that is not a number: bad-position', async () => {
    const l = ledger();
    utility();
    await shop(l);
    await l.placeInOrder(giver(), here(SHOP), 'lights', '1');
    await l.placeInOrder(giver(), here(SHOP), 'charger', '2');
    expect(await l.placeInOrder(giver(), here(SHOP), 'lights', '9')).toEqual({
      ok: false,
      reason: '/system/energy/reasons/bad-position',
      facts: { label: 'the shop lights', places: 2, last: 3 },
    });
    expect(await l.placeInOrder(giver(), here(SHOP), 'lights', 'first')).toEqual({
      ok: false,
      reason: '/system/energy/reasons/bad-position',
      facts: {},
    });
    // An appliance with no place given is the same refusal, never a default.
    expect(await l.placeInOrder(giver(), here(SHOP), 'lights', '')).toEqual({
      ok: false,
      reason: '/system/energy/reasons/bad-position',
      facts: {},
    });
  });
});

describe('⭐ power enroll / withdraw', () => {
  it('⭐ enroll, then already enrolled, then withdraw', async () => {
    const l = ledger();
    utility();
    await shop(l);
    const enrolled = await l.enroll(giver(), here(SHOP));
    expect(enrolled.ok).toBe(true);
    expect(enrolled.ok && enrolled.facts.utility).toBe('Terminus Power');
    const again = await l.enroll(giver(), here(SHOP));
    expect(again.ok).toBe(false);
    expect(!again.ok && again.reason).toBe('/system/energy/reasons/already-enrolled');
    const left = await l.withdraw(giver(), here(SHOP));
    expect(left.ok).toBe(true);
    const view = await l.meterFor(giver(), here(SHOP));
    expect(view.ok && view.facts.enrolled).toBe(false);
  });

  it('⚠ no utility serves the premises: no-utility', async () => {
    const l = ledger();
    await shop(l, false);
    const answer = await l.enroll(giver(), here(SHOP));
    expect(answer.ok).toBe(false);
    expect(!answer.ok && answer.reason).toBe('/system/energy/reasons/no-utility');
  });
});

describe('⭐ the order and enrollment belong to a holder (D18, S11)', () => {
  it('⭐ a new holder starts with no order and not enrolled', async () => {
    const l = ledger();
    utility();
    await shop(l);
    await l.meterFor(giver(), here(SHOP)); // posted for alice
    await l.placeInOrder(giver(), here(SHOP), 'lights', '1');
    await l.enroll(giver(), here(SHOP));
    holders[STORE] = bob; // the title changes hands
    const view = await l.meterFor(giver(), here(SHOP));
    expect(view.ok && view.facts.order).toEqual([]);
    expect(view.ok && view.facts.enrolled).toBe(false);
  });

  it('…and the dispatch refresh clears it too, before anything is shed', async () => {
    const l = ledger();
    utility();
    await shop(l);
    await l.meterFor(giver(), here(SHOP));
    await l.enroll(giver(), here(SHOP));
    holders[STORE] = bob;
    await l.checkHolders();
    expect(l.premisesLoads()[0]!.enrolled).toBe(false);
  });

  it('⭐ a new book reads the claim’s seeds once', async () => {
    claim = { order: [CHARGER], enrolled: true };
    const l = ledger();
    utility();
    await shop(l);
    const view = await l.meterFor(giver(), here(SHOP));
    expect(view.ok && view.facts.order).toEqual(['the charger']);
    expect(view.ok && view.facts.enrolled).toBe(true);
  });
});

describe('⭐ shed and restored, told inside (D10, P17)', () => {
  /** Every line said to a place's contents. */
  function heard(): string[] {
    const said: string[] = [];
    vi.spyOn(MessageApi, 'scene').mockImplementation(((actor: Stuff) => {
      const chain = {
        topic: () => chain,
        toContents: (body: unknown) => {
          expect(MixinApi.isContainer(actor)).toBe(true);
          said.push(String(body));
          return chain;
        },
        send: () => {},
      };
      return chain;
    }) as never);
    return said;
  }

  it('⭐ a shed line goes out in its own name, and comes back on', async () => {
    const l = ledger();
    utility();
    await shop(l);
    const said = heard();
    l.serve(STORE, { utility: UTILITY, shedLines: [LIGHT], whole: false }, 5_000);
    expect(said).toEqual(['The shop lights go out.']);
    const view = await l.meterFor(giver(), here(SHOP));
    expect(view.ok && view.facts.supply).toBe('short');
    expect(view.ok && view.facts.lines[0]!.shed).toBe(true);
    l.serve(STORE, { utility: UTILITY, shedLines: [], whole: false }, 6_000);
    expect(said).toEqual(['The shop lights go out.', 'The shop lights come back on.']);
  });

  it('⭐ a whole premises: the lights go out, and come back on', async () => {
    const l = ledger();
    utility();
    await shop(l);
    const said = heard();
    l.serve(STORE, { utility: UTILITY, shedLines: [], whole: true }, 5_000);
    const view = await l.meterFor(giver(), here(SHOP));
    expect(view.ok && view.facts.supply).toBe('shed');
    l.serve(STORE, { utility: UTILITY, shedLines: [], whole: false }, 6_000);
    expect(said).toEqual(['The lights go out.', 'The lights come back on.']);
    // The shed stretch joined the ring.
    expect(l.bookOf(STORE)!.shedIntervals()).toEqual([{ fromS: 5_000, toS: 6_000, line: null }]);
  });

  it('a shed that does not change says nothing', async () => {
    const l = ledger();
    utility();
    await shop(l);
    const said = heard();
    l.serve(STORE, { utility: UTILITY, shedLines: [LIGHT], whole: false }, 5_000);
    l.serve(STORE, { utility: UTILITY, shedLines: [LIGHT], whole: false }, 5_500);
    expect(said).toEqual(['The shop lights go out.']);
  });
});
