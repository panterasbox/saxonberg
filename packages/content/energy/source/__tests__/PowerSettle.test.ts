/**
 * The midnight settle (power-utility D2, D11, D12, D13) — ⭐ **money follows
 * the pen.**
 *
 * Over the REAL banking ledger and contract rows (the banking harness's
 * in-memory store), so a leg is a ledger row and arrears are a `contracts`
 * row. The claims:
 *  - one pen posts nothing; `billsOwn` posts inside it;
 *  - a day drawn at two rates is billed as one line, rounded ONCE;
 *  - a bill the account cannot cover posts nothing and is written as
 *    arrears, which shed the premises first, and are collected WHOLE at the
 *    next settle the account covers;
 *  - the demand-response credit is a leg the other way;
 *  - a source in another pen is paid for what it carried, one in the
 *    utility's pen is not, and an intertie's import is drained to the
 *    central bank — supply shrinks by exactly its cost, the books balance;
 *  - a holder with no account (a group) across a pen is a recorded
 *    authoring diagnostic, and nothing posts;
 *  - the settle is idempotent per day and catches up on load.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, expect, beforeEach, afterEach, vi } from 'vitest';
import { itAsLedger as it } from './as-ledger';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { AppApi } from '@saxonberg/server/mud/api/app';
import { AppSettingKeys } from '@saxonberg/server/mud/lib/config/AppSettings';
import { ParcelApi } from '@saxonberg/server/mud/api/parcel';
import { DocumentApi } from '@saxonberg/server/mud/api/document';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { MessageApi } from '@saxonberg/server/mud/api/message';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import { BankingApi } from '@saxonberg/server/mud/api/banking';
import AccountBalance from '@saxonberg/server/mud/lib/banking/AccountBalance';
import { ContractApi } from '@saxonberg/server/mud/api/contract';
import { EmploymentApi } from '@saxonberg/server/mud/api/employment';
import { DiagnosticApi } from '@saxonberg/server/mud/api/diagnostics';
import { Template } from '@saxonberg/server/mud/lib/stuff/Template';
import Place from '@saxonberg/server/mud/lib/stuff/Place';
import FolderZone from '@saxonberg/server/mud/platform/idea/zone/FolderZone';
import type { ParcelOwner } from '@saxonberg/server/mud/lib/parcel/ParcelRecord';
import { makeStuffAtPath, asSystem } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import {
  installBankingHarness,
  rewarmAccounts,
  teardownBankingHarness,
} from '@saxonberg/server/mud/lib/banking/__tests__/banking-test-harness';
import { installV1QuantityMarshallers } from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import PowerLedger, { POWER_LEDGER_PATH } from '../idea/PowerLedger';
import Utility from '../idea/Utility';
import SwitchedAppliance from './switched-appliance';
import type { SourceReading, TrunkDispatch } from '../idea/GridCatalogue';
import Locality from '@saxonberg/server/mud/platform/idea/Locality';
import { ProxyApi } from '@saxonberg/server/mud/api/proxy';

/**
 * ⭐ Arrears are the ledger's to write and read (`ContractApi.writeArrears`
 * / `arrearsOwed` admit only the energy pack's PowerLedger — the /finalize
 * audit, finding 10): each case runs as the ledger.
 */

/**
 * ⭐ The ledger's book-keeping methods admit only the grid and the ledger
 * itself (the /finalize audit, finding 9); this test drives them as the
 * ledger would, on its raw target (the `RAW_TARGET` seam).
 */
function trustedLedger(proxy: unknown): PowerLedger {
  return (proxy as Record<symbol, PowerLedger>)[ProxyApi.RAW_TARGET]!;
}


const DAY = 86_400;
/** Two hours before the fifth midnight: an hour at 0.15, an hour at 0.20. */
const T0 = 5 * DAY - 7_200;
const MIDNIGHT = 5 * DAY;

const STORE = '/world/t/store';
const SHOP = '/world/t/store/shop';
const LIGHT = '/world/t/store/thing/shop-light';
const UTILITY = '/world/t/idea/grid/power';
const DAM = '/world/t/thing/dam';
const MILL = '/world/t/thing/mill';
const INTERTIE = '/world/t/thing/intertie';
const STREET = '/world/t/high-street';
const TOWN = '/address/t';
const TREASURY_ACCT = 'acct:treasury';

const ALICE = '/platform/agent/Avatar/alice';
const BOB = '/platform/agent/Avatar/bob';
const ALICE_ACCT = 'acct:alice';
const BOB_ACCT = 'acct:bob';
const POWER_ACCT = 'acct:power';

const terminus: ParcelOwner = { kind: 'group', path: '/world/terminus/groups/terminus' };
const alice: ParcelOwner = { kind: 'player', templatePath: ALICE };
const bob: ParcelOwner = { kind: 'player', templatePath: BOB };

const docs = new Map<string, Record<string, unknown>>();
let holders: Record<string, ParcelOwner> = {};
let now = T0;
let plans = new Map<string, TrunkDispatch>();

function ledger(proxied = false): PowerLedger {
  const proxy = makeStuffAtPath(() => new PowerLedger(), POWER_LEDGER_PATH) as PowerLedger;
  // ⭐ A case runs as the ledger (as-ledger), so the proxy admits it too;
  // `proxied` is for what the ledger schedules on its own root (the
  // catch-up), where only the proxy keeps the ledger as the caller.
  const l = proxied ? proxy : trustedLedger(proxy);
  l.setRegisterPrefix('/system/energy/ledger');
  l.setRegisterOwner('/system/energy');
  l.setRegisterKind('power-ledger');
  l.attachGrid({
    redispatch: async () => {},
    planOfTrunk: (trunk: string) => plans.get(trunk) ?? null,
  } as never);
  return l;
}

function utility(): Utility {
  const u = makeStuffAtPath(() => new Utility(), UTILITY) as Utility;
  u.setName('Terminus Power');
  return u;
}

/**
 * The general store: three 60 W shop lights, posted live at 0.15 from T0 and
 * 0.20 from the last hour — or, `dark`, on a line that is never live.
 */
async function store(l: PowerLedger, dark = false): Promise<void> {
  const room = makeStuffAtPath(() => new Place(), SHOP) as Place;
  room.setShortDescription('general store');
  room.setRegister('definite');
  for (let i = 0; i < 3; i++) {
    const lamp = makeStuffAtPath(() => new SwitchedAppliance(), LIGHT) as SwitchedAppliance;
    ContainmentApi.move(lamp as never, room as never);
    const seam = lamp as unknown as { _resolved: boolean; _powerBand: string; _powerNodeRef: string | null };
    seam._resolved = true;
    seam._powerBand = 'commercial';
    seam._powerNodeRef = 'main:avenue';
    lamp.setDrawW(60);
    lamp.setOn(true);
  }
  await l.postPlace(SHOP, T0);
  l.price(STORE, !dark, dark ? null : 0.15, T0);
  l.serve(STORE, { utility: UTILITY, shedLines: [], whole: false }, T0);
  if (dark) return;
  // The intertie takes the margin at the last hour: the rate moves.
  l.price(STORE, true, 0.2, T0 + 3_600);
}

async function mint(account: string, units: number): Promise<void> {
  await BankingApi.mint(account, BankingApi.money(units));
}

/**
 * The account's ledger memos, the test's own funding mints left out — the
 * utility's house as its `house book` reads them, everyone else as a `bank
 * statement` does.
 */
async function memos(account: string): Promise<string[]> {
  const reader = account === POWER_ACCT ? 'book' : 'statement';
  const rows = (await asSystem(() => BankingApi.entriesFor(account))).filter((e) => e.kind !== 'mint');
  return Promise.all(rows.map((e) => e.memoFor(account, reader)));
}

const balance = (account: string): number => asSystem(() => BankingApi.balanceOf(account)).minor;

function reading(path: string, rate: number, payee: 'pen' | 'beyond', label: string): SourceReading {
  return { path, outputW: 0, rate, payee: { kind: payee }, capacityW: null, label, handle: label };
}

beforeEach(async () => {
  installV1QuantityMarshallers();
  installBankingHarness();
  // ⭐ The utility's house account is the utility's (the leg records its
  // owner as a party): a customer's statement names it from there.
  const house = new AccountBalance();
  house.accountId = POWER_ACCT;
  house.owner = UTILITY;
  house.bank = 'central-bank';
  house.balance = 0;
  house.currency = BankingApi.compactCurrency();
  await house.save();
  await rewarmAccounts();
  docs.clear();
  now = T0;
  plans = new Map();
  holders = { [STORE]: alice, [UTILITY]: terminus };
  vi.spyOn(WorldClockApi, 'getNow').mockImplementation(() => ({ rawValue: () => now }) as never);
  vi.spyOn(WorldClockApi, 'cron').mockReturnValue({} as never);
  const setting = AppApi.setting.bind(AppApi);
  vi.spyOn(AppApi, 'setting').mockImplementation((k: string) =>
    k === AppSettingKeys.energyBandCommercialW ? '12000' : setting(k),
  );
  vi.spyOn(DocumentApi, 'read').mockImplementation((async (path: string) => {
    const data = docs.get(path);
    return data === undefined ? null : { getData: () => structuredClone(data) };
  }) as never);
  vi.spyOn(DocumentApi, 'saveToRegister').mockImplementation((async (
    _reg: unknown,
    path: string,
    data: Record<string, unknown>,
  ) => {
    docs.set(path, structuredClone(data));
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
  vi.spyOn(ParcelApi, 'coveringParcelOfSync').mockReturnValue(null);
  // ⭐ The store's extent is a zone, named as a shop's zone is (*The General
  // Store*): the bill and the arrears row both name it from there.
  vi.spyOn(Template, 'findByPath').mockImplementation((async (p: string) => (p === STORE ? { isAbstract: () => false } : null)) as never);
  (makeStuffAtPath(() => new FolderZone(), STORE) as FolderZone).setName('The General Store');
  // A person's own account is where money sent to them lands.
  const accountOf = async (key: string): Promise<string | null> => (key === ALICE ? ALICE_ACCT : key === BOB ? BOB_ACCT : null);
  vi.spyOn(BankingApi, 'primaryAccountIdOf').mockImplementation(accountOf);
  vi.spyOn(BankingApi, 'receivingAccountOf').mockImplementation(accountOf);
  vi.spyOn(EmploymentApi, 'operatingAccountOf').mockResolvedValue(POWER_ACCT);
  vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    const chain = { topic: () => chain, toContents: () => chain, send: () => undefined };
    return chain as never;
  });
});
afterEach(() => {
  teardownBankingHarness();
});

describe('⭐ money follows the pen (D2)', () => {
  it('⭐ one pen posts nothing — the book still counts and prices', async () => {
    holders[STORE] = terminus;
    const l = ledger();
    utility();
    await store(l);
    await l.settleIfDue(MIDNIGHT);
    expect(await memos(POWER_ACCT)).toEqual([]);
    expect(l.bookOf(STORE)!.linesToday()).toEqual([]); // the day was closed
  });

  it('⭐ billsOwn: a utility that bills its own posts inside its pen', async () => {
    holders[STORE] = alice;
    holders[UTILITY] = alice;
    await mint(ALICE_ACCT, 10);
    const l = ledger();
    utility().setBillsOwn(true);
    await store(l);
    await l.settleIfDue(MIDNIGHT);
    expect(await memos(POWER_ACCT)).toEqual(['power: 0.4 kWh at the general store']);
  });

  it('⭐ a day drawn at two rates is ONE line, rounded once', async () => {
    await mint(ALICE_ACCT, 10);
    const l = ledger();
    utility();
    await store(l);
    await l.settleIfDue(MIDNIGHT);
    // 0.18 kWh at 0.15 + 0.18 kWh at 0.20 = 0.063 → 0.06 (two roundings would make 0.07).
    expect(balance(ALICE_ACCT)).toBe(1000 - 6);
    expect(balance(POWER_ACCT)).toBe(6);
    expect(await memos(ALICE_ACCT)).toContain('Terminus Power: 0.4 kWh at the general store');
  });

  it('⚠ a premises with nothing drawn all day posts no bill line', async () => {
    await mint(ALICE_ACCT, 10);
    const l = ledger();
    utility();
    await store(l, true); // its line never live: nothing drawn
    await l.settleIfDue(MIDNIGHT);
    expect(await memos(POWER_ACCT)).toEqual([]);
  });
});

/**
 * ⭐ The ground names who pays (the owner, 2026-12-12: *"treasury pays"* —
 * Saxonberg's premises bill `/compact/executive/organization/treasury`, named once on the city's
 * parcel and inherited down the walk). The citation carries it; the settle
 * bills that account and never the holder's.
 */
describe('⭐ who pays — the payer the ground names', () => {
  const TREASURY = '/compact/executive/organization/treasury';
  function namePayer(payer: string | null): void {
    vi.spyOn(ParcelApi, 'powerOf').mockImplementation((path: string) =>
      path.startsWith(STORE)
        ? { band: 'commercial', feeder: 'main:avenue', source: null, parcel: null, premises: STORE, payer }
        : { band: 'off-grid', feeder: '', source: null, parcel: null, premises: null, payer: null },
    );
    vi.spyOn(BankingApi, 'treasuryAccountId').mockResolvedValue(TREASURY_ACCT);
    vi.spyOn(BankingApi, 'ownerKeyOf').mockImplementation(async (id: string) => (id === TREASURY_ACCT ? TREASURY : null));
  }

  it('⭐ the Treasury pays a premises its ground names it for — the holder pays nothing and owes nothing', async () => {
    namePayer(TREASURY);
    await mint(TREASURY_ACCT, 10);
    const l = ledger();
    utility();
    await store(l); // held by alice, whose account is empty
    await l.settleIfDue(MIDNIGHT);
    expect(balance(TREASURY_ACCT)).toBe(1000 - 6);
    expect(balance(POWER_ACCT)).toBe(6);
    expect(await memos(POWER_ACCT)).toEqual(['power: 0.4 kWh at the general store']);
    expect(balance(ALICE_ACCT)).toBe(0);
    expect(await ContractApi.arrearsOwed(ALICE, STORE)).toBeNull();
    expect(l.premisesLoads()[0]!.arrears).toBe(false);
  });

  it('⭐ inside the utility\'s own pen, a utility that bills its own bills the Treasury (Saxonberg\'s executive premises)', async () => {
    namePayer(TREASURY);
    holders[STORE] = terminus; // the utility's pen — and a group, which keeps no account
    const record = vi.spyOn(DiagnosticApi, 'record').mockResolvedValue();
    await mint(TREASURY_ACCT, 10);
    const l = ledger();
    utility().setBillsOwn(true);
    await store(l);
    await l.settleIfDue(MIDNIGHT);
    expect(balance(TREASURY_ACCT)).toBe(1000 - 6);
    expect(await memos(POWER_ACCT)).toEqual(['power: 0.4 kWh at the general store']);
    expect(record).not.toHaveBeenCalled();
  });

  it('⭐ a Treasury that cannot cover the day owes the arrears — never the holder', async () => {
    namePayer(TREASURY);
    const l = ledger();
    utility();
    await store(l);
    await l.settleIfDue(MIDNIGHT);
    expect(await memos(POWER_ACCT)).toEqual([]);
    expect(await ContractApi.arrearsOwed(TREASURY, STORE)).toMatchObject({ owedMinor: 6 });
    expect(await ContractApi.arrearsOwed(ALICE, STORE)).toBeNull();
  });

  it('⭐ ground that names no payer is billed to its holder, as before (Market Street, Terminus)', async () => {
    namePayer(null);
    await mint(ALICE_ACCT, 10);
    await mint(TREASURY_ACCT, 10);
    const l = ledger();
    utility();
    await store(l);
    await l.settleIfDue(MIDNIGHT);
    expect(balance(ALICE_ACCT)).toBe(1000 - 6);
    expect(balance(TREASURY_ACCT)).toBe(1000);
  });
});

describe('⭐ arrears (D11, D12) — nothing is ever taken', () => {
  it('⭐ an uncovered bill posts nothing and is written whole as arrears; the book sheds first', async () => {
    const l = ledger();
    utility();
    await store(l);
    await l.settleIfDue(MIDNIGHT);
    expect(await memos(POWER_ACCT)).toEqual([]);
    expect(await ContractApi.arrearsOwed(ALICE, STORE)).toMatchObject({ contractId: expect.any(String), owedMinor: 6 });
    expect(l.premisesLoads()[0]!.arrears).toBe(true);
    const owed = (await asSystem(() => ContractApi.instrumentsOf(ALICE))).filter((i) => i.role === 'owes');
    expect(owed.map((i) => i.words)).toEqual(['arrears: the general store, 0.06']);
  });

  it('⭐ arrears are collected WHOLE at the next midnight the account covers them', async () => {
    const l = ledger();
    const u = utility();
    await store(l);
    await l.settleIfDue(MIDNIGHT);
    expect(l.premisesLoads()[0]!.arrears).toBe(true);
    // The receivable on the utility's side, in the same words.
    const held = (await asSystem(() => ContractApi.instrumentsOf(u.getAccountPath()))).filter((i) => i.role === 'holds');
    expect(held.map((i) => i.words)).toEqual(['arrears: the general store, 0.06']);

    await mint(ALICE_ACCT, 10);
    l.price(STORE, false, null, MIDNIGHT); // nothing drawn the next day
    now = MIDNIGHT + DAY;
    await l.settleIfDue(MIDNIGHT + DAY);
    expect(await memos(ALICE_ACCT)).toContain('Terminus Power: arrears paid for the general store');
    expect(balance(ALICE_ACCT)).toBe(1000 - 6);
    expect(await ContractApi.arrearsOwed(ALICE, STORE)).toBeNull();
    expect(l.premisesLoads()[0]!.arrears).toBe(false);
  });
});

describe('⭐ the demand-response credit', () => {
  it('⭐ each kWh shed is credited at the rate in force, a leg the other way', async () => {
    await mint(ALICE_ACCT, 10);
    await mint(POWER_ACCT, 10);
    const l = ledger();
    utility();
    await store(l);
    // Enrolled, its shop lights shed for the last hour (at 0.20).
    l.serve(STORE, { utility: UTILITY, shedLines: [LIGHT], whole: false }, T0 + 3_600);
    await l.settleIfDue(MIDNIGHT);
    // Bill: the first hour only, 0.18 × 0.15 = 0.027 → 0.03. Credit: 0.18 × 0.20 = 0.036 → 0.04.
    expect(await memos(ALICE_ACCT)).toEqual([
      'Terminus Power: 0.2 kWh at the general store',
      'Terminus Power: demand response, 0.2 kWh shed at the general store',
    ]);
    // ⭐ The utility reads the same two legs in its own words (house book).
    expect((await memos(POWER_ACCT)).sort()).toEqual([
      'power: 0.2 kWh at the general store',
      'power: demand response, 0.2 kWh shed at the general store',
    ]);
    expect(balance(ALICE_ACCT)).toBe(1000 - 3 + 4);
  });
});

describe('⭐ a credit the utility cannot cover — arrears the other way', () => {
  it('⭐ is written as an arrears row the utility owes, and collected whole when its account covers it', async () => {
    await mint(ALICE_ACCT, 10);
    const l = ledger();
    const u = utility();
    await store(l);
    l.serve(STORE, { utility: UTILITY, shedLines: [LIGHT], whole: false }, T0 + 3_600);
    await l.settleIfDue(MIDNIGHT);
    // Its account holds the 0.03 bill and owes a 0.04 credit: nothing posts the other way.
    expect(balance(ALICE_ACCT)).toBe(1000 - 3);
    expect(await ContractApi.arrearsOwed(u.getAccountPath(), STORE)).toMatchObject({
      contractId: expect.any(String),
      owedMinor: 4,
    });
    // The holder holds the paper, in the same words.
    const held = (await asSystem(() => ContractApi.instrumentsOf(ALICE))).filter((i) => i.role === 'holds');
    expect(held.map((i) => i.words)).toEqual(['arrears: the general store, 0.04']);
    // ⭐ Nothing money-shaped is on the book.
    expect(Object.keys(l.bookOf(STORE)!.toData())).not.toContain('creditCarriedMinor');

    await mint(POWER_ACCT, 10);
    l.price(STORE, false, null, MIDNIGHT);
    now = MIDNIGHT + DAY;
    await l.settleIfDue(MIDNIGHT + DAY);
    expect(balance(ALICE_ACCT)).toBe(1000 - 3 + 4);
    expect(await ContractApi.arrearsOwed(u.getAccountPath(), STORE)).toBeNull();
  });
});

describe('⭐ per trunk: sources and the intertie', () => {
  it('⭐ a source across a pen is paid, one in the pen is not, and the import is drained — supply shrinks by exactly its cost', async () => {
    holders[STORE] = terminus;
    holders[DAM] = terminus;
    holders[MILL] = bob;
    await mint(POWER_ACCT, 100);
    const l = ledger();
    const u = utility();
    plans.set('main', {
      trunk: 'main',
      dispatch: null as never,
      utility: u,
      rate: 0.15,
      readings: new Map([
        [DAM, reading(DAM, 0.03, 'pen', 'the aqueduct house')],
        [MILL, reading(MILL, 0.03, 'pen', 'the mill')],
        [INTERTIE, reading(INTERTIE, 0.08, 'beyond', 'the up-country intertie')],
      ]),
    });
    await l.open();
    l.accrueSupply('main', new Map([[DAM, 10_000], [MILL, 10_000], [INTERTIE, 11_000]]), T0);
    l.accrueSupply('main', new Map(), T0 + 3_600); // an hour: 10 kWh, 10 kWh, 11 kWh
    const supplyBefore = BankingApi.moneySupply(BankingApi.compactCurrency()).minor;

    await l.settleIfDue(MIDNIGHT);

    expect(await memos(POWER_ACCT)).toEqual(
      expect.arrayContaining([
        'power: 10.0 kWh from the mill',
        'power: 11.0 kWh imported through the up-country intertie',
      ]),
    );
    expect(await memos(POWER_ACCT)).not.toContain('power: 10.0 kWh from the aqueduct house');
    expect(balance(BOB_ACCT)).toBe(30); // 10 kWh × 0.03
    expect(balance(POWER_ACCT)).toBe(10_000 - 30 - 88); // and 11 kWh × 0.08 to the sink
    expect(BankingApi.moneySupply(BankingApi.compactCurrency()).minor).toBe(supplyBefore - 88);
    expect(BankingApi.reconcile(BankingApi.compactCurrency()).balanced).toBe(true);
    // The import and the source's pay read as the utility's line on its P&L.
    expect((await asSystem(() => BankingApi.profitAndLoss(POWER_ACCT))).lines.utility).toBe(-88 - 30);
  });
});

describe('⭐ the standing rule — a holder with no account', () => {
  it('⚠ a group across a pen records a diagnostic, and nothing posts', async () => {
    holders[STORE] = { kind: 'group', path: '/test/groups/mayfield' };
    const record = vi.spyOn(DiagnosticApi, 'record').mockResolvedValue();
    const l = ledger();
    utility();
    await store(l);
    await l.settleIfDue(MIDNIGHT);
    expect(await memos(POWER_ACCT)).toEqual([]);
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ path: STORE, channel: 'content-error', message: expect.stringMatching(/group '\/test\/groups\/mayfield'.*no account/) }),
    );
  });
});

describe('⭐ once a day, and caught up', () => {
  it('⭐ a second settle the same day posts nothing more', async () => {
    await mint(ALICE_ACCT, 10);
    const l = ledger();
    utility();
    await store(l);
    await l.settleIfDue(MIDNIGHT);
    await l.settleIfDue(MIDNIGHT + 60);
    expect(await memos(POWER_ACCT)).toHaveLength(1);
  });

  it('⭐ a midnight the world slept through is settled on load', async () => {
    await mint(ALICE_ACCT, 10);
    const first = ledger();
    utility();
    await store(first);
    first.fileAll(); // the hour tick's write
    await new Promise((r) => setTimeout(r, 0));
    // The server was down across midnight: a fresh ledger reads the roll back.
    StuffApi.clearAll();
    await rewarmAccounts(); // the bank stands before any content does
    utility();
    (makeStuffAtPath(() => new FolderZone(), STORE) as FolderZone).setName('The General Store');
    now = MIDNIGHT + 3_600;
    const l = ledger(true);
    await l.open();
    // The catch-up runs on its own root, a moment after the roll is read.
    for (let i = 0; i < 50 && (await memos(POWER_ACCT)).length === 0; i++) {
      await new Promise((r) => setTimeout(r, 10));
    }
    await l.settleIfDue(now); // the catch-up's own single flight: nothing more
    expect(await memos(POWER_ACCT)).toHaveLength(1);
  });
});

describe('⭐ street lighting is a load (S14)', () => {
  it('⭐ a street across a pen is billed to its locality\'s treasury, one line a locality', async () => {
    holders[STREET] = bob; // a street the utility's holder does not hold
    await mint(TREASURY_ACCT, 10);
    makeStuffAtPath(() => new Locality(), TOWN);
    vi.spyOn(Locality.prototype, 'resolveTreasury').mockResolvedValue({
      ownerPath: '/compact/executive/organization/treasury',
      accountId: TREASURY_ACCT,
      own: false,
    });
    const l = ledger();
    utility();
    await l.postStreets(
      [{ path: STREET, feeder: 'main:avenue', drawW: 100, seniority: 2, locality: TOWN }],
      T0,
    );
    l.price(STREET, true, 0.15, T0);
    l.serve(STREET, { utility: UTILITY, shedLines: [], whole: false }, T0);
    expect(l.premisesLoads()).toEqual([
      expect.objectContaining({ extent: STREET, band: 'streets', loadW: 100, seniority: 2 }),
    ]);
    // Sunrise drops the post; the night's kWh stay on the book for the settle.
    await l.dropStreets(T0 + 7_200);
    expect(l.premisesLoads()[0]!.loadW).toBe(0);
    await l.settleIfDue(MIDNIGHT);
    // 100 W × 2 h = 0.2 kWh at 0.15 = 0.03.
    const lines = await memos(POWER_ACCT);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^power: street lighting, 0\.2 kWh, /);
    expect(balance(TREASURY_ACCT)).toBe(1000 - 3);
  });

  it('⭐ a street in the utility\'s pen posts nothing', async () => {
    holders[STREET] = terminus;
    const l = ledger();
    utility();
    await l.postStreets(
      [{ path: STREET, feeder: 'main:avenue', drawW: 100, seniority: 2, locality: TOWN }],
      T0,
    );
    l.price(STREET, true, 0.15, T0);
    l.serve(STREET, { utility: UTILITY, shedLines: [], whole: false }, T0);
    await l.settleIfDue(MIDNIGHT);
    expect(await memos(POWER_ACCT)).toEqual([]);
  });
});

describe('⭐ the premises changes hands (the /finalize audit, finding 2)', () => {
  it('⭐ the last holder\'s arrears never shed the new one first, and a credit is paid to who earned it', async () => {
    const l = ledger();
    const u = utility();
    await store(l);
    l.serve(STORE, { utility: UTILITY, shedLines: [LIGHT], whole: false }, T0 + 3_600);
    await l.settleIfDue(MIDNIGHT); // alice holds nothing: the bill is arrears; the credit owed her
    expect(l.premisesLoads()[0]!.arrears).toBe(true);
    expect(await ContractApi.arrearsOwed(u.getAccountPath(), STORE, ALICE)).toMatchObject({ owedMinor: 4 });

    // The store passes to the utility's own pen: nothing of alice's sheds it first.
    holders[STORE] = terminus;
    await l.checkHolders();
    expect(l.premisesLoads()[0]!.arrears).toBe(false);

    // The utility can pay now: alice's credit goes to alice, not to the new holder.
    await mint(POWER_ACCT, 10);
    l.price(STORE, false, null, MIDNIGHT);
    now = MIDNIGHT + DAY;
    await l.settleIfDue(MIDNIGHT + DAY);
    expect(await ContractApi.arrearsOwed(u.getAccountPath(), STORE, ALICE)).toBeNull();
    expect(balance(ALICE_ACCT)).toBe(4);
  });
});

describe('⭐ the /finalize audit: a settle that survives restarts, throws, crashes and clock jumps', () => {
  function plan(u: Utility): void {
    plans.set('main', {
      trunk: 'main',
      dispatch: null as never,
      utility: u,
      rate: 0.15,
      readings: new Map([
        [MILL, reading(MILL, 0.03, 'pen', 'the mill')],
        [INTERTIE, reading(INTERTIE, 0.08, 'beyond', 'the up-country intertie')],
      ]),
    });
  }

  it('1 — the supply books are read back: a restart pays the source and drains the import it carried', async () => {
    holders[MILL] = bob;
    await mint(POWER_ACCT, 100);
    const first = ledger();
    plan(utility());
    await first.open();
    first.accrueSupply('main', new Map([[MILL, 10_000], [INTERTIE, 11_000]]), T0);
    first.accrueSupply('main', new Map(), T0 + 3_600);
    first.fileAll();
    await new Promise((r) => setTimeout(r, 0));
    // The server goes down before midnight; a fresh ledger reads the roll.
    StuffApi.clearAll();
    await rewarmAccounts(); // the bank stands before any content does
    (makeStuffAtPath(() => new FolderZone(), STORE) as FolderZone).setName('The General Store');
    plan(utility());
    const l = ledger();
    await l.open();
    await l.settleIfDue(MIDNIGHT);
    expect(balance(BOB_ACCT)).toBe(30);
    expect(await memos(POWER_ACCT)).toContain('power: 11.0 kWh imported through the up-country intertie');
  });

  it('4 — one book that throws is a diagnostic; its day waits; the trunks are still paid', async () => {
    holders[MILL] = bob;
    await mint(POWER_ACCT, 100);
    await mint(ALICE_ACCT, 10);
    const record = vi.spyOn(DiagnosticApi, 'record').mockResolvedValue();
    const l = ledger();
    plan(utility());
    await store(l);
    l.accrueSupply('main', new Map([[MILL, 10_000]]), T0);
    l.accrueSupply('main', new Map(), T0 + 3_600);
    const owner = ParcelApi.ownerOf;
    vi.spyOn(ParcelApi, 'ownerOf').mockImplementation(async (path: string) => {
      if (path === STORE) throw new Error('the registry blinked');
      return owner.call(ParcelApi, path);
    });
    await l.settleIfDue(MIDNIGHT);
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ path: STORE, message: expect.stringMatching(/could not finish/) }));
    expect(balance(BOB_ACCT)).toBe(30);
    const waiting = l.bookOf(STORE)!.closedDays();
    expect(waiting).toHaveLength(1);
    expect(waiting[0]!.posting).toBeUndefined();
    expect(await memos(ALICE_ACCT)).toEqual([]); // nothing billed yet
  });

  it('5 — a day a crash left marked is never posted twice: it is a diagnostic', async () => {
    await mint(ALICE_ACCT, 10);
    const record = vi.spyOn(DiagnosticApi, 'record').mockResolvedValue();
    const l = ledger();
    utility();
    await store(l);
    const book = l.bookOf(STORE)!;
    book.accrue(MIDNIGHT);
    expect(book.closedDays()).toHaveLength(1);
    // The crash: the write-ahead mark was filed, the bill may have posted.
    book.markPosting(book.closedDays()[0]!.day, Date.now());
    await l.settleIfDue(MIDNIGHT);
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringMatching(/interrupted/) }));
    expect(balance(ALICE_ACCT)).toBe(1000);
    expect(book.closedDays()).toHaveLength(0);
  });

  it('8 — a clock jump across midnight bills each day its own kWh', async () => {
    await mint(ALICE_ACCT, 10);
    const l = ledger();
    utility();
    await store(l); // 180 W, 0.15 for an hour, then 0.20
    // The clock jumps six hours past midnight before anything settles.
    l.price(STORE, true, 0.2, MIDNIGHT + 6 * 3_600);
    await l.settleIfDue(MIDNIGHT + 6 * 3_600);
    // The bill is the two hours before midnight only: 0.18 × 0.15 + 0.18 × 0.20 → 0.06.
    expect(await memos(ALICE_ACCT)).toContain('Terminus Power: 0.4 kWh at the general store');
    expect(balance(ALICE_ACCT)).toBe(1000 - 6);
    // The six hours after it are the new day's.
    expect(l.bookOf(STORE)!.lineToday(LIGHT).kWh).toBeCloseTo(1.08, 6);
  });
});
