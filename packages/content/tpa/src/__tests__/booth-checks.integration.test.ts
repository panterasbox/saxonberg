/**
 * ⭐ The four questions the booth stands on (alpha-places W0, checks 1–3
 * and the two risks) — asked BEFORE the booth was built, against a
 * stand-in vessel with exactly the booth's composition, so each answer is
 * about the shipped substrate and not about the booth's own code.
 *
 * 1. A `TpaTerminal` standing inside a singleton vessel names that vessel
 *    as its arrival room, and a rider lands INSIDE it.
 * 2. From inside, `~reachable` finds the console (the kernel `teleport`
 *    verb's own search) and the console is on the rider's `peers` stack,
 *    which is how `tpa` is afforded.
 * 3. ⚠ A Thing acting in a world-clock callback may NOT `DocumentApi.save`
 *    under `/system/tpa/records/`: nobody is acting, and the ordinary gate
 *    admits a person who holds title, never an object. The shipped way to
 *    keep a book about somebody else is a REGISTER (`RegistrarMixin` +
 *    `DocumentApi.saveToRegister`) — the booth's list files through one
 *    (`TpaBooth.integration.test.ts`).
 * 4. `go`'s scope `~reachable:[class.ExitableVessel]` matches a subclass,
 *    and a mana main is found by its path wherever it stands.
 */

import "@saxonberg/server/test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import TpaTerminal from "../thing/TpaTerminal";
import TravelCard from "../thing/TravelCard";
import ManaMain from "@saxonberg/content-arcana/src/thing/ManaMain";
import ExitableVessel from "@saxonberg/server/mud/lib/boundary/ExitableVessel";
import { SingletonMixin } from "@saxonberg/server/mud/lib/stuff/Singleton";
import { FixtureMixin } from "@saxonberg/server/mud/lib/stuff/Fixture";
import { SealableMixin } from "@saxonberg/server/mud/lib/spatial/Sealable";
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
import Place from "@saxonberg/server/mud/platform/place/Room";
import { Agent } from "@saxonberg/server/mud/lib/stuff/Agent";
import { Refusal } from "@saxonberg/server/mud/lib/errors";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { MqlApi } from "@saxonberg/server/mud/api/mql";
import { MagicApi } from "@saxonberg/server/mud/api/magic";
import { DocumentApi } from "@saxonberg/server/mud/api/document";
import { ContainmentApi } from "@saxonberg/server/mud/api/containment";
import { WorldClockApi } from "@saxonberg/server/mud/api/worldclock";
import { AppApi } from "@saxonberg/server/mud/api/app";
import {
  makeStuff,
  makeStuffAtPath,
  makeStuffAtPathAsync,
  seedKernelContentStore,
} from "@saxonberg/server/mud/lib/security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";

const STREET = "/world/test/booth/street";
const BOOTH = "/world/test/booth/booth";
const HALL = "/world/test/booth/hall";
const DEPART = "/world/test/booth/depart";
const CONSOLE = "/world/test/booth/console";
const MAIN = "/world/test/booth/main";

/** The booth's composition, before the booth: a singleton, seated, sealable vessel. */
class StandInBooth extends SingletonMixin(FixtureMixin(SealableMixin(ExitableVessel))) {}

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
}

async function traveller(name: string): Promise<Traveller> {
  const t = makeStuff(() => {
    const a = new Traveller();
    a.setName(name);
    return a;
  });
  await t.openLine();
  const card = makeStuff(() => new TravelCard());
  card.setManifestsAs("none");
  ContainmentApi.move(card, t as never);
  t.ensureCredential("travel").register(CONSOLE);
  return t;
}

/** A hall with a departure gate, and a street with a booth holding a console. */
async function standBooth(): Promise<{
  hall: Place;
  street: Place;
  booth: StandInBooth;
  depart: TpaTerminal;
  console: TpaTerminal;
}> {
  const hall = makeStuffAtPath(() => new Place(), HALL);
  const street = makeStuffAtPath(() => new Place(), STREET);
  const booth = await makeStuffAtPathAsync(() => new StandInBooth(), BOOTH);
  booth.setOpen(false);
  ContainmentApi.move(booth as never, street as never);

  const depart = makeStuffAtPath(() => new TpaTerminal(), DEPART);
  depart.setDirectionality("departure");
  depart.setCapacityTau(4000);
  depart.setArmingFloorTau(0);
  depart.standbyWatts = 0;
  depart.applyRoutes([{ to: CONSOLE, fee: 0 }]);
  ContainmentApi.move(depart as never, hall as never);

  const console = makeStuffAtPath(() => new TpaTerminal(), CONSOLE);
  console.setDirectionality("both");
  console.setKeywords(["street"]);
  console.setBoardLabel("The Street");
  ContainmentApi.move(console as never, booth as never);
  return { hall, street, booth, depart, console };
}

describe("W0 — the booth's substrate, before the booth", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    StuffApi.clearAll();
    seedKernelContentStore();
    WorldClockApi._resetForTesting();
    WorldClockApi._setNowProviderForTesting(() => 100_000);
    vi.spyOn(AppApi, "setting").mockImplementation(() => "");
    vi.spyOn(MagicApi, "relocationCost").mockResolvedValue(100);
  });
  afterEach(() => {
    WorldClockApi._resetForTesting();
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it("1 — a console in a singleton vessel arrives riders INSIDE the vessel", async () => {
    const { hall, booth, depart, console } = await standBooth();
    expect(await console.getArrivalRoom()).toBe(booth);
    // A vessel has no address, so the board's name for the stop must be
    // authored (the booth's console row carries `boardLabel`).
    expect(await console.getDestinationLabel()).toBe("The Street");

    const t = await traveller("sasha");
    ContainmentApi.move(t as never, hall as never);
    const out = await depart.ride(t as unknown as Stuff, { keyword: "street" });
    expect(out.ok).toBe(true);
    expect(t.getContainer()).toBe(booth);
  });

  it("2 — from inside, `~reachable` finds the console, and it affords `tpa`", async () => {
    const { booth, console } = await standBooth();
    const t = await traveller("sasha");
    ContainmentApi.move(t as never, booth as never);
    const reach = MqlApi.resolveMany("~reachable", {
      commandGiver: t,
      scope: "~reachable",
    }).stuff;
    expect(reach).toContain(console);
    // `tpa` rides the console's `peers` contribution: a console standing
    // where the rider stands is on the rider's peers stack.
    expect(t.getCommandSources("peers")).toContain(console);
    expect(
      (TpaTerminal.commandContributions.peers ?? []).some((v) => v.endsWith("cmd/tpa/tpa.yaml")),
    ).toBe(true);
  });

  it("3 — ⚠ a thing in a world-clock callback cannot `DocumentApi.save` the Authority's records", async () => {
    let attempt: Promise<unknown> | null = null;
    WorldClockApi.after("1 second", () => {
      attempt = DocumentApi.save("/system/tpa/records/booth-list", "tpa-booth-list", { marks: [] });
    });
    WorldClockApi._advanceForTesting(10_000);
    expect(attempt).not.toBeNull();
    // Nobody is acting in a clock callback, and the ordinary gate admits
    // a PERSON holding title over the path — never an object. The list
    // files through a register instead (`RegistrarMixin`).
    const refused = await (attempt as unknown as Promise<unknown>).then(
      () => null,
      (err: unknown) => err,
    );
    expect(refused).toBeInstanceOf(Refusal);
    expect((refused as Refusal).reason).toBe("document-access-denied");
  });

  it("4a — `go`'s scope `[class.ExitableVessel]` matches a subclass", async () => {
    const { street, booth } = await standBooth();
    const t = await traveller("sasha");
    ContainmentApi.move(t as never, street as never);
    const found = MqlApi.resolveMany("~reachable:[class.ExitableVessel]", {
      commandGiver: t,
      scope: "~reachable:[class.ExitableVessel]",
    }).stuff;
    expect(found).toContain(booth);
    expect(booth.getEntryExit()?.getDestination()).toBe(booth);
  });

  it("4b — a mana main standing inside the booth feeds the console by its path", async () => {
    const { booth, console } = await standBooth();
    const main = makeStuffAtPath(() => new ManaMain(), MAIN);
    main.setCapacityTau(100000);
    ContainmentApi.move(main as never, booth as never);
    // `armSupply` loads the row by path (`singletonOrClone`); the draw
    // finds the main by path (`findByTemplatePath`) wherever it stands.
    console.setMainsRef(MAIN);
    expect(console.getSupplyMode()).toBe("main");
    expect(console.supplyState()).toBeNull();
    // Nothing about the vessel is in the way: the main is found by path.
    expect(StuffApi.findByTemplatePath(MAIN)).toBe(main);
  });
});
