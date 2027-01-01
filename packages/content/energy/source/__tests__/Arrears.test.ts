/**
 * Arrears (power-utility D12, S12, S13): money a utility's settle could not
 * move is a `contracts` row — either way: a bill the holder could not pay
 * (issuer the holder, holder the utility) or a credit the utility could not
 * pay (issuer the utility). `origin` is the premises extent, named from it
 * when read. No rate, no security, no default horizon, never a repayment
 * share. An unpaid day ADDS to the open row for that premises; clearing is
 * the shipped `recordRepayment`.
 *
 * ⭐ Here, not in the kernel's suite: `ContractApi.writeArrears` and
 * `arrearsOwed` admit only this pack's PowerLedger (the /finalize audit,
 * finding 10), so each case runs as the ledger.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it as vitestIt, expect, beforeEach, afterEach } from 'vitest';
import { itAsLedger as it } from './as-ledger';
import { ContractApi } from '@saxonberg/server/mud/api/contract';
import { installV1QuantityMarshallers } from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import {
  installBankingHarness,
  seedRow,
  teardownBankingHarness,
} from '@saxonberg/server/mud/lib/banking/__tests__/banking-test-harness';
import PowerLedger from '../idea/PowerLedger';
import { asSystem } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';


const ALICE = '/platform/agent/Avatar/alice';
const UTILITY = '/test/power/idea/Utility/power';
const STORE = '/test/power/store';
const MILL = '/test/power/mill';

const spec = (amountMinor: number, origin = STORE) => ({
  debtorKey: ALICE,
  debtorKind: 'player' as const,
  creditorKey: UTILITY,
  origin,
  amountMinor,
});

beforeEach(() => {
  installV1QuantityMarshallers();
  installBankingHarness();
  // ⭐ The premises is a zone with a name: the row's lines name it from its
  // origin when read (nothing about it is stored on the row).
  seedRow({ path: STORE, class: '/platform/idea/zone/FolderZone', data: { name: 'The General Store' } });
});
afterEach(() => {
  teardownBankingHarness();
});

describe('⭐ arrears — a contracts instrument (D12)', () => {
  it("⭐ written, read by origin, and in the books' words on both sides", async () => {
    const id = await ContractApi.writeArrears(spec(206));
    expect(id).toEqual(expect.any(String));
    expect(await ContractApi.arrearsOwed(ALICE, STORE)).toMatchObject({ contractId: id, owedMinor: 206 });
    expect(await ContractApi.arrearsOwed(ALICE, MILL)).toBeNull();
    const owes = (await asSystem(() => ContractApi.instrumentsOf(ALICE))).filter((l) => l.role === 'owes');
    expect(owes.map((l) => [l.kind, l.words])).toEqual([['arrears', 'arrears: the general store, 2.06']]);
    const holds = (await asSystem(() => ContractApi.instrumentsOf(UTILITY))).filter((l) => l.role === 'holds');
    expect(holds.map((l) => l.words)).toEqual(['arrears: the general store, 2.06']);
  });

  it('⭐ a row runs either way: a credit the utility could not pay, the utility the debtor', async () => {
    const id = await ContractApi.writeArrears({
      debtorKey: UTILITY,
      debtorKind: 'business',
      creditorKey: ALICE,
      creditorKind: 'player',
      origin: STORE,
      amountMinor: 6,
    });
    expect(await ContractApi.arrearsOwed(UTILITY, STORE)).toMatchObject({ contractId: id, owedMinor: 6 });
    expect(await ContractApi.arrearsOwed(ALICE, STORE)).toBeNull();
    const holds = (await asSystem(() => ContractApi.instrumentsOf(ALICE))).filter((l) => l.role === 'holds');
    expect(holds.map((l) => l.words)).toEqual(['arrears: the general store, 0.06']);
  });

  it('an origin nothing stands at is named by its leaf', async () => {
    await ContractApi.writeArrears(spec(100, MILL));
    const owes = (await asSystem(() => ContractApi.instrumentsOf(ALICE))).filter((l) => l.role === 'owes');
    expect(owes.map((l) => l.words)).toEqual(['arrears: mill, 1.00']);
  });

  it('⭐ an unpaid day adds to the open row for that premises — one row, collected whole', async () => {
    const first = await ContractApi.writeArrears(spec(206));
    const second = await ContractApi.writeArrears(spec(94));
    expect(second).toBe(first);
    expect(await ContractApi.arrearsOwed(ALICE, STORE)).toMatchObject({ contractId: first, owedMinor: 300 });
    // Another premises is another row.
    const mill = await ContractApi.writeArrears(spec(50, MILL));
    expect(mill).not.toBe(first);
  });

  it('⭐ cleared by the shipped recordRepayment', async () => {
    const id = (await ContractApi.writeArrears(spec(206)))!;
    await ContractApi.recordRepayment(id, 206, 'tx:paid');
    expect(await ContractApi.arrearsOwed(ALICE, STORE)).toBeNull();
    expect(await asSystem(() => ContractApi.instrumentsOf(ALICE))).toEqual([]);
  });

  it('⚠ never a repayment share of an inflow — collected whole, by its creditor, or not at all', async () => {
    await ContractApi.writeArrears(spec(206));
    expect(await ContractApi.repaymentSplitsFor('acct:alice', 10_000)).toEqual([]);
  });
});

describe('⚠ nobody else writes or reads arrears', () => {
  vitestIt('a caller that is not the ledger is refused', () => {
    expect(() => ContractApi.writeArrears(spec(206))).toThrow(/denied/);
    expect(() => ContractApi.arrearsOwed(ALICE, STORE)).toThrow(/denied/);
  });
});
