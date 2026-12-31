/**
 * The gig lifecycle end-to-end over the real banking ledger (the shared
 * in-memory harness): post → claim → escrow → the two-beat turn-in
 * (`fulfill` seals proof-of-delivery, `complete` redeems) → settle /
 * breach / expiry — with the load-bearing negatives: no ambient
 * settlement (a containment move alone settles nothing), strict
 * possession, exclusive lockout, the verification boundary, funding
 * refusals, and conservation green in every state.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Currency, BankingApi, Money } from "../../../api/banking";
import { ContractApi } from "../../../api/contract";
import { DocumentApi } from "../../../api/document";
import { ModuleApi } from "../../../api/module";
import { SocialApi } from "../../../api/social";
import type { GigSpec } from "../../../api/contract";
import { WorldClockApi } from "../../../api/worldclock";
import { ExecutionContextApi } from "../../../api/execution-context";
import { MixinApi } from "../../../api/mixin";
import { ContainmentApi } from "../../../api/containment";
import { Quantity } from "../../quantity";
import { Idea } from "../../stuff/Idea";
import { Creature } from "../../creature/Creature";
import { PlayerApi } from "../../../api/player";
import { ContainerMixin } from "../../spatial/Container";
import { BeliefStoreMixin } from "../../belief/BeliefStore";
import { LEDGER_KINDS } from "../../banking/LedgerEntry";
import type { Stuff } from "../../stuff/Stuff";
import {
  makeStuffAtPath,
  withRootContext,
  asSystem,
} from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import {
  installBankingHarness,
  teardownBankingHarness,
  col,
  onceAfterRead,
  asModule,
  DOOR_CALLERS,
} from "../../banking/__tests__/banking-test-harness";
import { Collections } from "../../../../backend/PersistenceManager";
import { Body, Tool, withHands } from "../../slot/__tests__/carrying-fixture";

/** The one that settles somebody's claims as they arrive. */
class Social {}
class TestIssuer extends BeliefStoreMixin(Idea) {
  static _mixinName = "TestIssuer";
}
class TestRoom extends ContainerMixin(Idea) {
  static _mixinName = "TestRoom";
}
/** A crate a courier takes in hand (size and carrying W8: a body carries
 *  what a hand can hold, so the cargo is a holdable thing). */
class TestCrate extends Tool {
  static _mixinName = "TestCrate";
}

const BOARD = "/world/test/board";
const BAR = "/world/test/bar";
const WAREHOUSE = "/world/test/warehouse";
const CRATE = "/obj/test/crate";
const ISSUER = "/platform/agent/Avatar/issuer";
const COURIER = "/platform/agent/Avatar/courier";
const RIVAL = "/platform/agent/Avatar/rival";

const HOUR = 3_600;
const REWARD = 25;

let gameNow = 10_000;
let issuer: TestIssuer;
let courier: Creature;
let rival: Creature;
let bar: TestRoom;
let warehouse: TestRoom;
let crate: TestCrate;
let issuerAcct: string;

function spec(overrides: Partial<GigSpec> = {}): GigSpec {
  return {
    boardPath: BOARD,
    condition: {
      template: "delivery",
      item: { kind: "template", path: CRATE },
      destinationPath: BAR,
    },
    rewardMinor: REWARD,
    claimMode: "exclusive",
    ...overrides,
  };
}

async function as<T>(who: Stuff, fn: () => Promise<T>): Promise<T> {
  return withRootContext(null, "contract.test", () => {
    ExecutionContextApi.tagActingAuthor(who);
    return fn();
  });
}

async function balanceOfKey(key: string): Promise<number> {
  const acct = await BankingApi.primaryAccountIdOf(key);
  return acct ? asSystem(() => BankingApi.balanceOf(acct)).minor : 0;
}

describe("contract lifecycle", () => {
  beforeEach(async () => {
    installV1QuantityMarshallers();
    installBankingHarness();
    ModuleApi._stampForTest(Social, "/platform/idea/api/SocialLogic#SocialLogic");
    gameNow = 10_000;
    vi.spyOn(WorldClockApi, "getNow").mockImplementation(() =>
      Quantity.of(gameNow, "s"),
    );
    /*
     * ⚠⚠ The "players" in this file are lightweight `Creature`
     * stand-ins parked at `/platform/agent/Avatar/<name>` — this suite
     * is about contract settlement, not about bodies, and standing up
     * real `PrimaryAvatar`s would drag in species, body plans and the
     * loadout for no gain.
     *
     * They used to be read as players for free, because
     * `PlayerApi.isAvatarStuff` prefix-tested the template path. It is
     * `instanceof Avatar` now (2026-10-01) — a path alone no longer
     * buys personhood, which is the whole point, since the string test
     * also let a sandbox vessel fake its way in and refused every
     * shade. So the stand-ins declare themselves here instead of
     * relying on a hole.
     */
    vi.spyOn(PlayerApi, 'isAvatarStuff').mockImplementation(
      ((stuff: { getTemplatePath?(): string | null | undefined }) =>
        (stuff?.getTemplatePath?.() ?? '').startsWith(
          '/platform/agent/Avatar/',
        )) as never,
    );
    issuer = makeStuffAtPath(() => new TestIssuer(), ISSUER);
    // Bodies with hands: a body carries what it is given (size and
    // carrying W8) — a bare Creature does not carry, and refuses it.
    courier = withHands(makeStuffAtPath(() => new Body(), COURIER));
    rival = withHands(makeStuffAtPath(() => new Body(), RIVAL));
    bar = makeStuffAtPath(() => new TestRoom(), BAR);
    warehouse = makeStuffAtPath(() => new TestRoom(), WAREHOUSE);
    crate = makeStuffAtPath(() => new TestCrate(), CRATE);
    ContainmentApi.move(crate, warehouse);
    ContainmentApi.move(courier as never, warehouse);
    issuerAcct = await as(issuer, () =>
      BankingApi.ensureVenueAccount(
        ISSUER,
        BankingApi.defaultCustodianBank(),
        "", BankingApi.compactCurrency()),
    );
    await BankingApi.mint(issuerAcct, Money.of(100, BankingApi.compactCurrency()));
    // The couriers live under /platform/agent/Avatar/ — the PLAYER namespace — so per
    // the players-hold-their-own-accounts rule they arrive banked (the
    // no-account refusal has its own test below).
    for (const key of [COURIER, RIVAL]) {
      await BankingApi.ensureVenueAccount(
        key,
        BankingApi.defaultCustodianBank(),
        "", BankingApi.compactCurrency());
    }
  });
  afterEach(() => {
    vi.restoreAllMocks();
    teardownBankingHarness();
  });

  async function postAndClaim(): Promise<string> {
    const posted = await as(issuer, () => ContractApi.post(spec()));
    expect(posted.ok).toBe(true);
    const id = posted.ok ? posted.contractId : "";
    const claimed = await as(courier, () => ContractApi.claim(id));
    expect(claimed).toEqual({ ok: true });
    return id;
  }

  function deliver(): void {
    ContainmentApi.move(crate, bar);
  }

  it("happy path: post → claim → deliver → complete settles (never ambiently)", async () => {
    const id = await postAndClaim();
    // Exclusive: escrow held at claim.
    expect(asSystem(() => BankingApi.balanceOf(issuerAcct)).minor).toBe(100 - REWARD);
    expect(BankingApi.escrowBalanceOf(id).minor).toBe(REWARD);
    expect(BankingApi.reconcile(BankingApi.compactCurrency()).balanced).toBe(true);

    deliver();
    // NOTHING settles on the move itself — no ambient detection.
    const mid = await asSystem(() => ContractApi.contractById(id));
    expect(mid?.state).toBe("claimed");
    expect(await balanceOfKey(COURIER)).toBe(0);

    const done = await as(courier, () => ContractApi.complete(id));
    expect(done).toEqual({ ok: true, paidMinor: REWARD });
    expect(await balanceOfKey(COURIER)).toBe(REWARD);
    expect(BankingApi.escrowBalanceOf(id).minor).toBe(0);
    // The escrow account row died with the contract.
    const escrowRow = [...col(Collections.BankAccounts).values()].find(
      (d) => d.accountId === `escrow:contract:${id}`,
    );
    expect(escrowRow).toBeUndefined();
    expect(BankingApi.reconcile(BankingApi.compactCurrency()).balanced).toBe(true);

    const record = await asSystem(() => ContractApi.contractById(id));
    expect(record?.state).toBe("settled");
    expect(record?.settledBy).toBe(COURIER);
    const events = await asSystem(() => ContractApi.eventsFor(id));
    const settled = events.find((e) => e.event === "settled");
    expect(settled?.actor).toBe(COURIER);
    expect(settled?.txId).toMatch(/^tx-/);
  });

  it("two-beat path: fulfill seals the row; complete redeems after state drift", async () => {
    const id = await postAndClaim();
    deliver();
    ContainmentApi.move(courier as never, bar);
    const sealed = await as(courier, () => ContractApi.fulfill(id));
    expect(sealed).toEqual({ ok: true });
    // No money moved, no state transition at the capture beat.
    expect(BankingApi.escrowBalanceOf(id).minor).toBe(REWARD);
    expect((await asSystem(() => ContractApi.contractById(id)))?.state).toBe("claimed");

    // State drifts: the recipient takes the crate inside.
    ContainmentApi.move(crate, warehouse);

    const done = await as(courier, () => ContractApi.complete(id));
    expect(done).toEqual({ ok: true, paidMinor: REWARD });
    expect(BankingApi.reconcile(BankingApi.compactCurrency()).balanced).toBe(true);
  });

  it("capture refusals: not-done / still-carried / away / duplicate / not-your-claim", async () => {
    const id = await postAndClaim();
    ContainmentApi.move(courier as never, bar);
    // Before delivery.
    expect(await as(courier, () => ContractApi.fulfill(id))).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/isn't done/),
    });
    // Still carried (standing at the destination, crate in hand).
    ContainmentApi.move(crate, courier as never);
    expect(await as(courier, () => ContractApi.fulfill(id))).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/isn't done/),
    });
    // Away from the destination.
    ContainmentApi.move(crate, bar);
    ContainmentApi.move(courier as never, warehouse);
    expect(await as(courier, () => ContractApi.fulfill(id))).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/aren't at the destination/),
    });
    // At the destination, delivered — seals; a second seal refused.
    ContainmentApi.move(courier as never, bar);
    expect(await as(courier, () => ContractApi.fulfill(id))).toEqual({
      ok: true,
    });
    expect(await as(courier, () => ContractApi.fulfill(id))).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/already fulfilled/),
    });
    // A non-claimant's fulfill on an exclusive gig.
    ContainmentApi.move(rival as never, bar);
    expect(await as(rival, () => ContractApi.fulfill(id))).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/isn't your claim/),
    });
  });

  it("turn-in refusals: not-done / still-carried / drift without a seal / foreign seal", async () => {
    const id = await postAndClaim();
    expect(await as(courier, () => ContractApi.complete(id))).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/isn't done/),
    });
    // Standing in the destination with the crate still in inventory.
    ContainmentApi.move(courier as never, bar);
    ContainmentApi.move(crate, courier as never);
    expect(await as(courier, () => ContractApi.complete(id))).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/isn't done/),
    });
    // Deliver, then remove WITHOUT a fulfill — live verification must hold.
    ContainmentApi.move(crate, bar);
    ContainmentApi.move(crate, warehouse);
    expect(await as(courier, () => ContractApi.complete(id))).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/isn't done/),
    });
  });

  it("exclusive lockout: second claimant, issuer self-claim, foreign complete", async () => {
    const posted = await as(issuer, () => ContractApi.post(spec()));
    const id = posted.ok ? posted.contractId : "";
    expect(await as(issuer, () => ContractApi.claim(id))).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/your own gig/),
    });
    expect(await as(courier, () => ContractApi.claim(id))).toEqual({
      ok: true,
    });
    // ⭐ Somebody holds it: refused in words (money-sweep D3).
    await expect(as(rival, () => ContractApi.claim(id))).rejects.toMatchObject({
      reason: "job-already-claimed",
    });
    deliver();
    expect(await as(rival, () => ContractApi.complete(id))).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/isn't your claim/),
    });
  });

  it("⭐⭐ two completes of one bounty at once: one release, one refusal, escrow never negative (money-sweep D3, drive 3)", async () => {
    const posted = await as(issuer, () =>
      ContractApi.post(spec({ claimMode: "open-bounty" })),
    );
    const id = posted.ok ? posted.contractId : "";
    deliver();
    const outcomes = await Promise.all([
      as(courier, () => ContractApi.complete(id)),
      as(rival, () => ContractApi.complete(id)),
    ]);
    expect(outcomes.filter((o) => o.ok)).toHaveLength(1);
    expect(outcomes.find((o) => !o.ok)).toMatchObject({ reason: expect.stringMatching(/closed/) });
    expect((await balanceOfKey(COURIER)) + (await balanceOfKey(RIVAL))).toBe(REWARD);
    expect(BankingApi.escrowBalanceOf(id).minor).toBe(0);
    const settled = (await asSystem(() => ContractApi.eventsFor(id))).filter((e) => e.event === "settled");
    expect(settled).toHaveLength(1);
    expect(BankingApi.reconcile(BankingApi.compactCurrency()).balanced).toBe(true);
  });

  it("⭐ one claimant completing twice at once is paid once", async () => {
    const id = await postAndClaim();
    deliver();
    const outcomes = await Promise.all([
      as(courier, () => ContractApi.complete(id)),
      as(courier, () => ContractApi.complete(id)),
    ]);
    expect(outcomes.filter((o) => o.ok)).toHaveLength(1);
    expect(await balanceOfKey(COURIER)).toBe(REWARD);
    expect(BankingApi.escrowBalanceOf(id).minor).toBe(0);
    expect(BankingApi.reconcile(BankingApi.compactCurrency()).balanced).toBe(true);
  });

  it("⭐ two claims of one gig at once: one holds it and escrows once; the other is told it is claimed", async () => {
    const posted = await as(issuer, () => ContractApi.post(spec()));
    const id = posted.ok ? posted.contractId : "";
    const outcomes = await Promise.allSettled([
      as(courier, () => ContractApi.claim(id)),
      as(rival, () => ContractApi.claim(id)),
    ]);
    expect(outcomes.filter((o) => o.status === "fulfilled" && o.value.ok)).toHaveLength(1);
    const lost = outcomes.find((o) => o.status === "rejected") as PromiseRejectedResult | undefined;
    expect(lost?.reason).toMatchObject({ reason: "job-already-claimed" });
    expect(BankingApi.escrowBalanceOf(id).minor).toBe(REWARD);
    expect(asSystem(() => BankingApi.balanceOf(issuerAcct)).minor).toBe(100 - REWARD);
    expect(BankingApi.reconcile(BankingApi.compactCurrency()).balanced).toBe(true);
  });

  it("⭐ an abandon racing its own lapse ends the claim once: the stake reverts once", async () => {
    const id = await postAndClaim();
    gameNow += 49 * HOUR;
    await Promise.all([
      as(courier, () => ContractApi.abandon(id)),
      ContractApi.openGigsOn(BOARD),
    ]);
    expect(asSystem(() => BankingApi.balanceOf(issuerAcct)).minor).toBe(100);
    // Standing D23: whichever touch wins, the claim ends ONCE — a breach or a lapse, never both.
    const ended = (await asSystem(() => ContractApi.eventsFor(id))).filter(
      (e) => e.event === "breached" || e.event === "lapsed",
    );
    expect(ended).toHaveLength(1);
    expect(BankingApi.reconcile(BankingApi.compactCurrency()).balanced).toBe(true);
  });

  it("⭐⭐ a watch sample never writes back over a gig handed in as the watch was read (turns 1)", async () => {
    const posted = await as(issuer, () =>
      ContractApi.post(spec({ condition: { template: "watch", item: { kind: "template", path: BAR }, destinationPath: BAR, gameHours: 4 } as never })),
    );
    const id = posted.ok ? posted.contractId : "";
    expect(await as(courier, () => ContractApi.claim(id))).toEqual({ ok: true });
    const between = onceAfterRead("contracts", (q) => q["clause.condition.template"] === "watch", () =>
      as(courier, () => ContractApi.abandon(id)),
    );
    await ContractApi.reconcileWatches();
    expect(between()).toBe(true);
    expect(await asSystem(() => ContractApi.contractById(id))).toMatchObject({ state: "open", claimant: "" });
    expect(BankingApi.reconcile(BankingApi.compactCurrency()).balanced).toBe(true);
  });

  it("⭐⭐ a gig claimed as its paper is first filed stays claimed, and the paper says so (turns 1)", async () => {
    const file = DocumentApi.fileKept.bind(DocumentApi);
    let claimed: unknown = null;
    const papers: unknown[] = [];
    vi.spyOn(DocumentApi, "fileKept").mockImplementation((async (...args: Parameters<typeof file>) => {
      const data = args[2] as { contract: string; state: string };
      papers.push(data.state);
      if (claimed === null) claimed = await as(courier, () => ContractApi.claim(data.contract));
      return { n: 1, path: `${BOARD}/gigs/1` };
    }) as never);
    const posted = await as(issuer, () => ContractApi.post(spec()));
    expect(claimed).toEqual({ ok: true });
    expect(posted).toMatchObject({ ok: true, n: 1 });
    const id = posted.ok ? posted.contractId : "";
    expect(await asSystem(() => ContractApi.contractById(id))).toMatchObject({ state: "claimed", claimant: COURIER, n: 1 });
    expect(papers).toEqual(["open", "claimed"]);
    expect(BankingApi.escrowBalanceOf(id).minor).toBe(REWARD);
  });

  it("⭐ claim expiry LAPSES (standing D23): reopens, reverts escrow, no `breached` row — and the claimant is sent word of it", async () => {
    const id = await postAndClaim();
    const sent = vi.spyOn(SocialApi, "message").mockResolvedValue(undefined);
    expect(issuer.regardFor(courier)).toBe(0);
    gameNow += 49 * HOUR; // past the 48h default
    const open = await ContractApi.openGigsOn(BOARD);
    expect(open).toHaveLength(1);
    expect(open[0]?.state).toBe("open");
    expect(open[0]?.claimant).toBe("");
    expect(asSystem(() => BankingApi.balanceOf(issuerAcct)).minor).toBe(100);
    expect(BankingApi.escrowBalanceOf(id).minor).toBe(0);
    const events = (await asSystem(() => ContractApi.eventsFor(id))).map((e) => e.event);
    // A missed deadline is no broken word: no `breached` row, so no `break` beat and no debt.
    expect(events).not.toContain("breached");
    expect(events).toContain("lapsed");
    expect(events).toContain("released-back");
    expect(issuer.regardFor(courier)).toBe(0);
    expect(BankingApi.reconcile(BankingApi.compactCurrency()).balanced).toBe(true);
    // R-G2: one message to the claimant, from whoever posted it, whoever's touch lapsed it.
    expect(sent.mock.calls).toEqual([
      [COURIER, { who: expect.any(String), reason: "contract-lapsed-notice", facts: { issuer: expect.any(String), them: expect.any(String) } }],
    ]);
  });

  it("⭐ #410: a claim past its deadline that nobody has read lapses as its claimant signs in", async () => {
    const id = await postAndClaim();
    const sent = vi.spyOn(SocialApi, "message").mockResolvedValue(undefined);
    const settle = (): Promise<void> =>
      ExecutionContextApi.run(null, new Social(), "arrive", undefined, async () => ContractApi.settleClaimsOf(COURIER)) as Promise<void>;
    await settle();
    expect(sent).not.toHaveBeenCalled(); // still inside its time
    gameNow += 49 * HOUR;
    await settle();
    await settle();
    expect(sent).toHaveBeenCalledTimes(1);
    expect((await asSystem(() => ContractApi.contractById(id)))?.state).toBe("open");
    await expect(as(rival, async () => ContractApi.settleClaimsOf(COURIER))).rejects.toThrow(/denied/);
  });

  it("abandon: same breach consequences, then a re-claim can succeed", async () => {
    const id = await postAndClaim();
    expect(await as(courier, () => ContractApi.abandon(id))).toEqual({
      ok: true,
    });
    expect(asSystem(() => BankingApi.balanceOf(issuerAcct)).minor).toBe(100);
    expect((await asSystem(() => ContractApi.contractById(id)))?.state).toBe("open");
    expect(issuer.regardFor(courier)).toBe(0);
    // The gig reopened — another courier can claim it (escrow re-held).
    expect(await as(rival, () => ContractApi.claim(id))).toEqual({ ok: true });
    expect(BankingApi.escrowBalanceOf(id).minor).toBe(REWARD);
  });

  it("posting expiry: lazy revert to issuer, state expired, escrow closed", async () => {
    const posted = await as(issuer, () =>
      ContractApi.post(spec({ claimMode: "open-bounty", expiresGameHours: 2 })),
    );
    const id = posted.ok ? posted.contractId : "";
    expect(asSystem(() => BankingApi.balanceOf(issuerAcct)).minor).toBe(100 - REWARD);
    gameNow += 3 * HOUR;
    expect(await ContractApi.openGigsOn(BOARD)).toHaveLength(0);
    const record = await asSystem(() => ContractApi.contractById(id));
    expect(record?.state).toBe("expired");
    expect(asSystem(() => BankingApi.balanceOf(issuerAcct)).minor).toBe(100);
    expect(
      (await asSystem(() => ContractApi.eventsFor(id))).map((e) => e.event),
    ).toContain("reverted");
    expect(BankingApi.reconcile(BankingApi.compactCurrency()).balanced).toBe(true);
  });

  it("open-bounty: escrow at post, no claim step, first verified completer paid, terminal guard", async () => {
    const posted = await as(issuer, () =>
      ContractApi.post(spec({ claimMode: "open-bounty" })),
    );
    const id = posted.ok ? posted.contractId : "";
    expect(BankingApi.escrowBalanceOf(id).minor).toBe(REWARD);
    expect(await as(rival, () => ContractApi.claim(id))).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/no claim/),
    });
    deliver();
    // The delivering move alone settles nothing.
    expect((await asSystem(() => ContractApi.contractById(id)))?.state).toBe("open");
    // A third party who delivers and completes is the payee.
    expect(await as(rival, () => ContractApi.complete(id))).toEqual({
      ok: true,
      paidMinor: REWARD,
    });
    expect(await balanceOfKey(RIVAL)).toBe(REWARD);
    // A second complete after settlement is refused by the state guard.
    expect(await as(courier, () => ContractApi.complete(id))).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/closed/),
    });
    expect(BankingApi.reconcile(BankingApi.compactCurrency()).balanced).toBe(true);
  });

  it("a fulfilled row redeems only for its own actor (bounty)", async () => {
    const posted = await as(issuer, () =>
      ContractApi.post(spec({ claimMode: "open-bounty" })),
    );
    const id = posted.ok ? posted.contractId : "";
    deliver();
    ContainmentApi.move(courier as never, bar);
    expect(await as(courier, () => ContractApi.fulfill(id))).toEqual({
      ok: true,
    });
    // Drift: the crate leaves. The rival holds no seal — refused; the
    // courier's seal pays the courier.
    ContainmentApi.move(crate, warehouse);
    expect(await as(rival, () => ContractApi.complete(id))).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/isn't done/),
    });
    expect(await as(courier, () => ContractApi.complete(id))).toEqual({
      ok: true,
      paidMinor: REWARD,
    });
  });

  it("verification boundary: non-template + pre-satisfied posts refused", async () => {
    const bad = await as(issuer, () =>
      ContractApi.post(
        spec({
          condition: {
            template: "make-dave-happy",
            item: { kind: "template", path: CRATE },
            destinationPath: BAR,
          } as never,
        }),
      ),
    );
    expect(bad).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/unknown condition template/),
    });
    deliver(); // condition already holds
    expect(await as(issuer, () => ContractApi.post(spec()))).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/already holds/),
    });
  });

  it("funding: unfundable post refused (both modes); drained issuer closes at claim", async () => {
    expect(
      await as(issuer, () => ContractApi.post(spec({ rewardMinor: 500 }))),
    ).toMatchObject({ ok: false, reason: expect.stringMatching(/fund/) });
    expect(
      await as(issuer, () =>
        ContractApi.post(spec({ rewardMinor: 500, claimMode: "open-bounty" })),
      ),
    ).toMatchObject({ ok: false, reason: expect.stringMatching(/fund/) });

    const posted = await as(issuer, () => ContractApi.post(spec()));
    const id = posted.ok ? posted.contractId : "";
    // Funds move away between post and claim.
    await asModule(DOOR_CALLERS.powerLedger, () => BankingApi.drain(issuerAcct, Money.of(90, BankingApi.compactCurrency())));
    expect(await as(courier, () => ContractApi.claim(id))).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/no longer fund/),
    });
    const record = await asSystem(() => ContractApi.contractById(id));
    expect(record?.state).toBe("expired");
    expect(
      (await asSystem(() => ContractApi.eventsFor(id))).find((e) => e.event === "reverted")
        ?.memo,
    ).toBe("unfundable");
  });

  it("business-issued: post --business escrows from the Business account, settles identically", async () => {
    const BUSINESS = "/world/test/business";
    const DAVE = "/world/test/npc/dave";
    const { default: BusinessEntity } = await import("../../../platform/idea/Business");
    const biz = makeStuffAtPath(() => new BusinessEntity(), BUSINESS);
    biz.proprietorPath = DAVE;
    biz.banksAt = BankingApi.defaultCustodianBank();
    const dave = makeStuffAtPath(() => new TestIssuer(), DAVE);
    const bizAcct = await BankingApi.ensureVenueAccount(
      biz.getAccountPath(),
      BankingApi.defaultCustodianBank(),
      "", BankingApi.compactCurrency());
    await BankingApi.mint(bizAcct, Money.of(100, BankingApi.compactCurrency()));

    const posted = await as(dave, () =>
      ContractApi.post(spec({ asBusiness: true, claimMode: "open-bounty" })),
    );
    expect(posted.ok).toBe(true);
    const id = posted.ok ? posted.contractId : "";
    // Escrow came from the Business account, not any personal one.
    expect(asSystem(() => BankingApi.balanceOf(bizAcct)).minor).toBe(100 - REWARD);
    expect(asSystem(() => BankingApi.balanceOf(issuerAcct)).minor).toBe(100);
    // A non-proprietor can't post as a business.
    expect(
      await as(courier, () => ContractApi.post(spec({ asBusiness: true }))),
    ).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/don't run a business/),
    });
    deliver();
    expect(await as(courier, () => ContractApi.complete(id))).toEqual({
      ok: true,
      paidMinor: REWARD,
    });
    expect(await balanceOfKey(COURIER)).toBe(REWARD);
    expect(BankingApi.reconcile(BankingApi.compactCurrency()).balanced).toBe(true);
  });

  it("⭐ a settled supply order is a sale: the delivered goods pass to the house, and only what the seller held (front-page W8b)", async () => {
    const BUSINESS = "/world/test/business";
    const DAVE = "/world/test/npc/dave";
    const { default: BusinessEntity } = await import("../../../platform/idea/Business");
    const biz = makeStuffAtPath(() => new BusinessEntity(), BUSINESS);
    biz.proprietorPath = DAVE;
    biz.banksAt = BankingApi.defaultCustodianBank();
    const dave = makeStuffAtPath(() => new TestIssuer(), DAVE);
    const bizAcct = await BankingApi.ensureVenueAccount(biz.getAccountPath(), BankingApi.defaultCustodianBank(), "", BankingApi.compactCurrency());
    await BankingApi.mint(bizAcct, Money.of(100, BankingApi.compactCurrency()));
    // Two crates ordered; three lie in the bar: two the courier bought, one a stranger's.
    const ours = [crate, makeStuffAtPath(() => new TestCrate(), CRATE)];
    const theirs = makeStuffAtPath(() => new TestCrate(), CRATE);
    const titled = new Map<Stuff, string>([[ours[0]!, COURIER], [ours[1]!, COURIER], [theirs, RIVAL]]);
    const passed: Array<{ good: Stuff; to: string; basis: unknown }> = [];
    for (const [good, owner] of titled) {
      vi.spyOn(good as TestCrate, "stampedOwner").mockReturnValue({ kind: "player", templatePath: owner });
      vi.spyOn(good as TestCrate, "isTitleBound").mockReturnValue(false);
      vi.spyOn(good as TestCrate, "transferChattel").mockImplementation(async (to: Stuff, basis: unknown) => {
        passed.push({ good, to: to.getIdentityPath() ?? "", basis });
        return { ok: true, chattelId: "c" };
      });
    }
    const posted = await as(dave, () =>
      ContractApi.post(spec({
        asBusiness: true,
        claimMode: "open-bounty",
        condition: { template: "supply", item: { kind: "template", path: CRATE }, destinationPath: BAR, count: 2 },
      })),
    );
    expect(posted.ok).toBe(true);
    const id = posted.ok ? posted.contractId : "";
    ContainmentApi.move(theirs, bar);
    for (const c of ours) ContainmentApi.move(c, bar);
    expect(await as(courier, () => ContractApi.complete(id))).toEqual({ ok: true, paidMinor: REWARD });
    const settled = (await asSystem(() => ContractApi.eventsFor(id))).find((e) => e.event === "settled");
    // The house bought the courier's two; the stranger's crate stays theirs.
    expect(passed.map((p) => p.good)).toEqual(ours);
    expect(passed.every((p) => p.to === BUSINESS)).toBe(true);
    expect(passed[0]?.basis).toEqual({ kind: "sale", txId: settled?.txId });
  });

  describe("⭐⭐ the courier run (front-page D83): a goods order and the house's one run, two postings", () => {
    const BUSINESS = "/world/test/business";
    const DAVE = "/world/test/npc/dave";
    const SUPPLIER = "/world/test/supplier";
    const SHOP = "/world/test/shop";
    const GOODS = 500;
    const START = 10_000;

    /** A house that buys crates from a supplier, its seat's carriage 3, and one crate its courier holds. */
    async function house(sells: boolean): Promise<{ bizAcct: string; dave: Stuff; carriage: number }> {
      const { default: BusinessEntity } = await import("../../../platform/idea/Business");
      const { default: StockBase } = await import("../../retail/Stock");
      const supplier = makeStuffAtPath(() => new BusinessEntity(), SUPPLIER);
      supplier.banksAt = BankingApi.defaultCustodianBank();
      const shop = makeStuffAtPath(() => new TestRoom(), SHOP);
      const counter = makeStuffAtPath(() => new StockBase(), `${SHOP}/counter`);
      // The supplier's counter posts a price for the crate — or, for goods
      // that came some other way, for nothing the courier brought.
      vi.spyOn(counter, "priceFor").mockImplementation((path: string) => (sells && path === CRATE ? GOODS : null));
      const biz = makeStuffAtPath(() => new BusinessEntity(), BUSINESS);
      biz.proprietorPath = DAVE;
      biz.banksAt = BankingApi.defaultCustodianBank();
      biz.positions = [
        {
          key: "keeper",
          label: "keeping the stock",
          wageRate: 0,
          purchases: true,
          duties: [{ brain: "/lib/behavior/restocks", trigger: "candidate", config: { board: BOARD, bench: BAR, reward: 3 } }],
        },
      ];
      biz.setParLine({ category: "crate", unit: "count", level: 2, supplier: SUPPLIER, exemplar: CRATE });
      vi.spyOn(BusinessEntity.prototype, "supplyCounter").mockImplementation(async function (this: Stuff) {
        return this.getIdentityPath() === SUPPLIER ? ({ room: shop, counter } as never) : null;
      });
      const dave = makeStuffAtPath(() => new TestIssuer(), DAVE);
      const bizAcct = await BankingApi.ensureVenueAccount(biz.getAccountPath(), BankingApi.defaultCustodianBank(), "", BankingApi.compactCurrency());
      await BankingApi.mint(bizAcct, Money.of(START, BankingApi.compactCurrency()));
      vi.spyOn(crate, "stampedOwner").mockReturnValue({ kind: "player", templatePath: COURIER });
      vi.spyOn(crate, "isTitleBound").mockReturnValue(false);
      vi.spyOn(crate, "transferChattel").mockResolvedValue({ ok: true, chattelId: "c" } as never);
      return { bizAcct, dave, carriage: BankingApi.money(3).minor };
    }

    const runs = (): Array<Record<string, unknown>> =>
      [...col(Collections.Contracts).values()].filter(
        (r) => (r.clause as { condition: { template: string } } | null)?.condition.template === "courier",
      );
    const escrowed = (): number =>
      [...col(Collections.Contracts).values()].reduce((n, r) => n + BankingApi.escrowBalanceOf(String(r.contractId)).minor, 0);

    async function order(dave: Stuff): Promise<string> {
      const posted = await as(dave, () =>
        ContractApi.post(spec({
          asBusiness: true,
          claimMode: "open-bounty",
          rewardMinor: GOODS,
          condition: { template: "supply", item: { kind: "template", path: CRATE }, destinationPath: BAR, count: 1 },
        })),
      );
      expect(posted.ok).toBe(true);
      return posted.ok ? posted.contractId : "";
    }

    it("the order posts the house's ONE run beside it — reward the carriage, its own escrow; a second order adds no second run", async () => {
      const { bizAcct, dave, carriage } = await house(true);
      await order(dave);
      await order(dave);
      expect(runs()).toHaveLength(1);
      expect(runs()[0]).toMatchObject({
        state: "open",
        claimMode: "open-bounty",
        rewardMinor: carriage,
        title: expect.stringMatching(/^Courier: whatever needs stocking, from .+$/),
      });
      expect(asSystem(() => BankingApi.balanceOf(bizAcct)).minor).toBe(START - 2 * GOODS - carriage);
      expect(escrowed()).toBe(2 * GOODS + carriage);
    });

    it("⭐ a courier delivers goods the supplier sells: the order pays the goods, the run pays the carriage — money conserved", async () => {
      const { bizAcct, dave, carriage } = await house(true);
      const id = await order(dave);
      ContainmentApi.move(crate, bar);
      expect(await as(courier, () => ContractApi.complete(id))).toEqual({ ok: true, paidMinor: GOODS + carriage });
      expect(await balanceOfKey(COURIER)).toBe(GOODS + carriage);
      expect(runs()[0]).toMatchObject({ state: "settled", settledBy: COURIER });
      // Nothing left to stock: no new run, no stake held anywhere.
      expect(runs()).toHaveLength(1);
      expect(escrowed()).toBe(0);
      const house_ = asSystem(() => BankingApi.balanceOf(bizAcct)).minor;
      expect(house_ + (await balanceOfKey(COURIER))).toBe(START);
      expect(BankingApi.reconcile(BankingApi.compactCurrency()).balanced).toBe(true);
    });

    it("⭐ goods that came some other way fill the order alone: the run closes and its stake goes back to the house — money conserved", async () => {
      const { bizAcct, dave } = await house(false);
      const id = await order(dave);
      ContainmentApi.move(crate, bar);
      expect(await as(courier, () => ContractApi.complete(id))).toEqual({ ok: true, paidMinor: GOODS });
      expect(await balanceOfKey(COURIER)).toBe(GOODS);
      expect(runs()[0]).toMatchObject({ state: "expired" });
      expect(escrowed()).toBe(0);
      expect(asSystem(() => BankingApi.balanceOf(bizAcct)).minor).toBe(START - GOODS);
      expect(BankingApi.reconcile(BankingApi.compactCurrency()).balanced).toBe(true);
    });

    it("⭐ a page read between the goods and the pay cannot close the run: the courier is still paid (finalize audit 1)", async () => {
      const { dave, carriage } = await house(true);
      const id = await order(dave);
      ContainmentApi.move(crate, bar);
      // The order is settled and its title is passing: a visitor's front page
      // reads the runs now, when the house's last order is already gone.
      let read: Promise<unknown> = Promise.resolve();
      vi.mocked(crate.transferChattel).mockImplementation(async () => {
        read = asSystem(() => ContractApi.frontCouriers(3));
        await new Promise((r) => setTimeout(r, 20));
        return { ok: true, chattelId: "c" } as never;
      });
      expect(await as(courier, () => ContractApi.complete(id))).toEqual({ ok: true, paidMinor: GOODS + carriage });
      await read;
      expect(await balanceOfKey(COURIER)).toBe(GOODS + carriage);
      expect(escrowed()).toBe(0);
    });

    it("⭐ two orders turned in at once: each courier is paid the carriage (finalize audit 1)", async () => {
      const { dave, carriage } = await house(true);
      const first = await order(dave);
      const second = await order(dave);
      const other = makeStuffAtPath(() => new TestCrate(), CRATE);
      const titleOf = new Map<Stuff, string>([[crate, COURIER], [other, RIVAL]]);
      for (const good of titleOf.keys() as IterableIterator<TestCrate>) {
        vi.spyOn(good, "stampedOwner").mockImplementation(() => ({ kind: "player", templatePath: titleOf.get(good)! }));
        vi.spyOn(good, "isTitleBound").mockReturnValue(false);
        vi.spyOn(good, "transferChattel").mockImplementation(async (to: Stuff) => {
          titleOf.set(good, to.getIdentityPath() ?? "");
          return { ok: true, chattelId: "c" } as never;
        });
        ContainmentApi.move(good, bar);
      }
      const done = await Promise.all([
        as(courier, () => ContractApi.complete(first)),
        as(rival, () => ContractApi.complete(second)),
      ]);
      expect(done).toEqual([{ ok: true, paidMinor: GOODS + carriage }, { ok: true, paidMinor: GOODS + carriage }]);
      expect(escrowed()).toBe(0);
      expect(BankingApi.reconcile(BankingApi.compactCurrency()).balanced).toBe(true);
    });

    it("⭐ goods the house already holds are no delivery: its own keg cannot be sold back to it (finalize audit 2)", async () => {
      const { bizAcct, dave } = await house(true);
      const id = await order(dave);
      vi.mocked(crate.stampedOwner).mockReturnValue({ kind: "organization", templatePath: BUSINESS } as never);
      ContainmentApi.move(crate, bar);
      const before = asSystem(() => BankingApi.balanceOf(bizAcct)).minor;
      expect(await as(courier, () => ContractApi.complete(id))).toEqual({ ok: false, reason: "the delivery isn't done" });
      expect(asSystem(() => BankingApi.balanceOf(bizAcct)).minor).toBe(before);
      expect(await balanceOfKey(COURIER)).toBe(0);
    });

    it("⭐ goods that are somebody else's are no delivery: a keg lifted off the merchant's counter pays nothing, stamped or not", async () => {
      const { dave } = await house(true);
      const id = await order(dave);
      ContainmentApi.move(crate, bar);
      const merchants = { kind: "organization", templatePath: SUPPLIER } as never;
      vi.mocked(crate.stampedOwner).mockReturnValue(merchants);
      expect(await as(courier, () => ContractApi.complete(id))).toEqual({ ok: false, reason: "the delivery isn't done" });
      // Unsold stock carries no name: it is the shop's by the ground its row lies in.
      vi.mocked(crate.stampedOwner).mockReturnValue(null);
      vi.spyOn(crate, "chattelOwner").mockResolvedValue(merchants);
      expect(await as(courier, () => ContractApi.complete(id))).toEqual({ ok: false, reason: "the delivery isn't done" });
      expect(await balanceOfKey(COURIER)).toBe(0);
    });

    it("⭐ goods bought on a company's card are its buyer's to sell: the title passes and the run pays", async () => {
      const { dave, carriage } = await house(true);
      const id = await order(dave);
      const { default: BusinessEntity } = await import("../../../platform/idea/Business");
      const CARRIERS = "/world/test/carriers";
      const carriers = makeStuffAtPath(() => new BusinessEntity(), CARRIERS);
      vi.mocked(crate.stampedOwner).mockReturnValue({ kind: "organization", templatePath: CARRIERS } as never);
      (courier as unknown as { buysFor: () => Promise<Stuff[]> }).buysFor = async () => [carriers];
      (courier as unknown as { getEmployment: () => null }).getEmployment = () => null;
      const isEmployed = MixinApi.isEmployed.bind(MixinApi);
      vi.spyOn(MixinApi, "isEmployed").mockImplementation(((t: Stuff) => t === courier || isEmployed(t)) as never);
      ContainmentApi.move(crate, bar);
      expect(await as(courier, () => ContractApi.complete(id))).toEqual({ ok: true, paidMinor: GOODS + carriage });
      expect(crate.transferChattel).toHaveBeenCalledTimes(1);
    });

    it("⭐ a stake that will not go back leaves the run open, never closed with its money held (finalize audit 5)", async () => {
      const { dave, carriage } = await house(false);
      const id = await order(dave);
      ContainmentApi.move(crate, bar);
      const revert = vi.spyOn(BankingApi, "escrowRevert").mockRejectedValue(new Error("the bank is away"));
      // The one who delivered is told they were paid: they were.
      expect(await as(courier, () => ContractApi.complete(id))).toEqual({ ok: true, paidMinor: GOODS });
      expect(runs()[0]).toMatchObject({ state: "open" });
      expect(escrowed()).toBe(carriage);
      // The next touch closes it.
      revert.mockRestore();
      await asSystem(() => ContractApi.frontCouriers(3));
      expect(runs()[0]).toMatchObject({ state: "expired" });
      expect(escrowed()).toBe(0);
    });

    it("the run cannot be turned in at the bench on its own", async () => {
      const { dave } = await house(true);
      await order(dave);
      const runId = String(runs()[0]!.contractId);
      ContainmentApi.move(crate, bar);
      expect(await as(courier, () => ContractApi.complete(runId))).toEqual({ ok: false, reason: "the delivery isn't done" });
    });
  });

  it("⭐ Q3: nobody claims, fulfills or completes a bounty their own house posted", async () => {
    const BUSINESS = "/world/test/business";
    const DAVE = "/world/test/npc/dave";
    const { default: BusinessEntity } = await import("../../../platform/idea/Business");
    const biz = makeStuffAtPath(() => new BusinessEntity(), BUSINESS);
    biz.proprietorPath = DAVE;
    biz.banksAt = BankingApi.defaultCustodianBank();
    const dave = withHands(makeStuffAtPath(() => new Body(), DAVE));
    const bizAcct = await BankingApi.ensureVenueAccount(biz.getAccountPath(), BankingApi.defaultCustodianBank(), "", BankingApi.compactCurrency());
    await BankingApi.mint(bizAcct, Money.of(100, BankingApi.compactCurrency()));
    const bounty = await as(dave, () => ContractApi.post(spec({ asBusiness: true, claimMode: "open-bounty" })));
    const exclusive = await as(dave, () => ContractApi.post(spec({ asBusiness: true })));
    const bountyId = bounty.ok ? bounty.contractId : "";
    const exclusiveId = exclusive.ok ? exclusive.contractId : "";
    const own = { ok: false, reason: "you can't claim your own gig" };
    expect(await as(dave, () => ContractApi.claim(exclusiveId))).toEqual(own);
    ContainmentApi.move(dave as never, bar);
    deliver();
    expect(await as(dave, () => ContractApi.fulfill(bountyId))).toEqual(own);
    expect(await as(dave, () => ContractApi.complete(bountyId))).toEqual(own);
    // Nothing left the house's escrow; a stranger still can.
    expect(BankingApi.escrowBalanceOf(bountyId).minor).toBe(REWARD);
    expect(await as(courier, () => ContractApi.complete(bountyId))).toEqual({ ok: true, paidMinor: REWARD });
  });

  it("an unbanked player completer is refused before the terminal flip", async () => {
    // A walk-in under /platform/agent/Avatar/ (the player namespace) with NO account:
    // players are never silently signed up for a bank — the refusal is the
    // nudge to open one (coin settlement is a named deferred seam). The
    // record must NOT settle (payee resolves before the CAS flip) and the
    // stake stays held; opening an account unblocks the payout.
    const walkin = makeStuffAtPath(() => new Creature(), "/platform/agent/Avatar/walkin");
    const posted = await as(issuer, () =>
      ContractApi.post(spec({ claimMode: "open-bounty" })),
    );
    const id = posted.ok ? posted.contractId : "";
    deliver();
    expect(await as(walkin, () => ContractApi.complete(id))).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/no account/),
    });
    expect((await asSystem(() => ContractApi.contractById(id)))?.state).toBe("open");
    expect(BankingApi.escrowBalanceOf(id).minor).toBe(REWARD);
    await BankingApi.ensureVenueAccount(
      "/platform/agent/Avatar/walkin",
      BankingApi.defaultCustodianBank(),
      "", BankingApi.compactCurrency());
    expect(await as(walkin, () => ContractApi.complete(id))).toEqual({
      ok: true,
      paidMinor: REWARD,
    });
  });

  it("conservation sweep: every ledger row's kind is in the vocabulary; reconcile green", async () => {
    const id = await postAndClaim();
    deliver();
    await as(courier, () => ContractApi.complete(id));
    for (const row of [...col(Collections.BankLedger).values()]) {
      expect(LEDGER_KINDS).toContain(row.kind);
    }
    expect(BankingApi.reconcile(BankingApi.compactCurrency()).balanced).toBe(true);
  });
});
