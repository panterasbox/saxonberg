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
} from '../../../../../scripts/pack-roots';
import { readFileSync, existsSync, readdirSync } from "fs";
import { fileURLToPath } from "url";
import YAML from "yaml";

const LOUNGE_DIR = fileURLToPath(
  new URL("../../../../../../content/saxonberg-lounge/content/world/lounge/", import.meta.url)
);
// Brands live in the five corpo packs (each corpo's own marks) plus the
// generic-objects pack for the one independent brand (crowsfoot-gin, `owner: ""`).
const CONTENT = fileURLToPath(new URL("../../../../../../content/", import.meta.url));
const BRAND_DIRS = [
  ...["aevex", "goodkin", "hollis", "veshko", "vionne"].map(
    (k) => `${CONTENT}corpo-${k}/content/stuff/idea/corpo/Brand/`,
  ),
  `${CONTENT}trade-distilling/content/stuff/idea/corpo/Brand/`,
];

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
        .map((f) => {
          const seed = YAML.parse(readFileSync(`${dir}${f}`, "utf8")) as Seed;
          return String(seed.data?.key ?? "");
        }),
    ),
  );
}

describe("Dave's Bar — the rail is bought, never populated (libations D14)", () => {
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

  it("no bottle rides `props` — the keeper's restocks beat stocks the rail by ORDERING", () => {
    for (const t of populates()) expect(t, t).not.toMatch(/bottle|keg|crate/);
    for (const f of ["gin-bottle", "vermouth-bottle", "rum-bottle", "lime-bottle"]) {
      expect(existsSync(`${LOUNGE_DIR}thing/${f}.yaml`), f).toBe(false);
    }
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

  it("⭐ the par manifest buys every line on Market Street — one of its four shops (alpha-places W7)", () => {
    const lines = loadLounge("idea/business.yaml").data?.parLines as
      | { category: string; unit: string; level: number; supplier?: string }[]
      | undefined;
    expect(lines?.length).toBeGreaterThanOrEqual(35);
    const shop = (leaf: string): string => `/world/eternal-city/market-street/idea/${leaf}`;
    const shops = new Set(["wine-merchant", "greengrocer", "grocer", "restaurant-supply"].map(shop));
    for (const l of lines ?? []) {
      expect(["L", "count", "kg"], l.category).toContain(l.unit);
      expect(l.level, l.category).toBeGreaterThan(0);
      // Every line, glassware included, names a Market Street shop.
      expect(shops.has(l.supplier ?? ""), `${l.category}: ${l.supplier}`).toBe(true);
    }
    const from = (category: string): string | undefined => lines?.find((l) => l.category === category)?.supplier;
    expect(from("gin")).toBe(shop("wine-merchant"));
    expect(from("lager")).toBe(shop("wine-merchant"));
    expect(from("ice")).toBe(shop("greengrocer"));
    expect(from("lime")).toBe(shop("greengrocer"));
    expect(from("tonic")).toBe(shop("grocer"));
    expect(from("vinegar")).toBe(shop("grocer"));
    expect(from("coupe")).toBe(shop("restaurant-supply"));
    expect(lines?.find((l) => l.category === "coupe")?.level).toBe(12);
    expect(lines?.find((l) => l.category === "ice")?.unit).toBe("kg");
  });

  it("⭐ the runner seat (alpha-places D27): two places, no wage, buys for the house, hired on the spot", () => {
    const positions = loadLounge("idea/business.yaml").data?.positions as
      | { key: string; noun?: string; wageRate?: number; headcount?: number; purchases?: boolean; hiring?: string }[]
      | undefined;
    expect(positions?.find((p) => p.key === "runner")).toEqual({
      key: "runner",
      noun: "runner",
      wageRate: 0,
      headcount: 2,
      purchases: true,
      hiring: "on-the-spot",
    });
  });

  it("the head-bartender seat runs the restocks brain, and its config names only fixtures in the bar", () => {
    // ⭐ The inventory is the SEAT's work now (agent-taxonomy W5): Mara does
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
      board: "/trade/haulage/thing/works-board",
      bench: "/trade/haulage/thing/receiving-bench",
      reward: 30,
    });
  });

  it("the menu offers every one of the 24 libation lines, each priced", () => {
    const menu = loadLounge("thing/bar-menu.yaml").data ?? {};
    // Offered by PATH; priced by the recipe's word (the path's leaf).
    const offered = (menu.offeredRecipes as string[]).map((p) => p.slice(p.lastIndexOf("/") + 1));
    const prices = menu.prices as Record<string, number>;
    expect(offered.length).toBeGreaterThanOrEqual(24);
    for (const id of offered) expect(prices[id], id).toBeGreaterThan(0);
    for (const id of ["martini", "mojito", "gin-tonic", "pint", "glass-of-red", "soft-drink", "coffee"]) {
      expect(offered).toContain(id);
    }
  });
});

describe("Dave's Bar — no player staff yet", () => {
  it("⭐ Dave hires nobody: no work offered and no appointment anywhere in his tree (owner, 2026-11-28)", () => {
    const behaviors = loadLounge("agent/dave.yaml").data?.behaviors as { brain: string; config: { nodes: Record<string, { choices?: { line: string; effects?: { verb: string; command?: string }[] }[] }> } }[];
    const tree = behaviors.find((b) => b.brain === "/lib/behavior/tree-dialogue")!.config;
    const choices = Object.values(tree.nodes).flatMap((n) => n.choices ?? []);
    expect(choices.some((c) => /work/i.test(c.line))).toBe(false);
    expect(choices.some((c) => c.effects?.some((e) => /house appoint/.test(e.command ?? "")))).toBe(false);
    expect(tree.nodes.work).toBeUndefined();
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
  const SIGNS = ["thing/neon-veshko.yaml", "thing/neon-aevex.yaml"];

  it("the bar declares both neon signs as adornments", () => {
    const adornments = loadLounge("place/bar.yaml").data?.adornments as
      | { template: string }[]
      | undefined;
    const templates = (adornments ?? []).map((a) => a.template);
    expect(templates).toContain("/world/lounge/thing/neon-veshko");
    expect(templates).toContain("/world/lounge/thing/neon-aevex");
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
