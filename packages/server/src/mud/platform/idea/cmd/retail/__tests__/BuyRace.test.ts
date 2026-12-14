/**
 * ⭐⭐ Two buyers of the last one (money-sweep D3, drive 2). The piece is
 * CLAIMED before the money moves, synchronously from the moment it was
 * found: two `buy`s racing for the last good end in ONE settlement and one
 * worded refusal — *"Someone else just bought the last one."* — and a sale
 * that does not clear lets the piece go again.
 */

import '../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi, type MockInstance } from 'vitest';
import StockBase from '../../../../../lib/retail/Stock';
import { HirableMixin } from '../../../../../lib/retail/Hirable';
import Good from '../../../../thing/Good';
import Avatar from '../../../../agent/PrimaryAvatar';
import { StuffApi } from '../../../../../api/stuff';
import { EmploymentApi } from '../../../../../api/employment';
import { BankingApi } from '../../../../../api/banking';
import { ContainmentApi } from '../../../../../api/containment';
import { AppApi } from '../../../../../api/app';
import { ExecutionContextApi } from '../../../../../api/execution-context';
import Place from '../../../../../lib/stuff/Place';
import { makeStuff, makeStuffAtPath, withRootContext } from '../../../../../lib/security/__tests__/test-setup';
import { TestHarnessApi } from '../../../../../api/test-harness';
import { Refusal } from '../../../../../lib/errors';
import type { SaleOutcome } from '../../../../../lib/retail/ForSale';

class Stock extends StockBase {}
class Lamp extends Good {}
class Rowboat extends HirableMixin(Good) {}

const LAMP = '/test/thing/lamp';
const ROWBOAT = '/test/thing/rowboat';

function counter(): { stock: Stock; room: Place } {
  const room = makeStuff(() => new Place());
  const stock = makeStuffAtPath(() => {
    const s = new Stock();
    s.setPrice(LAMP, 5);
    s.setPrice(ROWBOAT, 160);
    s.attendDurationMs = 0;
    s.staffingPolicy = 'self-service';
    s.serverPositionKeys = ['keeper'];
    s.businessPath = '/test/shop/house';
    return s;
  }, '/test/shop/counter');
  ContainmentApi.move(stock as never, room as never);
  return { stock, room };
}

function buyer(name: string): Avatar {
  const av = makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${name}`);
  av.setPlayerId(name);
  return av;
}

function sell(stock: Stock, who: Avatar, word: string): Promise<SaleOutcome> {
  return withRootContext(null, 'buy-race.test', () => {
    ExecutionContextApi.tagActingAuthor(who);
    return TestHarnessApi.actAs(who, () => stock.sell({ buyer: who, word, ask: null }));
  });
}

/** Settlements held open until `release()` — the race window. */
function heldSettle(settle: MockInstance<typeof EmploymentApi.settleSale>): () => void {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  settle.mockImplementation(async () => {
    await gate;
    return { tail: '(paid)', receipt: { method: 'cash' } } as never;
  });
  return () => release();
}

describe('buy — two buyers of the last one (money-sweep D3)', () => {
  let settle: MockInstance<typeof EmploymentApi.settleSale>;
  let handOver: MockInstance;

  beforeEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
    vi.spyOn(AppApi, 'setting').mockImplementation((() => '') as never);
    vi.spyOn(EmploymentApi, 'ensureOperatorAt').mockResolvedValue(null as never);
    settle = vi.spyOn(EmploymentApi, 'settleSale').mockResolvedValue({ tail: '(paid)', receipt: { method: 'cash' } } as never);
    vi.spyOn(Lamp.prototype, 'stampChattel').mockResolvedValue(undefined as never);
    vi.spyOn(Rowboat.prototype, 'stampedOwner').mockReturnValue(null);
    vi.spyOn(Rowboat.prototype, 'transferChattel').mockResolvedValue({ ok: true, chattelId: 'c1' } as never);
    vi.spyOn(Rowboat.prototype, 'followCustody').mockResolvedValue(undefined);
    // The hand-over is `move`'s; what is under test is who pays.
    handOver = vi.spyOn(Stock.prototype as never, 'handOver').mockImplementation((item: unknown) => {
      ContainmentApi.move(item as never, makeStuff(() => new Place()) as never);
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('⭐⭐ the last good off the shelf: one sale, one refusal in words, one settlement', async () => {
    const { stock } = counter();
    const lamp = makeStuffAtPath(() => new Lamp(), LAMP);
    ContainmentApi.move(lamp as never, stock as never);
    const release = heldSettle(settle);

    const first = sell(stock, buyer('ann'), 'lamp');
    await vi.waitFor(() => expect(settle).toHaveBeenCalledTimes(1));
    const second = sell(stock, buyer('bob'), 'lamp');
    await expect(second).rejects.toSatisfy((e: unknown) => e instanceof Refusal && e.reason === 'sold-just-now');
    release();
    expect((await first).ok).toBe(true);
    expect(settle).toHaveBeenCalledTimes(1);
    expect(handOver).toHaveBeenCalledTimes(1);
  });

  it('⭐ both at once with Promise.all: exactly one fulfilled sale', async () => {
    const { stock } = counter();
    const lamp = makeStuffAtPath(() => new Lamp(), LAMP);
    ContainmentApi.move(lamp as never, stock as never);
    const outcomes = await Promise.allSettled([sell(stock, buyer('ann'), 'lamp'), sell(stock, buyer('bob'), 'lamp')]);
    const sold = outcomes.filter((o) => o.status === 'fulfilled' && o.value.ok);
    expect(sold).toHaveLength(1);
    expect(settle).toHaveBeenCalledTimes(1);
  });

  it('⚠ a sale that does not clear lets the piece go: the next buyer takes it', async () => {
    const { stock } = counter();
    const lamp = makeStuffAtPath(() => new Lamp(), LAMP);
    ContainmentApi.move(lamp as never, stock as never);
    settle.mockResolvedValueOnce(null as never);
    const broke = await sell(stock, buyer('ann'), 'lamp');
    expect(broke.ok).toBe(false);
    expect((await sell(stock, buyer('bob'), 'lamp')).ok).toBe(true);
    expect(settle).toHaveBeenCalledTimes(2);
  });

  it('⭐ W5: two listings one word names — a buyer racing another for the first gets the second, not "just sold"', async () => {
    const { stock } = counter();
    vi.spyOn(BankingApi, 'primaryAccountIdOf').mockResolvedValue('acct-consignor');
    const lamps = ['c-1', 'c-2'].map((id, i) => {
      const lamp = makeStuffAtPath(() => {
        const l = new Lamp();
        l.setKeywords(['lamp']);
        return l;
      }, `${LAMP}-${i}`);
      vi.spyOn(lamp, 'getChattelId').mockReturnValue(id);
      vi.spyOn(lamp, 'chattelOwner').mockResolvedValue({ kind: 'player', templatePath: '/platform/agent/Avatar/cora' } as never);
      vi.spyOn(lamp, 'transferChattel').mockResolvedValue({ ok: true, chattelId: id } as never);
      ContainmentApi.move(lamp as never, stock as never);
      stock.recordListing(id, '/platform/agent/Avatar/cora', 400);
      return lamp;
    });
    const release = heldSettle(settle);
    const first = sell(stock, buyer('ann'), 'lamp');
    await vi.waitFor(() => expect(settle).toHaveBeenCalledTimes(1));
    const second = sell(stock, buyer('bob'), 'lamp');
    await vi.waitFor(() => expect(settle).toHaveBeenCalledTimes(2));
    release();
    expect((await first).ok).toBe(true);
    expect((await second).ok).toBe(true);
    // Each sold its own: both listings are gone, one hand-over each.
    expect(stock.allListings()).toEqual([]);
    expect(handOver.mock.calls.map((c) => c[0])).toEqual(expect.arrayContaining(lamps));
  });

  it('⭐ a boat sold where she lies: two buyers, one sale', async () => {
    const { stock, room } = counter();
    const boat = makeStuffAtPath(() => new Rowboat(), ROWBOAT);
    ContainmentApi.move(boat as never, room as never);
    const release = heldSettle(settle);
    const first = sell(stock, buyer('ann'), 'rowboat');
    await vi.waitFor(() => expect(settle).toHaveBeenCalledTimes(1));
    await expect(sell(stock, buyer('bob'), 'rowboat')).rejects.toSatisfy(
      (e: unknown) => e instanceof Refusal && e.reason === 'sold-just-now',
    );
    release();
    expect((await first).ok).toBe(true);
    expect(settle).toHaveBeenCalledTimes(1);
  });
});
