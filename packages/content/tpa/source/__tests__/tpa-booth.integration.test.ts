/**
 * The TPA booth, a hitched cart on the plate, and fares per place
 * (eternal-city W2; fast-travel-slate § The TPA console; #283).
 *
 * A booth is an optional enclosure around the ordinary console: a rider
 * arrives INSIDE it, it takes one body at a time, it shows an idle arrival
 * out on the game clock, and an inbound traveler takes priority. The
 * rider reads no line saying they moved (alpha-places W9): the street
 * reads the booth's row words, and a room with a console that stands free
 * reads the ride's own words for the jump (the cause). A hitched cart
 * rides as a place of its own; what the rider carries is free; an
 * overloaded plate will not arm.
 */

import "@saxonberg/server/test-bootstrap";
import { readFileSync } from "fs";
import YAML from "yaml";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { documentFile } from "@saxonberg/server/pack-roots";
import { AetherMixin } from "@saxonberg/server/mud/lib/message/Aether";
import { HasLineMixin } from "@saxonberg/server/mud/lib/augmentation/HasLine";
import { AetherHostMixin } from "@saxonberg/server/mud/lib/augmentation/AetherHost";
import { CredentialWalletMixin } from "@saxonberg/server/mud/lib/credential/CredentialWallet";
import { MobileMixin } from "@saxonberg/server/mud/lib/spatial/Mobile";
import { ContainerMixin } from "@saxonberg/server/mud/lib/spatial/Container";
import { ContainableMixin } from "@saxonberg/server/mud/lib/spatial/Containable";
import { CommandGiverMixin } from "@saxonberg/server/mud/lib/command/CommandGiver";
import { SensorMixin } from "@saxonberg/server/mud/lib/message/Sensor";
import { NamedMixin } from "@saxonberg/server/mud/lib/description/Named";
import { HaulerMixin } from "@saxonberg/server/mud/lib/slot/Hauler";
import { Agent } from "@saxonberg/server/mud/lib/stuff/Agent";
import { Idea } from "@saxonberg/server/mud/lib/stuff/Idea";
import Good from "@saxonberg/server/mud/lib/stuff/Good";
import Location from "@saxonberg/server/mud/lib/place/Location";
import CartesianZone from "@saxonberg/server/mud/platform/idea/zone/CartesianZone";
import BusinessEntity from "@saxonberg/server/mud/platform/idea/Business";
import TravelCard from "../thing/TravelCard";
import TravelTicket from "../thing/TravelTicket";
import TpaBooth from "../thing/TpaBooth";
import TpaTerminal from "../thing/TpaTerminal";
import PrimaryAvatar from "@saxonberg/server/mud/platform/agent/PrimaryAvatar";
import ManaCell from "@saxonberg/content-arcana/source/thing/ManaCell";
import { BATTERY_SLOT } from "@saxonberg/content-arcana/source/lib/ManaPowered";
import { FastTravelMixin, type FastTravel } from "../lib/FastTravel";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { AccessApi } from "@saxonberg/server/mud/api/access";
import { MixinApi } from "@saxonberg/server/mud/api/mixin";
import { Mixins } from "@saxonberg/server/mud/lib/mixin";
import { AppApi } from "@saxonberg/server/mud/api/app";
import { MagicApi } from "@saxonberg/server/mud/api/magic";
import { WorldClockApi } from "@saxonberg/server/mud/api/worldclock";
import { LocomotionApi } from "@saxonberg/server/mud/api/locomotion";
import { AppSettings, AppSettingKeys } from "@saxonberg/server/mud/lib/config/AppSettings";
import { BankingApi } from "@saxonberg/server/mud/api/banking";
import { ContainmentApi } from "@saxonberg/server/mud/api/containment";
import { ExecutionContextApi } from "@saxonberg/server/mud/api/execution-context";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";
import type { Container } from "@saxonberg/server/mud/lib/spatial/Container";
import type { TravelRideOutcome } from "@saxonberg/server/mud/lib/travel/TravelNode";
import {
  makeStuff,
  makeStuffAtPath,
  seedKernelContentStore,
  withRootContext,
} from "@saxonberg/server/mud/lib/security/__tests__/test-setup";
import { installBankingHarness, teardownBankingHarness } from "@saxonberg/server/mud/lib/banking/__tests__/banking-test-harness";
import { buildAllModes } from "@saxonberg/server/mud/lib/locomotion/__tests__/test-helpers";
import { cart } from "@saxonberg/server/mud/lib/slot/__tests__/haulage-fixtures";
import { massThing } from "@saxonberg/server/mud/lib/encumbrance/__tests__/encumbrance-fixtures";
import { Quantity } from "@saxonberg/server/mud/lib/quantity";
import { EventApi } from "@saxonberg/server/mud/api/event";
import EventRegistry from "@saxonberg/server/mud/platform/idea/registry/EventRegistry";
import { Stuff as StuffBase } from "@saxonberg/server/mud/lib/stuff/Stuff";
import { TpaPaths } from "../lib/paths";
import { installV1QuantityMarshallers } from "@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers";

/** The pack's own refusal row (G1), as it ships: the kernel booth refuses in its words. */
const OCCUPIED_ROW = YAML.parse(
  readFileSync(documentFile("/system/tpa/reasons/booth-occupied"), "utf-8"),
) as { says: string };

const LOUNGE = "/world/test/booth/lounge";
const STREET = "/world/test/booth/street";
const PILLAR = "/world/test/booth/pillar";
const CONSOLE = "/world/test/booth/console";
const BIZ = "/world/test/booth/operator";

class Node extends FastTravelMixin(Good) {
  static _mixinName = "BoothNode";
}
class Rider extends HasLineMixin(AetherHostMixin(CredentialWalletMixin(AetherMixin(HaulerMixin(
  MobileMixin(SensorMixin(CommandGiverMixin(ContainerMixin(ContainableMixin(NamedMixin(Agent)))))),
))))) {
  static _mixinName = "BoothRider";
  received: unknown[] = [];
  protected override handleMessage(msg: unknown): void {
    this.received.push(msg);
  }
}
class Watcher extends NamedMixin(SensorMixin(ContainableMixin(Idea))) {
  static _mixinName = "BoothWatcher";
  received: unknown[] = [];
  protected override handleMessage(msg: unknown): void {
    this.received.push(msg);
  }
}

const heard = (s: { received: unknown[] }): string => JSON.stringify(s.received);

interface World {
  lounge: Location;
  street: Location;
  pillar: Node;
  console: Node;
  booth: TpaBooth;
}

/** The lounge's free-standing pillar ↔ a street console in a booth, fee `fee` each way. */
async function seed(fee = 1, opts: { plate?: number } = {}): Promise<World> {
  const zone = makeStuff(() => new CartesianZone());
  const lounge = makeStuffAtPath(() => new Location(), LOUNGE);
  const street = makeStuffAtPath(() => new Location(), STREET);
  zone.addLocation(lounge, 0, 0, 0);
  zone.addLocation(street, 9, 9, 0);
  const pillar = makeStuffAtPath(() => new Node(), PILLAR);
  pillar.setKeywords(["lounge"]);
  pillar.applyRoutes([{ to: CONSOLE, label: "Market Street", fee }]);
  if (opts.plate) pillar.setPlateMaxKg(opts.plate);
  ContainmentApi.move(pillar, lounge);
  const booth = await StuffApi.create(() => new TpaBooth());
  booth.setShortDescription("TPA booth");
  booth.setKeywords(["booth"]);
  // The kind row's street words (`kind/booth.yaml`).
  booth.setDoorWords({
    in: { messageOut: "{{ mover }} steps into the <thing>TPA booth</thing>." },
    out: { messageIn: "{{ mover }} emerges from the <thing>TPA booth</thing>." },
  });
  booth.setArrivedWords("The console in the <thing>TPA booth</thing> chimes, and {{ mover }} steps out.");
  booth.setShownOutWords("The console in the <thing>TPA booth</thing> chimes twice, and {{ mover }} steps out.");
  ContainmentApi.move(booth, street);
  const console = makeStuffAtPath(() => new Node(), CONSOLE);
  console.setKeywords(["market"]);
  console.applyRoutes([{ to: PILLAR, label: "The Lounge", fee }]);
  ContainmentApi.move(console, booth as unknown as Stuff & Container);
  const biz = makeStuffAtPath(() => new BusinessEntity(), BIZ);
  biz.proprietorPath = "";
  biz.positions = [];
  biz.operatingLocations = [PILLAR, CONSOLE];
  biz.banksAt = BankingApi.defaultCustodianBank();
  return { lounge, street, pillar, console, booth };
}

async function eventRegistry(): Promise<void> {
  const reg = await StuffApi.create(() => {
    const r = new EventRegistry();
    StuffBase._stampTemplatePath(r, "/platform/idea/registry/EventRegistry");
    return r;
  });
  StuffApi.unregister(reg);
  StuffApi.register(reg);
  EventApi._setRegistryForTesting(reg);
}

async function rider(name: string, at: Stuff, funds = 100, stops = [CONSOLE, PILLAR]): Promise<Rider> {
  const r = makeStuff(() => {
    const a = new Rider();
    a.setName(name);
    return a;
  });
  r.setMass(Quantity.of(70, "kg"));
  await r.openLine();
  const card = makeStuff(() => new TravelCard());
  card.setManifestsAs("none");
  ContainmentApi.move(card, r as unknown as Stuff & Container);
  for (const stop of stops) r.ensureCredential("travel").register(stop);
  const pay = r.getCredential("payment")!;
  const acct = `${name}-acct`;
  pay.linkAccount(acct);
  pay.setActiveAccount(acct);
  if (funds > 0) await BankingApi.mint(acct, BankingApi.money(funds), "seed", "float");
  ContainmentApi.move(r, at as Stuff & Container);
  return r;
}

async function ride(r: Rider, from: Node, keyword: string): Promise<TravelRideOutcome> {
  let out: TravelRideOutcome = { ok: false };
  await withRootContext(null, "booth.test", async () => {
    ExecutionContextApi.tagActingAuthor(r as unknown as Stuff);
    out = await from.ride(r as unknown as Stuff, { keyword });
  });
  return out;
}

async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) await new Promise((res) => setImmediate(res));
}

const minor = (acct: string): number => BankingApi.balanceOf(acct).minor;

describe("the TPA booth, the cart and the fare (eternal-city W2)", () => {
  beforeEach(async () => {
    seedKernelContentStore();
    WorldClockApi._resetForTesting();
    EventApi._clearAllForTesting();
    await eventRegistry();
    installV1QuantityMarshallers();
    installBankingHarness();
    buildAllModes();
    await AppSettings.warm();
    vi.spyOn(AppApi, "setting").mockImplementation((k: string) => {
      if (k === AppSettingKeys.fasttravelNetworkFeeRate) return "0";
      if (k === AppSettingKeys.fasttravelNetworkFeeBase) return "0";
      if (k === AppSettingKeys.bankingDefaultCustodianBank) return "goodkin";
      if (k === AppSettingKeys.tpaPlacePersonKg) return "80";
      if (k === AppSettingKeys.tpaPlaceFreightBandsKg) return "[300]";
      return "";
    });
    vi.spyOn(AccessApi, "isWizard").mockResolvedValue(false);
    vi.spyOn(AccessApi, "heldExtents").mockResolvedValue([]);
    await BankingApi.ensureVenueAccount(BIZ, BankingApi.defaultCustodianBank(), "", BankingApi.compactCurrency());
  });
  afterEach(() => {
    WorldClockApi._resetForTesting();
    EventApi._clearAllForTesting();
    teardownBankingHarness();
    AppSettings._resetForTesting();
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it("an arrival lands inside the booth, and the street hears the console", async () => {
    const w = await seed();
    const sasha = await rider("sasha", w.lounge);
    const lounger = makeStuff(() => new Watcher());
    ContainmentApi.move(lounger, w.lounge);
    const passer = makeStuff(() => new Watcher());
    ContainmentApi.move(passer, w.street);

    expect((await ride(sasha, w.pillar, "market")).ok).toBe(true);

    expect(sasha.getContainer()).toBe(w.booth);
    // The rider reads nothing of the jump (W9); the room left reads the ride's words.
    expect(heard(sasha)).not.toContain("chimes");
    expect(heard(lounger)).toContain("pulls the lever at the");
    expect(heard(lounger)).toContain("and is gone.");
    // Nobody on the street sees a body appear; they hear it step out.
    expect(heard(passer)).not.toContain("sasha");
    const out = w.booth.getExit("out")!;
    await LocomotionApi.go(sasha as never, out);
    expect(sasha.getContainer()).toBe(w.street);
    expect(heard(passer)).toContain("The console in the");
    expect(heard(passer)).toContain("chimes, and");
    expect(heard(passer)).toContain("steps out.");
  });

  it("leaving from a booth: the street hears who stepped in, then the chime", async () => {
    const w = await seed();
    const sasha = await rider("sasha", w.street);
    const passer = makeStuff(() => new Watcher());
    ContainmentApi.move(passer, w.street);
    const lounger = makeStuff(() => new Watcher());
    ContainmentApi.move(lounger, w.lounge);

    const went = await LocomotionApi.go(sasha as never, w.booth.getEntryExit()!);
    expect(went.ok).toBe(true);
    expect(heard(passer)).toContain("steps into the");
    expect((await ride(sasha, w.console, "lounge")).ok).toBe(true);
    expect(sasha.getContainer()).toBe(w.lounge);
    expect(heard(passer)).toContain("The console chimes.");
    expect(heard(lounger)).toContain("TPA console</thing> chimes, and");
    expect(heard(lounger)).toContain("is standing beside it.");
  });

  it("one at a time: a second body is refused at the door", async () => {
    const w = await seed();
    const sasha = await rider("sasha", w.street);
    const dana = await rider("dana", w.street);
    await LocomotionApi.go(sasha as never, w.booth.getEntryExit()!);
    const second = await LocomotionApi.go(dana as never, w.booth.getEntryExit()!);
    expect(second.ok).toBe(false);
    // Refused by the kernel booth, in the row the TPA booth names (sanitation D12).
    expect(second.refusal?.reason).toBe("/system/tpa/reasons/booth-occupied");
    expect(OCCUPIED_ROW.says).toBe("Someone is in the booth.");
    expect(dana.getContainer()).toBe(w.street);
  });

  it("a booth takes walkers only: a hitched hand truck is refused at its door", async () => {
    const w = await seed();
    const sasha = await rider("sasha", w.street);
    const truck = cart(25, 0.04);
    ContainmentApi.move(truck, w.street);
    sasha.hitch(truck);
    const went = await LocomotionApi.go(sasha as never, w.booth.getEntryExit()!);
    expect(went.ok).toBe(false);
    expect(truck.getContainer()).toBe(w.street);
  });

  it("a shut booth is still walked into and out of, and hides who is inside", async () => {
    const w = await seed();
    w.booth.setOpen(false);
    const sasha = await rider("sasha", w.street);
    expect((await LocomotionApi.go(sasha as never, w.booth.getEntryExit()!)).ok).toBe(true);
    expect(w.street.getContents()).not.toContain(sasha);
    expect((await LocomotionApi.go(sasha as never, w.booth.getExit("out")!)).ok).toBe(true);
    expect(sasha.getContainer()).toBe(w.street);
  });

  it("an inbound traveler takes priority: an idle occupant is shown out first", async () => {
    const w = await seed();
    const dana = await rider("dana", w.street);
    await LocomotionApi.go(dana as never, w.booth.getEntryExit()!);
    const sasha = await rider("sasha", w.lounge);

    expect((await ride(sasha, w.pillar, "market")).ok).toBe(true);
    expect(dana.getContainer()).toBe(w.street);
    // Shown out, she reads the street, not a line about it (W9).
    expect(heard(dana)).not.toContain("door folds open");
    expect(sasha.getContainer()).toBe(w.booth);
  });

  it("show-out runs on the game clock, and cancels when the arrival steps out", async () => {
    const w = await seed();
    const sasha = await rider("sasha", w.lounge);
    await ride(sasha, w.pillar, "market");
    const passer = makeStuff(() => new Watcher());
    ContainmentApi.move(passer, w.street);
    const before = sasha.received.length;
    WorldClockApi.advance(Quantity.of(61, "s"));
    await settle();
    // The ask: the occupant's one line, a warning before the move.
    expect(JSON.stringify(sasha.received.slice(before))).toContain("please step out.");
    expect(sasha.getContainer()).toBe(w.booth);
    WorldClockApi.advance(Quantity.of(60, "s"));
    await settle();
    expect(sasha.getContainer()).toBe(w.street);
    expect(heard(passer)).toContain("chimes twice, and");

    // A second arrival who steps out at once hears no wait at all.
    const dana = await rider("dana", w.lounge);
    await ride(dana, w.pillar, "market");
    await LocomotionApi.go(dana as never, w.booth.getExit("out")!);
    const after = dana.received.length;
    WorldClockApi.advance(Quantity.of(200, "s"));
    await settle();
    expect(JSON.stringify(dana.received.slice(after))).not.toContain("chimes");
  });

  it("a hitched cart rides hitched and pays its own place; carried goods are free", async () => {
    const w = await seed(1);
    const sasha = await rider("sasha", w.lounge);
    const truck = cart(25, 0.04);
    truck.setShortDescription("hand truck");
    ContainmentApi.move(truck, w.lounge);
    ContainmentApi.move(massThing(100), truck);
    sasha.hitch(truck);
    // What she carries rides in her place.
    ContainmentApi.move(massThing(10), sasha as unknown as Stuff & Container);

    const price = await w.pillar.priceRide(sasha as unknown as Stuff, CONSOLE, false);
    expect(price.places.map((p) => p.label)).toEqual(["you", "hand truck"]);
    expect(price.places.map((p) => p.total)).toEqual([100, 100]);
    expect(price.total).toBe(200);
    const board = await w.pillar.renderDepartures(sasha as never);
    expect(board).toMatch(/you ⊙1(\.00)? · hand truck ⊙1/);

    // Arrival into a booth is a separate question; ride to the street's pillar-shaped
    // free console instead: route it to the free-standing lounge pillar back.
    w.console.setKeywords(["market"]);
    const street2 = makeStuffAtPath(() => new Location(), "/world/test/booth/yard");
    ContainmentApi.move(w.console, street2);
    expect((await ride(sasha, w.pillar, "market")).ok).toBe(true);
    expect(sasha.getContainer()).toBe(street2);
    expect(truck.getContainer()).toBe(street2);
    expect(sasha.getHauledCart()).toBe(truck);
    expect(minor("sasha-acct")).toBe(10000 - 200);
  });

  it("an overloaded plate blocks before any charge or move", async () => {
    const w = await seed(1, { plate: 400 });
    const sasha = await rider("sasha", w.lounge);
    const truck = cart(25, 0.04);
    truck.setShortDescription("hand truck");
    ContainmentApi.move(truck, w.lounge);
    ContainmentApi.move(massThing(280), truck);
    sasha.hitch(truck);
    ContainmentApi.move(massThing(40), sasha as unknown as Stuff & Container);

    const out = await ride(sasha, w.pillar, "market");
    expect(out.ok).toBe(false);
    expect(out.reason).toBe("overloaded");
    expect(out.refusal).toBe("The console stays dark: the plate is over its load.");
    expect(sasha.getContainer()).toBe(w.lounge);
    expect(minor("sasha-acct")).toBe(10000);
  });

  it("a cart above the last band will not ride, with no plate stated", async () => {
    const w = await seed(1);
    const sasha = await rider("sasha", w.lounge);
    const truck = cart(25, 0.04);
    ContainmentApi.move(truck, w.lounge);
    ContainmentApi.move(massThing(290), truck);
    sasha.hitch(truck);
    expect((await ride(sasha, w.pillar, "market")).reason).toBe("overloaded");
  });

  it("a ticket covers the rider's place; the cart's place is paid at boarding", async () => {
    const w = await seed(1);
    // The pass does not have the street: she rides on paper.
    const sasha = await rider("sasha", w.lounge, 100, [PILLAR]);
    const realClone = StuffApi.clone.bind(StuffApi);
    vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) =>
      path === TpaPaths.travelTicket ? makeStuffAtPath(() => new TravelTicket(), path) : realClone(path)) as typeof StuffApi.clone);
    const truck = cart(25, 0.04);
    truck.setShortDescription("hand truck");
    ContainmentApi.move(truck, w.lounge);
    sasha.hitch(truck);
    let sold = false;
    await withRootContext(null, "booth.test", async () => {
      ExecutionContextApi.tagActingAuthor(sasha as unknown as Stuff);
      // The ticket is one place — hers — even with a cart hitched.
      sold = (await w.pillar.sellTicket(sasha as unknown as Stuff, CONSOLE, w.pillar)).ok;
    });
    expect(sold).toBe(true);
    expect(minor("sasha-acct")).toBe(10000 - 100);
    const yard = makeStuffAtPath(() => new Location(), "/world/test/booth/yard");
    ContainmentApi.move(w.console, yard);
    // The test body composes no `Carrying`; its contents stand in for what
    // a person presents (the tpa-fare suite's seam).
    vi.spyOn(w.pillar as unknown as { ticketsOn: (t: Stuff) => TravelTicket[] }, "ticketsOn").mockImplementation(
      (t: Stuff) => (t as Stuff & Container).getContents().filter((c): c is TravelTicket => c instanceof TravelTicket),
    );

    expect(await ride(sasha, w.pillar, "market")).toEqual({ ok: true });
    expect(truck.getContainer()).toBe(yard);
    expect(minor("sasha-acct")).toBe(10000 - 200);
  });

  it("the fare's mana is a nominal place's lift; the gate draws the true lift", async () => {
    const lounge = makeStuffAtPath(() => new Location(), LOUNGE);
    const yard = makeStuffAtPath(() => new Location(), "/world/test/booth/yard");
    const gate = makeStuffAtPath(() => new TpaTerminal(), "/world/test/booth/gate");
    gate.setCapacityTau(4000);
    gate.setArmingFloorTau(0);
    gate.applyRoutes([{ to: CONSOLE, label: "Market Street", fee: 0 }]);
    ContainmentApi.move(gate as never, lounge as never);
    // A cell in the bay: the gate resells bought mana at the cell rate.
    const cell = makeStuff(() => new ManaCell());
    cell.setCapacityTau(4000);
    ContainmentApi.move(cell as never, gate as never);
    gate.occupy(cell as never, BATTERY_SLOT);
    const console = makeStuffAtPath(() => new Node(), CONSOLE);
    console.setKeywords(["market"]);
    ContainmentApi.move(console, yard);
    const sasha = await rider("sasha", lounge);
    // 70 kg climbing: 140 τ, so 2 τ a kilo on this hop.
    vi.spyOn(MagicApi, "relocationCost").mockResolvedValue(140);
    vi.mocked(AppApi.setting).mockImplementation((k: string) => {
      if (k === AppSettingKeys.tpaPlacePersonKg) return "80";
      if (k === AppSettingKeys.tpaPlaceFreightBandsKg) return "[300]";
      if (k === AppSettingKeys.tpaManaRateCell || k === AppSettingKeys.tpaManaRateMains) return "0.01";
      return "";
    });
    const alone = await gate.priceRide(sasha as unknown as Stuff, CONSOLE, false);
    // Nobody is weighed: a nominal 80 kg pays 160 τ × ⊙0.01.
    expect(alone.costTau).toBe(140);
    expect(alone.places[0]!.mana).toBe(160);

    const truck = cart(25, 0.04);
    truck.setShortDescription("hand truck");
    ContainmentApi.move(truck, lounge);
    ContainmentApi.move(massThing(100), truck);
    sasha.hitch(truck);
    const both = await gate.priceRide(sasha as unknown as Stuff, CONSOLE, false);
    // The cart's place pays its band (300 kg); the draw is the true 125 kg more.
    expect(both.places[1]!.mana).toBe(600);
    expect(both.costTau).toBeCloseTo(140 + 2 * 125, 6);
  });

  it("a character's first jump ever is told in full, once; then the chime", async () => {
    const w = await seed(0);
    const yard = makeStuffAtPath(() => new Location(), "/world/test/booth/yard");
    ContainmentApi.move(w.console, yard);
    const me = makeStuff(() => new PrimaryAvatar());
    me.setName("Sasha");
    await me.openLine();
    ContainmentApi.move(me as never, w.lounge as never);
    // A bodiless avatar has no hands to hold a card; its line is what the
    // gate reads, so the carrier is stood in at that one read.
    const pass = me.ensureCredential("travel");
    vi.spyOn(me, "presentCredential").mockImplementation((() => pass) as never);
    me.ensureCredential("travel").register(CONSOLE);
    me.ensureCredential("travel").register(PILLAR);
    const said: string[] = [];
    vi.spyOn(me as unknown as { handleMessage: (m: unknown) => void }, "handleMessage").mockImplementation((m) => {
      said.push(JSON.stringify(m));
    });
    const go = async (from: Node, kw: string) =>
      withRootContext(null, "booth.test", async () => {
        ExecutionContextApi.tagActingAuthor(me as unknown as Stuff);
        return from.ride(me as unknown as Stuff, { keyword: kw });
      });
    expect(await go(w.pillar, "market")).toEqual({ ok: true });
    expect(said.join()).toContain("You pull the lever.");
    expect(said.join()).not.toContain("The console chimes.");
    said.length = 0;
    expect((await go(w.console, "lounge")).ok).toBe(true);
    expect(said.join()).not.toContain("You pull the lever.");
    expect(said.join()).not.toContain("The console chimes.");
  });

  it("finding 9 (the pin): a board read by someone not acting shows each fare and no money mark — never `free`", async () => {
    const w = await seed(1);
    const sasha = await rider("sasha", w.lounge);
    // Nobody is acting: the reader's money is not read.
    const board = await w.pillar.renderDepartures(sasha as never);
    const row = board.split("\n")[1] ?? "";
    expect(row).toMatch(/⊙1/);
    expect(row).not.toMatch(/free|✓/);
  });

  it("a console with no housing prices and narrates as before (the regression pin)", async () => {
    const w = await seed(1);
    const yard = makeStuffAtPath(() => new Location(), "/world/test/booth/yard");
    ContainmentApi.move(w.console, yard);
    const sasha = await rider("sasha", w.lounge);
    const price = await w.pillar.priceRide(sasha as unknown as Stuff, CONSOLE, false);
    expect(price.places).toHaveLength(1);
    expect(price.total).toBe(100);
    const board = await w.pillar.renderDepartures(sasha as never);
    expect(board).not.toMatch(/you ⊙/);
    expect((await ride(sasha, w.pillar, "market")).ok).toBe(true);
    expect(sasha.getContainer()).toBe(yard);
  });

  it("⭐ a console brings its street up and stands in its booth there, whether or not the booth lists it", async () => {
    const BOOTH = "/world/test/booth/booth";
    const AT = "/world/test/booth/corner-console";
    for (const listed of [true, false]) {
      StuffApi.clearAll();
      const place = makeStuffAtPath(() => new Location(), STREET);
      const booth = makeStuffAtPath(() => new TpaBooth(), BOOTH);
      const console = makeStuffAtPath(() => new TpaTerminal(), AT);
      console.setSeatIn(STREET);
      console.setBooth(BOOTH);
      // Bringing the street up is what puts its booth out on it.
      vi.spyOn(ContainmentApi, "resolveLanding").mockImplementation((async (ref: string) => {
        expect(ref).toBe(STREET);
        ContainmentApi.move(booth as never, place);
        if (listed) ContainmentApi.move(console as never, booth as never);
        return { container: place };
      }) as never);
      await console.onCreate();
      expect(booth.getContainer()).toBe(place);
      expect(booth.getContents()).toEqual([console]);
      expect(await console.getArrivalRoom()).toBe(booth);
    }
  });

  it("a booth is born with what its row lists, as a stall is", () => {
    expect(MixinApi.hasMixin(TpaBooth as never, Mixins.Props)).toBe(true);
  });

  it("⭐ the map learns the stop, by the name on the board, and nothing of the room behind it", async () => {
    const w = await seed();
    expect(await w.pillar.publishedStops()).toEqual([{ nodePath: CONSOLE, label: "Market Street" }]);
  });

  void ({} as FastTravel);
});
