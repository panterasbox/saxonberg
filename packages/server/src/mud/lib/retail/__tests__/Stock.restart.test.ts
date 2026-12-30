/**
 * A counter comes back from a restart with the goods its record holds, and no
 * second shelf beside them (sweep-2's sign-in timing: 48 bags and jars on the
 * greengrocer's counter became 96, then 144).
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import StockBase from "../Stock";
import Good from "../../../platform/thing/Good";
import { StuffApi } from "../../../api/stuff";
import { PersistableApi } from "../../../api/persistable";
import { makeStuff, makeStuffAtPath } from "../../security/__tests__/test-setup";

const COUNTER = "/test/stock-restart/thing/counter";
const LIME = "/test/stock-restart/thing/lime";

class Stock extends StockBase {}

function counter(): Stock {
  return makeStuffAtPath(() => {
    const c = new Stock();
    c.stockLines = [{ itemTemplatePath: LIME, par: 3 }];
    return c;
  }, COUNTER);
}

describe("a counter's first shelf", () => {
  beforeEach(() => {
    StuffApi.clearAll();
    vi.spyOn(StuffApi, "clone").mockImplementation((async () => makeStuff(() => new Good())) as never);
  });
  afterEach(() => vi.restoreAllMocks());

  it("a counter with no record is stocked to par as it is made", async () => {
    vi.spyOn(PersistableApi, "hasRecord").mockResolvedValue(false);
    const c = counter();
    await c.onCreate();
    expect(c.getContents().length).toBe(3);
  });

  it("⭐ a counter whose record stands is left bare for the record to fill", async () => {
    const asked = vi.spyOn(PersistableApi, "hasRecord").mockResolvedValue(true);
    const c = counter();
    await c.onCreate();
    expect(asked).toHaveBeenCalledWith(COUNTER);
    expect(c.getContents().length).toBe(0);
  });

  it("a world with no record store stocks it as new", async () => {
    vi.spyOn(PersistableApi, "hasRecord").mockRejectedValue(new Error("no store"));
    const c = counter();
    await c.onCreate();
    expect(c.getContents().length).toBe(3);
  });
});
