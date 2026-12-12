/**
 * ⭐ The TPA booth (alpha-places W2, D1–D10) — stood from rows: the pack's
 * own `booth` and `console` kinds, and two booths whose short rows extend
 * them, each seated on its own street, with a departure gate in a hall.
 *
 * - The console seats IN its booth (a singleton), the booth on its street;
 *   a ride lands inside the booth, and the booth is lit by its tube.
 * - The first ride a body ever takes reads the full line, once; every ride
 *   after reads nothing about the jump (W9) — the booth's look says it.
 * - What the street reads: *X steps into the TPA booth.*, then the chime
 *   when they ride; *The console in the TPA booth chimes, and X steps out.*
 *   for an arrival walking out.
 * - One at a time: a walker is refused while a body is inside; an arrival
 *   shows the occupant out first, and that does not count.
 * - The clocks are the game clock: the ask, then the show-out, counted.
 * - Three counted show-outs in a game day list the body at EVERY booth;
 *   the term lifts it, with nothing scheduled.
 */

import "@saxonberg/server/test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { parse } from "yaml";
import TpaTerminal from "../thing/TpaTerminal";
import TpaBooth from "../thing/TpaBooth";
import TravelCard from "../thing/TravelCard";
import BoothList from "../idea/BoothList";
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
import { EnvironmentMixin } from "@saxonberg/server/mud/lib/shell/Environment";
import { Agent } from "@saxonberg/server/mud/lib/stuff/Agent";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { MagicApi } from "@saxonberg/server/mud/api/magic";
import { DocumentApi } from "@saxonberg/server/mud/api/document";
import { ContainmentApi } from "@saxonberg/server/mud/api/containment";
import { WorldClockApi } from "@saxonberg/server/mud/api/worldclock";
import { AppApi } from "@saxonberg/server/mud/api/app";
import { makeStuff, stampIdentityPathForTest } from "@saxonberg/server/mud/lib/security/__tests__/test-setup";
import { installStore, type Doc } from "@saxonberg/server/mud/lib/persistence/__tests__/backend-store";
import { installV1QuantityMarshallers } from "@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";
import type Exit from "@saxonberg/server/mud/lib/boundary/Exit";
import type { MessageFrame } from "@saxonberg/types";

const HALL = "/world/test/booth/place/hall";
const STREET = "/world/test/booth/place/corner";
const SQUARE = "/world/test/booth/place/square";
const DEPART = "/world/test/booth/thing/gate";
const BOOTH = "/world/test/booth/thing/booth";
const CONSOLE = "/world/test/booth/thing/console";
const BOOTH2 = "/world/test/booth/thing/square-booth";
const CONSOLE2 = "/world/test/booth/thing/square-console";

const FIRST_JUMP =
  "You pull the lever. Something in the cabinet hisses, the glass tube flares white, a chime rings out, and for a heartbeat nothing moves.";
const CHIME = "The console chimes.";
const ASK = "The console chimes twice: please step out.";
const SHOWN_OUT = "The console chimes twice and the door folds open.";

/** Game seconds → the injected real clock's milliseconds (12 game s per real s). */
const realMs = (gameS: number): number => (gameS / WorldClockApi.getScale()) * 1000;

/** The pack's own row at `path`, read off its content tree. */
function packRow(path: string): Doc {
  const file = fileURLToPath(new URL(`../../content${path}.yaml`, import.meta.url));
  return { path, ...(parse(readFileSync(file, "utf8")) as Record<string, unknown>) } as Doc;
}

const rows = (): Doc[] => [
  packRow("/system/tpa/thing/booth"),
  packRow("/system/tpa/thing/kind/terminal"),
  packRow("/system/tpa/thing/console"),
  packRow("/system/tpa/thing/booth-tube"),
  packRow("/system/tpa/idea/booth-list"),
  { path: HALL, class: "/platform/place/Room", data: { shortDescription: "the hall" } },
  { path: STREET, class: "/platform/place/Room", data: { shortDescription: "the corner" } },
  { path: SQUARE, class: "/platform/place/Room", data: { shortDescription: "the square" } },
  {
    path: DEPART,
    class: "/system/tpa/thing/TpaTerminal",
    data: {
      seatIn: HALL,
      keywords: ["hall"],
      boardLabel: "The Hall",
      directionality: "both",
      armingFloorTau: 0,
      routes: [{ to: CONSOLE }, { to: CONSOLE2 }],
    },
  },
  { path: BOOTH, extends: "/system/tpa/thing/booth", data: { seatIn: STREET } } as unknown as Doc,
  {
    path: CONSOLE,
    extends: "/system/tpa/thing/console",
    data: { seatIn: BOOTH, keywords: ["corner"], boardLabel: "The Corner", armingFloorTau: 0, routes: [{ to: DEPART }] },
  } as unknown as Doc,
  { path: BOOTH2, extends: "/system/tpa/thing/booth", data: { seatIn: SQUARE } } as unknown as Doc,
  {
    path: CONSOLE2,
    extends: "/system/tpa/thing/console",
    data: { seatIn: BOOTH2, keywords: ["square"], boardLabel: "The Square", armingFloorTau: 0, routes: [{ to: DEPART }] },
  } as unknown as Doc,
];

class Traveller extends HasLineMixin(AetherHostMixin(CredentialWalletMixin(AetherMixin(
  EnvironmentMixin(
    MobileMixin(
      SensorMixin(
        CommandGiverMixin(ContainerMixin(ContainableMixin(NamedMixin(Agent)))),
      ),
    ),
  ),
)))) {
  static _mixinName = "Traveller";
  received: MessageFrame[] = [];
  protected override handleMessage(frame: MessageFrame): void {
    this.received.push(frame);
  }
  /** What this body has read, tags stripped, and forget it. */
  heard(): string[] {
    const out = this.received.map((f) => (f.body ?? "").replace(/<[^>]+>/g, ""));
    this.received = [];
    return out;
  }
}

let seq = 0;
async function traveller(name: string, at: Stuff): Promise<Traveller> {
  const t = makeStuff(() => {
    const a = new Traveller();
    a.setName(name);
    return a;
  });
  stampIdentityPathForTest(t, `/platform/agent/Avatar/booth-test-${++seq}`);
  await t.openLine();
  const card = makeStuff(() => new TravelCard());
  card.setManifestsAs("none");
  ContainmentApi.move(card, t as never);
  for (const stop of [CONSOLE, CONSOLE2, DEPART]) t.ensureCredential("travel").register(stop);
  ContainmentApi.move(t as never, at as never);
  t.heard();
  return t;
}

async function settle(): Promise<void> {
  for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
}

interface World {
  hall: Stuff;
  street: Stuff;
  depart: TpaTerminal;
  booth: TpaBooth;
  console: TpaTerminal;
  booth2: TpaBooth;
}

async function stand(): Promise<World> {
  const console = await StuffApi.singleton<TpaTerminal>(CONSOLE);
  await StuffApi.singleton<TpaTerminal>(CONSOLE2);
  const depart = await StuffApi.singleton<TpaTerminal>(DEPART);
  return {
    hall: StuffApi.findByTemplatePath<Stuff>(HALL)!,
    street: StuffApi.findByTemplatePath<Stuff>(STREET)!,
    depart,
    booth: StuffApi.findByTemplatePath<TpaBooth>(BOOTH)!,
    console,
    booth2: StuffApi.findByTemplatePath<TpaBooth>(BOOTH2)!,
  };
}

async function rideTo(t: Traveller, from: TpaTerminal, stop: string): Promise<void> {
  const out = await from.ride(t as unknown as Stuff, { keyword: stop });
  expect(out.ok, JSON.stringify(out)).toBe(true);
}

describe("the TPA booth", () => {
  beforeEach(async () => {
    StuffApi.clearAll();
    installStore(rows());
    installV1QuantityMarshallers();
    // The list's kind, as the pack declares it — a register-filed kind.
    const kinds = DocumentApi.kinds();
    const kindPath = "/system/tpa/kinds/tpa-booth-list";
    const kindFile = fileURLToPath(new URL("../../content/kinds/tpa-booth-list.yaml", import.meta.url));
    kinds.remember(kindPath, kinds.parse(parse(readFileSync(kindFile, "utf8")) as Record<string, unknown>, kindPath));
    WorldClockApi._resetForTesting();
    WorldClockApi._setNowProviderForTesting(() => 100_000);
    vi.spyOn(AppApi, "setting").mockImplementation(() => "");
    vi.spyOn(MagicApi, "relocationCost").mockResolvedValue(10);
  });
  afterEach(() => {
    WorldClockApi._resetForTesting();
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it("stands from two short rows: the console in its booth, the booth on its corner, lit", async () => {
    const w = await stand();
    expect(w.console.getContainer()).toBe(w.booth);
    expect(w.booth.getContainer()).toBe(w.street);
    expect(await w.console.getArrivalRoom()).toBe(w.booth);
    expect(await w.console.getDestinationLabel()).toBe("The Corner");
    expect(w.booth.isOpen()).toBe(false);
    expect(w.booth.getFixtures().some((f) => (f as unknown as Stuff).getTemplatePath() === "/system/tpa/thing/booth-tube")).toBe(true);
    expect(w.booth.getAskAfterS()).toBe(120);
    expect(w.booth.getShowOutAfterS()).toBe(360);
    expect(w.booth.getListAfter()).toBe(3);
    expect(w.booth.getListTermS()).toBe(86_400);
  });

  it("the first ride reads the full line, once; every ride after, nothing — and never the out-and-in pair", async () => {
    const w = await stand();
    const sasha = await traveller("Sasha", w.hall);
    await rideTo(sasha, w.depart, "corner");
    expect(sasha.getContainer()).toBe(w.booth);
    const first = sasha.heard();
    expect(first).toContain(FIRST_JUMP);
    expect(first.join("\n")).not.toMatch(/dissolves|materialize|The console chimes\.$/m);

    await rideTo(sasha, w.console, "hall");
    const second = sasha.heard();
    // ⭐ W9: the rider is told nothing about having moved — the look says it.
    expect(second).not.toContain(CHIME);
    expect(second.join("\n")).not.toMatch(/You pull the lever|dissolves|materialize|is gone|suddenly here/);
  });

  it("what the corner reads: steps in, the chime as they ride; the arrival stepping out", async () => {
    const w = await stand();
    const sasha = await traveller("Sasha", w.hall);
    const bystander = await traveller("Wren", w.street);
    await rideTo(sasha, w.depart, "corner");
    // The arrival is marked: the way out says the console chimes.
    const out = w.booth.getExit("out") as Exit;
    expect(out.getMessageIn()).toBe("The console in the <thing>TPA booth</thing> chimes, and {{ mover }} steps out.");
    expect(w.booth.getEntryExit()?.getMessageOut()).toBe("{{ mover }} steps into the <thing>TPA booth</thing>.");

    bystander.heard();
    await rideTo(sasha, w.console, "hall");
    expect(bystander.heard()).toContain(CHIME);
    // Gone, and the way out is the shipped sentence again.
    expect(out.getMessageIn()).toBe("{{ mover }} emerges from the <thing>TPA booth</thing>.");
  });

  it("one at a time: a walker is refused; an arrival shows the occupant out first, uncounted", async () => {
    const w = await stand();
    const y = await traveller("Yan", w.street);
    ContainmentApi.move(y as never, w.booth as never); // walked in
    const walker = await traveller("Wren", w.street);
    const veto = w.booth.canEnter(walker as never, w.booth.getEntryExit()!);
    expect(veto.ok).toBe(false);
    expect(!veto.ok && veto.reason === undefined && veto.refusal.reason).toBe("/system/tpa/reasons/booth-occupied");

    const z = await traveller("Zia", w.hall);
    walker.heard();
    await rideTo(z, w.depart, "corner");
    expect(z.getContainer()).toBe(w.booth);
    expect(y.getContainer()).toBe(w.street);
    // ⭐ W9: the one shown out reads no line about it; the street reads the booth's.
    expect(y.heard()).not.toContain(SHOWN_OUT);
    expect(walker.heard()).toContain("The console in the TPA booth chimes twice, and Yan steps out.");
    await settle();
    expect(w.booth.listedUntil(y as unknown as Stuff)).toBeNull();
    const filed = await DocumentApi.read("/system/tpa/records/booth-list");
    expect(filed).toBeNull();
  });

  it("the clocks are the game clock: asked at two minutes, shown out at six, and that one counts", async () => {
    const w = await stand();
    const x = await traveller("Xan", w.hall);
    await rideTo(x, w.depart, "corner");
    x.heard();
    WorldClockApi._advanceForTesting(realMs(121));
    expect(x.heard()).toContain(ASK);
    expect(x.getContainer()).toBe(w.booth);
    WorldClockApi._advanceForTesting(realMs(240));
    expect(x.getContainer()).toBe(w.street);
    expect(x.heard()).not.toContain(SHOWN_OUT);
    await settle();
    // Filed by the Authority's register, from inside a clock callback.
    const filed = await DocumentApi.read("/system/tpa/records/booth-list");
    expect(filed?.getKind()).toBe("tpa-booth-list");
    const marks = filed?.getData().marks as { subject: string }[];
    expect(marks.map((m) => m.subject)).toEqual([x.getIdentityPath()]);
  });

  it("three counted show-outs in a game day list the body at every booth; the term lifts it", async () => {
    const w = await stand();
    const x = await traveller("Xan", w.hall);
    for (let i = 0; i < 3; i++) {
      await rideTo(x, w.depart, "corner");
      WorldClockApi._advanceForTesting(realMs(361));
      expect(x.getContainer()).toBe(w.street);
      await settle();
      ContainmentApi.move(x as never, w.hall as never);
    }
    const list = await BoothList.get();
    const nowS = WorldClockApi.getNow().rawValue();
    expect(list.listedUntil(x.getIdentityPath()!, nowS, 3, 86_400)).not.toBeNull();
    // Listed at the OTHER booth too: it is the Authority's list.
    const veto = w.booth2.canEnter(x as never, w.booth2.getEntryExit()!);
    expect(!veto.ok && veto.reason === undefined && veto.refusal.reason).toBe("/system/tpa/reasons/booth-listed");
    // An arrival is still never refused.
    await rideTo(x, w.depart, "square");
    expect(x.getContainer()).toBe(w.booth2);
    ContainmentApi.move(x as never, w.hall as never);
    // A game day on, nothing scheduled: it has lifted on read.
    WorldClockApi._advanceForTesting(realMs(86_400));
    expect(w.booth2.canEnter(x as never, w.booth2.getEntryExit()!).ok).toBe(true);
  });

  it("the rule binds any body, and things carried in are not bodies", async () => {
    const w = await stand();
    const card = makeStuff(() => new TravelCard());
    ContainmentApi.move(card as never, w.booth as never);
    const walker = await traveller("Wren", w.street);
    expect(w.booth.canEnter(walker as never, w.booth.getEntryExit()!).ok).toBe(true);
  });

  it("the surface's words are the reasons rows'", () => {
    const says = (code: string): string =>
      (parse(readFileSync(fileURLToPath(new URL(`../../content/reasons/${code}.yaml`, import.meta.url)), "utf8")) as { says: string }).says;
    expect(says("booth-occupied")).toBe("The booth is occupied.");
    expect(says("booth-listed")).toBe(
      "The booth's door stays shut. The console's tube is dark to you for a while — you have kept the booth too long too often.",
    );
  });
});
