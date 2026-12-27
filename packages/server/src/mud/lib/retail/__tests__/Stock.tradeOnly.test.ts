/**
 * ⭐ A counter may sell to the TRADE only (eternal-city D1 – D3). A person
 * buying on their own money — coin or their own account — is refused with
 * the machine's own line, and no money moves; a buyer whose wallet routes
 * from a house's account is served and the house is charged; a house whose
 * account cannot cover the price gets the shipped broke line, never a cash
 * sale; and a row that sets `tradeOnly` without its line is a content error.
 *
 * ⚠ SYNTHETIC fixtures under `/test/**` — Market Street's four counters
 * are rows (W3); this proves the rule they set.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi, type MockInstance } from "vitest";
import StockBase from "../Stock";
import Good from "../../../platform/thing/Good";
import BusinessEntity from "../../../platform/idea/Business";
import Place from "../../stuff/Place";
import { StuffApi } from "../../../api/stuff";
import { AppApi } from "../../../api/app";
import { BankingApi, Money } from "../../../api/banking";
import { EmploymentApi } from "../../../api/employment";
import { ContainmentApi } from "../../../api/containment";
import type { PaymentCredential } from "../../credential/Credential";
import type { Stuff } from "../../stuff/Stuff";
import { makeStuff, makeStuffAtPath } from "../../security/__tests__/test-setup";
import { ContentError } from "../../errors";

const ICE = "/test/trade-only/thing/ice";
const HOUSE = "/test/trade-only/idea/the-bar";
const HOUSE_ACCOUNT = "acct-house";
const OWN_ACCOUNT = "acct-own";
const BUYER = "/platform/agent/Avatar/ann";
const LINE = "The register stays silent. A card in its window reads: TRADE ONLY.";

class Stock extends StockBase {}
class Ice extends Good {}

let settle: MockInstance<typeof EmploymentApi.settleSale>;
let quote: MockInstance<typeof BankingApi.quoteSettle>;
let activeAccount: string | null;

function counter(opts: { tradeOnly?: boolean; skin?: Record<string, string> } = {}): Stock {
  const room = makeStuff(() => new Place());
  const s = makeStuffAtPath(() => {
    const c = new Stock();
    c.setPrice(ICE, 2);
    c.staffingPolicy = "self-service";
    c.attendDurationMs = 0;
    c.tradeOnly = opts.tradeOnly ?? true;
    c.skin = opts.skin ?? { tradeOnly: LINE };
    return c;
  }, "/test/trade-only/thing/counter");
  ContainmentApi.move(s as never, room as never);
  const bag = makeStuffAtPath(() => {
    const g = new Ice();
    g.setKeywords(["ice"]);
    return g;
  }, ICE);
  ContainmentApi.move(bag as never, s as never);
  return s;
}

function buyer(): Stuff {
  return makeStuffAtPath(() => new Place(), BUYER);
}

async function buyIce(stock: Stock) {
  return stock.sell({ buyer: buyer(), word: "ice", ask: null });
}

beforeEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
  vi.spyOn(AppApi, "setting").mockImplementation((() => "") as never);
  vi.spyOn(EmploymentApi, "ensureOperatorAt").mockResolvedValue(null as never);
  settle = vi
    .spyOn(EmploymentApi, "settleSale")
    .mockResolvedValue({ tail: "(paid)", receipt: { method: "credential", accountId: HOUSE_ACCOUNT } } as never);
  quote = vi.spyOn(BankingApi, "quoteSettle").mockResolvedValue({ by: "credential", pays: Money.of(200, "zm") } as never);
  activeAccount = null;
  vi.spyOn(BankingApi, "activeCredential").mockImplementation(
    () => (activeAccount === null ? null : ({ getActiveAccount: () => activeAccount } as unknown as PaymentCredential)),
  );
  vi.spyOn(BankingApi, "ownerKeyOf").mockImplementation(async (id: string) =>
    id === HOUSE_ACCOUNT ? HOUSE : id === OWN_ACCOUNT ? BUYER : null,
  );
  makeStuffAtPath(() => new BusinessEntity(), HOUSE);
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe("⭐ a trade-only counter", () => {
  it("refuses a person on coin with the machine's line — and no money moves", async () => {
    const out = await buyIce(counter());
    expect(out).toMatchObject({ ok: false, note: { reason: "trade-only" } });
    if (!out.ok) expect(out.line.toString()).toContain("TRADE ONLY");
    expect(settle).not.toHaveBeenCalled();
  });

  it("refuses a person on their own account", async () => {
    activeAccount = OWN_ACCOUNT;
    const out = await buyIce(counter());
    expect(out).toMatchObject({ ok: false, note: { reason: "trade-only" } });
    expect(settle).not.toHaveBeenCalled();
  });

  it("serves a buyer whose wallet routes from a house, and charges the house", async () => {
    activeAccount = HOUSE_ACCOUNT;
    const out = await buyIce(counter({ skin: { tradeOnly: LINE, sale: "The register clicks." } }));
    expect(out.ok).toBe(true);
    expect(settle).toHaveBeenCalledTimes(1);
    expect(settle.mock.calls[0]![1]).toBe(200);
    if (out.ok) {
      const self = out.self.toString();
      expect(self).toMatch(/^The register clicks\. You buy/);
      expect(self).toContain("for ");
    }
  });

  it("⚠ a house whose account cannot cover it gets the broke line — never a cash sale", async () => {
    activeAccount = HOUSE_ACCOUNT;
    quote.mockResolvedValue({ by: "cash", pays: Money.of(200, "zm") } as never);
    vi.spyOn(BankingApi, "canSettle").mockReturnValue(false);
    const out = await buyIce(counter());
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.note).toMatchObject({ reason: expect.not.stringMatching(/trade-only/) });
    expect(settle).not.toHaveBeenCalled();
  });

  it("⭐ sells its one line for anybody to a person, on coin, and still refuses them the rest", async () => {
    const c = counter();
    c.setStockLines([{ itemTemplatePath: ICE, par: 1, toAnyone: true }]);
    quote.mockResolvedValue({ by: "cash", pays: Money.of(200, "zm") } as never);
    const out = await buyIce(c);
    expect(out.ok).toBe(true);
    expect(settle).toHaveBeenCalledTimes(1);
    expect(await c.sell({ buyer: buyer(), word: "gin", ask: null })).toMatchObject({ ok: false, note: { reason: "trade-only" } });
  });

  it("an ordinary counter still sells to anybody", async () => {
    const out = await buyIce(counter({ tradeOnly: false, skin: {} }));
    expect(out.ok).toBe(true);
    expect(quote).not.toHaveBeenCalled();
    expect(settle).toHaveBeenCalledTimes(1);
  });
});

describe("a trade-only row must write its line", () => {
  it("throws a ContentError at create when skin.tradeOnly is missing", async () => {
    const s = counter({ skin: {} });
    await expect(s.onCreate()).rejects.toBeInstanceOf(ContentError);
  });

  it("creates cleanly when the line is written", async () => {
    const s = counter();
    vi.spyOn(s, "reset").mockResolvedValue(undefined as never);
    await expect(s.onCreate()).resolves.toBeUndefined();
  });
});
