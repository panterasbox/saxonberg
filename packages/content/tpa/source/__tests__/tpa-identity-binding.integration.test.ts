/**
 * TPA identity-binding — the headline security regression. Travel
 * **authorization** (the registered-node set) lives on the traveler's LINE
 * — the character's own credentials (the Exchange build) — never on a carried, transferable
 * `TravelCard`. The card is a carrier: it shows its BEARER's line to a
 * terminal and holds nothing, so a card handed to another player rides on
 * their clearance, never yours.
 *
 * Also covers: `tpa register` writes the line (the card holds nothing); a card or
 * an implant each satisfies the carrier gate, and nothing at all is refused
 * `travel-no-carrier`; out-of-service departure gates refuse the ride.
 */

import "@saxonberg/server/test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import TpaRegisterController from "../idea/cmd/tpa/TpaRegisterController";
import TravelCard from "../thing/TravelCard";
import AetherImplant from "@saxonberg/server/mud/platform/thing/AetherImplant";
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
import { Agent } from "@saxonberg/server/mud/lib/stuff/Agent";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { MixinApi } from "@saxonberg/server/mud/api/mixin";
import { AccessApi } from "@saxonberg/server/mud/api/access";
import { ContainmentApi } from "@saxonberg/server/mud/api/containment";
import { AppSettings } from "@saxonberg/server/mud/lib/config/AppSettings";
import { CommandDefinition } from "@saxonberg/server/mud/lib/command/CommandDefinition";
import {
  CommandApi,
  type CommandContext,
  type CommandModel,
} from "@saxonberg/server/mud/api/command";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";
import type { Container } from "@saxonberg/server/mud/lib/spatial/Container";
import type { FastTravel } from "../lib/FastTravel";
import { makeStuff } from "@saxonberg/server/mud/lib/security/__tests__/test-setup";
import { installStore, type Doc } from "@saxonberg/server/mud/lib/persistence/__tests__/backend-store";
import TemplateApplier from "@saxonberg/server/mud/platform/idea/TemplateApplier";
import { TestHarnessApi } from "@saxonberg/server/mud/api/test-harness";

const PH = TemplateApplier.templatePath;
const D_ROOM = "/world/test/d-room";
const R_ROOM = "/world/test/r-room";
const OFF_ROOM = "/world/test/off-room";
const DEPART = "/world/test/depart"; // operational departure gate
const OFF_GATE = "/world/test/depart-off"; // out-of-service departure gate
const ARRIVE = "/world/test/arrive"; // restricted destination (arrival-capable)

// A traveler with a line, who carries inventory, moves, gives + receives
// commands.
class Traveler extends HasLineMixin(AetherHostMixin(CredentialWalletMixin(AetherMixin(
  MobileMixin(
    SensorMixin(
      CommandGiverMixin(ContainerMixin(ContainableMixin(NamedMixin(Agent)))),
    ),
  ),
)))) {
  static _mixinName = "Traveler";
}

/** Somebody who is not a player: a traveler with no line of their own. */
class Carter extends MobileMixin(SensorMixin(CommandGiverMixin(ContainerMixin(ContainableMixin(NamedMixin(Agent)))))) {
  static _mixinName = "Carter";
}

const docs: Doc[] = [
  { path: PH, class: PH, data: {} },
  { path: D_ROOM, class: "/platform/place/Void", data: { shortDescription: "the departure hall" } },
  { path: R_ROOM, class: "/platform/place/Void", data: { shortDescription: "the arrival hall" } },
  { path: OFF_ROOM, class: "/platform/place/Void", data: { shortDescription: "the shuttered hall" } },
  {
    path: DEPART,
    class: "/system/tpa/thing/TpaTerminal",
    data: {
      seatIn: D_ROOM,
      shortDescription: "a Teleport Authority terminal",
      keywords: ["arrive"],
      directionality: "departure",
      status: "operational",
      routes: [{ to: ARRIVE }],
    },
  },
  {
    path: OFF_GATE,
    class: "/system/tpa/thing/TpaTerminal",
    data: {
      seatIn: OFF_ROOM,
      shortDescription: "a Teleport Authority terminal",
      keywords: ["arrive"],
      directionality: "departure",
      status: "out-of-service",
      routes: [{ to: ARRIVE }],
    },
  },
  {
    path: ARRIVE,
    class: "/system/tpa/thing/TpaTerminal",
    data: {
      seatIn: R_ROOM,
      shortDescription: "a Teleport Authority terminal",
      keywords: ["arrive"],
      directionality: "both",
      status: "operational",
      routes: [{ to: DEPART }],
    },
  },
];

function stub(verb: string): CommandDefinition {
  return CommandDefinition.fromYaml(
    `verbs: [${verb}]\ncontroller: NoopController\ndescription: stub\n`,
    "<test>",
  );
}

function ctx(
  giver: Stuff,
  location: Stuff | null,
  verb: string,
  source?: Stuff,
): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: giver as never,
    location: location as never,
    commandSource: source as never,
    commandText: verb,
    executionId: "test",
    commandId: "test",
    verb,
    command: stub(verb),
  });
}

function registerCtl(): TpaRegisterController {
  return makeStuff(() => new TpaRegisterController());
}
/**
 * ⭐ Drive the NODE, not the verb. Since the TPA reform's correction the
 * `teleport` verb is the kernel's, and identity-bound clearance is a
 * rule of the NETWORK — so it is asserted against
 * `FastTravelMixin.ride()`, the `TravelNode` shape the kernel calls.
 * The outcome is folded into the context so the assertions are
 * unchanged.
 */
async function rideFrom(
  t: Stuff,
  c: CommandContext,
  from: string = DEPART,
): Promise<void> {
  const node = StuffApi.findByTemplatePath<Stuff & FastTravel>(from)!;
  const out = await node.ride(t, { keyword: "arrive" });
  if (!out.ok) {
    c.note({
      kind: "controller-rejected",
      reason: out.reason ?? "unspecified",
      detail: out.refusal ?? "",
    } as never);
  }
}

/** A traveler with a line (their own credentials) — and no carrier yet. */
async function makeTraveler(name: string): Promise<Traveler> {
  const t = makeStuff(() => {
    const a = new Traveler();
    a.setName(name);
    return a;
  });
  await t.openLine();
  return t;
}

/** A travel card, carried by `t`. */
function giveCard(t: Traveler): TravelCard {
  const card = makeStuff(() => new TravelCard());
  card.setManifestsAs("none");
  ContainmentApi.move(card, t);
  return card;
}

/** The travel credential on `t`'s line. */
function lineTravel(t: Traveler) {
  return t.getCredential("travel")!;
}

/**
 * The ride model. ⭐ A BARE `teleport` no longer rides — since the TPA
 * reform's fork reorder (P12/AC15) it reads the departures board, for
 * everyone, before any clearance check. A ride names its stop.
 */
describe("TPA identity binding (integration)", () => {
  beforeEach(async () => {
    StuffApi.clearAll();
    installStore(docs);
    await AppSettings.warm();
    // Force the unprivileged TPA fork: with no AccessRegistry stood up,
    // AccessLogic fail-opens isWizard→true (bootstrap safety), which would
    // otherwise divert these plain travelers to the self-powered fork.
    vi.spyOn(AccessApi, "isWizard").mockResolvedValue(false);
    // Plain travelers hold nothing: no self-powered hop, the TPA it is.
    vi.spyOn(AccessApi, "heldExtents").mockResolvedValue([]);
  });
  afterEach(() => {
    AppSettings._resetForTesting();
    vi.restoreAllMocks();
  });

  it("tpa register writes the line, and the carried card holds nothing", async () => {
    const a = await makeTraveler("alice");
    const card = giveCard(a);

    const arrive = await StuffApi.singleton<Stuff & FastTravel>(ARRIVE);
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => registerCtl().execute({} as CommandModel, ctx$)))(ctx(a, null, "register", arrive as unknown as Stuff));

    expect(lineTravel(a).isRegistered(ARRIVE)).toBe(true);
    // The card is a carrier, not a store: there is nothing on it to load.
    expect(MixinApi.isCredentialWallet(card)).toBe(false);
  });

  it("a card handed to another player rides on THEIR clearance (headline)", async () => {
    const a = await makeTraveler("alice");
    const b = await makeTraveler("bob");

    // A registers the restricted destination on their line — shown by A's
    // card (a pass is the line shown by something carried; first-hour D11).
    const card = giveCard(a);
    const arrive = await StuffApi.singleton<Stuff & FastTravel>(ARRIVE);
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => registerCtl().execute({} as CommandModel, ctx$)))(ctx(a, null, "register", arrive as unknown as Stuff));

    // A's card, handed to B.
    ContainmentApi.move(card, b);

    const dRoom = await StuffApi.singleton<Stuff & Container>(D_ROOM);
    await StuffApi.singleton(DEPART); // seat the gate into the room
    ContainmentApi.move(a, dRoom);
    ContainmentApi.move(b, dRoom);

    // B rides on B's line: not registered.
    const cb = ctx(b, dRoom, "teleport");
    await rideFrom(b, cb);
    expect(b.getContainer()).toBe(dRoom);
    expect(cb.getNotes().some((n) => n.kind === "controller-rejected" && n.reason === "not-registered")).toBe(true);

    // A, with nothing that shows the line now, is refused for want of a carrier…
    const ca = ctx(a, dRoom, "teleport");
    await rideFrom(a, ca);
    expect(a.getContainer()).toBe(dRoom);
    expect(ca.getNotes().some((n) => n.kind === "controller-rejected" && n.reason === "travel-no-carrier")).toBe(true);

    // …and with a fresh card from the window, A's clearance rides.
    giveCard(a);
    await rideFrom(a, ctx(a, dRoom, "teleport"));
    const rRoom = await StuffApi.singleton<Stuff & Container>(R_ROOM);
    expect(a.getContainer()).toBe(rRoom);
  });

  it("⭐ somebody with no line, as nobody but a player has one, rides on the card they bear, and not without it", async () => {
    const carter = makeStuff(() => new Carter());
    const dRoom = await StuffApi.singleton<Stuff & Container>(D_ROOM);
    await StuffApi.singleton(DEPART);
    ContainmentApi.move(carter, dRoom);
    const none = ctx(carter, dRoom, "teleport");
    await rideFrom(carter, none);
    expect(none.getNotes()).toMatchObject([{ kind: "controller-rejected", reason: "travel-no-carrier" }]);
    ContainmentApi.move(makeStuff(() => new TravelCard()), carter);
    await rideFrom(carter, ctx(carter, dRoom, "teleport"));
    expect(carter.getContainer()).toBe(await StuffApi.singleton(R_ROOM));
  });

  it("a card or an implant each shows the line to the terminal", async () => {
    const cardOnly = await makeTraveler("carol");
    const implantOnly = await makeTraveler("dave");
    giveCard(cardOnly);
    ContainmentApi.move(makeStuff(() => new AetherImplant()), implantOnly);

    const arrive = await StuffApi.singleton<Stuff & FastTravel>(ARRIVE);
    for (const t of [cardOnly, implantOnly]) {
      await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => registerCtl().execute({} as CommandModel, ctx$)))(ctx(t, null, "register", arrive as unknown as Stuff));
    }

    const dRoom = await StuffApi.singleton<Stuff & Container>(D_ROOM);
    await StuffApi.singleton(DEPART);
    const rRoom = await StuffApi.singleton<Stuff & Container>(R_ROOM);
    for (const t of [cardOnly, implantOnly]) {
      ContainmentApi.move(t, dRoom);
      await rideFrom(t, ctx(t, dRoom, "teleport"));
      expect(t.getContainer()).toBe(rRoom);
    }
  });

  it("an out-of-service departure gate refuses the ride", async () => {
    const a = await makeTraveler("erin");
    giveCard(a);
    // Register R so clearance is not the reason for refusal.
    const arrive = await StuffApi.singleton<Stuff & FastTravel>(ARRIVE);
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => registerCtl().execute({} as CommandModel, ctx$)))(ctx(a, null, "register", arrive as unknown as Stuff));

    const offRoom = await StuffApi.singleton<Stuff & Container>(OFF_ROOM);
    await StuffApi.singleton(OFF_GATE);
    ContainmentApi.move(a, offRoom);

    const c = ctx(a, offRoom, "teleport");
    // ⚠ Ride the OUT-OF-SERVICE gate, which is the subject here.
    await rideFrom(c.commandGiver as Stuff, c, OFF_GATE);
    expect(a.getContainer()).toBe(offRoom); // refused, not moved
    expect(c.getNotes().some((n) => n.kind === "controller-rejected" && n.reason === "out-of-service")).toBe(true);
  });

  // ⭐ The departures board is the PROSE arm of a display, and prose off
  // a screen is read per reader — never pushed. It shipped as a `card`
  // projected to everyone who could see the terminal, which meant the
  // whole room got the board annotated against whichever traveler last
  // touched it: wrong for everyone else, and nobody else's business.
  it("the board reads per reader, and driving it puts nothing on the screen", async () => {
    const registered = await makeTraveler("gina");
    const stranger = await makeTraveler("hank");
    giveCard(registered);
    giveCard(stranger);

    const arrive = await StuffApi.singleton<Stuff & FastTravel>(ARRIVE);
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => registerCtl().execute({} as CommandModel, ctx$)))(ctx(registered, null, "register", arrive as unknown as Stuff));

    const dRoom = await StuffApi.singleton<Stuff & Container>(D_ROOM);
    const gate = await StuffApi.singleton<Stuff & FastTravel>(DEPART);
    ContainmentApi.move(registered, dRoom);
    ContainmentApi.move(stranger, dRoom);

    if (!MixinApi.isDisplay(gate)) throw new Error("the gate is a display");
    const mine = (await gate.readScreen(registered as unknown as Stuff))?.toString();
    const theirs = (await gate.readScreen(stranger as unknown as Stuff))?.toString();
    expect(mine).toContain("Departures");
    expect(theirs).toContain("Departures");
    expect(mine).not.toContain("✗ not yet");
    expect(theirs).toContain("✗ not yet — reach it once on foot, or ride on a ticket");

    // And reading it leaves the screen dark: the board is COMPUTED, so
    // there is no shared payload for a bystander to inherit.
    await rideFrom(ctx(stranger, dRoom, "teleport").commandGiver as Stuff, ctx(stranger, dRoom, "teleport"));
    expect(gate.getShowing()).toBeNull();
  });
});
