/**
 * The `power` controllers (power-utility S17, S18) — ⭐ **the controllers
 * decide nothing: they find the keeper, ask it one question, and render the
 * answer or pass the refusal on.**
 *
 * The claims, worded as the requirements' transcript:
 *  - bare `power` renders the meter — the header, the day, each line in
 *    columns, the order and enrollment; the *not billed* and *free* forms;
 *    *shed* whole and *short*;
 *  - `power order` lists the order bare, and confirms a place, a list and
 *    `off`;
 *  - `power enroll` / `power withdraw` confirm in the utility's name;
 *  - every refusal is the keeper's, passed on to its row; with no keeper
 *    installed the answer is `no-meter`;
 *  - which meter is the keeper's too: every form hands it where the giver
 *    stands and the `--at` words as typed (owner ruling 2026-12-03);
 *  - `power` is an app's verb — `PowerApp` affords it, `Persona` doesn't;
 *  - the `MeterKeeperMixin` defaults refuse `no-meter`.
 */

import "../../../../../../test-bootstrap";
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import PowerController from "../PowerController";
import PowerOrderController from "../PowerOrderController";
import PowerEnrollController from "../PowerEnrollController";
import PowerWithdrawController from "../PowerWithdrawController";
import Place from "../../../../../lib/stuff/Place";
import { Idea } from "../../../../../lib/stuff/Idea";
import { NPC } from "../../../../../lib/npc/NPC";
import { ContainmentApi } from "../../../../../api/containment";
import { MessageApi } from "../../../../../api/message";
import { MixinApi } from "../../../../../api/mixin";
import { StuffApi } from "../../../../../api/stuff";
import { Template } from "../../../../../lib/stuff/Template";
import ReadingCatalogue, { READING_CATALOGUE_PATH } from "../../../catalogue/ReadingCatalogue";
import { ExecutionContextApi } from "../../../../../api/execution-context";
import { TestHarnessApi } from "../../../../../api/test-harness";
import { CommandApi, type CommandContext } from "../../../../../api/command";
import type { Stuff } from "../../../../../lib/stuff/Stuff";
import type { AnyActRefusal } from "../../../../../lib/craft/ActPlan";
import {
  MeterKeeperMixin,
  type MeterAnswer,
  type MeterEnrollmentFacts,
  type MeterOrderFacts,
  type MeterView,
  type MeterWhere,
} from "../../../../../lib/supply/MeterKeeper";
import PowerApp from "../../../PowerApp";
import App from "../../../App";
import { PersonaMixin } from "../../../../../lib/character/Persona";
import {
  makeStuff,
  makeStuffAtPath,
  withRootContext,
} from "../../../../../lib/security/__tests__/test-setup";

const KEEPER = "/system/energy/idea/meter/power";
const SHOP = "/test/t/store/shop";

/** What the fake keeper answers, and what it was asked. */
let meter: MeterAnswer<MeterView>;
let placed: MeterAnswer<MeterOrderFacts>;
let enrollment: MeterAnswer<MeterEnrollmentFacts>;
let asked: unknown[][];

class FakeKeeper extends MeterKeeperMixin(Idea) {
  public override async meterFor(giver: Stuff, where: MeterWhere): Promise<MeterAnswer<MeterView>> {
    asked.push(["meterFor", where.placePath, where.at]);
    return meter;
  }
  public override async placeInOrder(
    _giver: Stuff,
    where: MeterWhere,
    word: string,
    position: string,
  ): Promise<MeterAnswer<MeterOrderFacts>> {
    asked.push(["placeInOrder", where.placePath, where.at, word, position]);
    return placed;
  }
  public override async enroll(_giver: Stuff, where: MeterWhere): Promise<MeterAnswer<MeterEnrollmentFacts>> {
    asked.push(["enroll", where.placePath, where.at]);
    return enrollment;
  }
  public override async withdraw(_giver: Stuff, where: MeterWhere): Promise<MeterAnswer<MeterEnrollmentFacts>> {
    asked.push(["withdraw", where.placePath, where.at]);
    return enrollment;
  }
}

/** The general store's meter by day, the dam carrying (the transcript). */
function store(over: Partial<MeterView> = {}): MeterView {
  return {
    premises: "the general store",
    band: "commercial",
    feeder: "terminus-main:avenue",
    carrier: "feeder",
    ownSource: null,
    backupBecause: null,
    utility: "Terminus Power",
    supply: "live",
    rate: "0.15",
    billing: "billed",
    drawFigure: "1.73",
    drawUnit: "kW",
    kWh: "14.6",
    cost: "2.19",
    lines: [
      { label: "the cold room", shed: false, drawFigure: "1.5", drawUnit: "kW", kWh: "12.8", cost: "1.92" },
      { label: "the shop lights", shed: false, drawFigure: "180", drawUnit: "W", kWh: "1.6", cost: "0.24" },
      { label: "the charger", shed: false, drawFigure: "10", drawUnit: "W", kWh: "0.2", cost: "0.03" },
    ],
    order: [],
    enrolled: false,
    arrears: null,
    credit: null,
    ...over,
  };
}

let captured: string[];
let refused: Array<AnyActRefusal>;

function captureScenes(): void {
  captured = [];
  vi.spyOn(MessageApi, "scene").mockImplementation(() => {
    const b: Record<string, unknown> = {};
    b.topic = () => b;
    b.toSelf = (body: { toString(): string }) => {
      captured.push(String(body));
      return b;
    };
    b.send = () => {};
    return b as never;
  });
}

function ctx(giver: Stuff): CommandContext {
  return {
    commandGiver: giver,
    note: vi.fn(),
    refuse: (r: AnyActRefusal) => {
      refused.push(r);
    },
  } as unknown as CommandContext;
}

async function giverInShop(): Promise<Stuff> {
  const room = makeStuffAtPath(() => new Place(), SHOP);
  const npc = makeStuff(() => new NPC());
  await withRootContext(null, "power-verb.test", () => ContainmentApi.move(npc, room));
  return npc;
}

type Ctrl = { execute(model: never, context: CommandContext): Promise<void> };

async function run(make: () => Ctrl, model: Record<string, unknown> = {}): Promise<string> {
  const giver = await giverInShop();
  const context = ctx(giver);
  await withRootContext(null, "power-verb.test", () => {
    ExecutionContextApi.tagActingAuthor(giver);
    return TestHarnessApi.actAs(giver, () =>
      makeStuff(make as never as () => Stuff & Ctrl).execute(model as never, context),
    );
  });
  return captured.join("\n");
}

function installKeeper(): void {
  makeStuffAtPath(() => new FakeKeeper(), KEEPER);
  vi.spyOn(Template, "findByPathInfix").mockResolvedValue([{ path: KEEPER }] as unknown as Template[]);
}

beforeEach(() => {
  StuffApi.clearAll();
  // The kernel's dictionary of pack rows keeps the meter keepers (W3 fold).
  makeStuffAtPath(() => new ReadingCatalogue(), READING_CATALOGUE_PATH);
  asked = [];
  refused = [];
  meter = { ok: true, facts: store() };
  captureScenes();
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe("⭐ power — the meter", () => {
  beforeEach(installKeeper);

  it("⭐ renders the transcript: header, the day, each line in columns, the order and enrollment", async () => {
    const out = await run(() => new PowerController());
    expect(asked).toEqual([["meterFor", SHOP, ""]]);
    expect(out).toBe(
      [
        "The general store · commercial · terminus-main:avenue · the rate now is 0.15 zorkmids a kWh",
        "Drawing 1.73 kW now; 14.6 kWh today, 2.19 zorkmids.",
        "  the cold room            1.5 kW   12.8 kWh   1.92",
        "  the shop lights          180 W     1.6 kWh   0.24",
        "  the charger               10 W     0.2 kWh   0.03",
        "No posted order.  Not enrolled in Terminus Power's demand response.",
        "",
      ].join("\n"),
    );
  });

  it("⭐ in arrears: what is owed, when it is collected, and that it sheds first (D12)", async () => {
    meter = { ok: true, facts: store({ arrears: "2.06 zorkmids" }) };
    const out = await run(() => new PowerController());
    expect(out).toContain(
      "No posted order.  Not enrolled in Terminus Power's demand response.\n" +
        "You owe Terminus Power 2.06 zorkmids. It is collected at the next midnight your account can cover it; " +
        "until then the general store is shed first when the feeder is short.\n",
    );
  });

  it("⭐ a premises on its own source: the source in place of the feeder, and nothing priced (S11)", async () => {
    meter = {
      ok: true,
      facts: store({
        premises: "the cellar",
        feeder: "",
        carrier: "own-source",
        ownSource: { label: "the mana converter", making: "380 W", of: "400 W", plural: false },
        utility: null,
        rate: null,
        billing: "free",
        drawFigure: "310",
        drawUnit: "W",
        kWh: "2.1",
        cost: null,
        lines: [{ label: "the cold box", shed: false, drawFigure: "310", drawUnit: "W", kWh: "2.1", cost: null }],
      }),
    };
    const out = await run(() => new PowerController());
    expect(out.split("\n").slice(0, 2)).toEqual([
      "The cellar · on its own source: the mana converter, making 380 W of the 400 W it can",
      "Drawing 310 W now; 2.1 kWh today.",
    ]);
    expect(out).not.toContain("zorkmids");
  });

  it("⭐ a premises on its backup while its line is cut (S11)", async () => {
    meter = {
      ok: true,
      facts: store({
        premises: "the infirmary",
        carrier: "backup",
        backupBecause: "cut",
        ownSource: { label: "the generator", making: "2 kW", of: "2 kW", plural: false },
      }),
    };
    const out = await run(() => new PowerController());
    expect(out.split("\n")[0]).toBe(
      "The infirmary · terminus-main:avenue · the line is cut; running on its backup: the generator, making 2 kW of the 2 kW it can",
    );
  });

  it("⭐ a bank of panels says they", async () => {
    meter = {
      ok: true,
      facts: store({
        premises: "the cellar",
        feeder: "",
        carrier: "own-source",
        ownSource: { label: "the panels", making: "1.4 kW", of: "4 kW", plural: true },
        utility: null,
      }),
    };
    const out = await run(() => new PowerController());
    expect(out.split("\n")[0]).toBe("The cellar · on its own source: the panels, making 1.4 kW of the 4 kW they can");
  });

  it("⭐ a credit the utility could not pay is carried, and power says so", async () => {
    meter = { ok: true, facts: store({ credit: "0.06 zorkmids" }) };
    const out = await run(() => new PowerController());
    expect(out).toContain(
      "No posted order.  Not enrolled in Terminus Power's demand response.\n" +
        "Terminus Power owes you 0.06 zorkmids in credits.\n",
    );
  });

  it("⭐ one pen with the utility: the cost marked not billed", async () => {
    meter = {
      ok: true,
      facts: store({ premises: "the infirmary", billing: "not-billed", drawFigure: "410", drawUnit: "W", kWh: "6.0", cost: "0.90" }),
    };
    const out = await run(() => new PowerController());
    expect(out).toContain(
      "The infirmary · commercial · terminus-main:avenue · the rate now is 0.15 zorkmids a kWh (not billed: one pen with Terminus Power)\nDrawing 410 W now; 6.0 kWh today, worth 0.90 zorkmids.",
    );
  });

  it("under a free utility: no cost column, and power here is free", async () => {
    meter = {
      ok: true,
      facts: store({
        billing: "free",
        cost: null,
        lines: [{ label: "the charger", shed: false, drawFigure: "10", drawUnit: "W", kWh: "0.2", cost: null }],
      }),
    };
    const out = await run(() => new PowerController());
    expect(out).toContain("The general store · commercial · terminus-main:avenue · power here is free\n");
    expect(out).toContain("Drawing 1.73 kW now; 14.6 kWh today.\n");
    expect(out).toContain("  the charger               10 W     0.2 kWh\n");
  });

  it("⭐ shed whole: shed by the utility, drawing nothing", async () => {
    meter = { ok: true, facts: store({ supply: "shed" }) };
    expect(await run(() => new PowerController())).toBe(
      "The general store · shed by Terminus Power: the feeder is short. Drawing nothing.\n",
    );
  });

  it("⭐ short, enrolled: the posted loads being shed, each shed line marked", async () => {
    meter = {
      ok: true,
      facts: store({
        supply: "short",
        rate: "0.20",
        enrolled: true,
        order: ["the shop lights"],
        lines: [
          { label: "the shop lights", shed: true, drawFigure: "0", drawUnit: "W", kWh: "1.6", cost: "0.24" },
        ],
      }),
    };
    const out = await run(() => new PowerController());
    expect(out).toBe(
      [
        "The general store · the rate now is 0.20 · the feeder is short, and your posted loads are being shed:",
        "  the shop lights          off (shed by Terminus Power)",
        "1 the shop lights.  Enrolled in Terminus Power's demand response.",
        "",
      ].join("\n"),
    );
  });

  it("⚠ a refusal is the keeper’s, passed on to its row", async () => {
    meter = { ok: false, reason: "/system/energy/reasons/not-your-meter", facts: {} };
    expect(await run(() => new PowerController())).toBe("");
    expect(refused).toEqual([{ ok: false, reason: "/system/energy/reasons/not-your-meter", facts: {} }]);
  });
});

describe("⭐ power order", () => {
  beforeEach(installKeeper);

  it("bare lists the posted order — or says there is none", async () => {
    expect(await run(() => new PowerOrderController())).toBe("No posted order.\n");
    captured = [];
    meter = { ok: true, facts: store({ order: ["the shop lights", "the charger"] }) };
    expect(await run(() => new PowerOrderController())).toBe("1 the shop lights · 2 the charger\n");
  });

  it("⭐ places by arity: the appliance and the place, as typed, to the keeper", async () => {
    placed = {
      ok: true,
      facts: { label: "the shop lights", position: 1, ordinal: "first", plural: true, order: ["the shop lights"] },
    };
    expect(await run(() => new PowerOrderController(), { appliance: "lights", position: "1" })).toBe(
      "The shop lights are first in your order.\n",
    );
    expect(asked).toEqual([["placeInOrder", SHOP, "", "lights", "1"]]);
  });

  it("a second place lists the order", async () => {
    placed = {
      ok: true,
      facts: {
        label: "the charger",
        position: 2,
        ordinal: "second",
        plural: false,
        order: ["the shop lights", "the charger"],
      },
    };
    expect(await run(() => new PowerOrderController(), { appliance: "charger", position: "2" })).toBe(
      "The charger is second in your order: 1 the shop lights · 2 the charger.\n",
    );
  });

  it("off takes it out", async () => {
    placed = {
      ok: true,
      facts: { label: "the cold room", position: null, ordinal: "", plural: false, order: [] },
    };
    expect(await run(() => new PowerOrderController(), { appliance: "cold-room", position: "off" })).toBe(
      "The cold room is out of your order; the utility won't shed it alone.\n",
    );
  });

  it("⚠ an appliance with no place is the keeper’s to refuse — never a default", async () => {
    placed = { ok: false, reason: "/system/energy/reasons/bad-position", facts: {} };
    await run(() => new PowerOrderController(), { appliance: "lights" });
    expect(asked).toEqual([["placeInOrder", SHOP, "", "lights", ""]]);
    expect(refused).toEqual([placed]);
  });
});

describe("⭐ power enroll / withdraw", () => {
  beforeEach(installKeeper);

  it("enroll confirms in the utility’s name", async () => {
    enrollment = { ok: true, facts: { premises: "the general store", utility: "Terminus Power" } };
    expect(await run(() => new PowerEnrollController())).toBe(
      "The general store is enrolled in Terminus Power's demand response. When the feeder runs short, it may switch off your posted loads, first choices first, and credits each kWh at the rate then in force.\n",
    );
  });

  it("withdraw confirms, and says how it is shed from now", async () => {
    enrollment = { ok: true, facts: { premises: "the general store", utility: "Terminus Power" } };
    expect(await run(() => new PowerWithdrawController())).toBe(
      "The general store has left Terminus Power's demand response. If the feeder is short, it is shed whole, in Terminus Power's order.\n",
    );
  });

  it("⚠ already enrolled is the keeper’s refusal", async () => {
    enrollment = { ok: false, reason: "/system/energy/reasons/already-enrolled", facts: { premises: "The general store" } };
    expect(await run(() => new PowerEnrollController())).toBe("");
    expect(refused).toEqual([enrollment]);
  });
});

describe("⚠ no keeper, and the protocol's defaults", () => {
  it("⭐ with no keeper installed, power answers no-meter", async () => {
    vi.spyOn(Template, "findByPathInfix").mockResolvedValue([]);
    expect(await run(() => new PowerController())).toBe("");
    expect(refused).toEqual([{ ok: false, reason: "no-meter", facts: {} }]);
  });

  it("⭐ MeterKeeperMixin's defaults refuse no-meter, and it narrows", async () => {
    class Bare extends MeterKeeperMixin(Idea) {}
    const k = makeStuff(() => new Bare());
    const giver = await giverInShop();
    expect(MixinApi.isMeterKeeper(k)).toBe(true);
    const no = { ok: false, reason: "no-meter", facts: {} };
    const where = { placePath: SHOP, at: "" };
    expect(await k.meterFor(giver, where)).toEqual(no);
    expect(await k.placeInOrder(giver, where, "lights", "1")).toEqual(no);
    expect(await k.enroll(giver, where)).toEqual(no);
    expect(await k.withdraw(giver, where)).toEqual(no);
  });
});

describe("⭐ which meter — the keeper's, from anywhere (owner ruling 2026-12-03)", () => {
  beforeEach(installKeeper);

  it("⭐ every form hands the keeper the `--at` words as typed", async () => {
    enrollment = { ok: true, facts: { premises: "the general store", utility: "Terminus Power" } };
    placed = {
      ok: true,
      facts: { label: "the shop lights", position: 1, ordinal: "first", plural: true, order: ["the shop lights"] },
    };
    await run(() => new PowerController(), { at: "store" });
    await run(() => new PowerOrderController(), { at: "store" });
    await run(() => new PowerOrderController(), { at: "store", appliance: "lights", position: "1" });
    await run(() => new PowerEnrollController(), { at: "store" });
    await run(() => new PowerWithdrawController(), { at: "store" });
    expect(asked).toEqual([
      ["meterFor", SHOP, "store"],
      ["meterFor", SHOP, "store"],
      ["placeInOrder", SHOP, "store", "lights", "1"],
      ["enroll", SHOP, "store"],
      ["withdraw", SHOP, "store"],
    ]);
  });

  it("⭐ a giver nowhere hands an empty place — the keeper decides from what they hold", async () => {
    const giver = makeStuff(() => new NPC());
    const context = ctx(giver);
    await withRootContext(null, "power-verb.test", () => {
      ExecutionContextApi.tagActingAuthor(giver);
      return TestHarnessApi.actAs(giver, () =>
        makeStuff((() => new PowerController()) as never as () => Stuff & Ctrl).execute({} as never, context),
      );
    });
    expect(asked).toEqual([["meterFor", "", ""]]);
  });
});

describe("⭐ power is an app's verb (owner ruling 2026-12-03)", () => {
  const verbsOf = (ctor: unknown): string[] => CommandApi.collectSelfDefs(ctor).map((d) => d.getPrimaryVerb());

  beforeAll(async () => {
    CommandApi.clearCache();
    await CommandApi.preloadAll();
  });

  it("⭐ an app on the line affords `power`: PowerApp's self verbs are `power`", () => {
    expect(PowerApp.prototype).toBeInstanceOf(App);
    expect(verbsOf(PowerApp)).toEqual(["power"]);
  });

  it("⭐ without the app, a person has no `power`: Persona does not afford it", () => {
    class Person extends PersonaMixin(Idea) {}
    const verbs = verbsOf(Person);
    expect(verbs).toContain("title");
    expect(verbs).not.toContain("power");
  });
});
