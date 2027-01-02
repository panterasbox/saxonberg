/** The tpa pack's city-gate kind the Terminus terminals extend (its row, by value). */
const CITY_GATE: Doc = { path: "/system/tpa/thing/kind/city-gate", class: "/system/tpa/thing/TpaTerminal", abstract: true, data: { capacityTau: 4000, armingFloorTau: 200 } };

/**
 * Destination naming (D13) + the crossroads reachability — integration over
 * the REAL Terminus + crossroads + address-Locality seeds. Boots the network,
 * registers the three board Localities, and asserts each destination node
 * names itself by its covering Locality (not "a Teleport Authority terminal"),
 * plus the crossroads standup: the `both` terminal, the free return leg, and
 * the Gate A → crossroads paid route.
 */

import "@saxonberg/server/test-bootstrap";
import { installV1QuantityMarshallers } from "@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync } from "fs";
import YAML from "yaml";
import { packFiles } from "@saxonberg/server/pack-roots";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { AppSettings } from "@saxonberg/server/mud/lib/config/AppSettings";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";
import type { FastTravel } from "@saxonberg/content-tpa/source/lib/FastTravel";
import {
  installStore,
  type Doc,
} from "@saxonberg/server/mud/lib/persistence/__tests__/backend-store";
import TemplateApplier from "@saxonberg/server/mud/platform/idea/TemplateApplier";

const PH = TemplateApplier.templatePath;

/** Every row under a folder, as template docs. */
function loadUnder(folder: string): Doc[] {
  const out: Doc[] = [];
  for (const { file, address } of packFiles().filter((f) => f.tree === "content")) {
    const leaf = address.slice(address.lastIndexOf("/") + 1);
    if (!address.startsWith(`${folder}/`) || leaf === "clerk" || leaf === "budget") continue;
    const parsed = YAML.parse(readFileSync(file, "utf-8")) as Record<string, unknown>;
    // Stand the rooms up WITHOUT their troupes (`cast:` stripped) — the
    // transient NPC layer is heavy Phase-4 hydration with its own tests.
    const data = { ...((parsed.data as Record<string, unknown>) ?? {}) };
    delete data.cast;
    out.push({
      path: address,
      class: parsed.class as string,
      data,
      // ⭐ `extends:` + `abstract` pass through (place-rows: rooms extend a
      // premises row, which extends a construction kind).
      ...(typeof parsed.extends === "string" ? { extends: parsed.extends } : {}),
      ...(parsed.abstract === true ? { abstract: true } : {}),
    });
  }
  if (out.length === 0) throw new Error(`no rows under ${folder}`);
  return out;
}

const ARRIVAL = "/world/terminus/city/terminal/thing/arrival-terminal";
const GATE_A = "/world/terminus/city/terminal/thing/departure-terminal-a";
const CROSSROADS = "/world/newbie-wilds/crossroads/terminal";

// A lounge-terminal stub (Gate A's free route target) + its room.
const STUBS: Doc[] = [
  {
    path: "/world/lounge/thing/terminal",
    class: "/system/tpa/thing/TpaTerminal",
    data: { seatIn: "/world/test/lounge-room", shortDescription: "The Lounge", register: "proper", keywords: ["lounge"], directionality: "both", routes: [] },
  },
  { path: "/world/test/lounge-room", class: "/platform/place/Void", data: { shortDescription: "the lounge" } },
  { path: "/world/terminus/city/university-avenue/place/crossing", class: "/platform/place/Void", data: { shortDescription: "University Avenue" } },
  // The terminal office lists the clerk under props (a bare-`Thing` stub keeps the
  // cascade light); the registry office's registrar rides `cast:`, which
  // the loader strips.
  { path: "/world/terminus/city/terminal/agent/clerk", class: "/platform/thing/Thing", data: { shortDescription: "the clerk" } },
  // The arrival gate lists the district's mana line; stated whole, for its parent is another pack's.
  { path: "/world/terminus/city/terminal/thing/mana-main", class: "/system/arcana/thing/ManaMain", data: { shortDescription: "the district mana line" } },
  // The crossroads props a `water-butt` (the injury build's first water in
  // the wilds). This suite is about how a destination is NAMED, not the
  // butt — a bare-`Thing` stub keeps the cascade light rather than
  // dragging the real fixture's bulk + its quantity marshallers in behind
  // it, exactly as the clerk above is stubbed.
  { path: "/goods/furniture/thing/fixture/water-butt", class: "/platform/thing/Thing", data: { shortDescription: "a water butt" } },
  // ⭐⭐ The two ends of the Kestrel road (logistics W4). Terminus's
  // Delight road and the wilds crossroads both wire an exit into the
  // rejection pack now — the realm is one connected place — and
  // `applyExits` resolves a destination as a singleton, so the row has
  // to exist. Stubs rather than the real rooms: this suite is about how
  // a TPA destination is named from its covering Locality, and loading
  // the whole mining town to satisfy two exits would drag its trades in
  // behind it. The road itself is asserted in the transport pack and in
  // `logistics-corridors`.
  { path: "/world/terminus/hills/rejection/kestrel-road/lower-climb", class: "/platform/place/Void", data: { shortDescription: "the lower climb" } },
  { path: "/world/terminus/hills/rejection/kestrel-road/yard-gate", class: "/platform/place/Void", data: { shortDescription: "the yard gate" } },
];

describe("destination naming + crossroads (real seeds)", () => {
  beforeEach(async () => {
    StuffApi.clearAll();
    // The ticket window (first-hour) has a mass; a mass reads through its marshaller.
    installV1QuantityMarshallers();
    // ⚠ A stub must WIN over a real row. University Avenue used to be
    // another pack's, so the walk below never saw it; it is this pack's
    // street now, and the real crossing `cast:`s Gus — a full NPC
    // whose dispositions reach TraitLogic. This suite is about how a
    // destination is NAMED from its covering Locality, not about who is
    // standing in it, so the crossing stays a stub and the override is
    // by path rather than by list order.
    const stubbed = new Set(STUBS.map((d) => d.path as string));
    const docs = [
      { path: PH, class: PH, data: {} },
      CITY_GATE,
      { path: "/platform/idea/registry/AddressRegistry", class: "/platform/idea/registry/AddressRegistry", data: {} },
      ...loadUnder("/platform/place"),
      ...loadUnder("/system/tpa/thing/kind"),
      ...loadUnder("/system/energy/idea/kind"),
      ...loadUnder("/world/terminus"),
      ...loadUnder("/world/newbie-wilds"),
      ...loadUnder("/address"),
    ].filter((d) => !stubbed.has(d.path as string));
    // An `extends:` this suite did not load (an agent's `/stuff/agent/…`
    // kind) is dropped, as it always was; a room's premises and its
    // construction kind are loaded above and kept.
    const loaded = new Set(docs.map((d) => d.path as string));
    for (const d of docs) {
      const parent = (d as { extends?: string }).extends;
      if (parent && !loaded.has(parent)) delete (d as { extends?: string }).extends;
    }
    installStore([...docs, ...STUBS]);
    await AppSettings.warm();
    // Stand up the AddressRegistry — its onCreate eagerly clones + registers
    // every Locality under /address/ (each claims its path below it).
    await StuffApi.singleton("/platform/idea/registry/AddressRegistry");
  });
  afterEach(() => {
    AppSettings._resetForTesting();
    vi.restoreAllMocks();
  });

  it("names each destination by its covering Locality", async () => {
    const arrival = await StuffApi.singleton<Stuff & FastTravel>(ARRIVAL);
    const crossroads = await StuffApi.singleton<Stuff & FastTravel>(CROSSROADS);
    expect(await arrival.getDestinationLabel()).toBe("Terminus City");
    expect(await crossroads.getDestinationLabel()).toBe("The Last Counted Mile");
  });

  it("stands up the crossroads with a free return + the Gate A paid route", async () => {
    const crossroads = await StuffApi.singleton<Stuff & FastTravel>(CROSSROADS);
    expect(crossroads.getDirectionality()).toBe("both");
    // Free return leg back to the Terminus arrival node.
    expect(crossroads.getRoutes().get(ARRIVAL)?.fee).toBe(0);
    // The crossroads landing hub is live.
    expect(StuffApi.findByTemplatePath("/world/newbie-wilds/crossroads/hub")).toBeTruthy();

    // Gate A's outbound paid route to the crossroads carries the demo fare.
    const gateA = await StuffApi.singleton<Stuff & FastTravel>(GATE_A);
    expect(gateA.getRoutes().get(CROSSROADS)?.fee).toBe(15);
    // ⭐ …and calls its stops what they call themselves, though it asks none of them.
    expect(gateA.getRoutes().get(CROSSROADS)?.label).toBe(await crossroads.getDestinationLabel());
    const arrival = await StuffApi.singleton<Stuff & FastTravel>(ARRIVAL);
    expect(crossroads.getRoutes().get(ARRIVAL)?.label).toBe(await arrival.getDestinationLabel());
    const hills = await StuffApi.singleton<Stuff & FastTravel>("/world/terminus/hills/hinkley-hills/thing/tpa");
    expect(gateA.getRoutes().get("/world/terminus/hills/hinkley-hills/thing/tpa")?.label).toBe(await hills.getDestinationLabel());
    expect(hills.getRoutes().get(ARRIVAL)?.label).toBe(await arrival.getDestinationLabel());
    expect(gateA.getRoutes().get("/world/lounge/thing/terminal")?.fee).toBe(0);
  });

  it("falls back to the terminal presentation when no Locality covers a stop", async () => {
    // The lounge stub room carries no address → getDestinationLabel falls
    // back to the terminal's own presentation ("The Lounge" shortDescription).
    const lounge = await StuffApi.singleton<Stuff & FastTravel>("/world/lounge/thing/terminal");
    expect(await lounge.getDestinationLabel()).toBe("The Lounge");
  });
});
