/**
 * Terminus content standup — an integration test over the REAL authored seed
 * YAMLs (loaded from disk, so seed typos in class paths / coords / exits are
 * caught here). Boots the four terminals as the boot manifest would and
 * asserts: all six rooms live, each terminal seated with correct
 * directionality, the two dead gates out of service, the cross-branch exit to
 * the EU plaza present. Forward-refs (lounge terminal, crossroads, clerk) are
 * stubbed — those land in later phases.
 */

import "@saxonberg/server/test-bootstrap";
import { installV1QuantityMarshallers } from "@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync, readdirSync, statSync } from "fs";
import { fileURLToPath } from "url";
import { join } from "path";
import YAML from "yaml";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { MixinApi } from "@saxonberg/server/mud/api/mixin";
import { AppSettings } from "@saxonberg/server/mud/lib/config/AppSettings";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";
import type { FastTravel } from "@saxonberg/content-tpa/src/lib/FastTravel";
import {
  installStore,
  type Doc,
} from "@saxonberg/server/mud/lib/persistence/__tests__/backend-store";
import TemplateApplier from "@saxonberg/server/mud/platform/idea/TemplateApplier";

const PH = TemplateApplier.templatePath;
/** The commons' construction kinds the terminal's premises extends. */
const KIND_ROOT = fileURLToPath(
  new URL("../../../generic-objects/content/stuff/place", import.meta.url),
);
const SEED_ROOT = fileURLToPath(
  new URL("../../../test-fixtures/content/world/terminus", import.meta.url),
);

/** Recursively load the terminus seed YAMLs → template docs. */
function loadSeeds(dir: string, rootLen: number, root = "/world/terminus"): Doc[] {
  const out: Doc[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      out.push(...loadSeeds(full, rootLen, root));
    } else if (
      entry.endsWith(".yaml") &&
      // The clerk (a full NPC) + the city-budget Business are Phase-4 content
      // with their own tests; this standup test stubs the clerk (below) and
      // doesn't exercise the budget, so skip the heavy hydration here.
      entry !== "clerk.yaml" &&
      entry !== "budget.yaml"
    ) {
      const rel = full.slice(rootLen).replace(/\.yaml$/, "");
      const path = `${root}${rel.replace(/\\/g, "/")}`;
      const parsed = YAML.parse(readFileSync(full, "utf-8")) as Record<
        string,
        unknown
      >;
      // Stand the rooms up WITHOUT their troupes: `cast:` is the transient
      // NPC layer (heavy Phase-4 hydration, its own tests), and stripping
      // it is exactly what cast-transience means — the set minus the
      // actors.
      const data = { ...((parsed.data as Record<string, unknown>) ?? {}) };
      delete data.cast;
      // ⭐ A row may `extends:` a parent and be `abstract` (place-rows: a
      // room extends its building's premises, which extends a
      // construction kind) — the store resolves the chain, so pass both.
      out.push({
        path,
        class: parsed.class as string,
        data,
        ...(typeof parsed.extends === "string" ? { extends: parsed.extends } : {}),
        ...(parsed.abstract === true ? { abstract: true } : {}),
      });
    }
  }
  return out;
}

const TERMINALS = [
  "/world/terminus/city/terminal/thing/arrival-terminal",
  "/world/terminus/city/terminal/thing/departure-terminal-a",
  "/world/terminus/city/terminal/thing/departure-terminal-b",
  "/world/terminus/city/terminal/thing/departure-terminal-c",
];
const ROOMS = [
  "/world/terminus/city/terminal/place/hall",
  "/world/terminus/city/terminal/place/arrival-gate",
  "/world/terminus/city/terminal/place/departure-gate-a",
  "/world/terminus/city/terminal/place/departure-gate-b",
  "/world/terminus/city/terminal/place/departure-gate-c",
  "/world/terminus/city/terminal/place/office",
];

/** The tpa pack's city-gate kind the Terminus terminals extend (its row, by value). */
const CITY_GATE: Doc = { path: "/system/tpa/thing/kind/city-gate", class: "/system/tpa/thing/TpaTerminal", abstract: true, data: { capacityTau: 4000, armingFloorTau: 200 } };

/**
 * Forward-ref stubs (lounge terminal, crossroads, clerk, the avenue
 * crossing). This suite is about the TPA HUB standing up from a single
 * anchor; the rooms the hub's exits cascade into are stubbed so a heavy
 * neighbour cannot drag its whole cast in.
 *
 * ⚠ A stub must now WIN over a real row. University Avenue used to be
 * another pack's, so `loadSeeds` never saw it; it is this pack's street
 * now, so the walk finds the real crossing — which `cast:`s Gus, a
 * full NPC with dispositions — and the hub test would be booting the
 * avenue's whole cast to prove a terminal seats itself. The avenue has
 * its own stand-up suite (`crossing.integration.test.ts`); this one
 * overrides by path, which is order-independent.
 */
const STUBS: Doc[] = [
  {
    path: "/world/lounge/thing/terminal",
    class: "/system/tpa/thing/TpaTerminal",
    data: { seatIn: "/world/test/lounge-room", keywords: ["lounge"], directionality: "both", routes: [] },
  },
  { path: "/world/test/lounge-room", class: "/platform/place/Void", data: { shortDescription: "the lounge" } },
  {
    path: "/world/newbie-wilds/crossroads/terminal",
    class: "/system/tpa/thing/TpaTerminal",
    data: { seatIn: "/world/test/crossroads-room", keywords: ["crossroads"], directionality: "both", routes: [] },
  },
  { path: "/world/test/crossroads-room", class: "/platform/place/Void", data: { shortDescription: "the crossroads" } },
  // The terminal office lists the clerk under props (a bare-`Thing` stub keeps the
  // cascade light); the registry office's registrar rides `cast:`, which
  // the loader strips.
  { path: "/world/terminus/city/terminal/agent/clerk", class: "/platform/thing/Thing", data: { shortDescription: "the clerk" } },
  // The arrival gate lists the district's mana line; stated whole, for its parent is another pack's.
  { path: "/world/terminus/city/terminal/thing/mana-main", class: "/system/arcana/thing/ManaMain", data: { shortDescription: "the district mana line" } },
  { path: "/world/terminus/city/university-avenue/place/crossing", class: "/platform/place/Void", data: { shortDescription: "University Avenue" } },
];

/**
 * Boot the hub the way the real network does — from a SINGLE anchor. The
 * arrival terminal (in reality the lounge's route target) self-seats into the
 * arrival gate; the gate's `north`→hall exit + the hall's exits cascade the
 * rooms, and each gate room `props:` its own departure terminal. Booting
 * only the arrival terminal must bring the whole hub up (no per-terminal
 * manifest entries) — the #4 lazy-load contract.
 */
async function boot(): Promise<void> {
  await StuffApi.singleton(TERMINALS[0]!);
}

// A real stand-up over the shipped rows, as its two siblings: the first room
// loads every class it names, past five seconds on a busy box.
vi.setConfig({ testTimeout: 30_000 });

describe("Terminus content standup (real seeds)", () => {
  beforeEach(async () => {
    StuffApi.clearAll();
    // The ticket window (first-hour) has a mass; a mass reads through its marshaller.
    installV1QuantityMarshallers();
    const stubbed = new Set(STUBS.map((d) => d.path as string));
    const seeds = loadSeeds(SEED_ROOT, SEED_ROOT.length).filter(
      (d) => !stubbed.has(d.path as string),
    );
    const kinds = loadSeeds(KIND_ROOT, KIND_ROOT.length, "/stuff/place");
    installStore([{ path: PH, class: PH, data: {} }, CITY_GATE, ...kinds, ...seeds, ...STUBS]);
    await AppSettings.warm();
  });
  afterEach(() => {
    AppSettings._resetForTesting();
    vi.restoreAllMocks();
  });

  it("boots the four terminals and all six rooms", async () => {
    await boot();
    for (const t of TERMINALS) {
      expect(StuffApi.findByTemplatePath(t)).toBeTruthy();
    }
    for (const r of ROOMS) {
      expect(StuffApi.findByTemplatePath(r)).toBeTruthy();
    }
  });

  it("seats each terminal with the authored directionality + status", async () => {
    await boot();
    const arrival = StuffApi.findByTemplatePath<Stuff & FastTravel>(TERMINALS[0]!)!;
    expect(arrival.getDirectionality()).toBe("arrival");
    expect(arrival.getStatus()).toBe("operational");

    const gateA = StuffApi.findByTemplatePath<Stuff & FastTravel>(TERMINALS[1]!)!;
    expect(gateA.getDirectionality()).toBe("departure");
    expect(gateA.getStatus()).toBe("operational");
    // Three routes: the free lounge return, the paid newbie-wilds line,
    // and the cheap hop out to Hinkley Hills (living-world phase 2 — a
    // commuter suburb has to be an ordinary arrangement, not a penalty).
    expect(gateA.getRoutes().size).toBe(3);

    // The two dead gates are out of service.
    for (const dead of [TERMINALS[2]!, TERMINALS[3]!]) {
      const n = StuffApi.findByTemplatePath<Stuff & FastTravel>(dead)!;
      expect(n.getDirectionality()).toBe("departure");
      expect(n.getStatus()).not.toBe("operational");
    }
  });

  it("wires the cross-branch exit from the arrival gate to the EU crossing", async () => {
    await boot();
    const arrivalGate = StuffApi.findByTemplatePath(
      "/world/terminus/city/terminal/place/arrival-gate",
    )!;
    expect(MixinApi.isExitable(arrivalGate)).toBe(true);
    const exits = (
      arrivalGate as unknown as {
        getExits(): Map<string, { getDestinationTemplatePath(): string | null }>;
      }
    ).getExits();
    const dests = [...exits.values()].map((e) => e.getDestinationTemplatePath());
    expect(dests).toContain("/world/terminus/city/university-avenue/place/crossing");
    expect(dests).toContain("/world/terminus/city/terminal/place/hall");
  });

  it("declares every intra-zone connection explicitly on both sides", async () => {
    await boot();
    const HALL = "/world/terminus/city/terminal/place/hall";
    // Each neighbour's OWN template declares its explicit exit back to the hall
    // (getExits() is the explicit map — grid-derived exits aren't in it). The
    // template is self-describing: read the room, know what it connects to.
    const backExit: Record<string, string> = {
      "/world/terminus/city/terminal/place/arrival-gate": "south",
      "/world/terminus/city/terminal/place/departure-gate-a": "west",
      "/world/terminus/city/terminal/place/departure-gate-b": "east",
      "/world/terminus/city/terminal/place/departure-gate-c": "north",
      "/world/terminus/city/terminal/place/office": "down",
    };
    for (const [room, dir] of Object.entries(backExit)) {
      const exits = explicitExits(StuffApi.findByTemplatePath(room)!);
      expect(exits.get(dir)?.getDestinationTemplatePath()).toBe(HALL);
    }
    // And the hall declares all five of its own doorways explicitly.
    const hallExits = explicitExits(StuffApi.findByTemplatePath(HALL)!);
    const hallDests = [...hallExits.values()].map((e) =>
      e.getDestinationTemplatePath(),
    );
    for (const room of Object.keys(backExit)) {
      expect(hallDests).toContain(room);
    }
  });
});

function explicitExits(
  room: Stuff,
): Map<string, { getDestinationTemplatePath(): string | null }> {
  return (
    room as unknown as {
      getExits(): Map<string, { getDestinationTemplatePath(): string | null }>;
    }
  ).getExits();
}
