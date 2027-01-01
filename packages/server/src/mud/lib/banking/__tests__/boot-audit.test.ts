/**
 * ⭐⭐ The boot audit (money-sweep D9) — the write-off doctrine's four rules,
 * over the real ledger (the in-memory store) and real records:
 *
 *   - a shortfall posts ONE `write-off` drain (memo `boot audit`) and reports
 *     the residual and the attributed tier since the newest write-off;
 *   - a surplus posts NOTHING and reports it;
 *   - a record that cannot be read — or a scan that did not see every
 *     record — posts nothing and reports `incomplete`;
 *   - a till float no longer reads as a shortfall;
 *   - one live dorm room no longer hides its siblings' coin;
 *   - coin born in a circle is neither counted nor captured.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { BankingApi } from "../../../api/banking";
import type { BootAuditReport } from "../../../api/banking";
import { ExecutionContextApi } from "../../../api/execution-context";
import { StuffApi } from "../../../api/stuff";
import { ContainmentApi } from "../../../api/containment";
import { MixinApi } from "../../../api/mixin";
import { PersistableApi } from "../../../api/persistable";
import { Idea } from "../../stuff/Idea";
import type { Stuff } from "../../stuff/Stuff";
import { ContainerMixin } from "../../spatial/Container";
import type { Container } from "../../spatial/Container";
import { ContainableMixin } from "../../spatial/Containable";
import { PersistableMixin } from "../../persistence/Persistable";
import { Document } from "../../persistence/Document";
import { Mixins } from "../../mixin";
import Coin from "../../../platform/thing/Coin";
import BankCounter from "../../../platform/thing/BankCounter";
import TemplateApplier from "../../../platform/idea/TemplateApplier";
import { Money } from "../Money";
import { Account } from "../Account";
import { Collections } from "../../../../backend/PersistenceManager";
import { PersistenceManager } from "../../../../backend/PersistenceManager";
import { makeStuffAtPath, withRootContext } from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import { DOOR_CALLERS, asModule, col, installBankingHarness, teardownBankingHarness } from "./banking-test-harness";

const COIN_ROW = "/platform/thing/issued/Coin";
const zm = (minor: number): Money => Money.of(minor, BankingApi.compactCurrency());

class Holder extends ContainerMixin(ContainableMixin(Idea)) {}

/** A kept host — a dorm room, a body: keeps a record of itself. */
class KeptHost extends PersistableMixin(ContainerMixin(ContainableMixin(Idea))) {
  static _mixinName = "KeptHost";
}

/** The boot root, as `AppBootstrap` plants it. */
const audit = (dryRun = false): Promise<BootAuditReport[]> =>
  ExecutionContextApi.runRoot(null, "boot-audit.test", () => BankingApi.bootAudit(dryRun ? { dryRun } : undefined), {
    acting: { system: "boot" },
  });

const zorkmid = (reports: BootAuditReport[]): BootAuditReport =>
  reports.find((r) => r.currency === BankingApi.compactCurrency())!;

const ledger = (): Record<string, unknown>[] => [...col(Collections.BankLedger).values()];

/** Coin as a record captures it: the Cash layer's fields and the stack's count. */
function coinEntry(quantity: number | undefined): Record<string, unknown> {
  return {
    templatePath: COIN_ROW,
    state: {
      [Mixins.Cash]: { fields: { currency: "zorkmid", denomination: 1 } },
      [Mixins.Stackable]: { fields: quantity === undefined ? {} : { quantity } },
    },
    placement: {},
  };
}

/** A record holding `entries`, as the spine writes it. */
function forgeRecord(scope: string, owner: string, entries: unknown[]): void {
  const id = `rec-${scope}-${owner}`;
  col(Collections.HolderSnapshots).set(id, {
    _id: id,
    scope,
    owner,
    state: { ContainerMixin: { entries } },
    place: null,
    writtenAt: 1,
    pinned: false,
  });
}

/** Issue `minor` of coin into a fresh holder, then take it out of the world with no ledger row — a crash's loss. */
async function loseCoinUnrecorded(minor: number): Promise<void> {
  const holder = makeStuffAtPath(() => new Holder(), `/test/lost-${minor}`);
  const stack = await BankingApi.issueCash(holder as unknown as Stuff & Container, zm(minor), "float");
  if (!MixinApi.isCash(stack)) throw new Error("not cash");
  // A stack at zero is accounted (no write-off at its destruct): the coin is
  // gone and nothing says so — exactly what a crash does.
  stack._stampForTesting({ quantity: 0 });
  StuffApi.destruct(stack);
}

async function settle(): Promise<void> {
  for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
}

describe("⭐⭐ the boot audit (money-sweep D9)", () => {
  beforeEach(() => {
    installBankingHarness();
    installV1QuantityMarshallers();
    Document.setMarshallerResolver(() => undefined, async () => undefined);
    makeStuffAtPath(() => new TemplateApplier(), TemplateApplier.templatePath);
    vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) =>
      makeStuffAtPath(() => new Coin(), path)) as unknown as typeof StuffApi.clone);
  });
  afterEach(async () => {
    await settle();
    vi.restoreAllMocks();
    teardownBankingHarness();
  });

  it("a balanced world posts nothing and reads balanced", async () => {
    await BankingApi.issueCash(makeStuffAtPath(() => new Holder(), "/test/purse") as never, zm(1234), "float");
    const before = ledger().length;
    const r = zorkmid(await audit());
    expect(r.outcome).toBe("balanced");
    expect(ledger()).toHaveLength(before);
    expect(BankingApi.lastBootAudit(BankingApi.compactCurrency())?.outcome).toBe("balanced");
  });

  it("⭐ a shortfall posts ONE write-off — the residual — and reports the attributed tier", async () => {
    // The attributed tier: a purse destroyed with its value posts its own shrinkage.
    const holder = makeStuffAtPath(() => new Holder(), "/test/burnt");
    const burnt = await BankingApi.issueCash(holder as never, zm(300), "float");
    StuffApi.destruct(burnt);
    await settle();
    // The residual: coin lost with no ledger row.
    await loseCoinUnrecorded(1000);

    const r = zorkmid(await audit());
    expect(r.outcome).toBe("written-off");
    expect(r.residual).toBe(1000);
    expect(r.attributed).toEqual({ count: 1, sum: 300 });
    const writeOffs = ledger().filter((row) => row.category === "write-off");
    expect(writeOffs).toHaveLength(1);
    expect(writeOffs[0]).toMatchObject({
      kind: "drain", fromAccount: Account.CASH_BRIDGE, toAccount: Account.ISSUANCE, amount: 1000, memo: "boot audit",
    });
    expect(BankingApi.moneySupply(BankingApi.compactCurrency()).minor).toBe(0);
    expect(BankingApi.lastBootAudit(BankingApi.compactCurrency())).toMatchObject({ outcome: "written-off", residual: 1000 });

    // The next boot finds it true, and counts the attributed tier afresh.
    const again = zorkmid(await audit());
    expect(again.outcome).toBe("balanced");
    expect(again.attributed).toEqual({ count: 0, sum: 0 });
    expect(ledger().filter((row) => row.category === "write-off")).toHaveLength(1);
  });

  it("⭐ a surplus posts NOTHING and reports it", async () => {
    // A record nobody stands up, holding ⊙5 the reserve never issued.
    forgeRecord("/test/ghost", "/test/ghost", [coinEntry(500)]);
    const before = ledger().length;
    const r = zorkmid(await audit());
    expect(r.outcome).toBe("surplus");
    expect(r.surplus).toBe(500);
    expect(ledger()).toHaveLength(before);
    expect(BankingApi.lastBootAudit(BankingApi.compactCurrency())).toMatchObject({ outcome: "surplus", surplus: 500 });
  });

  it("⭐ an unreadable record posts nothing — even over a real shortfall — and reports incomplete", async () => {
    await loseCoinUnrecorded(1000);
    forgeRecord("/test/garbled", "/test/garbled", [coinEntry(undefined)]);
    const r = zorkmid(await audit());
    expect(r.outcome).toBe("incomplete");
    expect(r.reason).toMatch(/\/test\/garbled.*no count/);
    expect(ledger().filter((row) => row.category === "write-off")).toHaveLength(0);
    expect(BankingApi.moneySupply(BankingApi.compactCurrency()).minor).toBe(1000);
  });

  it("a scan that saw fewer records than the collection counts posts nothing", async () => {
    await loseCoinUnrecorded(1000);
    vi.spyOn(PersistenceManager.get(), "distinct").mockResolvedValue(["a", "b"] as never);
    const r = zorkmid(await audit());
    expect(r.outcome).toBe("incomplete");
    expect(r.reason).toMatch(/read 0 of 2 records/);
    expect(ledger().filter((row) => row.category === "write-off")).toHaveLength(0);
  });

  it("a dry run posts, repairs and records nothing", async () => {
    await loseCoinUnrecorded(1000);
    const before = ledger().length;
    const prior = BankingApi.lastBootAudit(BankingApi.compactCurrency());
    const r = zorkmid(await audit(true));
    expect(r).toMatchObject({ outcome: "written-off", residual: 1000 });
    expect(ledger()).toHaveLength(before);
    expect(BankingApi.lastBootAudit(BankingApi.compactCurrency())).toBe(prior);
  });

  it("step 1 repairs a cache that drifted from the ledger, and the audit balances on the replay", async () => {
    const id = "acct-drift";
    await BankingApi.mint(id, zm(700), "harness");
    // Drift the stored copy (never the ledger).
    for (const [k, row] of col(Collections.BankAccounts)) {
      if (row.accountId === id) col(Collections.BankAccounts).set(k, { ...row, balance: 9999 });
    }
    const r = zorkmid(await audit());
    expect(r.outcome).toBe("balanced");
    expect(r.repaired).toBe(1);
    expect(BankingApi.balanceOf(id).minor).toBe(700);
  });

  it("⭐ one live dorm room no longer hides its siblings' coin", async () => {
    // ⊙10 issued, and now held only in the record of room K2 (its host asleep).
    await loseCoinUnrecorded(1000);
    const scope = "/test/dorm/room";
    forgeRecord(scope, "unit-1", [coinEntry(4000)]); // the live room's copy — its coin is live (none)
    forgeRecord(scope, "unit-2", [coinEntry(1000)]);
    const live = makeStuffAtPath(() => new KeptHost(), scope);
    live.setPersistenceKey("unit-1");
    const r = zorkmid(await audit(true));
    expect(r.outcome).toBe("balanced");
  });

  it("vault coin in a record is backed on-ledger and not counted", async () => {
    forgeRecord("/test/branch-room", "/test/branch-room", [
      { templatePath: "/test/counter", state: { [Mixins.Bank]: { fields: {} }, ContainerMixin: { entries: [coinEntry(800)] } } },
    ]);
    expect(zorkmid(await audit(true)).outcome).toBe("balanced");
  });

  it("⭐ circle-born coin is not counted live, and a capture leaves it out", async () => {
    await BankingApi.issueCash(makeStuffAtPath(() => new Holder(), "/test/field-purse") as never, zm(1000), "float");
    const host = makeStuffAtPath(() => new KeptHost(), "/test/circle-room");
    const circleCoin = makeStuffAtPath(() => {
      const c = new Coin();
      c._stampForTesting({ currency: "zorkmid", quantity: 500 });
      return c;
    }, COIN_ROW);
    ContainmentApi.move(circleCoin as never, host as never);
    await settle();
    vi.spyOn(Coin.prototype, "getCircleScope").mockImplementation(function (this: Stuff) {
      return this.stuffId === circleCoin.stuffId ? "/home/someone" : null;
    });
    expect(zorkmid(await audit(true)).outcome).toBe("balanced");

    await withRootContext(null, "boot-audit.test", () => PersistableApi.capture(host, "room-1"));
    const record = [...col(Collections.HolderSnapshots).values()].find((r) => r.owner === "room-1");
    expect(JSON.stringify(record?.state)).not.toContain(COIN_ROW);
  });

  it("⭐ a till float no longer reads as a shortfall", async () => {
    const bank = makeStuffAtPath(() => {
      const b = new BankCounter();
      b.setCorpoKey("goodkin");
      return b;
    }, "/test/goodkin-bank");
    const alice = makeStuffAtPath(() => new Holder(), "/platform/agent/Avatar/alice");
    const asAlice = <T>(fn: () => Promise<T>): Promise<T> =>
      withRootContext(null, "boot-audit.test", () => {
        ExecutionContextApi.tagActingAuthor(alice);
        return fn();
      });
    const mine = await asAlice(() =>
      BankingApi.openAccount(bank.getBank(), bank.getCorpoKey(), BankingApi.compactCurrency()),
    );
    await BankingApi.mint(mine, zm(10_000), "harness");
    const branch = await BankingApi.ensureVenueAccount(bank.getBankPath(), bank.getBank(), "goodkin", BankingApi.compactCurrency());
    await BankingApi.mint(branch, zm(100_000), "harness");

    // The vault is empty: the withdrawal floats the till from the branch's money.
    await asAlice(() => bank.withdraw(zm(5000)));
    const float = ledger().filter((row) => row.memo === "till float");
    expect(float).toHaveLength(1);
    expect(float[0]).toMatchObject({ kind: "transfer", fromAccount: branch, category: "float" });
    expect(bank.getTillLiquidity().minor).toBeGreaterThan(0);

    expect(zorkmid(await audit(true)).outcome).toBe("balanced");
    expect((await asModule(DOOR_CALLERS.supplyController, () => BankingApi.fullReconcile(BankingApi.compactCurrency()))).fullyBalanced).toBe(true);
  });
});
