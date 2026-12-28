/**
 * ⭐⭐ Persistence makes and loses no coin (money-sweep D8, W6) — drives 11
 * and 12 and the restore latch, as unit tests over the real spine (the
 * in-memory store of the banking harness behind `holder_snapshots`).
 *
 *   - drive 11: give ⊙50, sign out at once (`retire`), sign in — gone from
 *     you, on the recipient; and a crash between the two records loses the
 *     coin, never doubles it;
 *   - drive 12: take ⊙500 from a kept chest, autosave, discard the world
 *     with no shutdown save, restore — ⊙500 exists once;
 *   - a second restore onto one instance throws (the latch).
 *
 * Drive 8 (death) is `money-death.test.ts`.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { BankingApi } from "../../../api/banking";
import { PersistableApi } from "../../../api/persistable";
import { DiagnosticApi } from "../../../api/diagnostics";
import { StuffApi } from "../../../api/stuff";
import { MixinApi } from "../../../api/mixin";
import type { FieldMeta } from "../../mixin";
import { ContainmentApi } from "../../../api/containment";
import { Idea } from "../../stuff/Idea";
import { ContainerMixin } from "../../spatial/Container";
import type { Container } from "../../spatial/Container";
import { ContainableMixin } from "../../spatial/Containable";
import { PersistableMixin } from "../../persistence/Persistable";
import type { Stuff } from "../../stuff/Stuff";
import Coin from "../../../platform/thing/Coin";
import TemplateApplier from "../../../platform/idea/TemplateApplier";
import { Money } from "../Money";
import { makeStuffAtPath, asModule } from "../../security/__tests__/test-setup";
import { col, installBankingHarness, teardownBankingHarness } from "./banking-test-harness";
import { Collections } from "../../../../backend/PersistenceManager";
import { Document } from "../../persistence/Document";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";

/** A kept host that carries — a body, a chest. */
class Kept extends PersistableMixin(ContainerMixin(ContainableMixin(Idea))) {}

const DAVE = "/test/money-persistence/dave";
const IFFY = "/test/money-persistence/iffy";
const CHEST = "/test/money-persistence/chest";

const zm = (minor: number): Money => Money.of(minor, BankingApi.compactCurrency());

/** A host at `path`, stood up fresh — a login, a room waking. */
function standUp(path: string): Kept {
  return makeStuffAtPath(() => new Kept(), path);
}

/** Stand up `path` and restore its record onto it (keyed by its own path). */
async function login(path: string): Promise<Kept> {
  const host = standUp(path);
  await PersistableApi.materialize(host, path);
  return host;
}

/** Σ the value of the coin `host` holds. */
function worth(host: Kept): number {
  let total = 0;
  for (const c of (host as unknown as Stuff & Container).getDeepContents()) {
    if (MixinApi.isCash(c)) total += c.getValueMinor();
  }
  return total;
}

/**
 * The world goes away with no shutdown capture: every host and what it held
 * forgotten (the registry's own singletons — the applier, the marshallers —
 * stand, as a fresh boot would stand them).
 */
function crash(...hosts: Kept[]): void {
  for (const host of hosts) {
    if (host.isDestroyed()) continue;
    for (const c of (host as unknown as Stuff & Container).getDeepContents()) StuffApi.unregister(c);
    StuffApi.unregister(host);
  }
}

/** Coin in hand, issued by the reserve. */
async function issue(host: Kept, minor: number): Promise<void> {
  await BankingApi.issueCash(host as unknown as Stuff & Container, zm(minor), "float");
}

/** Let the queued value captures run to the end. */
const drain = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
};

describe("persistence makes and loses no coin (money-sweep D8)", () => {
  beforeEach(() => {
    installBankingHarness();
    installV1QuantityMarshallers();
    Document.setMarshallerResolver(() => undefined, async () => undefined);
    makeStuffAtPath(() => new TemplateApplier(), TemplateApplier.templatePath);
    vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) =>
      makeStuffAtPath(() => new Coin(), path)) as unknown as typeof StuffApi.clone);
  });
  afterEach(() => {
    teardownBankingHarness();
  });

  it("drive 11: give ⊙50 and sign out at once — gone from you, on the recipient after re-login", async () => {
    const dave = standUp(DAVE);
    const iffy = standUp(IFFY);
    await issue(dave, 10_000);
    await PersistableApi.capture(dave, DAVE);
    await PersistableApi.capture(iffy, IFFY);

    const purse = (dave as unknown as Stuff & Container).getContents().find((c) => MixinApi.isCash(c));
    if (!purse || !MixinApi.isCash(purse)) throw new Error("no purse");
    const part = await purse.split(5_000);
    ContainmentApi.move(part as never, iffy as never);
    // Dave signs out on the spot; Iffy later.
    expect(await asModule('/platform/idea/api/ResidencyLogic#ResidencyLogic', () => PersistableApi.retire(dave, { key: DAVE }))).toBe(true);
    expect(dave.isDestroyed()).toBe(true);
    await asModule('/platform/idea/api/ResidencyLogic#ResidencyLogic', () => PersistableApi.retire(iffy, { key: IFFY }));
    crash(dave, iffy);

    expect(worth(await login(DAVE))).toBe(5_000);
    expect(worth(await login(IFFY))).toBe(5_000);
  });

  it("drive 11: a crash between the giver's record and the receiver's loses the coin — never doubles it", async () => {
    const dave = standUp(DAVE);
    const iffy = standUp(IFFY);
    await issue(dave, 10_000);
    await PersistableApi.capture(dave, DAVE);
    await PersistableApi.capture(iffy, IFFY);

    // The receiver's write is refused: the crash between the two.
    PersistableApi.refuseSavesOf(IFFY, true);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const purse = (dave as unknown as Stuff & Container).getContents().find((c) => MixinApi.isCash(c));
    if (!purse || !MixinApi.isCash(purse)) throw new Error("no purse");
    const part = await purse.split(5_000);
    ContainmentApi.move(part as never, iffy as never);
    await drain();
    PersistableApi.refuseSavesOf(IFFY, false);
    crash(dave, iffy);

    const total = worth(await login(DAVE)) + worth(await login(IFFY));
    expect(total).toBe(5_000); // a shortfall the boot audit writes off — never ⊙150
  });

  it("drive 12: ⊙500 from a kept chest, an autosave, the world discarded — ⊙500 exists once", async () => {
    const chest = standUp(CHEST);
    const dave = standUp(DAVE);
    await issue(chest, 50_000);
    await PersistableApi.capture(chest, CHEST);
    await PersistableApi.capture(dave, DAVE);

    const purse = (chest as unknown as Stuff & Container).getContents().find((c) => MixinApi.isCash(c));
    ContainmentApi.move(purse as never, dave as never);
    // The autosave of the body: it may not overtake the chest's record.
    await PersistableApi.capture(dave, DAVE);
    crash(chest, dave);

    expect(worth(await login(CHEST)) + worth(await login(DAVE))).toBe(50_000);
  });

  it("the latch: a second restore onto one instance throws, as two live hosts on one key do", async () => {
    const dave = standUp(DAVE);
    await issue(dave, 700);
    await PersistableApi.capture(dave, DAVE);
    crash(dave);

    const back = await login(DAVE);
    expect(worth(back)).toBe(700);
    await expect(PersistableApi.materialize(back, DAVE)).rejects.toThrow(/already been restored/);
    expect(worth(back)).toBe(700);
  });

  it("the latch: a second restoreOrSeed on one instance throws — the seed is a restore too", async () => {
    const fresh = standUp(CHEST);
    expect(await PersistableApi.restoreOrSeed(fresh, CHEST)).toBe(false);
    await expect(PersistableApi.restoreOrSeed(fresh, CHEST)).rejects.toThrow(/already been restored/);
  });

  it("D11: a host reverting to its record never spills — and its coin, which no retire recorded, is written off", async () => {
    const room = standUp("/test/money-persistence/room");
    const dave = standUp(DAVE);
    ContainmentApi.move(dave as never, room as never);
    await issue(dave, 400);
    await PersistableApi.capture(dave, DAVE);
    dave.markForRevert();
    StuffApi.destruct(dave);
    expect(worth(room)).toBe(0);
    await drain();
    const shrinkage = [...col(Collections.BankLedger).values()].filter((r) => r.category === "shrinkage");
    expect(shrinkage).toHaveLength(1);
  });

  it("finding 1+2: a keyed host destructed outside a retire writes its coin off — the end of a let", async () => {
    const unit = standUp("/test/money-persistence/unit");
    await PersistableApi.capture(unit, "/test/money-persistence/unit");
    await issue(unit, 250); // arrived after the record was taken
    unit.markForRevert(); // the let ends: dropHolding({ revert: true })
    StuffApi.destruct(unit);
    await PersistableApi.deleteAllFor("/test/money-persistence/unit");
    await drain();
    const shrinkage = [...col(Collections.BankLedger).values()].filter((r) => r.category === "shrinkage");
    expect(shrinkage).toHaveLength(1);
  });

  it("finding 1+2: a retire keeps the coin its record just took — no write-off — and the record holds it", async () => {
    const room = standUp("/test/money-persistence/room");
    const dave = standUp(DAVE);
    ContainmentApi.move(dave as never, room as never);
    await issue(dave, 400);
    const before = [...col(Collections.BankLedger).values()].length;
    expect(await asModule('/platform/idea/api/ResidencyLogic#ResidencyLogic', () => PersistableApi.retire(dave, { key: DAVE }))).toBe(true);
    await drain();
    expect(worth(room)).toBe(0);
    expect([...col(Collections.BankLedger).values()].filter((r) => r.category === "shrinkage")).toHaveLength(0);
    expect([...col(Collections.BankLedger).values()].length).toBe(before);
    expect(worth(await login(DAVE))).toBe(400);
  });

  it("finding 2: a retire takes the record of a kept host it holds, and keeps that host's coin too", async () => {
    const dave = standUp(DAVE);
    const chest = standUp(CHEST);
    chest.setPersistenceKey(CHEST);
    ContainmentApi.move(chest as never, dave as never);
    await issue(chest, 600);
    expect(await asModule('/platform/idea/api/ResidencyLogic#ResidencyLogic', () => PersistableApi.retire(dave, { key: DAVE }))).toBe(true);
    await drain();
    expect(chest.isDestroyed()).toBe(true);
    expect([...col(Collections.BankLedger).values()].filter((r) => r.category === "shrinkage")).toHaveLength(0);
    expect(await PersistableApi.hasRecord(CHEST, CHEST)).toBe(true);
  });

  it("⭐ a record too large to keep refuses the retire while the host still stands, holding what it held", async () => {
    class Hoarder extends Kept {
      static _mixinName = "MoneyPersistenceHoarder";
      static fieldMeta: FieldMeta = { blob: { persistent: true } };
      public blob = "";
    }
    const dave = makeStuffAtPath(() => new Hoarder(), DAVE);
    vi.spyOn(DiagnosticApi, "record").mockResolvedValue(undefined as never);
    await issue(dave, 10_000);
    await PersistableApi.capture(dave, DAVE);
    // Counted in bytes: 1.5 M characters of three bytes each.
    dave.blob = "\u20ac".repeat(1_500_000);
    const retire = (): Promise<boolean> =>
      asModule("/platform/idea/api/ResidencyLogic#ResidencyLogic", () => PersistableApi.retire(dave, { key: DAVE }));
    await expect(retire()).rejects.toThrow(/at most/);
    expect(dave.isDestroyed()).toBe(false);
    expect(worth(dave)).toBe(10_000);
    dave.blob = "";
    expect(await retire()).toBe(true);
  });

  it("finding 4: retire is refused to anything but a body, a warren and the residency sweep", async () => {
    const dave = standUp(DAVE);
    expect(() => asModule("/platform/idea/cmd/inventory/DropController#DropController", () =>
      PersistableApi.retire(dave, { key: DAVE }))).toThrow(/denied PersistableApi\.retire/);
    expect(dave.isDestroyed()).toBe(false);
  });

  it("retire stands down when asked inside its block — nothing written, nothing destructed", async () => {
    const dave = standUp(DAVE);
    await issue(dave, 300);
    expect(await asModule('/platform/idea/api/ResidencyLogic#ResidencyLogic', () => PersistableApi.retire(dave, { key: DAVE, unless: () => true }))).toBe(false);
    expect(dave.isDestroyed()).toBe(false);
    expect(await PersistableApi.hasRecord(DAVE, DAVE)).toBe(false);
  });

  it("a kept host destructed without retire is said loudly, naming its caller", async () => {
    const dave = standUp(DAVE);
    await PersistableApi.capture(dave, DAVE);
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const diagnostic = vi.spyOn(DiagnosticApi, "record").mockResolvedValue(undefined as never);
    StuffApi.destruct(dave);
    expect(error).toHaveBeenCalledWith(expect.stringMatching(/destructed without being retired \(caller: .+money-persistence\.test/));
    expect(diagnostic).toHaveBeenCalledWith(expect.objectContaining({ severity: "error", channel: "persistence" }));
  });
});
