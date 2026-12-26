/**
 * ⭐ Whose accounts are whose, and what each holds — kept (sweep-2 K6, K7).
 * The LEDGER is the truth: the index only finds the row a posting writes. So
 * every step below is a real act (open, post, escrow, close, wipe, restart),
 * and after each the index is recounted against the stored rows and each
 * balance against the ledger's replay.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { BankingApi } from '../../../api/banking';
import { KeptApi } from '../../../api/kept';
import { PersistApi } from '../../../api/persist';
import { StuffApi } from '../../../api/stuff';
import { TestHarnessApi } from '../../../api/test-harness';
import { ExecutionContextApi } from '../../../api/execution-context';
import { Collections } from '../../persistence/Collections';
import { Idea } from '../../stuff/Idea';
import BankCounter from '../../../platform/thing/BankCounter';
import { BankingLogic } from '../../../platform/idea/api/BankingLogic';
import AccountBalance from '../AccountBalance';
import { Account } from '../Account';
import { Money } from '../Money';
import { asSystem, makeStuffAtPath, withRootContext } from '../../security/__tests__/test-setup';
import {
  asModule,
  col,
  heldAccountIds,
  heldBalance,
  installBankingHarness,
  rewarmAccounts,
  teardownBankingHarness,
} from './banking-test-harness';

const P = '/platform/agent/Avatar/payee';
const Q = '/platform/agent/Avatar/somebody-else';
const CUR = (): string => BankingApi.compactCurrency();
class Person extends Idea {}

/** Open an account the way a person does: the acting owner, at a bank. */
async function open(owner: string, bank: string): Promise<string> {
  const who = StuffApi.findByTemplatePath<Person>(owner) ?? makeStuffAtPath(() => new Person(), owner, owner);
  return ExecutionContextApi.runRoot(who, 'bank open', () => {
    ExecutionContextApi.tagActingAuthor(who);
    return BankingApi.openAccount(bank, '', CUR());
  }, { acting: { system: 'test' } });
}

const stored = (accountId: string): Record<string, unknown> | undefined =>
  [...col(Collections.BankAccounts).values()].find((r) => r.accountId === accountId);

/** The index against its rows, and every balance against the ledger. */
async function recount(): Promise<void> {
  for (const decl of [BankingLogic.ACCOUNTS, BankingLogic.ACCOUNTS_BY_OWNER]) {
    const a = await withRootContext(TestHarnessApi, 'audit', () => KeptApi.audit(decl as never));
    expect({ name: a.name, missing: a.missing, extra: a.extra }).toEqual({ name: a.name, missing: [], extra: 0 });
  }
  for (const id of heldAccountIds()) {
    expect(heldBalance(id), id).toBe((await BankingApi.rebuildBalance(id)).minor);
  }
}

beforeEach(async () => {
  installBankingHarness();
  await recount(); // warm: what follows is kept, not found
});
afterEach(() => {
  teardownBankingHarness();
  vi.restoreAllMocks();
});

describe('the accounts are kept', () => {
  it('⭐ the account found is the row the ledger posts to: opened, posted, moved', async () => {
    const mine = await open(P, 'goodkin');
    const second = await open(P, 'central-bank');
    const theirs = await open(Q, 'goodkin');
    expect(await BankingApi.accountIdsOf(P)).toEqual([mine, second]);
    expect(await BankingApi.primaryAccountIdOf(P)).toBe(mine);
    await recount();

    await BankingApi.mint(mine, Money.of(500, CUR()), 'seed');
    await BankingApi.mint(theirs, Money.of(40, CUR()), 'seed');
    expect(stored(mine)?.balance).toBe(500);
    expect(heldBalance(mine)).toBe(500);
    expect(asSystem(() => BankingApi.balanceOf(mine)).minor).toBe(500);
    // One row per account still: the posting found the row, it did not mint one.
    expect([...col(Collections.BankAccounts).values()].filter((r) => r.accountId === mine)).toHaveLength(1);
    await recount();
  });

  it('⭐ an escrow opened by its first hold and closed when it is spent', async () => {
    const mine = await open(P, 'goodkin');
    await BankingApi.mint(mine, Money.of(100, CUR()), 'seed');
    const escrow = Account.escrowAccountFor('c-1');
    await BankingApi.escrowHold(mine, 'c-1', Money.of(60, CUR()));
    expect(heldBalance(escrow)).toBe(60);
    expect(await BankingApi.accountIdsOf('contract:c-1')).toEqual([escrow]);
    await recount();
    await BankingApi.escrowRevert('c-1', mine, Money.of(60, CUR()));
    await BankingApi.escrowClose('c-1');
    expect(heldAccountIds()).toEqual([mine]);
    expect(await BankingApi.accountIdsOf('contract:c-1')).toEqual([]);
    expect(heldBalance(mine)).toBe(100);
    await recount();
  });

  it('⭐ a restart reads the same accounts and balances back', async () => {
    const mine = await open(P, 'goodkin');
    await BankingApi.mint(mine, Money.of(75, CUR()), 'seed');
    StuffApi.clearAll(); // every keeper and every live thing gone; the rows stand
    expect(await BankingApi.accountIdsOf(P)).toEqual([mine]);
    expect(heldBalance(mine)).toBe(75);
    // The first posting after it finds the row before the floor is read.
    await BankingApi.mint(mine, Money.of(5, CUR()), 'more');
    expect(heldBalance(mine)).toBe(80);
    await recount();
  });

  it('a posting is the first thing a cold index hears, and is not refused for it', async () => {
    const mine = await open(P, 'goodkin');
    const theirs = await open(Q, 'goodkin');
    await BankingApi.mint(mine, Money.of(75, CUR()), 'seed');
    StuffApi.clearAll();
    await asModule('/platform/idea/api/ContractLogic#ContractLogic', () =>
      BankingApi.escrowHold(mine, 'c-2', Money.of(75, CUR())),
    );
    expect(heldBalance(mine)).toBe(0);
    expect(heldBalance(theirs)).toBe(0);
    await recount();
  });

  it('the nightly wipe empties it with the rows', async () => {
    const mine = await open(P, 'goodkin');
    await BankingApi.mint(mine, Money.of(75, CUR()), 'seed');
    col(Collections.BankAccounts).clear();
    await rewarmAccounts();
    expect(heldAccountIds()).toEqual([]);
    expect(heldBalance(mine)).toBe(0);
  });

  it('whose accounts costs no round trip and reads only that owner\'s', async () => {
    for (let i = 0; i < 20; i++) await open(`${Q}-${i}`, 'goodkin');
    const mine = await open(P, 'goodkin');
    const find = vi.spyOn(PersistApi, 'find');
    const value = vi.spyOn(KeptApi, 'value');
    expect(await BankingApi.accountIdsOf(P)).toEqual([mine]);
    expect(find.mock.calls.filter(([c]) => c === Collections.BankAccounts)).toHaveLength(0);
    expect(value).toHaveBeenCalledTimes(1);
  });

  it('a row whose currency nobody knows stops the world standing up', async () => {
    const row = new AccountBalance();
    row.accountId = 'old';
    row.owner = P;
    await row.save();
    StuffApi.clearAll();
    await expect(BankingApi.accountIdsOf(P)).rejects.toThrow(/has no currency/);
  });
});

describe('the branches are kept', () => {
  const ids = (bank: string): string | undefined => BankingApi.branchOf(bank)?.stuffId;
  const recountBranches = async (): Promise<void> => {
    const a = await withRootContext(TestHarnessApi, 'audit', () => KeptApi.audit(BankingLogic.BRANCHES));
    expect({ missing: a.missing, extra: a.extra }).toEqual({ missing: [], extra: 0 });
  };

  it('⭐ follows a counter standing up, changing hands and going', async () => {
    expect(ids('goodkin')).toBeUndefined();
    const counter = await StuffApi.create(() => new BankCounter());
    expect(ids('goodkin')).toBeUndefined();
    counter.setCorpoKey('goodkin');
    expect(ids('goodkin')).toBe(counter.stuffId);
    await recountBranches();
    const second = await StuffApi.create(() => {
      const b = new BankCounter();
      b.setCorpoKey('goodkin');
      return b;
    });
    expect(ids('goodkin')).toBe(counter.stuffId);
    counter.setCorpoKey('veshko');
    expect(ids('goodkin')).toBe(second.stuffId);
    expect(ids('veshko')).toBe(counter.stuffId);
    await recountBranches();
    await StuffApi.destruct(second);
    expect(ids('goodkin')).toBeUndefined();
    await recountBranches();
  });
});
