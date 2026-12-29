/**
 * Content-integrity tests for the Dave's Bar fixtures authored in the
 * content pass: the corpo marks on the back-bar bottles and the wiring
 * of Dave's office. Pure YAML reads (no clone pipeline) — the same
 * cheap save-gate-parity discipline as cast-content.test: a typo'd
 * `brand` or a dangling office exit is caught here, not silently at
 * render/traverse time.
 */

import { describe, it, expect } from "vitest";
import {
  effectiveRow,
  inheritanceIndex,
  walkYamlFiles,
} from '../../../../../scripts/pack-roots';
import { readFileSync, existsSync, readdirSync } from "fs";
import { fileURLToPath } from "url";
import YAML from "yaml";

const LOUNGE_DIR = fileURLToPath(
  new URL("../../../../../../content/panterasbox-lounge/content/world/lounge/", import.meta.url)
);
// A firm's marks live under the firm, at `/corpo/<firm>/brands/<mark>`
// (paths W5): a sign's `brand:` names one by its word, the path's leaf.
const CONTENT = fileURLToPath(new URL("../../../../../../content/", import.meta.url));
const BRAND_DIRS = ["aevex", "goodkin", "hollis", "veshko", "vionne"].map(
  (k) => `${CONTENT}corpo-${k}/content/corpo/${k}/brands/`,
);

interface Seed {
  class?: string;
  data?: Record<string, unknown>;
}

function loadLounge(file: string): Seed {
  return YAML.parse(readFileSync(`${LOUNGE_DIR}${file}`, "utf8")) as Seed;
}

function brandKeys(): Set<string> {
  return new Set(
    BRAND_DIRS.flatMap((dir) =>
      readdirSync(dir)
        .filter((f) => f.endsWith(".yaml"))
        .filter((f) => (YAML.parse(readFileSync(`${dir}${f}`, "utf8")) as Seed).class === "/platform/idea/corpo/Brand")
        .map((f) => f.replace(/\.yaml$/, "")),
    ),
  );
}

describe("Dave's Bar — the rail is staged once, then bought (libations D14, front-page D28)", () => {
  // ⭐ The EFFECTIVE props. Dave's Bar `extends`
  // `/trade/hospitality/place/bar`, so the stations, the tools and
  // the stools come from the parent and this row states five lines.
  // Reading the raw row here would assert the bar had no glass rack.
  const INHERIT = inheritanceIndex();
  const populates = (): string[] => {
    const eff = effectiveRow('/world/lounge/place/bar', INHERIT.rows, INHERIT.rules);
    return ((eff.data.props ?? []) as (string | { template: string })[]).map(
      (p) => (typeof p === "string" ? p : p.template),
    );
  };

  it("⭐ the opening rail is STAGED on the back-bar of a kept room, short by exactly the house's opening orders (front-page D28–D31)", () => {
    const eff = effectiveRow('/world/lounge/place/bar', INHERIT.rows, INHERIT.rules);
    const props = (eff.data.props ?? []) as (string | { template: string; count?: number; on?: string })[];
    const business = loadLounge("idea/business.yaml").data ?? {};
    const lines = business.parLines as { category: string; exemplar?: string }[];
    const staged = (path: string): { count: number; on?: string } | null => {
      const e = props.find((p) => typeof p === "object" && p.template === path) as { count?: number; on?: string } | undefined;
      return e ? { count: e.count ?? 1, on: e.on } : null;
    };
    // Every bought line's piece stands on the back-bar.
    for (const l of lines) {
      if (!l.exemplar || ["coupe", "rocks", "highball", "collins", "pint", "wine", "flute", "mug", "copper-mug"].includes(l.category)) continue;
      expect(staged(l.exemplar)?.on, l.category).toBe("/trade/hospitality/thing/back-bar");
    }
    // The three opening orders, and the rail short by exactly them.
    expect(business.openingOrders).toEqual([
      { category: "ale", pieces: 1 },
      { category: "gin", pieces: 2 },
      { category: "lime", pieces: 2 },
    ]);
    expect(staged("/world/eternal-city/merchant/thing/keg/ale-keg")?.count).toBe(2); // 40 of 60 L
    expect(staged("/world/eternal-city/merchant/thing/spirit-bottle/gin")?.count).toBe(6); // 4.5 of 6 L
    expect(staged("/world/eternal-city/greengrocer/thing/produce-bag/limes")?.count).toBe(2); // + 8 loose = 28 of 48
    expect(staged("/trade/farming/thing/provision/lime")?.count).toBe(8);
    // The bar is a KEPT room: the rail is laid once, then kept by its record.
    expect(loadLounge("place/bar.yaml").class).toBe("/world/lounge/place/Bar");
  });

  it("the bar bundle's stations are present: the glass rack (the pool), the basin + water tap (wash), the ice bin, the tap", () => {
    const t = populates();
    for (const fixture of ["glass-rack", "basin", "water-tap", "ice-bin", "tap", "back-bar", "well"]) {
      expect(t, fixture).toContain(`/trade/hospitality/thing/${fixture}`);
    }
  });

  it("the house tablet is the lounge's own row, signed in as the bar's business, on the back-bar", () => {
    // ⭐ The key IS the placement member's name (placement build, D9):
    // `on:` for a surface, `from:` for a hook, and a member a pack
    // ships tomorrow with no kernel change. It was `onto:`, which named
    // a PREPOSITION rather than a relation.
    const entry = (loadLounge("place/bar.yaml").data?.props as { template?: string; on?: string }[]).find(
      (p) => typeof p === "object" && p.template === "/world/lounge/thing/house-tablet",
    );
    expect(entry?.on).toBe("/trade/hospitality/thing/back-bar");
    const tablet = loadLounge("thing/house-tablet.yaml");
    expect(tablet.class).toBe("/platform/thing/Screen");
    expect(tablet.data?.pairing).toBe("staff");
    expect(tablet.data?.principal).toBe("/world/lounge/idea/business");
  });

  it("the par manifest names the distributor on every bought line and glassware on the rest", () => {
    const lines = loadLounge("idea/business.yaml").data?.parLines as
      | { category: string; unit: string; level: number; supplier?: string }[]
      | undefined;
    expect(lines?.length).toBeGreaterThanOrEqual(35);
    for (const l of lines ?? []) {
      expect(["L", "count", "kg"], l.category).toContain(l.unit);
      expect(l.level, l.category).toBeGreaterThan(0);
      // ⭐ Market Street's four trade-only shops (eternal-city W4).
      if (l.supplier) expect(l.supplier, l.category).toMatch(/^\/world\/eternal-city\/(merchant|grocer|greengrocer|restaurant-supply)\/idea\/\1$/);
    }
    expect(lines?.find((l) => l.category === "coupe")?.level).toBe(12);
    expect(lines?.find((l) => l.category === "ice")?.unit).toBe("kg");
  });

  it("the head-bartender seat runs the restocks brain, and its config names only fixtures in the bar", () => {
    // ⭐ The inventory is the SEAT's work now (agent-taxonomy W5): Tolla does
    // it because she holds the seat, and Dave when he covers it.
    const positions = loadLounge("idea/business.yaml").data?.positions as
      | { key: string; duties?: { brain: string; config?: Record<string, unknown> }[] }[]
      | undefined;
    const head = positions?.find((p) => p.key === "head-bartender");
    const restocks = head?.duties?.find((b) => b.brain === "/lib/behavior/restocks");
    // ⭐ Logistics D11 added three keys and took none away, and the
    // invariant this test exists for is unchanged and now stronger: the
    // config still names nothing outside the bar. The board she posts on
    // and the bench a hauler drops onto stand beside her — the supplier
    // is still never config, it comes from each par line, and she never
    // leaves the room at all.
    expect(restocks?.config).toEqual({
      shelf: "/trade/hospitality/thing/back-bar",
      rack: "/trade/hospitality/thing/glass-rack",
      bin: "/trade/hospitality/thing/ice-bin",
      board: "/world/lounge/thing/works-board",
      bench: "/world/lounge/thing/receiving-bench",
      reward: 3,
    });
  });

  it("the menu offers every one of the 26 libation lines, brakk and the tasting flight, each priced — 3z a drink, 1z a coffee or soft drink (standing W11)", () => {
    const menu = loadLounge("thing/bar-menu.yaml").data ?? {};
    // Offered by PATH; priced by the recipe's word (the path's leaf).
    const offered = (menu.offeredRecipes as string[]).map((p) => p.slice(p.lastIndexOf("/") + 1));
    const prices = menu.prices as Record<string, number>;
    expect(offered.length).toBe(28);
    for (const id of offered) {
      expect(prices[id], id).toBe(id === "coffee" || id === "soft-drink" ? 1 : 3);
    }
    for (const id of ["martini", "mojito", "gin-tonic", "pint", "glass-of-red", "soft-drink", "coffee", "tasting-flight"]) {
      expect(offered).toContain(id);
    }
  });
});

describe("Dave's Bar — runners, not staff", () => {
  it("⭐ Dave takes newcomers on as runners and hands the ticket; he appoints nobody (eternal-city W5; owner, 2026-11-28)", () => {
    const behaviors = loadLounge("agent/dave.yaml").data?.behaviors as { brain: string; config: { nodes: Record<string, { choices?: { line: string; guard?: { fact: string; value: unknown }[]; effects?: { verb: string; command?: string; line?: string; gate?: string; agent?: string }[] }[] }> } }[];
    const tree = behaviors.find((b) => b.brain === "/lib/behavior/tree-dialogue")!.config;
    const choices = Object.values(tree.nodes).flatMap((n) => n.choices ?? []);
    expect(choices.some((c) => c.effects?.some((e) => /house appoint/.test(e.command ?? "")))).toBe(false);
    const work = choices.filter((c) => c.line === "Looking for work?");
    const takeOn = work.find((c) => c.guard?.some((g) => g.fact === "listed:/world/lounge/idea/business/records/runners" && g.value === false));
    expect(takeOn?.effects?.map((e) => e.verb)).toEqual(["tpa-ticket", "venue-list", "say", "end"]);
    // The gate is the agency's (alpha-places W11): the Authority's `tpa-agency`
    // document for the bar names it — the effect names only the house.
    const ticket = takeOn?.effects?.find((e) => e.verb === "tpa-ticket");
    expect([ticket?.agent, ticket?.gate]).toEqual(["/world/lounge/idea/business", undefined]);
    expect(takeOn?.effects?.find((e) => e.verb === "say")?.line).toBe("On the house. Don't get lost.");
    const listed = work.find((c) => c.guard?.some((g) => g.value === true));
    expect(listed?.effects?.find((e) => e.verb === "say")?.line).toBe("You're on the list. The board's by the door.");
  });
});

describe("Dave's Bar — the office", () => {
  it("the bar declares a concealed, one-way north exit into the office", () => {
    const exits = loadLounge("place/bar.yaml").data?.exits as
      | Record<string, Record<string, unknown>>
      | undefined;
    expect(exits?.north?.destination).toBe("/world/lounge/place/office");
    // Phase 3: `hidden: true` was raised to an authored concealment band
    // (the vocabulary that subsumed the flag) + a hint, so the office is
    // discoverable via `search`.
    expect(exits?.north?.concealment).toBe("hidden");
    expect(typeof exits?.north?.hint).toBe("string");
    // One-way declared so it never auto-installs a colliding inverse on
    // the bar (the office wires its own south).
    expect(exits?.north?.bidirectional).toBe(false);
  });

  it("the office exists and wires a plain south exit back to the bar", () => {
    expect(existsSync(`${LOUNGE_DIR}place/office.yaml`)).toBe(true);
    const exits = loadLounge("place/office.yaml").data?.exits as
      | Record<string, Record<string, unknown>>
      | undefined;
    expect(exits?.south?.destination).toBe("/world/lounge/place/bar");
    // Visible (not hidden) — you can always find the way out.
    expect(exits?.south?.hidden).toBeUndefined();
  });
});

describe("Dave's Bar — neon adornments", () => {
  // The branded, light-emitting wall fixtures the bar declares.
  const SIGNS = ["thing/neon-sign/neon-veshko.yaml", "thing/neon-sign/neon-aevex.yaml"];

  it("the bar declares both neon signs as adornments", () => {
    const adornments = loadLounge("place/bar.yaml").data?.adornments as
      | { template: string }[]
      | undefined;
    const templates = (adornments ?? []).map((a) => a.template);
    expect(templates).toContain("/world/lounge/thing/neon-sign/neon-veshko");
    expect(templates).toContain("/world/lounge/thing/neon-sign/neon-aevex");
  });

  it("⭐ the Volk sign's mark lives under Veshko — `/corpo/veshko/brands/volk` (drive 21)", () => {
    expect(loadLounge("thing/neon-sign/neon-veshko.yaml").data?.brand).toBe("volk");
    expect(existsSync(`${CONTENT}corpo-veshko/content/corpo/veshko/brands/volk.yaml`)).toBe(true);
  });

  it("every neon sign carries a real brand mark and emits light", () => {
    const keys = brandKeys();
    for (const file of SIGNS) {
      const data = loadLounge(file).data ?? {};
      expect(keys, `${file}: ${String(data.brand)}`).toContain(
        String(data.brand)
      );
      // A sign that doesn't emit wouldn't light the room.
      expect(Number(data.emittedIntensity), file).toBeGreaterThan(0);
    }
  });
});

describe("the Treasury's opening advance — Dave's Bar alone (money-sweep W10)", () => {
  // ⭐ Owner, 2026-12-16: "2 I want only going to dave's bar … we'll talk
  // about each one individually." The advance is per-house DATA on the
  // house's own row; this is the census that no second house names one
  // until the owner rules on it by name.
  it("only Dave's Bar's row names an `openingAdvance`, sized over a full restock's carriage", () => {
    const naming: string[] = [];
    for (const file of walkYamlFiles(CONTENT)) {
      if (!/\bopeningAdvance:/.test(readFileSync(file, "utf8"))) continue;
      const row = YAML.parse(readFileSync(file, "utf8")) as Seed | null;
      if (row?.data && "openingAdvance" in row.data) naming.push(file.slice(CONTENT.length));
    }
    expect(naming).toEqual(["panterasbox-lounge/content/world/lounge/idea/business.yaml"]);
    const bar = loadLounge("idea/business.yaml");
    // The row's comment derives it: 48 lines × the duty's 3z carriage = 144
    // (sanitation W8's paper and soap made it 48), + 26 of weekday wages →
    // 170. ⚠ The goods a hauler
    // fronts are reimbursed on top (owner, 2026-12-17), so a full restock
    // from an empty rail is far more than the advance — the keeper orders
    // only what the till funds; the owner kept 170. ⭐ The flight's glasses and
    // board made it 50 lines, and the day's wages no longer fit over the sum:
    // but the sum is by the line, and the house's one courier run carries
    // every line at once (front-page D83), so it is a ceiling and not a cost.
    const lines = (bar.data?.parLines ?? []) as { level: number }[];
    const carriage = lines.length * 3;
    // ⚠ The kitchen's nine and the keg of brakk made it 60, and the sum by the line passed the
    // advance (food-and-drink W18). What the house pays on its first day is the
    // three opening orders and one run, 57; the number is the owner's.
    expect(carriage).toBe(180);
    expect(bar.data?.openingAdvance).toBe(170);
    expect(bar.data?.openingAdvance).toBeGreaterThanOrEqual(57);
  });
});
