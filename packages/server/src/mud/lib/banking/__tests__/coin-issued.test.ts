/**
 * ⭐⭐ Only the reserve makes coin (money-sweep D6, D7) — the drive's steps 9
 * and 10 as unit tests:
 *   - a coin born anywhere but issuance, a split or a restore is refused
 *     with the reason row's line (the `clone` verb, a `props:` entry, a
 *     saved row — `onCreate` is the hook every one of them runs);
 *   - `coin.quantity = 5` throws, and so does a write to its currency or
 *     its denomination;
 *   - `setCurrency` is write-once, inside the coin makers, on the coin row;
 *   - `eval BankingApi.mint(…)` is refused;
 *   - going live on the coin row with `denomination:` (and a count) added
 *     leaves a live stack's value alone;
 *   - a PM's `config set reserve.*` leaves a deed.
 * (A second coin row failing `lint:instanceable` is the gate's own test:
 * `scripts/__tests__/check-instanceable-placement.test.ts`, invariant 19.)
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import YAML from "yaml";
import Coin from "../../../platform/thing/Coin";
import EvalScript from "../../../platform/idea/EvalScript";
import TemplateApplier from "../../../platform/idea/TemplateApplier";
import { StuffApi } from "../../../api/stuff";
import { BankingApi } from "../../../api/banking";
import { AppApi } from "../../../api/app";
import { CompactApi } from "../../../api/compact";
import { MixinApi } from "../../../api/mixin";
import { ExecutionContextApi } from "../../../api/execution-context";
import { PersistenceManager } from "../../../../backend/PersistenceManager";
import { spySaveMany } from "../../persistence/__tests__/pm-fake";
import { AppSettings } from "../../config/AppSettings";
import { Idea } from "../../stuff/Idea";
import { Refusal } from "../../errors";
import {
  makeStuff,
  makeStuffAtPath,
  makeStuffAtPathAsync,
} from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import {
  asModule,
  installBankingHarness,
  teardownBankingHarness,
} from "./banking-test-harness";

const COIN_ROW = "/platform/thing/issued/Coin";
const BANKING_LOGIC = "/platform/idea/api/BankingLogic#BankingLogic";

/** The birth refusal's row, read from the platform pack. */
function birthRowSays(): string {
  const file = fileURLToPath(
    new URL(
      "../../../../../../content/platform/documents/reasons/banking/coin-not-issued.reason.yaml",
      import.meta.url,
    ),
  );
  return (YAML.parse(readFileSync(file, "utf8")) as { says: string }).says;
}

/** A live stack of `pieces`, as a fixture builds one (raw state, no birth). */
function liveStack(pieces: number): Coin {
  const c = makeStuffAtPath(() => {
    const coin = new Coin();
    coin._stampForTesting({ currency: "zorkmid" });
    return coin;
  }, COIN_ROW);
  c._stampForTesting({ quantity: pieces });
  return c;
}

describe("⭐ a coin is born inside issuance, a split or a restore — or not at all (D6)", () => {
  beforeEach(() => installV1QuantityMarshallers());
  afterEach(() => StuffApi.clearAll());

  it("refuses a coin born anywhere else, worded by the reason row", async () => {
    let refused: unknown = null;
    try {
      await makeStuffAtPathAsync(() => new Coin(), COIN_ROW);
    } catch (err) {
      refused = err;
    }
    expect(refused).toBeInstanceOf(Refusal);
    expect((refused as Refusal).reason).toBe("coin-not-issued");
    expect(birthRowSays()).toBe("Coin is issued by the reserve, not authored or cloned.");
  });

  it("admits a coin born inside the reserve's issuance", async () => {
    const coin = await asModule(BANKING_LOGIC, () =>
      makeStuffAtPathAsync(() => new Coin(), COIN_ROW),
    );
    expect(MixinApi.isCash(coin)).toBe(true);
  });

  it("stamps a currency only inside the coin makers, once, and only on the coin row", async () => {
    const blank = makeStuffAtPath(() => new Coin(), COIN_ROW);
    expect(() => blank.setCurrency("zorkmid")).toThrow(/may only happen inside/);
    asModule(BANKING_LOGIC, () => blank.setCurrency("zorkmid"));
    expect(blank.getCurrency()).toBe("zorkmid");
    expect(blank.getValueMinor()).toBe(1);
    // Write-once: the same stamp is a no-op, another is refused.
    asModule(BANKING_LOGIC, () => blank.setCurrency("zorkmid"));
    // A coin at any other row is never money.
    const stray = makeStuffAtPath(() => new Coin(), "/stuff/thing/Fortune");
    expect(() => asModule(BANKING_LOGIC, () => stray.setCurrency("zorkmid"))).toThrow(
      /not zorkmid's coin row/,
    );
  });
});

describe("⭐ the seal: a stack's value fields cannot be assigned (D6)", () => {
  beforeEach(() => installV1QuantityMarshallers());
  afterEach(() => StuffApi.clearAll());

  it("`coin.quantity = 5` throws, and the value stands", () => {
    const coin = liveStack(2000);
    expect(() => {
      coin.quantity = 5;
    }).toThrow(/sealed/);
    expect(() => {
      coin.currency = "testcoin";
    }).toThrow(/sealed/);
    expect(() => {
      coin.denomination = 100;
    }).toThrow(/sealed/);
    expect(coin.getQuantity()).toBe(2000);
    expect(coin.getValueMinor()).toBe(2000);
  });

  it("the reads by name that capture makes still see the value", () => {
    const coin = liveStack(37);
    const byName = coin as unknown as Record<string, unknown>;
    expect(byName.quantity).toBe(37);
    expect(byName.currency).toBe("zorkmid");
    expect(byName.denomination).toBe(1);
  });

  it("⭐ go-live on the coin row with `denomination:` and a count added leaves a live stack alone", async () => {
    const coin = liveStack(1800);
    const applier = makeStuff(() => new TemplateApplier());
    await applier.apply(
      coin,
      { keywords: ["money", "coin"], denomination: 100, quantity: 1, currency: "testcoin" },
      { mode: "go-live" },
    );
    expect(coin.getQuantity()).toBe(1800);
    expect(coin.getCurrency()).toBe("zorkmid");
    expect(coin.getValueMinor()).toBe(1800);
  });
});

describe("⭐ the reserve's doors refuse eval (D7)", () => {
  beforeEach(() => installBankingHarness());
  afterEach(() => teardownBankingHarness());

  class Receiver extends Idea {}

  it("`eval BankingApi.mint(…)` is refused and mints nothing", async () => {
    const script = makeStuff(() => new EvalScript());
    const receiver = makeStuff(() => new Receiver());
    const before = BankingApi.moneySupply(BankingApi.compactCurrency()).minor;
    script.setCode("return BankingApi.mint('acct-x', BankingApi.money(1000000), 'a fortune');");
    // `mint` is `@TestOnly`: eval never binds it at all (and the logic
    // refuses an eval frame besides, for any door eval could reach).
    await expect(script.run(receiver)).rejects.toThrow(
      /BankingApi\.mint is a test seam \(@TestOnly\) and eval does not bind it/,
    );
    script.setCode("return BankingApi.issueCash(this, BankingApi.money(5), 'float');");
    await expect(script.run(receiver)).rejects.toThrow(/eval does not bind it/);
    // A door eval CAN name is refused by its caller gate.
    script.setCode("return BankingApi.override('acct-x', BankingApi.money(5), 'a gift');");
    await expect(script.run(receiver)).rejects.toThrow(/denied _?BankingApi\.override/);
    expect(BankingApi.moneySupply(BankingApi.compactCurrency()).minor).toBe(before);
  });
});

describe("⭐ a seat's reserve.* write is on the record, whoever's seat (D7)", () => {
  let deeds: Array<{ text?: string; tags?: string[] }>;

  beforeEach(async () => {
    const pm = PersistenceManager.get();
    vi.spyOn(pm, "save").mockResolvedValue("inserted-id" as never);
    spySaveMany(pm);
    vi.spyOn(pm, "find").mockResolvedValue([
      { _id: "r", values: { "reserve.defaultHorizonGameDays": "20" } },
    ] as never);
    AppSettings._resetForTesting();
    await AppSettings.warm();
    deeds = [];
    const pmOfficer = {
      recordDeed: async (f: { text?: string; tags?: string[] }) => {
        deeds.push(f);
      },
    };
    vi.spyOn(MixinApi, "isPersona").mockReturnValue(true);
    vi.spyOn(ExecutionContextApi, "getActingAuthor").mockReturnValue(pmOfficer);
    vi.spyOn(CompactApi, "holdsOffice").mockResolvedValue(true);
    vi.spyOn(CompactApi, "office").mockResolvedValue({ getDisplayName: () => "Prime Minister" } as never);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    AppSettings._resetForTesting();
  });

  it("the Prime Minister's `config set reserve.*` leaves the same deed the Governor's does", async () => {
    const wrote = await AppApi.setSetting("reserve.defaultHorizonGameDays", "30", "prime-minister");
    expect(wrote.ok).toBe(true);
    expect(deeds).toEqual([
      {
        text: "As Prime Minister, set `reserve.defaultHorizonGameDays` to 30; it was 20.",
        tags: ["governance", "reserve", "reserve.defaultHorizonGameDays"],
      },
    ]);
  });
});
