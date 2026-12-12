/**
 * University Avenue crossing standup — an integration test over the REAL
 * authored seed YAMLs (loaded from disk, so seed typos in class paths /
 * coords / exits / populates are caught here). Boots the crossing (which
 * cascades into the reoriented Terminus terminal across the avenue) and
 * asserts the corrected S→N / E–W geometry:
 *
 *   crossing ──south──> arrival-gate ──south──> hall ──south──> gate-c
 *      (reciprocal norths back up the chain)
 *   crossing ──west──> bank
 *   crossing ──north──> LOCKED university gate (traverse vetoes 'locked')
 *
 * plus the room standing up with its populated furniture/fixtures.
 *
 * Heavy forward-refs (the bank interior, the other departure gates, the
 * office, the departure terminals) are stubbed — they have their own tests.
 */

import "@saxonberg/server/test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync, existsSync } from "fs";
import { fileURLToPath } from "url";
import YAML from "yaml";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { MixinApi } from "@saxonberg/server/mud/api/mixin";
import { AppSettings } from "@saxonberg/server/mud/lib/config/AppSettings";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";
import type { Container } from "@saxonberg/server/mud/lib/spatial/Container";
import type { Containable } from "@saxonberg/server/mud/lib/spatial/Containable";
import {
  installStore,
  type Doc,
} from "@saxonberg/server/mud/lib/persistence/__tests__/backend-store";
import TemplateApplier from "@saxonberg/server/mud/platform/idea/TemplateApplier";
import { standMaterials } from "@saxonberg/server/mud/lib/material/__tests__/materials";
import { standShippedModules } from "@saxonberg/server/mud/lib/species/__tests__/shipped-modules";
import { rememberDisciplines } from "@saxonberg/server/mud/lib/advancement/__tests__/discipline-fixtures";

const PH = TemplateApplier.templatePath;
// The rows this stand-up reads live across the packs (content-packs
// wave 3): the locality rows in the locality packs, the species in
// species-and-names, the rest in the platform / generic-objects packs.
const PACKS = fileURLToPath(new URL("../../../", import.meta.url));
const SEEDS = `${PACKS}terminus/content`;
const ROOTS = ["terminus", "test-fixtures", "species-and-names", "generic-objects", "platform"].map(
  (p) => `${PACKS}${p}/content`,
);

/** Read one real content YAML (from whichever pack ships it) → a template Doc at the given templatePath. */
function seed(relFromSeeds: string, path: string): Doc {
  const file = ROOTS.map((r) => `${r}/${relFromSeeds}`).find((f) => existsSync(f));
  if (!file) throw new Error(`no pack ships ${relFromSeeds}`);
  const parsed = YAML.parse(readFileSync(file, "utf-8")) as Record<string, unknown>;
  const own = (parsed.data as Record<string, unknown>) ?? {};
  // ⭐ A child row states only what is its own (agent-rows): a child that
  // states no class takes its class down its `extends:` chain (the campus
  // gate's door, a door). This stand-up seeds a flat store of what each
  // row AUTHORS, so it folds the class only — the parent's data would
  // need rows this store does not seed.
  //
  // ⭐ A KIND's lines are folded too (thing-rows W7): a kind is abstract and
  // states only what its family shares — the vest kind's slot claim, the
  // seat kind's slot — so it needs no row this store lacks.
  if (typeof parsed.extends === "string") {
    const parentFile = ROOTS.map((r) => `${r}/${(parsed.extends as string).replace(/^\//, "")}.yaml`).find((f) => existsSync(f));
    const parentRaw = parentFile ? (YAML.parse(readFileSync(parentFile, "utf-8")) as Record<string, unknown>) : {};
    // (A thing kind only: the person kind's costume names rows this store lacks.)
    const kind = parentRaw.abstract === true && parsed.extends.startsWith("/stuff/thing/");
    if (typeof parsed.class === "string" && !kind) return { path, class: parsed.class, data: own };
    const parent = seed(`${parsed.extends.replace(/^\//, "")}.yaml`, parsed.extends);
    const data = kind ? { ...parent.data, ...own } : own;
    return { path, class: typeof parsed.class === "string" ? parsed.class : parent.class, data };
  }
  return { path, class: parsed.class as string, data: own };
}

const CROSSING = "/world/terminus/city/university-avenue/place/crossing";
const ARRIVAL_GATE = "/world/terminus/city/terminal/place/arrival-gate";
const HALL = "/world/terminus/city/terminal/place/hall";
const GATE_C = "/world/terminus/city/terminal/place/departure-gate-c";
const AVENUE_BLOCK = "/world/terminus/city/counting-houses/avenue-block";
const CAMPUS_GATE = "/world/terminus/city/university-avenue/place/campus-gate";
const DOOR = "/world/terminus/city/university-avenue/thing/campus-gate-door";
// ⭐ The crossing's paving (ground build) — a floor ROW rather than a
// `floor:` one-liner, because the worn diagonal track the room's prose has
// always described has to be a detail somebody can look at. ⚠ An
// `adornments:` entry naming an absent row THROWS at hydrate (it is an
// authoring fault, and `lint:census` resolves the field at build time), so
// every store that clones this room needs it.
const PAVING = "/world/terminus/city/university-avenue/thing/crossing-paving";
const GRANITE = "/stuff/idea/material/rock/granite";

// The curated realized set: only the flavorful touchables survive as Stuff
// (the camp chair, the beacon, the gutter ticket-stub). The generic municipal
// furniture (bench / lamppost / litter bin) is now room `details:` prose, not
// populated objects — see crossing.yaml.
const OBJECTS = [
  "/world/terminus/city/university-avenue/thing/camp-chair",
  "/world/terminus/city/university-avenue/thing/beacon",
  "/world/terminus/city/university-avenue/thing/gutter-litter",
];

// Gus + his gear (Phase 4). Gus is a plain populate into the room; his gear
// is not populated — the `/world/terminus/city/university-avenue/agent/Gus` class equips it at standup (there is no
// declarative seed path to wear/wield gear on a creature). His equip needs a
// resolvable species + body plan, so the test store carries a minimal human
// Species pointing at the real biped body plan.
const GUS = "/world/terminus/city/university-avenue/agent/gus";
const VEST = "/world/terminus/city/university-avenue/thing/vest";
const WHISTLE = "/world/terminus/city/university-avenue/thing/whistle";
const PADDLE = "/world/terminus/city/university-avenue/thing/paddle";
const WATCH = "/world/terminus/city/university-avenue/thing/pocket-watch";
const LOG = "/world/terminus/city/university-avenue/thing/crossing-log";
const THERMOS = "/world/terminus/city/university-avenue/thing/thermos";
const HUMAN =
  "/stuff/idea/species/animalia/chordata/mammalia/primates/hominidae/homo/sapiens";
const BIPED = "/stuff/idea/species/BodyPlan/biped";

/** The real seeds under test + the light forward-ref stubs. */
function docs(): Doc[] {
  const real: Doc[] = [
    { path: PH, class: PH, data: {} },
    // The CartesianZones the rooms' coords resolve against.
    seed(
      "world/terminus/city/university-avenue.yaml",
      "/world/terminus/city/university-avenue",
    ),
    seed("world/terminus/city/terminal.yaml", "/world/terminus/city/terminal"),
    // The crossing area.
    seed("world/terminus/city/university-avenue/place/crossing.yaml", CROSSING),
    seed("world/terminus/city/university-avenue/place/campus-gate.yaml", CAMPUS_GATE),
    seed("world/terminus/city/university-avenue/thing/campus-gate-door.yaml", DOOR),
    seed("world/terminus/city/university-avenue/thing/crossing-paving.yaml", PAVING),
    seed("world/terminus/city/university-avenue/thing/camp-chair.yaml", OBJECTS[0]!),
    seed("world/terminus/city/university-avenue/thing/beacon.yaml", OBJECTS[1]!),
    seed("world/terminus/city/university-avenue/thing/gutter-litter.yaml", OBJECTS[2]!),
    // Gus + his gear templates + the anatomy his equip resolves against.
    seed("world/terminus/city/university-avenue/agent/gus.yaml", GUS),
    seed("world/terminus/city/university-avenue/thing/vest.yaml", VEST),
    seed("world/terminus/city/university-avenue/thing/whistle.yaml", WHISTLE),
    seed("world/terminus/city/university-avenue/thing/paddle.yaml", PADDLE),
    seed("world/terminus/city/university-avenue/thing/pocket-watch.yaml", WATCH),
    seed("world/terminus/city/university-avenue/thing/crossing-log.yaml", LOG),
    seed("world/terminus/city/university-avenue/thing/thermos.yaml", THERMOS),
    seed("stuff/idea/species/BodyPlan/biped.yaml", BIPED),
    // Minimal human species → the real biped body plan (the full species
    // tree is content-pack installed and out of scope for this seed test).
    {
      path: HUMAN,
      class: "/platform/idea/species/Species",
      data: { name: "human", _bodyPlanPath: BIPED },
    },
    // The reoriented terminal frontage across the avenue.
    seed("world/terminus/city/terminal/place/arrival-gate.yaml", ARRIVAL_GATE),
    seed("world/terminus/city/terminal/place/hall.yaml", HALL),
    // The hall's populates list stands the public noticeboard up (the
    // labor market's discovery surface — see contract.md).
    seed(
      "world/terminus/city/terminal/thing/job-board.yaml",
      "/world/terminus/city/terminal/thing/job-board",
    ),
    seed("world/terminus/city/terminal/place/departure-gate-c.yaml", GATE_C),
  ];
  // Light stubs for the rest of the hub the cascade reaches.
  const stub = (p: string, cls = "/platform/place/Void"): Doc => ({
    path: p,
    class: cls,
    data: { shortDescription: p.split("/").pop()! },
  });
  const stubs: Doc[] = [
    stub(AVENUE_BLOCK),
    stub("/world/terminus/city/terminal/place/departure-gate-a"),
    stub("/world/terminus/city/terminal/place/departure-gate-b"),
    stub("/world/terminus/city/terminal/place/office"),
    // The registry annex off the arrival gate's east frontage (civics).
    stub("/world/terminus/city/registry/office"),
    stub("/world/terminus/city/terminal/thing/departure-terminal-c", "/platform/thing/Thing"),
  ];
  return [...real, ...stubs];
}

/** Explicit (authored) exit map for a room. */
function exitsOf(
  room: Stuff,
): Map<string, { getDestinationTemplatePath(): string | null }> {
  return (
    room as unknown as {
      getExits(): Map<
        string,
        { getDestinationTemplatePath(): string | null }
      >;
    }
  ).getExits();
}

function destOf(room: Stuff, dir: string): string | null {
  return exitsOf(room).get(dir)?.getDestinationTemplatePath() ?? null;
}

// Booting the crossing loads + clones the real terminal + crossing seed
// graph from disk; the first (cold) case runs ~11s, over the 5s default.
// Bump the whole file so it never flakes on timeout in isolation.
vi.setConfig({ testTimeout: 30000 });

describe("University Avenue crossing standup (real seeds)", () => {
  beforeEach(async () => {
    StuffApi.clearAll();
    // ⭐ A real body plan is a list of module documents (organism-biology W1).
    standShippedModules();
    installStore(docs());
    await AppSettings.warm();
    // The discipline dictionary is CraftingApi's need — the boot stands it
    // in a running world; Gus's body reads it when a conditioning band
    // crosses at standup, so the suite stands it as the boot would.
    await rememberDisciplines();
    // The paving's granite is a constituent (`_materialPath`), loaded with
    // the paving from the content store in a running world; this store
    // carries no material rows, so the suite stands it in, blank.
    standMaterials([GRANITE]);
  });
  afterEach(() => {
    AppSettings._resetForTesting();
    vi.restoreAllMocks();
  });

  it("stands the crossing up and cascades the reoriented terminal", async () => {
    await StuffApi.singleton(CROSSING);
    for (const p of [CROSSING, ARRIVAL_GATE, HALL, GATE_C, CAMPUS_GATE]) {
      expect(StuffApi.findByTemplatePath(p)).toBeTruthy();
    }
  });

  it("wires the corrected S→N chain with reciprocal exits on both sides", async () => {
    await StuffApi.singleton(CROSSING);
    const crossing = StuffApi.findByTemplatePath(CROSSING)!;
    const arrivalGate = StuffApi.findByTemplatePath(ARRIVAL_GATE)!;
    const hall = StuffApi.findByTemplatePath(HALL)!;
    const gateC = StuffApi.findByTemplatePath(GATE_C)!;

    // crossing.south <-> arrival-gate.north
    expect(destOf(crossing, "south")).toBe(ARRIVAL_GATE);
    expect(destOf(arrivalGate, "north")).toBe(CROSSING);
    // arrival-gate.south <-> hall.north
    expect(destOf(arrivalGate, "south")).toBe(HALL);
    expect(destOf(hall, "north")).toBe(ARRIVAL_GATE);
    // hall.south <-> gate-c.north
    expect(destOf(hall, "south")).toBe(GATE_C);
    expect(destOf(gateC, "north")).toBe(HALL);
    // crossing.west -> the Counting-Houses avenue block (re-homed)
    expect(destOf(crossing, "west")).toBe(AVENUE_BLOCK);
    // No east exit (Gus soft-walls it).
    expect(exitsOf(crossing).has("east")).toBe(false);
  });

  it("guards the north gate with a locked Door that vetoes traverse", async () => {
    await StuffApi.singleton(CROSSING);
    const crossing = StuffApi.findByTemplatePath(CROSSING)!;
    const north = exitsOf(crossing).get("north") as unknown as {
      getBoundary(): { isLocked(): boolean } | null;
      canTraverse(
        mover: Stuff & Containable,
        mode?: string,
      ): Promise<{ ok: boolean; gate?: string }>;
    };
    expect(north).toBeTruthy();
    expect(north.getBoundary()?.isLocked()).toBe(true);
    const mover = {} as unknown as Stuff & Containable;
    const guard = await north.canTraverse(mover);
    expect(guard.ok).toBe(false);
    expect(guard.gate).toBe("locked");
  });

  it("populates the crossing with its curated flavor objects", async () => {
    const crossing = (await StuffApi.singleton(
      CROSSING,
    )) as unknown as Stuff & Container;
    for (const p of OBJECTS) {
      const obj = StuffApi.findByTemplatePath(p);
      expect(obj, `expected ${p} to be populated`).toBeTruthy();
    }
    // The camp chair (the relief's) is Foldable and seeded deployed (unfolded).
    const chair = StuffApi.findByTemplatePath(OBJECTS[0]!)!;
    expect(MixinApi.isFoldable(chair)).toBe(true);
    expect((chair as unknown as { isFolded(): boolean }).isFolded()).toBe(false);
    // The kept objects actually live in the room.
    const contents = crossing.getContents();
    expect(contents).toContain(chair as unknown as Stuff & Containable);
    // The generic municipal furniture was cut to prose — no bench / lamppost /
    // litter bin stands up as loose Stuff.
    const contentPaths = (contents as ReadonlyArray<Stuff>).map((s) =>
      s.getTemplatePath(),
    );
    expect(contentPaths).not.toContain(
      "/world/terminus/city/university-avenue/bench",
    );
    expect(contentPaths).not.toContain(
      "/world/terminus/city/university-avenue/lamp",
    );
    expect(contentPaths).not.toContain(
      "/world/terminus/city/university-avenue/litter-bin",
    );
  });

  it("boots Gus into the room, dressed for his shift", async () => {
    const crossing = (await StuffApi.singleton(
      CROSSING,
    )) as unknown as Stuff & Container;
    const gus = StuffApi.findByTemplatePath(GUS);
    expect(gus, "Gus stands up in the crossing").toBeTruthy();
    // He's a plain populate — in the room's contents (his gear is inside HIM,
    // not loose in the room).
    expect(crossing.getContents()).toContain(
      gus as unknown as Stuff & Containable,
    );

    const g = gus as unknown as {
      getOccupants(slot: string): ReadonlySet<Stuff>;
      getCarriedContents(): ReadonlyArray<Stuff>;
    };
    const wornOn = (slot: string): string[] =>
      [...g.getOccupants(slot)].map((s) => s.getTemplatePath() ?? "");
    // Worn: the hi-vis vest on the torso, the whistle on the neck.
    expect(wornOn("torso")).toContain(VEST);
    expect(wornOn("neck")).toContain(WHISTLE);
    // Wielded: the STOP paddle in the right hand.
    expect(wornOn("hand:right")).toContain(PADDLE);
    // Carried in inventory: the drifting watch, the crossing-log, the thermos
    // he never opens — a pocketed one in his vest's pocket, which is the
    // vest's contents (size and carrying W9).
    const carried = g.getCarriedContents().map((s) => s.getTemplatePath() ?? "");
    for (const p of [WATCH, LOG, THERMOS]) {
      expect(carried, `expected Gus to carry ${p}`).toContain(p);
    }
    // The loose room thermos was reconciled onto Gus — it is NOT loose in the
    // room.
    expect(
      (crossing.getContents() as ReadonlyArray<Stuff>).map((s) =>
        s.getTemplatePath(),
      ),
    ).not.toContain(THERMOS);
  });

  it("renders the terminal clock tower as prose (no ClockTower Stuff stands up)", async () => {
    // The tower is prose now — no `/world/terminus/city/terminal/clock-tower`
    // Stuff is populated; the crossing's `tower` detail carries the
    // authored base and reads the world clock directly (the live HH:MM
    // append + graceful-degrade are covered in Crossing.test.ts).
    const crossing = (await StuffApi.singleton(CROSSING)) as unknown as {
      getDetail(id: string): string | null;
    };
    expect(
      StuffApi.findByTemplatePath("/world/terminus/city/terminal/clock-tower"),
    ).toBeFalsy();
    const detail = crossing.getDetail("tower");
    expect(detail).toBeTruthy();
    expect(detail).toContain("civic clock tower");
  });

  it("keeps Gus on the stateless primitive floor (greets/idles, no memory brain)", () => {
    // Statelessness is achieved by COMPOSITION (no engine "decline memory"
    // flag exists): the crossing-ritual fires fresh on every arrival (it does
    // not dedupe by seen-set, so a repeat crosser is ceremonied anew), and NO
    // recognition-building / agentic brain is wired. (Phase 5: the arrival
    // greet graduated to the dedicated crossing-ritual — tally + performance;
    // the plain `greets` now carries only the courteous departure see-off.)
    const parsed = YAML.parse(
      readFileSync(`${SEEDS}/world/terminus/city/university-avenue/agent/gus.yaml`, {
        encoding: "utf-8",
      }),
    ) as { data: { behaviors: Array<{ brain: string; trigger: string }> } };
    const behaviors = parsed.data.behaviors ?? [];
    const brains = behaviors.map((b) => b.brain);
    expect(brains).toContain("/lib/behavior/idles");
    // The crossing ritual on arrival (the always-fresh crossing ceremony).
    const ritualTriggers = behaviors
      .filter((b) => b.brain === "/lib/behavior/crossing-ritual")
      .map((b) => b.trigger);
    expect(ritualTriggers).toContain("arrival");
    // A courteous see-off on departure (plain greets, no tally).
    const greetTriggers = behaviors
      .filter((b) => b.brain === "/lib/behavior/greets")
      .map((b) => b.trigger);
    expect(greetTriggers).toContain("departure");
    // No auto-introduce / branching-tree / trait-chatter — the deliberately
    // primitive, forgets-you floor.
    for (const banned of [
      "/lib/behavior/introduces",
      "/lib/behavior/tree-dialogue",
      "/lib/behavior/converses",
    ]) {
      expect(brains, `Gus must not wire ${banned}`).not.toContain(banned);
    }
  });
});
