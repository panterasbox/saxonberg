/**
 * ⭐⭐ The four sums (alpha-money D12): every zorkmid is in coffers, with a
 * player, held for a job, or elsewhere — in exactly one of them — and together
 * they are what was put in. Said against the boot audit's own identity: where
 * one balances the other agrees, and where one is out the other is out by the
 * same amount.
 */

import '../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BankingApi, Money, type BootAuditReport, type FullReconcileResult } from '../../../api/banking';
import { CompactApi } from '../../../api/compact';
import { ContainmentApi } from '../../../api/containment';
import { ExecutionContextApi } from '../../../api/execution-context';
import { MixinApi } from '../../../api/mixin';
import { PlayerApi } from '../../../api/player';
import { StuffApi } from '../../../api/stuff';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import { Mixins } from '../../mixin';
import { Collections } from '../../persistence/Collections';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { SecurityError } from '../../security/errors';
import { asModule, makeStuffAtPath, withRootContext } from '../../security/__tests__/test-setup';
import { ContainableMixin } from '../../spatial/Containable';
import { ContainerMixin } from '../../spatial/Container';
import { Idea } from '../../stuff/Idea';
import type { Stuff } from '../../stuff/Stuff';
import BankCounter from '../../../platform/thing/BankCounter';
import Coin from '../../../platform/thing/Coin';
import { DOOR_CALLERS, col, installBankingHarness, onGround, rewarmAccounts, teardownBankingHarness } from './banking-test-harness';

const BAR = '/test/bar';
const MARA = '/platform/agent/Avatar/mara';
const BEN = '/platform/agent/Avatar/ben';
const CUR = (): string => BankingApi.compactCurrency();
const zm = (minor: number): Money => Money.of(minor, CUR());

/** Anything that holds: a person, a bag, a till, a room. */
class Holder extends ContainerMixin(ContainableMixin(Idea)) {
  static _mixinName = 'FourSumsHolder';
}
const holder = (path: string): Stuff => makeStuffAtPath(() => new Holder(), path, path) as unknown as Stuff;

const count = (): Promise<FullReconcileResult> =>
  asModule(DOOR_CALLERS.supplyController, () => BankingApi.fullReconcile(CUR()));
const audit = async (): Promise<BootAuditReport> =>
  (
    await ExecutionContextApi.runRoot(null, 'four-sums.test', () => BankingApi.bootAudit({ dryRun: true }), {
      acting: { system: 'boot' },
    })
  ).find((r) => r.currency === CUR())!;

const NOWHERE = { coffers: 0, players: 0, jobs: 0, elsewhere: 0 };
/** The four are these, they add up to what was put in, and the boot audit says so too. */
async function isIn(places: Partial<typeof NOWHERE>): Promise<void> {
  const all = { ...NOWHERE, ...places };
  const r = await count();
  expect(r.places).toEqual(all);
  const total = all.coffers + all.players + all.jobs + all.elsewhere;
  expect(r).toMatchObject({ supply: total, found: total, fullyBalanced: true, missing: 0, surplus: 0, outcome: 'agrees' });
  expect((await audit()).outcome).toBe('balanced');
}

const coinIn = (into: Stuff, minor: number): Promise<Stuff> => BankingApi.issueCash(into as never, zm(minor), 'float');
const coffers = async (): Promise<string> => (await BankingApi.coffersOf(BAR))!.accountId;
const treasury = (): Promise<string> => BankingApi.treasuryAccountId(CUR());

/** `path`'s own account, opened by them. */
function accountOf(path: string): Promise<string> {
  return as(StuffApi.findByIdentityPath(path)[0] ?? holder(path), () => BankingApi.openAccount('goodkin', 'goodkin', CUR()));
}
function as<T>(who: Stuff, fn: () => Promise<T>): Promise<T> {
  return withRootContext(null, 'four-sums.test', () => {
    ExecutionContextApi.tagActingAuthor(who);
    return fn();
  });
}

/** `stack` as somebody's saved record holds it, and the live one gone: they signed out. */
function saved(scope: string, stack: Stuff, minor: number, wrap = (entry: unknown): unknown => entry): void {
  const entry = {
    templatePath: '/platform/thing/issued/Coin',
    state: {
      [Mixins.Cash]: { fields: { currency: CUR(), denomination: 1 } },
      [Mixins.Stackable]: { fields: { quantity: minor } },
    },
    placement: {},
  };
  col(Collections.HolderSnapshots).set(scope, {
    _id: scope, scope, owner: scope, place: null, writtenAt: 1, pinned: false,
    state: { ContainerMixin: { entries: [wrap(entry)] } },
  });
  lose(stack);
}
/** Coin gone with nothing said about it, as a crash loses it. */
function lose(stack: Stuff): void {
  if (!MixinApi.isCash(stack)) throw new Error('not coin');
  stack._stampForTesting({ quantity: 0 });
  StuffApi.destruct(stack);
}

let shouted: string[];

beforeEach(() => {
  installV1QuantityMarshallers();
  installBankingHarness();
  onGround(BAR);
  vi.spyOn(PlayerApi, 'isAvatarStuff').mockImplementation(((s: Stuff | null) =>
    PlayerApi.isAvatarIdentityPath(s?.getIdentityPath())) as never);
  vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => makeStuffAtPath(() => new Coin(), path)) as never);
  shouted = [];
  vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => void shouted.push(a.join(' ')));
});
afterEach(() => {
  vi.restoreAllMocks();
  teardownBankingHarness();
});

describe('each place money can be, alone', () => {
  it('an empty world agrees: nothing put in, nothing found', () => isIn({}));

  it("a piece of ground's coffers", async () => {
    await BankingApi.mint(await coffers(), zm(1_000), 'harness');
    await isIn({ coffers: 1_000 });
  });

  it("⭐ the treasury's are coffers, and are counted once", async () => {
    await BankingApi.mint(await treasury(), zm(5_000), 'harness');
    await isIn({ coffers: 5_000 });
    await BankingApi.mint(await coffers(), zm(1_000), 'harness');
    await isIn({ coffers: 6_000 });
  });

  it('⭐ coffers their holder moved to another bank are coffers still', async () => {
    const id = await coffers();
    await BankingApi.mint(id, zm(1_000), 'harness');
    for (const row of col(Collections.BankAccounts).values()) if (row.accountId === id) row.bank = 'goodkin';
    await rewarmAccounts();
    await isIn({ coffers: 1_000 });
  });

  it("a player's account", async () => {
    await BankingApi.mint(await accountOf(MARA), zm(300), 'harness');
    await isIn({ players: 300 });
  });

  it('⭐ coin in their hand, and in a bag in their bag', async () => {
    const mara = holder(MARA);
    await coinIn(mara, 40);
    await isIn({ players: 40 });
    const pack = holder('/test/pack');
    const purse = holder('/test/purse');
    ContainmentApi.move(pack as never, mara as never);
    ContainmentApi.move(purse as never, pack as never);
    await coinIn(purse, 7);
    await isIn({ players: 47 });
    // In a room, they still have it, and the room does not.
    ContainmentApi.move(mara as never, holder('/test/room') as never);
    await isIn({ players: 47 });
  });

  it('⭐ coin on a floor, in a till, or on somebody who is not a player', async () => {
    await coinIn(holder('/test/room'), 5);
    await isIn({ elsewhere: 5 });
    await coinIn(holder('/test/till'), 6);
    await isIn({ elsewhere: 11 });
    await coinIn(holder('/test/agent/dave'), 7);
    await isIn({ elsewhere: 18 });
  });

  it('⭐ coin on somebody signed out is theirs still; coin in a room nobody has loaded is elsewhere', async () => {
    saved(BEN, await coinIn(holder('/test/a'), 20), 20, (entry) => ({
      templatePath: '/test/bag', state: { ContainerMixin: { entries: [entry] } }, placement: {},
    }));
    await isIn({ players: 20 });
    saved('/test/kept-room', await coinIn(holder('/test/b'), 3), 3);
    await isIn({ players: 20, elsewhere: 3 });
  });

  it('a posted job', async () => {
    const id = await coffers();
    await BankingApi.mint(id, zm(1_000), 'harness');
    await asModule(DOOR_CALLERS.contractLogic, () => BankingApi.escrowHold(id, 'c-1', zm(400)));
    await isIn({ coffers: 600, jobs: 400 });
  });

  it("⭐ a company's own account, where every shipped house banks today, and a corporation's", async () => {
    await BankingApi.mint(await BankingApi.ensureVenueAccount('/test/bar/idea/company', 'goodkin', '', CUR()), zm(900), 'harness');
    await BankingApi.mint(await BankingApi.ensureCorpoTreasury('goodkin', 'goodkin', CUR()), zm(2), 'harness');
    await isIn({ elsewhere: 902 });
  });

  it("⭐ a till floated out of the bank's own money, and the vault it backs is not counted again", async () => {
    const bank = makeStuffAtPath(() => {
      const b = new BankCounter();
      b.setCorpoKey('goodkin');
      return b;
    }, '/test/bank');
    const mara = holder(MARA);
    const own = await accountOf(MARA);
    await BankingApi.mint(own, zm(10_000), 'harness');
    const branch = await BankingApi.ensureVenueAccount(bank.getBankPath(), bank.getBank(), 'goodkin', CUR());
    await BankingApi.mint(branch, zm(100_000), 'harness');
    await as(mara, () => bank.withdraw(zm(5_000)));
    expect(bank.getTillLiquidity().minor).toBe(45_000);
    // Hers: 50 in the bank and 50 in hand. The bank's: what it has left, and its float.
    await isIn({ players: 10_000, elsewhere: 100_000 });
  });
});

describe('together, and as it moves', () => {
  it('⭐ every place at once; what moves leaves one sum and enters another, and what was put in stands', async () => {
    const mara = holder(MARA);
    const room = holder('/test/room');
    const bar = await coffers();
    await BankingApi.mint(bar, zm(100_000), 'harness');
    await BankingApi.mint(await treasury(), zm(500_000), 'harness');
    await asModule(DOOR_CALLERS.contractLogic, () => BankingApi.escrowHold(bar, 'c-1', zm(2_000)));
    const purse = await coinIn(mara, 5_000);
    await BankingApi.mint(await accountOf(BEN), zm(700), 'harness');
    saved('/platform/agent/Avatar/eve', await coinIn(room, 30), 30);
    await coinIn(room, 11);
    await isIn({ coffers: 598_000, players: 5_730, jobs: 2_000, elsewhere: 11 });
    ContainmentApi.move(purse as never, room as never);
    await isIn({ coffers: 598_000, players: 730, jobs: 2_000, elsewhere: 5_011 });
  });

  it('⭐ what was put in is less whatever was retired or drained', async () => {
    const t = await treasury();
    await BankingApi.mint(t, zm(5_000), 'harness');
    vi.spyOn(CompactApi, 'holdsOffice').mockResolvedValue(true);
    await asModule(DOOR_CALLERS.retireController, () => {
      ExecutionContextApi.tagActingAuthor(holder('/test/governor'));
      return BankingApi.retire(t, zm(1_500), 'too much');
    });
    await isIn({ coffers: 3_500 });
  });

  it('⭐ coin destroyed is written off as it goes, and the sums follow', async () => {
    StuffApi.destruct(await coinIn(holder('/test/fire'), 250));
    await vi.waitFor(() => expect(BankingApi.moneySupply(CUR()).minor).toBe(0));
    await isIn({});
  });
});

describe('⭐⭐ a world that does not agree', () => {
  it('short: says how much, by the boot audit’s own figure, and tells the operator', async () => {
    await BankingApi.mint(await coffers(), zm(1_000), 'harness');
    lose(await coinIn(holder(MARA), 10));
    const r = await count();
    expect(r).toMatchObject({ supply: 1_010, found: 1_000, missing: 10, surplus: 0, outcome: 'missing' });
    expect(await audit()).toMatchObject({ outcome: 'written-off', residual: 10 });
    expect(shouted.filter((l) => /DOES NOT AGREE.*10\.10 put in, .*10\.00 found: .*0\.10 missing/.test(l))).toHaveLength(1);
  });

  it('⛔ too much: detected, never called missing, and told to the operator', async () => {
    await BankingApi.mint(await coffers(), zm(1_000), 'harness');
    saved('/test/ghost', await coinIn(holder('/test/x'), 5), 9);
    const r = await count();
    expect(r).toMatchObject({ supply: 1_005, found: 1_009, missing: 0, surplus: 4, outcome: 'surplus' });
    expect(await audit()).toMatchObject({ outcome: 'surplus', surplus: 4 });
    expect(shouted.some((l) => /DOES NOT AGREE.*0\.04 too much/.test(l))).toBe(true);
  });

  it('⛔ a treasury counted twice is too much money, not more coffers', async () => {
    await BankingApi.mint(await treasury(), zm(5_000), 'harness');
    const [[, row]] = [...col(Collections.BankAccounts)] as [[string, Record<string, unknown>]];
    col(Collections.BankAccounts).set('twin', { ...row, _id: 'twin', accountId: 'twin' });
    await rewarmAccounts();
    expect(await count()).toMatchObject({ supply: 5_000, found: 10_000, surplus: 5_000, fullyBalanced: false });
  });

  it('⛔ a record nobody can read: neither agrees nor missing', async () => {
    lose(await coinIn(holder(MARA), 10));
    col(Collections.HolderSnapshots).set('bad', { _id: 'bad', scope: BEN, owner: BEN, state: null });
    const r = await count();
    expect(r.outcome).toBe('unproved');
    expect(r.unproved).toMatch(/ben.*no state/);
    expect((await audit()).outcome).toBe('incomplete');
    expect(shouted.some((l) => /could not be counted/.test(l))).toBe(true);
  });

  it('⭐ a purse read in the middle of a move is counted again before anything is called missing', async () => {
    const stack = await coinIn(holder(MARA), 10);
    const pm = PersistenceManager.get();
    const distinct = pm.distinct.bind(pm);
    let reads = 0;
    if (!MixinApi.isCash(stack)) throw new Error('not coin');
    stack._stampForTesting({ quantity: 4 });
    vi.spyOn(pm, 'distinct').mockImplementation((async (...a: Parameters<typeof distinct>) => {
      if (++reads === 2) stack._stampForTesting({ quantity: 10 });
      return distinct(...a);
    }) as never);
    expect(await count()).toMatchObject({ fullyBalanced: true, missing: 0, places: { players: 10 } });
    expect(reads).toBe(2);
    expect(shouted).toEqual([]);
  });
});

it('⛔ nobody reads it but the audit verb, for the Governor', async () => {
  await expect((async () => BankingApi.fullReconcile(CUR()))()).rejects.toThrow(SecurityError);
  vi.spyOn(CompactApi, 'holdsOffice').mockResolvedValue(false);
  const asMara = asModule(DOOR_CALLERS.supplyController, () => {
    ExecutionContextApi.tagActingAuthor(holder(MARA));
    return BankingApi.fullReconcile(CUR());
  });
  await expect(asMara).rejects.toThrow(/only the Governor/);
});
