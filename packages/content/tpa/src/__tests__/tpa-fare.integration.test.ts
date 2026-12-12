/**
 * TPA fare settlement — the transit-fare economy (D9/D12). A paid route
 * `settle`s the fare BEFORE travelling, split two operating budgets: the city
 * budget (the Business operating the departure gate, resolved un-spoofably)
 * takes `fee − networkFee`; the global TPA operating budget takes the network
 * fee (`min(fee, base + floor(fee × rate))`). Conserved (no mint), tender-
 * agnostic (credential OR cash via the cash bridge), refuses on short funds.
 */

import "@saxonberg/server/test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { AetherMixin } from "@saxonberg/server/mud/lib/message/Aether";
import { HasLineMixin, type HasLine } from "@saxonberg/server/mud/lib/augmentation/HasLine";
import { AetherHostMixin } from "@saxonberg/server/mud/lib/augmentation/AetherHost";
import { CredentialWalletMixin } from "@saxonberg/server/mud/lib/credential/CredentialWallet";
import TravelCard from "../thing/TravelCard";
import TravelTicket from "../thing/TravelTicket";
import { TpaPaths } from "../lib/paths";
import { MobileMixin } from "@saxonberg/server/mud/lib/spatial/Mobile";
import { ContainerMixin } from "@saxonberg/server/mud/lib/spatial/Container";
import { ContainableMixin } from "@saxonberg/server/mud/lib/spatial/Containable";
import { CommandGiverMixin } from "@saxonberg/server/mud/lib/command/CommandGiver";
import { SensorMixin } from "@saxonberg/server/mud/lib/message/Sensor";
import { NamedMixin } from "@saxonberg/server/mud/lib/description/Named";
import { FastTravelMixin, type FastTravel } from "../lib/FastTravel";
import Good from "@saxonberg/server/mud/lib/stuff/Good";
import Place from "@saxonberg/server/mud/lib/stuff/Place";
import { Agent } from "@saxonberg/server/mud/lib/stuff/Agent";
import BusinessEntity from "@saxonberg/server/mud/platform/idea/Business";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { MixinApi } from "@saxonberg/server/mud/api/mixin";
import { AccessApi } from "@saxonberg/server/mud/api/access";
import { AppApi } from "@saxonberg/server/mud/api/app";
import { AppSettings } from "@saxonberg/server/mud/lib/config/AppSettings";
import { AppSettingKeys } from "@saxonberg/server/mud/lib/config/AppSettings";
import { Currency, BankingApi } from "@saxonberg/server/mud/api/banking";
import { ContainmentApi } from "@saxonberg/server/mud/api/containment";
import { ExecutionContextApi } from "@saxonberg/server/mud/api/execution-context";
import { CommandDefinition } from "@saxonberg/server/mud/lib/command/CommandDefinition";
import {
  CommandApi,
  type CommandContext,
  type CommandModel,
} from "@saxonberg/server/mud/api/command";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";
import type { Container } from "@saxonberg/server/mud/lib/spatial/Container";
import {
  makeStuff,
  makeStuffAtPath,
  withRootContext,
} from "@saxonberg/server/mud/lib/security/__tests__/test-setup";
import {
  installBankingHarness,
  teardownBankingHarness,
} from "@saxonberg/server/mud/lib/banking/__tests__/banking-test-harness";
import type { CredentialWallet } from "@saxonberg/server/mud/lib/credential/CredentialWallet";
import Coin from "@saxonberg/server/mud/platform/thing/Coin";
import { Quantity } from "@saxonberg/server/mud/lib/quantity";
import { installV1QuantityMarshallers } from "@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers";

const D_ROOM = "/world/test/fare/d-room";
const R_ROOM = "/world/test/fare/r-room";
const DEPART = "/world/test/fare/depart";
const ARRIVE = "/world/test/fare/arrive";
const BIZ = "/world/test/fare/budget";
const DEST_BIZ = "/world/test/fare/dest-budget";
const TPA_BIZ = "/world/test/fare/tpa";

class Node extends FastTravelMixin(Good) {
  static _mixinName = "Node";
}
class Traveller extends HasLineMixin(AetherHostMixin(CredentialWalletMixin(AetherMixin(
  MobileMixin(
    SensorMixin(
      CommandGiverMixin(ContainerMixin(ContainableMixin(NamedMixin(Agent)))),
    ),
  ),
)))) {
  static _mixinName = "Traveller";
}

function stub(verb: string): CommandDefinition {
  return CommandDefinition.fromYaml(
    `verbs: [${verb}]\ncontroller: NoopController\ndescription: stub\n`,
    "<test>",
  );
}
function ctx(giver: Stuff, location: Stuff): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: giver as never,
    location: location as never,
    commandText: "teleport arrive",
    executionId: "t",
    commandId: "t",
    verb: "teleport",
    command: stub("teleport"),
  });
}

/**
 * The ride model. ⭐ A BARE `teleport` no longer rides — since the TPA
 * reform's fork reorder (P12/AC15) it reads the departures board, for
 * everyone, before any clearance check. A ride names its stop, so every
 * fare case here types the keyword.
 */
/**
 * ⭐ Drive the NODE, not the verb. Since the TPA reform's correction the
 * `teleport` verb is the kernel's — a privileged person must be able to
 * teleport with no network installed — and everything the NETWORK
 * decides lives on `FastTravelMixin.ride()`, the `TravelNode` shape the
 * kernel verb calls. The fare is the network's rule, so it is tested
 * here, against `ride()`.
 *
 * The outcome is folded into a notes-shaped context so the assertions
 * read exactly as they did when a controller produced them.
 */
async function ride(t: Traveller, location: Stuff): Promise<CommandContext> {
  const c = ctx(t, location);
  const node = StuffApi.findByTemplatePath<Stuff & FastTravel>(DEPART)!;
  await withRootContext(null, "fare.test", async () => {
    ExecutionContextApi.tagActingAuthor(t as unknown as Stuff);
    const out = await node.ride(t as unknown as Stuff, { keyword: "arrive" });
    if (!out.ok) {
      c.note({
        kind: "controller-rejected",
        reason: out.reason ?? "unspecified",
        detail: out.refusal ?? "",
      } as never);
    }
  });
  return c;
}

/**
 * A traveller with a line (the Exchange build: their own credentials), carrying a
 * travel card — the carrier that shows the line to the terminal — and
 * cleared for ARRIVE on the line (so the ride is gated on funds, not
 * registration).
 */
async function makeWalletTraveller(name: string): Promise<Traveller> {
  const t = makeStuff(() => {
    const a = new Traveller();
    a.setName(name);
    return a;
  });
  await t.openLine();
  const card = makeStuff(() => new TravelCard());
  card.setManifestsAs("none");
  ContainmentApi.move(card, t as unknown as Stuff & Container);
  t.ensureCredential("travel").register(ARRIVE);
  return t;
}

/**
 * A departure node routed to ARRIVE with `fee`, seated in D_ROOM. Options:
 * `surcharge` sets the ARRIVE node's arrival surcharge; `destOperator` stands
 * up a Business operating the ARRIVE room (so the surcharge has a collector).
 */
function seedNetwork(
  fee: number,
  opts: { surcharge?: number; destOperator?: boolean } = {},
): { dRoom: Place } {
  const dRoom = makeStuffAtPath(() => new Place(), D_ROOM);
  const rRoom = makeStuffAtPath(() => new Place(), R_ROOM);
  const depart = makeStuffAtPath(() => new Node(), DEPART);
  depart.setDirectionality("departure");
  depart.setStatus("operational");
  depart.applyRoutes([{ to: ARRIVE, fee }]);
  ContainmentApi.move(depart, dRoom);
  const arrive = makeStuffAtPath(() => new Node(), ARRIVE);
  arrive.setDirectionality("both");
  // The typeable handle — `teleport arrive`.
  arrive.setKeywords(["arrive"]);
  if (opts.surcharge) arrive.setSurcharge(opts.surcharge);
  ContainmentApi.move(arrive, rRoom);
  // The city-budget Business operates the departure TERMINAL (the fixture,
  // fixture-keyed attribution), not the room.
  const biz = makeStuffAtPath(() => new BusinessEntity(), BIZ);
  biz.proprietorPath = "";
  biz.positions = [];
  biz.operatingLocations = [DEPART];
  biz.banksAt = BankingApi.defaultCustodianBank();
  // Optional: the destination operator collecting the arrival surcharge — keyed
  // on the destination terminal fixture.
  // The Teleport Authority Business — the network-fee payee, resolved by
  // path (never ensureOperatorAt), banking at its authored banksAt.
  const tpa = makeStuffAtPath(() => new BusinessEntity(), TPA_BIZ);
  tpa.proprietorPath = "";
  tpa.positions = [];
  tpa.operatingLocations = [];
  tpa.banksAt = BankingApi.defaultCustodianBank();
  if (opts.destOperator) {
    const dest = makeStuffAtPath(() => new BusinessEntity(), DEST_BIZ);
    dest.proprietorPath = "";
    dest.positions = [];
    dest.operatingLocations = [ARRIVE];
    dest.banksAt = BankingApi.defaultCustodianBank();
  }
  return { dRoom };
}

async function bal(accountId: string): Promise<number> {
  return BankingApi.balanceOf(accountId).minor;
}

/** The TPA Business's operating-account balance (0 before any fee). */
async function tpaBal(): Promise<number> {
  const acct = await BankingApi.primaryAccountIdOf(TPA_BIZ);
  return acct ? BankingApi.balanceOf(acct).minor : 0;
}

/** The traveller — their line, where every credential lives. */
function walletOf(t: Stuff): CredentialWallet {
  return (t as unknown as HasLine);
}

/** Link + fund a payment account on the traveller's wallet with `amount` whole zorkmids. */
async function fundAccount(t: Stuff, acct: string, amount: number): Promise<void> {
  const pay = walletOf(t).getCredential("payment")!;
  pay.linkAccount(acct);
  pay.setActiveAccount(acct);
  await BankingApi.mint(acct, BankingApi.money(amount), "seed", "float");
}

describe("TPA fare settlement (integration)", () => {
  let cityAccount: string;
  beforeEach(async () => {
    installV1QuantityMarshallers();
    installBankingHarness();
    // issueCash / StackableApi.split clone /stuff/thing/Coin — stub the clone so the
    // coin stack round-trips without a full domain-store hydration.
    vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) => {
      const c = makeStuffAtPath(() => {
    const coin = new Coin();
    coin.currency = "zorkmid";
    coin.denomination = 1;
    return coin;
  }, path);
      c.setMass(Quantity.of(0.01, "kg"));
      return c;
    }) as unknown as typeof StuffApi.clone);
    await AppSettings.warm();
    vi.spyOn(AppApi, "setting").mockImplementation((k: string) => {
      if (k === AppSettingKeys.fasttravelNetworkFeeRate) return "0.15";
      if (k === AppSettingKeys.fasttravelNetworkFeeBase) return "1";
      if (k === AppSettingKeys.fasttravelTpaBusinessPath) return TPA_BIZ;
      if (k === AppSettingKeys.bankingDefaultCustodianBank) return "goodkin";
      return "";
    });
    vi.spyOn(AccessApi, "isWizard").mockResolvedValue(false);
    // Plain travellers hold nothing: no self-powered hop, the TPA it is.
    vi.spyOn(AccessApi, "heldExtents").mockResolvedValue([]);
    cityAccount = await BankingApi.ensureVenueAccount(
      BIZ,
      BankingApi.defaultCustodianBank(),
      "", BankingApi.compactCurrency());
  });
  afterEach(() => {
    teardownBankingHarness();
    AppSettings._resetForTesting();
  });

  it("credential fare splits city + TPA, conserved (no mint)", async () => {
    const { dRoom } = seedNetwork(15);
    const t = await makeWalletTraveller("alice");
    // Fund a payment account and link it to the wallet.
    await fundAccount(t, "alice-acct", 100);
    ContainmentApi.move(t, dRoom);

    const supplyBefore = BankingApi.moneySupply(BankingApi.compactCurrency()).minor;
    await ride(t, dRoom);

    // In minor (D14): fee 1500, rate .15, base 100 → networkFee =
    // min(1500, 100 + floor(225)) = 325 — 3.25 zorkmids, exact.
    expect(await bal("alice-acct")).toBe(8500);
    expect(await bal(cityAccount)).toBe(1175);
    expect(await tpaBal()).toBe(325);
    const rRoom = await StuffApi.singleton<Stuff & Container>(R_ROOM);
    expect(t.getContainer()).toBe(rRoom); // arrived
    expect(BankingApi.moneySupply(BankingApi.compactCurrency()).minor).toBe(supplyBefore); // no mint
    expect(BankingApi.reconcile(BankingApi.compactCurrency()).balanced).toBe(true);
  });

  it("the TPA collects a non-zero fee on a micro-fare (flat base)", async () => {
    const { dRoom } = seedNetwork(3);
    const t = await makeWalletTraveller("bob");
    await fundAccount(t, "bob-acct", 100);
    ContainmentApi.move(t, dRoom);

    await ride(t, dRoom);
    // fee 300 minor, rate .15 → floor(45)=45; base 100 → networkFee = 145
    expect(await tpaBal()).toBe(145);
    expect(await bal(cityAccount)).toBe(155);
  });

  it("insufficient funds refuses the ride (no partial charge)", async () => {
    const { dRoom } = seedNetwork(15);
    const t = await makeWalletTraveller("carol");
    await fundAccount(t, "carol-acct", 5); // < fee
    ContainmentApi.move(t, dRoom);

    const c = await ride(t, dRoom);
    expect(t.getContainer()).toBe(dRoom); // not moved
    expect(await bal("carol-acct")).toBe(500); // untouched
    expect(await bal(cityAccount)).toBe(0);
    expect(await tpaBal()).toBe(0);
    expect(
      c.getNotes().some((n) => n.kind === "controller-rejected" && n.reason === "fare-declined"),
    ).toBe(true);
  });

  it("a free route (fee 0) charges nothing, even underfunded", async () => {
    const { dRoom } = seedNetwork(0);
    const t = await makeWalletTraveller("dave"); // no funds at all
    ContainmentApi.move(t, dRoom);

    await ride(t, dRoom);
    const rRoom = await StuffApi.singleton<Stuff & Container>(R_ROOM);
    expect(t.getContainer()).toBe(rRoom); // rode free
    expect(await bal(cityAccount)).toBe(0);
    expect(await tpaBal()).toBe(0);
  });

  it("cash fares split identically via the cash bridge (supply-neutral)", async () => {
    const { dRoom } = seedNetwork(15);
    const t = await makeWalletTraveller("erin"); // no payment account
    ContainmentApi.move(t, dRoom);
    // Cash-fund the traveller (a CB mint — the one supply increase). 20 credits
    // dispenses as four 5-credit crowns, so the 15 fare is payable in exact
    // cash (three crowns) — the coinage make-change path, not just 1s.
    await withRootContext(null, "fund", async () => {
      ExecutionContextApi.tagActingAuthor(t as unknown as Stuff);
      await BankingApi.issueCash(t as unknown as Stuff & Container, BankingApi.money(20));
    });
    const supplyBefore = BankingApi.moneySupply(BankingApi.compactCurrency()).minor;

    await ride(t, dRoom);
    const rRoom = await StuffApi.singleton<Stuff & Container>(R_ROOM);
    expect(t.getContainer()).toBe(rRoom); // arrived
    expect(await bal(cityAccount)).toBe(1175);
    expect(await tpaBal()).toBe(325);
    expect(BankingApi.moneySupply(BankingApi.compactCurrency()).minor).toBe(supplyBefore); // supply-neutral
    expect(BankingApi.reconcile(BankingApi.compactCurrency()).balanced).toBe(true);
  });

  it("an arrival surcharge splits a third operator: total = fee + surcharge", async () => {
    const { dRoom } = seedNetwork(15, { surcharge: 2, destOperator: true });
    const t = await makeWalletTraveller("frank");
    await fundAccount(t, "frank-acct", 100);
    ContainmentApi.move(t, dRoom);
    const destAccount = await BankingApi.ensureVenueAccount(
      DEST_BIZ,
      BankingApi.defaultCustodianBank(),
      "", BankingApi.compactCurrency());

    await ride(t, dRoom);
    // total 17 zorkmids: departure city 11.75 (15−3.25), TPA 3.25 (network
    // fee on the fee only), destination operator 2 (the surcharge), traveller −17.
    expect(await bal("frank-acct")).toBe(8300);
    expect(await bal(cityAccount)).toBe(1175);
    expect(await tpaBal()).toBe(325);
    expect(await bal(destAccount)).toBe(200);
    const rRoom = await StuffApi.singleton<Stuff & Container>(R_ROOM);
    expect(t.getContainer()).toBe(rRoom); // arrived
    expect(BankingApi.reconcile(BankingApi.compactCurrency()).balanced).toBe(true);
  });

  it("a surcharge with no destination operator refuses the ride", async () => {
    const { dRoom } = seedNetwork(15, { surcharge: 2 }); // no destOperator
    const t = await makeWalletTraveller("grace");
    await fundAccount(t, "grace-acct", 100);
    ContainmentApi.move(t, dRoom);

    const c = await ride(t, dRoom);
    expect(t.getContainer()).toBe(dRoom); // not moved
    expect(await bal("grace-acct")).toBe(10000); // untouched
    expect(await bal(cityAccount)).toBe(0);
    expect(
      c.getNotes().some((n) => n.kind === "controller-rejected" && n.reason === "no-operator"),
    ).toBe(true);
  });

  it("a surcharge on a FREE route goes wholly to the destination (no TPA fee)", async () => {
    const { dRoom } = seedNetwork(0, { surcharge: 2, destOperator: true });
    const t = await makeWalletTraveller("heidi");
    await fundAccount(t, "heidi-acct", 100);
    ContainmentApi.move(t, dRoom);
    const destAccount = await BankingApi.ensureVenueAccount(
      DEST_BIZ,
      BankingApi.defaultCustodianBank(),
      "", BankingApi.compactCurrency());

    await ride(t, dRoom);
    expect(await bal("heidi-acct")).toBe(9800); // −2 zorkmids (surcharge only)
    expect(await bal(destAccount)).toBe(200); // the whole surcharge
    expect(await bal(cityAccount)).toBe(0); // free route → no departure charge
    expect(await tpaBal()).toBe(0); // no network fee on a free route
    const rRoom = await StuffApi.singleton<Stuff & Container>(R_ROOM);
    expect(t.getContainer()).toBe(rRoom); // arrived
    expect(BankingApi.reconcile(BankingApi.compactCurrency()).balanced).toBe(true);
  });

  // ⭐ One decision (first-hour D9): the board's quote is the ride's. Over a
  // matrix of travellers, `blocked === null` exactly when the ride goes, and
  // `pays` is exactly what left the traveller; the parts sum to the price.
  describe("the quote is the ride (first-hour W2)", () => {
    const quoteFor = async (t: Traveller) => {
      const node = StuffApi.findByTemplatePath<Stuff & FastTravel>(DEPART)!;
      const route = node.getRoutes().get(ARRIVE)!;
      return withRootContext(null, "quote.test", async () => {
        ExecutionContextApi.tagActingAuthor(t as unknown as Stuff);
        return node.quoteRide(t as unknown as Stuff, route, { keyword: "" });
      });
    };
    const holding = async (t: Traveller, acct: string | null): Promise<number> => {
      const coin = withRootContext(null, "coin", async () => {
        ExecutionContextApi.tagActingAuthor(t as unknown as Stuff);
        return BankingApi.cashOnHand(t as unknown as Stuff).minor;
      });
      return (await coin) + (acct ? await bal(acct) : 0);
    };

    it.each([
      { name: "by card", fee: 15, surcharge: 2, card: 100, cash: 0 },
      { name: "by coin", fee: 15, surcharge: 0, card: 0, cash: 20 },
      { name: "short", fee: 15, surcharge: 0, card: 5, cash: 0 },
      { name: "free", fee: 0, surcharge: 0, card: 0, cash: 0 },
    ])("$name", async ({ fee, surcharge, card, cash }) => {
      const { dRoom } = seedNetwork(fee, { surcharge, destOperator: surcharge > 0 });
      const t = await makeWalletTraveller(`q-${fee}-${card}-${cash}`);
      const acct = card > 0 ? `q-acct-${fee}-${card}` : null;
      if (acct) await fundAccount(t, acct, card);
      if (cash > 0) {
        await withRootContext(null, "fund", async () => {
          ExecutionContextApi.tagActingAuthor(t as unknown as Stuff);
          await BankingApi.issueCash(t as unknown as Stuff & Container, BankingApi.money(cash));
        });
      }
      ContainmentApi.move(t, dRoom);
      const q = await quoteFor(t);
      const p = q.price;
      expect(p.gate + p.network + p.arrival + p.mana).toBe(p.total);
      const before = await holding(t, acct);
      await ride(t, dRoom);
      const rRoom = await StuffApi.singleton<Stuff & Container>(R_ROOM);
      expect(t.getContainer() === rRoom).toBe(q.blocked === null);
      const took = before - (await holding(t, acct));
      expect(took).toBe(q.blocked === null ? q.pays.minor : 0);
    });
  });

  // ⭐ A free route on the meter still owes its mana, and the departing gate's
  // operator collects it (first-hour finalize: it had no payee, so the settle
  // threw and the rider read "you can't cover the fare").
  it("a mana-only fare settles to the departing gate's operator", async () => {
    const { dRoom } = seedNetwork(0);
    const t = await makeWalletTraveller("mona");
    await fundAccount(t, "mona-acct", 10);
    ContainmentApi.move(t, dRoom);
    const gate = StuffApi.findByTemplatePath<Stuff & FastTravel>(DEPART)!;
    const dest = await StuffApi.singleton<Stuff & FastTravel>(ARRIVE);
    const declined = await withRootContext(null, "mana.test", async () => {
      ExecutionContextApi.tagActingAuthor(t as unknown as Stuff);
      return (gate as unknown as { settleFare: (...a: unknown[]) => Promise<unknown> }).settleFare(0, 0, 0, 37, dest, gate);
    });
    expect(declined).toBeNull();
    expect(await bal("mona-acct")).toBe(1000 - 37);
    expect(await bal(cityAccount)).toBe(37);
  });

  // ⭐ The ticket (first-hour W4): sold at the gate's own price on the meter,
  // to the ride's own payees; taken at boarding only when needed; arriving
  // on it records the stop.
  describe("the ticket", () => {
    /** The clone of a ticket mints a real ticket (the suite's clone stub mints coin). */
    const ticketClones = (): void => {
      const coin = vi.mocked(StuffApi.clone).getMockImplementation()!;
      vi.mocked(StuffApi.clone).mockImplementation((async (path: string) =>
        path === TpaPaths.travelTicket
          ? makeStuffAtPath(() => new TravelTicket(), path)
          : coin(path as never)) as unknown as typeof StuffApi.clone);
    };
    const asT = <T,>(t: Traveller, fn: () => Promise<T>): Promise<T> =>
      withRootContext(null, "ticket.test", async () => {
        ExecutionContextApi.tagActingAuthor(t as unknown as Stuff);
        return fn();
      });
    const gate = () => StuffApi.findByTemplatePath<Stuff & FastTravel>(DEPART)!;
    // The test body composes no `Carrying`; a person's body presents the
    // paper it carries (`Carrying.presented`) — stood in here, at the
    // gate's one read of it.
    const ticketsOf = (t: Traveller) =>
      (t as unknown as Stuff & Container).getContents().filter((x): x is TravelTicket => x instanceof TravelTicket);
    const presenting = (): void => {
      vi.spyOn(gate() as unknown as { ticketsOn: (t: Stuff) => TravelTicket[] }, "ticketsOn").mockImplementation(
        (t: Stuff) => (t as Stuff & Container).getContents().filter((c): c is TravelTicket => c instanceof TravelTicket),
      );
    };

    it("costs the meter's quote, paid to the ride's payees; riding takes it and records the stop", async () => {
      ticketClones();
      const { dRoom } = seedNetwork(15);
      presenting();
      const t = await makeWalletTraveller("tina");
      walletOf(t).getCredential("travel")!.unregister(ARRIVE);
      await fundAccount(t, "tina-acct", 100);
      ContainmentApi.move(t, dRoom);
      const route = gate().getRoutes().get(ARRIVE)!;
      // What a registered rider on the meter would pay here.
      const priced = await asT(t, () => gate().priceRide(t as unknown as Stuff, ARRIVE, false));
      const sold = await asT(t, () => gate().sellTicket(t as unknown as Stuff, ARRIVE, gate()));
      expect(sold.ok).toBe(true);
      expect(await bal("tina-acct")).toBe(10000 - priced.total);
      expect(await bal(cityAccount)).toBe(priced.gate);
      expect(await tpaBal()).toBe(priced.network);
      expect(ticketsOf(t)).toHaveLength(1);
      expect(ticketsOf(t)[0]!.getShortDescription()).toContain("→");
      // Not on the pass: the board says ✓ ticket, and the ride takes it.
      const q = await asT(t, () => gate().quoteRide(t as unknown as Stuff, route, { keyword: "", channel: true }));
      expect(q.by).toBe("ticket");
      expect(q.powered).toBe(false);
      expect(q.pays.minor).toBe(0);
      await ride(t, dRoom);
      const rRoom = await StuffApi.singleton<Stuff & Container>(R_ROOM);
      expect(t.getContainer()).toBe(rRoom);
      expect(ticketsOf(t)).toHaveLength(0);
      expect(await bal("tina-acct")).toBe(10000 - priced.total); // nothing more at boarding
      expect(walletOf(t).getCredential("travel")!.isRegistered(ARRIVE)).toBe(true);
    });

    it("with the stop on the pass, the ticket is kept and the fare is paid", async () => {
      ticketClones();
      const { dRoom } = seedNetwork(15);
      presenting();
      const t = await makeWalletTraveller("uma"); // registered for ARRIVE
      await fundAccount(t, "uma-acct", 100);
      ContainmentApi.move(t, dRoom);
      await asT(t, () => gate().sellTicket(t as unknown as Stuff, ARRIVE, gate()));
      const afterSale = await bal("uma-acct");
      await ride(t, dRoom);
      expect(ticketsOf(t)).toHaveLength(1);
      expect(await bal("uma-acct")).toBeLessThan(afterSale);
    });

    it("a torn ticket, and one some other row prints, ride nothing", async () => {
      ticketClones();
      const { dRoom } = seedNetwork(15);
      presenting();
      const t = await makeWalletTraveller("vic");
      walletOf(t).getCredential("travel")!.unregister(ARRIVE);
      ContainmentApi.move(t, dRoom);
      const route = gate().getRoutes().get(ARRIVE)!;
      const forged = makeStuffAtPath(() => new TravelTicket(), "/world/test/forged-ticket");
      forged.gateRef = DEPART;
      forged.stopRef = ARRIVE;
      ContainmentApi.move(forged, t as unknown as Stuff & Container);
      expect((await asT(t, () => gate().quoteRide(t as unknown as Stuff, route, { keyword: "" }))).by).not.toBe("ticket");
      const torn = makeStuffAtPath(() => new TravelTicket(), TpaPaths.travelTicket);
      torn.gateRef = DEPART;
      torn.stopRef = ARRIVE;
      torn.torn = true;
      ContainmentApi.move(torn, t as unknown as Stuff & Container);
      expect((await asT(t, () => gate().quoteRide(t as unknown as Stuff, route, { keyword: "" }))).by).not.toBe("ticket");
    });

    it("a ticket for another gate is refused by name, and kept", async () => {
      ticketClones();
      const { dRoom } = seedNetwork(15);
      presenting();
      const t = await makeWalletTraveller("wes");
      walletOf(t).getCredential("travel")!.unregister(ARRIVE);
      ContainmentApi.move(t, dRoom);
      const elsewhere = makeStuffAtPath(() => new TravelTicket(), TpaPaths.travelTicket);
      elsewhere.gateRef = ARRIVE; // a gate that is not this one
      elsewhere.stopRef = ARRIVE;
      ContainmentApi.move(elsewhere, t as unknown as Stuff & Container);
      const c = await ride(t, dRoom);
      expect(c.getNotes().some((n) => (n as { reason?: string }).reason === "ticket-elsewhere")).toBe(true);
      expect(ticketsOf(t)).toHaveLength(1);
    });

    it("beyond the buyer's means takes nothing and prints nothing", async () => {
      ticketClones();
      seedNetwork(15);
      presenting();
      const t = await makeWalletTraveller("xan");
      await fundAccount(t, "xan-acct", 1);
      const sold = await asT(t, () => gate().sellTicket(t as unknown as Stuff, ARRIVE, gate()));
      expect(sold.ok).toBe(false);
      expect(await bal("xan-acct")).toBe(100);
      expect(ticketsOf(t)).toHaveLength(0);
    });
  });
});
