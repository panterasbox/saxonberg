/**
 * ⭐⭐ By what right money leaves a piece of ground's coffers (alpha-money D5).
 * `clearCoffers` is the only way to a ledger row that takes money out of them,
 * and it asks who is acting, at the act. The census below reads the logic's own
 * source: a new posting site with no right stated here fails it.
 *
 * Every test ends by proving the total.
 */

import '../../../../test-bootstrap';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BankingApi, Money, type Charge, type SettlementMethod } from '../../../api/banking';
import { CompactApi } from '../../../api/compact';
import { ContainmentApi } from '../../../api/containment';
import { DiagnosticApi } from '../../../api/diagnostics';
import { EmploymentApi } from '../../../api/employment';
import { ExecutionContextApi } from '../../../api/execution-context';
import { GroupApi } from '../../../api/group';
import { ParcelApi } from '../../../api/parcel';
import { PlayerApi } from '../../../api/player';
import { StuffApi } from '../../../api/stuff';
import { AppApi } from '../../../api/app';
import { AppSettingKeys } from '../../config/AppSettings';
import { EmployedMixin } from '../../employment/Employed';
import { ContainableMixin } from '../../spatial/Containable';
import { ContainerMixin } from '../../spatial/Container';
import { Collections } from '../../persistence/Collections';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { SecurityError } from '../../security/errors';
import { asModule, asSystem, makeStuff, makeStuffAtPath, withRootContext } from '../../security/__tests__/test-setup';
import { Idea } from '../../stuff/Idea';
import type { Stuff } from '../../stuff/Stuff';
import BusinessEntity from '../../../platform/idea/Business';
import Coin from '../../../platform/thing/Coin';
import PaymentCard from '../../../platform/thing/PaymentCard';
import { Account } from '../Account';
import { ENGINE_RULES } from '../CoffersRight';
import type LedgerEntry from '../LedgerEntry';
import { DOOR_CALLERS, col, installBankingHarness, onGround, teardownBankingHarness } from './banking-test-harness';

const BAR = '/test/bar';
const MINE = '/test/mine';
const HOUSE = `${BAR}/idea/business`;
const COMPANY = `${BAR}/idea/company`;
const KEEPER = `${BAR}/agent/keeper`;
const COLLEAGUE = `${BAR}/agent/colleague`;
const MARA = '/platform/agent/Avatar/mara';
const EMPLOYMENT = '/platform/idea/api/EmploymentLogic#EmploymentLogic';
const CUR = (): string => BankingApi.compactCurrency();
const zm = (minor: number): Money => Money.of(minor, CUR());

class Person extends EmployedMixin(ContainerMixin(ContainableMixin(Idea))) {
  static _mixinName = 'CoffersRightPerson';
}

const ledger = (): LedgerEntry[] => [...col(Collections.BankLedger).values()] as unknown as LedgerEntry[];
const held = (accountId: string): number => asSystem(() => BankingApi.balanceOf(accountId)).minor;

function person(path: string, positionKey?: string, house = HOUSE): Stuff {
  const p = makeStuffAtPath(() => new Person(), path, path);
  if (positionKey) p.employments = [{ organizationPath: house, positionKey, status: 'employed', hiredAt: 0, onShiftSince: null }] as never;
  return p as unknown as Stuff;
}

function house(path: string, banksAt = ''): BusinessEntity {
  const b = makeStuffAtPath(() => new BusinessEntity(), path, path);
  b.banksAt = banksAt;
  b.positions = [
    { key: 'hand', label: 'working', wageRate: 2 },
    { key: 'buyer', label: 'buying', wageRate: 0, purchases: true },
  ] as never;
  return b;
}

const as = <T,>(who: Stuff, fn: () => Promise<T>): Promise<T> =>
  withRootContext(null, 'coffers-right.test', () => {
    ExecutionContextApi.tagActingAuthor(who);
    return fn();
  });

/** What `wallet use house` leaves in `who`'s hand: a card that draws on the house's account. */
function card(who: Stuff, account: string): void {
  const c = makeStuff(() => new PaymentCard());
  const pay = c.ensureCredential('payment');
  pay.linkAccount(account);
  pay.setActiveAccount(account);
  ContainmentApi.move(c as never, who as never);
}

const pays = (who: Stuff, payee: string, category: Charge['category'], method: SettlementMethod = { kind: 'credential' }, more: Partial<Charge> = {}) =>
  as(who, () =>
    BankingApi.settle({ amount: zm(300), reason: 'r', presented: category === 'sales', payeeAccountId: payee, category, ...more }, method),
  );

/** What ground holds: the bar's coffers, the mine's, the treasury, with 10.00 in each. */
let bar: string;
let mine: string;
let treasury: string;
/** Every diagnostic recorded. */
let told: { path: string | null; severity: string }[];
let put = 0;

/** The offices held, `<path> <office>`. */
let offices: Set<string>;

beforeEach(async () => {
  installV1QuantityMarshallers();
  installBankingHarness();
  onGround(BAR, MINE);
  vi.spyOn(PlayerApi, 'isAvatarStuff').mockImplementation(((s: Stuff | null) => s?.getIdentityPath() === MARA) as never);
  vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => makeStuffAtPath(() => new Coin(), path)) as never);
  offices = new Set();
  vi.spyOn(CompactApi, 'holdsOffice').mockImplementation(async (who, office) => offices.has(`${(who as Stuff | null)?.getIdentityPath()} ${office}`));
  told = [];
  vi.spyOn(DiagnosticApi, 'record').mockImplementation((async (d: (typeof told)[number]) => void told.push(d)) as never);
  bar = (await BankingApi.coffersOf(BAR))!.accountId;
  mine = (await BankingApi.coffersOf(MINE))!.accountId;
  treasury = await BankingApi.treasuryAccountId(CUR());
  put = 3_000;
  for (const id of [bar, mine, treasury]) await BankingApi.mint(id, zm(1_000), 'harness');
});

afterEach(async () => {
  const full = await asModule(DOOR_CALLERS.supplyController, () => BankingApi.fullReconcile(CUR()));
  vi.restoreAllMocks();
  teardownBankingHarness();
  expect(full.fullyBalanced).toBe(true);
  expect(full.supply).toBe(put);
});

/** Refused by the one check, with nothing moved. */
async function refused(run: () => Promise<unknown>, why: RegExp): Promise<void> {
  const before = [held(bar), held(mine), held(treasury), ledger().length];
  const err = await Promise.resolve()
    .then(run)
    .then(
      () => null,
      (e: unknown) => e,
    );
  expect(err, 'it was let through').toBeInstanceOf(SecurityError);
  expect(String(err)).toMatch(why);
  expect([held(bar), held(mine), held(treasury), ledger().length]).toEqual(before);
}

describe('⭐⭐ a seat that buys, which ran `wallet use house` (seen in the running game)', () => {
  /** A brain's own keeper: no player, and nobody typed its line. */
  const keeper = (): Stuff => {
    house(HOUSE);
    const k = person(KEEPER, 'buyer');
    card(k, bar);
    return k;
  };

  it('⛔ pays no colleague with the place’s money, whoever they are', async () => {
    const k = keeper();
    const mara = person(MARA, 'hand');
    const own = await as(mara, () => BankingApi.openAccount('goodkin', '', CUR()));
    await refused(() => pays(k, own, 'transfer'), /never pays a person/);
    // One who is not a player is paid into the same coffers: it would move nothing, and is refused all the same.
    person(COLLEAGUE, 'hand');
    const theirs = (await BankingApi.receivingAccountOf(COLLEAGUE))!;
    await refused(() => pays(k, theirs, 'transfer', undefined, { payeeKey: COLLEAGUE }), /never pays a person/);
    // Nor gives it to a house: a gift of the place's money is its holder's to make.
    await refused(() => pays(k, mine, 'transfer'), /never pays a person/);
    // Nor by calling it a sale.
    await refused(() => pays(k, own, 'sales'), /never pays a person/);
    // Told to whoever keeps the ground: nobody reads a keeper's error.
    await vi.waitFor(() => expect(told[0]).toMatchObject({ path: BAR, severity: 'warning' }));
  });

  it('⭐ still buys stock at a counter, on other ground, its own, or a company’s', async () => {
    const k = keeper();
    const company = await EmploymentApi.operatingAccountOf(house(COMPANY, 'goodkin'));
    await pays(k, mine, 'sales', { kind: 'any' });
    expect(ledger().at(-1)).toMatchObject({ fromAccount: bar, toAccount: mine, right: 'seat:stock' });
    // The row says so when nobody typed it, as a brain's never is.
    const forced = vi.spyOn(ExecutionContextApi, 'getCommandStack').mockReturnValue([{ forced: true }] as never);
    await pays(k, mine, 'sales', { kind: 'any' }, { amount: zm(1) });
    forced.mockRestore();
    expect(ledger().at(-1)).toMatchObject({ right: 'seat:stock unprompted' });
    await pays(k, bar, 'sales', { kind: 'any' });
    expect(ledger().at(-1)).toMatchObject({ right: 'engine:returned' });
    await pays(k, company, 'sales', { kind: 'any' });
    expect([held(bar), held(mine), held(company)]).toEqual([399, 1_301, 300]);
  });

  it('⛔ draws no coin with it, gives none away, and takes no draw', async () => {
    const k = keeper();
    await refused(() => as(k, () => asModule(EMPLOYMENT, () => BankingApi.disburse(bar, k as never, zm(300), 'transfer'))), /no 'wage'/);
    await expect(as(k, () => BankingApi.transfer(bar, mine, zm(300)))).rejects.toThrow(/isn't your account/);
    const own = await as(person(MARA), () => BankingApi.openAccount('goodkin', '', CUR()));
    await refused(() => as(k, () => BankingApi.payDraw(bar, MARA, zm(300))), /by no right/);
    expect(held(own)).toBe(0);
  });

  it('⛔ somebody with no such seat posts no stake with it', async () => {
    keeper();
    await refused(() => as(person(COLLEAGUE, 'hand'), () => BankingApi.escrowHold(bar, 'c-1', zm(300))), /not this code's/);
    // Nor is the seat anybody's to claim: whoever is acting must hold it.
    const claims = (who: Stuff) => as(who, () => BankingApi._clearsForTesting({ by: 'seat', duty: 'stock' }, bar, mine, zm(300)));
    await refused(() => claims(StuffApi.findByTemplatePath(COLLEAGUE) as Stuff), /holds a seat that buys/);
    expect(await claims(StuffApi.findByTemplatePath(KEEPER) as Stuff)).toBe('seat:stock');
    await as(StuffApi.findByTemplatePath(KEEPER) as Stuff, () => BankingApi.escrowHold(bar, 'c-2', zm(300)));
    expect(ledger().at(-1)).toMatchObject({ kind: 'escrow-hold', right: 'seat:stock' });
  });
});

describe('⭐ a company, whose money is its own, is asked nothing', () => {
  it('its seat pays a colleague, its stake is posted and its draw taken as they always were', async () => {
    const company = house(COMPANY, 'goodkin');
    const own = await EmploymentApi.operatingAccountOf(company);
    await BankingApi.mint(own, zm(1_000), 'harness');
    put += 1_000;
    const k = person(KEEPER, 'buyer', COMPANY);
    card(k, own);
    const mara = person(MARA, 'hand');
    const hers = await as(mara, () => BankingApi.openAccount('goodkin', '', CUR()));
    await pays(k, hers, 'transfer');
    await as(k, () => BankingApi.escrowHold(own, 'c-1', zm(100)));
    expect(await as(k, () => BankingApi.payDraw(own, MARA, zm(100)))).toEqual({ ok: true });
    await BankingApi.payWage(own, MARA, zm(100));
    expect([held(own), held(hers)]).toEqual([400, 500]);
    for (const row of ledger().filter((r) => r.fromAccount === own)) expect(row.right).toBe('');
  });
});

describe('the treasury', () => {
  const minister = (): Stuff => {
    const p = person('/test/agent/minister');
    offices.add('/test/agent/minister minister-of-finance');
    return p;
  };

  it('⭐ the Minister spends it', async () => {
    house(HOUSE);
    await as(minister(), () => BankingApi.appropriate(HOUSE, zm(300), 'a roof'));
    expect([held(treasury), held(bar)]).toEqual([700, 1_300]);
    expect(ledger().at(-1)).toMatchObject({ kind: 'appropriation', right: 'minister' });
  });

  it('⛔ nobody else does, and nobody does it in the system’s name', async () => {
    house(HOUSE);
    await refused(() => as(person(MARA), () => BankingApi.appropriate(HOUSE, zm(300), 'a roof')), /only the Minister/);
    await refused(() => asSystem(() => BankingApi.appropriate(HOUSE, zm(300), 'a roof')), /only the Minister/);
  });

  it('⛔ and the Minister spends no other ground’s', async () => {
    house(HOUSE);
    const m = minister();
    for (const from of [MINE, HOUSE]) {
      await expect(as(m, () => BankingApi.appropriate(HOUSE, zm(300), 'x', { from }))).rejects.toMatchObject({ reason: 'appropriate-another-ground' });
    }
    expect([held(treasury), held(bar)]).toEqual([1_000, 1_000]);
  });

  it('the Governor retires from it, and from no other ground’s', async () => {
    const g = person('/test/agent/governor');
    offices.add('/test/agent/governor central-bank-governor');
    const retire = (from: string) => () =>
      asModule(DOOR_CALLERS.retireController, () => {
        ExecutionContextApi.tagActingAuthor(g);
        return BankingApi.retire(from, zm(300), 'too much');
      });
    await refused(retire(bar), /not the reserve's/);
    await retire(treasury)();
    put -= 300;
    expect(ledger().at(-1)).toMatchObject({ right: 'governor' });
  });
});

describe('⭐ whoever holds the ground (its doors are W5’s; the rule is here)', () => {
  const GROUP = '/test/groups/bar';
  let roll: string[];

  /** Ask as `who`, at their own keyboard unless told otherwise. */
  const asks = (who: Stuff | null, from = bar, ask: string | null = null): Promise<string> =>
    withRootContext(null, 'holder.test', () => {
      if (who) ExecutionContextApi.tagActingAuthor(who);
      return BankingApi._clearsForTesting({ by: 'holder', ask }, from, mine, zm(100));
    });

  beforeEach(() => {
    roll = [MARA];
    vi.spyOn(GroupApi, 'rollOf').mockImplementation(async (path) => (path === GROUP ? roll : []));
    vi.spyOn(ParcelApi, 'ownerOf').mockResolvedValue({ kind: 'group', path: GROUP });
    const real = ExecutionContextApi.captureContinuation.bind(ExecutionContextApi);
    vi.spyOn(ExecutionContextApi, 'captureContinuation').mockImplementation(() => {
      const c = real();
      return c && { ...c, played: ExecutionContextApi.getActor() };
    });
  });

  it('its one member takes by their own word', async () => {
    expect(await asks(person(MARA))).toBe('holder');
  });

  it('⛔ nobody off the roll, nobody who is not a player, and nobody at all', async () => {
    const mara = person(MARA);
    const keeper = person(KEEPER, 'buyer');
    roll = ['/platform/agent/Avatar/ben'];
    await refused(() => asks(mara), /do not hold/);
    roll = [KEEPER];
    await refused(() => asks(keeper), /asking for themselves/);
    await refused(() => asks(null), /asking for themselves/);
  });

  it('⛔ with two on the roll it waits for the other, and one signed out counts', async () => {
    roll = [MARA, '/platform/agent/Avatar/away'];
    const mara = person(MARA);
    await refused(() => asks(mara), /another member has to say yes/);
    // No yes can be read until the ask is kept (W6): naming one opens nothing.
    await refused(() => asks(mara, bar, 'ask-1'), /another member has to say yes/);
  });

  it('⛔ nor by a brain, a token or work nobody typed', async () => {
    const mara = person(MARA);
    const forced = vi.spyOn(ExecutionContextApi, 'getCommandStack').mockReturnValue([{ forced: true }] as never);
    await refused(() => asks(mara), /asking for themselves/);
    forced.mockRestore();
    const agent = vi.spyOn(ExecutionContextApi, 'getActingAgent').mockReturnValue({} as never);
    await refused(() => asks(mara), /asking for themselves/);
    agent.mockRestore();
    vi.mocked(ExecutionContextApi.captureContinuation).mockReturnValue({ played: null } as never);
    await refused(() => asks(mara), /asking for themselves/);
  });

  it('⛔ and never the treasury, whoever holds its title', async () => {
    const mara = person(MARA);
    await refused(() => asks(mara, treasury), /Minister of Finance's/);
  });

  it('a player, an office and an organization’s head hold ground alone', async () => {
    const mara = person(MARA);
    const owner = vi.mocked(ParcelApi.ownerOf);
    owner.mockResolvedValue({ kind: 'player', templatePath: MARA });
    expect(await asks(mara)).toBe('holder');
    owner.mockResolvedValue({ kind: 'player', templatePath: '/platform/agent/Avatar/ben' });
    await refused(() => asks(mara), /do not hold/);
    owner.mockResolvedValue({ kind: 'office', office: 'keeper-of-the-bar' });
    await refused(() => asks(mara), /do not hold/);
    offices.add(`${MARA} keeper-of-the-bar`);
    expect(await asks(mara)).toBe('holder');
    const trust = house(`${BAR}/idea/trust`);
    owner.mockResolvedValue({ kind: 'organization', templatePath: `${BAR}/idea/trust` });
    await refused(() => asks(mara), /do not hold/);
    vi.spyOn(trust, 'getAppointingAuthority').mockReturnValue({ kind: 'office', office: 'keeper-of-the-bar' });
    expect(await asks(mara)).toBe('holder');
  });
});

describe('what the engine pays', () => {
  const contract = <T,>(fn: () => T): T => asModule(DOOR_CALLERS.contractLogic, fn);
  const employment = <T,>(fn: () => T): T => asModule(EMPLOYMENT, fn);

  it('each cause pays from its own code, and the same call from anywhere else is refused', async () => {
    house(HOUSE);
    const mara = person(MARA, 'hand');
    const hers = await as(mara, () => BankingApi.openAccount('goodkin', '', CUR()));
    const sites: [string, string, (fn: () => Promise<unknown>) => Promise<unknown>, () => Promise<unknown>][] = [
      ['engine:wage', bar, employment, () => BankingApi.payWage(bar, MARA, zm(10))],
      ['engine:posted-job', bar, contract, () => BankingApi.escrowHold(bar, 'c-9', zm(10))],
      ['engine:advance', treasury, contract, () => BankingApi.advance(treasury, hers, zm(10), 'x')],
      ['engine:unclaimed', treasury, contract, () => BankingApi.reclaim(hers, zm(10), 'x')],
    ];
    for (const [right, from, within, run] of sites) {
      await refused(() => asSystem(run), /not this code's/);
      await within(run);
      expect(ledger().filter((r) => r.fromAccount === from).at(-1), right).toMatchObject({ right, amount: 10 });
    }
  });

  it('a wage in coin, a supplier, a power bill and its import are each what they say', async () => {
    const mara = person(MARA);
    const hers = await as(mara, () => BankingApi.openAccount('goodkin', '', CUR()));
    await employment(() => BankingApi.disburse(bar, mara as never, zm(10), 'wages'));
    expect(ledger().at(-1)).toMatchObject({ right: 'engine:wage' });
    const power = <T,>(fn: () => T): T => asModule(DOOR_CALLERS.powerLedger, fn);
    await power(() => BankingApi.payTerms(bar, hers, zm(10), 'x', 'terms'));
    expect(ledger().at(-1)).toMatchObject({ right: 'engine:supplier' });
    await power(() => BankingApi.payTerms(bar, mine, zm(10), 'x', 'utility'));
    expect(ledger().at(-1)).toMatchObject({ right: 'engine:utility' });
    await power(() => BankingApi.drain(bar, zm(10), 'x', 'utility'));
    put -= 10;
    expect(ledger().at(-1)).toMatchObject({ kind: 'drain', right: 'engine:utility' });
    await refused(() => power(() => BankingApi.drain(bar, zm(10), 'x', 'other')), /no 'utility'/);
  });

  it('⛔ what is the treasury’s alone to pay comes out of no other ground’s', async () => {
    const mara = person(MARA);
    await refused(() => contract(() => BankingApi.disburse(bar, mara as never, zm(10), 'arrival')), /treasury alone/);
    await contract(() => BankingApi.disburse(treasury, mara as never, zm(10), 'arrival'));
    expect(ledger().at(-1)).toMatchObject({ right: 'engine:arrival' });
    await refused(() => contract(() => BankingApi.advance(bar, mine, zm(10), 'x')), /treasury alone/);
    await refused(() => asSystem(() => BankingApi.escheat(bar, zm(10), 'escheat', 'x')), /by no right/);
  });

  it('the tax on a sale the coffers were just paid for needs none', async () => {
    const at = AppApi.settingAt.bind(AppApi);
    vi.spyOn(AppApi, 'settingAt').mockImplementation(async (k: string, p: string) => (k === AppSettingKeys.bankingSalesTaxRate ? '0.1' : at(k, p)));
    const mara = person(MARA);
    const hers = await as(mara, () => BankingApi.openAccount('goodkin', '', CUR()));
    await BankingApi.mint(hers, zm(500), 'harness');
    put += 500;
    card(mara, hers);
    await pays(mara, bar, 'sales', { kind: 'any' }, { taxableMinor: 300 });
    expect([held(bar), held(treasury)]).toEqual([1_270, 1_030]);
    expect(ledger().at(-1)).toMatchObject({ category: 'tax', fromAccount: bar, right: 'engine:sales-tax' });
  });

  it('money going IN needs no right', async () => {
    await BankingApi.mint(bar, zm(5), 'x');
    put += 5;
    expect(ledger().at(-1)!.right).toBe('');
  });
});

/* ───────────────────────────── the census ───────────────────────────── */

const SOURCE = readFileSync(fileURLToPath(new URL('../../../platform/idea/api/BankingLogic.ts', import.meta.url)), 'utf8');

/** Every call in `source` of something that reaches a ledger row, as `<the function it is in>: <the right it states>`. */
function postingSites(source: string): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')).replace(/\/\/[^\n]*/g, (c) => ' '.repeat(c.length));
  const out: string[] = [];
  for (const m of code.matchAll(/\b(postTransaction|payOutCoin|clearCoffers|new Cleared)\(/g)) {
    const at = m.index!;
    if (/function\s+$/.test(code.slice(Math.max(0, at - 12), at))) continue;
    const args: string[] = [];
    let depth = 0;
    let from = at + m[0].length;
    for (let i = from - 1; ; i++) {
      const c = code[i]!;
      if ('([{'.includes(c)) depth += 1;
      if (')]}'.includes(c)) depth -= 1;
      if ((c === ',' && depth === 1) || depth === 0) {
        args.push(code.slice(from, i).replace(/\s+/g, ' ').trim());
        from = i + 1;
      }
      if (depth === 0) break;
    }
    const before = [...code.slice(0, at).matchAll(/^(?:async )?function (\w+)|^ {2}public (?:async )?(\w+)\(/gm)].at(-1)!;
    const stated = args.filter((a) => a !== '')[m[1] === 'payOutCoin' ? 4 : 2] ?? '(none stated)';
    out.push(`${before[1] ?? before[2]}: ${stated}`);
  }
  return out.sort();
}

const engine = (cause: string): string => `{ by: "engine", cause: "${cause}" }`;

/** ⭐ Every posting site, and by what right it takes money out of coffers. `null`: it takes none, and is refused if it does. */
const CENSUS: readonly string[] = [
  '_clearsForTesting: right',
  `advanceImpl: ${engine('advance')}`,
  'appropriateImpl: { by: "minister" }',
  'auditCurrency: null',
  'chargeFeeImpl: null',
  // The one check's own two answers.
  'clearCoffers: null',
  'clearCoffers: wordFor(right!, party)',
  // Into them by hand: from an account, else from a hand.
  'coffersPutImpl: null',
  'coffersPutImpl: null',
  // And out: to an account, else in coin.
  'coffersOut: { by: "holder", ask: null }',
  'coffersOut: { by: "holder", ask: null }',
  'deposit: null',
  'deposit: null',
  'disburseImpl: { by: "engine", cause: category === "arrival" ? "arrival" : "wage" }',
  `drain: ${engine('utility')}`,
  'escheatImpl: null',
  // The seat that posted it, else the contract's own word.
  'escrowHoldImpl: right',
  'escrowMoveImpl: null',
  `floatTillImpl: ${engine('till')}`,
  'issueCashImpl: null',
  'mint: null',
  'overrideImpl: null',
  'payDrawImpl: null',
  'payOutCoin: null',
  'payOutCoin: right',
  'payTermsImpl: { by: "engine", cause: category === "utility" ? "utility" : "supplier" }',
  'payWageImpl: { by: "engine", cause: category === "damages" ? "damages" : "wage" }',
  // The chokepoint's own.
  'postTransaction: null',
  'postTransaction: right',
  'reclaimImpl: { by: "engine", cause: "unclaimed" }',
  'reconcilePerpetualImpl: null',
  'recordShrinkage: null',
  'retireImpl: { by: "governor" }',
  // In coin (the payer's own), then by card.
  'settleLegs: null',
  // A seat buying stock, with what it is buying.
  'settleLegs: right',
  // A shift's next hour out of them; then, out of what was held, the rest back and the wage.
  `setWageAsideImpl: ${engine('wage')}`,
  'payHeldWageImpl: null',
  'payHeldWageImpl: null',
  'payHeldWageImpl: null',
  'transfer: null',
  'windowAdvanceImpl: null',
  'windowRepayImpl: null',
  'withdraw: null',
  'withdraw: null',
  'withdraw: null',
];

describe('⭐⭐ the census of posting sites', () => {
  it('every one states its right, and is the right written here', () => {
    expect(postingSites(SOURCE)).toEqual([...CENSUS].sort());
  });

  it('a new site, or an old one that changes its right, is seen', () => {
    const added = `${SOURCE}\nasync function newDoorImpl() {\n  await postTransaction("transfer", [{ from: a, to: b }], null);\n}\n`;
    expect(postingSites(added)).toContain('newDoorImpl: null');
    const silent = `${SOURCE}\nasync function newDoorImpl() {\n  await postTransaction("transfer", [{ from: a, to: b }]);\n}\n`;
    expect(postingSites(silent)).toContain('newDoorImpl: (none stated)');
    const loosened = SOURCE.replace('{ by: "minister" }', 'null');
    expect(postingSites(loosened)).not.toEqual(postingSites(SOURCE));
  });

  it('one row writer, which takes nothing uncleared', () => {
    expect(SOURCE.match(/new LedgerEntry\(/g)).toHaveLength(1);
    expect(SOURCE).toMatch(/async function postWithin\(\s*cleared: Cleared,/);
  });

  it('no engine cause is without a fact to check', () => {
    for (const [cause, rule] of Object.entries(ENGINE_RULES)) {
      expect(rule.kinds.length * rule.categories.length, cause).toBeGreaterThan(0);
    }
    expect(Account.TREASURY_OWNER).toMatch(/treasury$/);
  });
});
