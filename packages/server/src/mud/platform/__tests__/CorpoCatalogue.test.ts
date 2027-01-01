/**
 * CorpoCatalogue tests — warm-from-templates over two leaf rosters, corpo /
 * brand key lookup, the portfolio forward edge, rivalry reads, the
 * independent (empty-owner) case, malformed-entry rejection, cold state,
 * and singleton destruct refusal.
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import CorpoCatalogue from "../idea/catalogue/CorpoCatalogue";
import Corpo from "../idea/corpo/Corpo";
import Brand from "../idea/corpo/Brand";
import { StuffApi } from "../../api/stuff";
import { ShadowApi } from "../../api/shadow";
import { Template } from "../../lib/stuff/Template";
import { makeStuff } from "../../lib/security/__tests__/test-setup";

type Loose = Record<string, unknown>;

/**
 * A brand seed is `{ path, ...data }` — a mark is a row at its owner's path
 * (paths W5), found by its class wherever it lies.
 */
function stubTemplates(corpos: Loose[], brands: Loose[]): void {
  vi.spyOn(Template, "findByClass").mockImplementation(
    async (classPath: string) =>
      (classPath === Brand.CLASS_PATH
        ? brands.map(({ path, ...data }) => ({ path, class: Brand.CLASS_PATH, data }))
        : classPath === Corpo.CLASS_PATH
          ? corpos.map((seed) => ({ path: `/corpo/${String(seed.key)}/idea/${String(seed.key)}`, class: Corpo.CLASS_PATH, data: seed }))
          : []) as unknown as Template[],
  );
}

async function warm(corpos: Loose[], brands: Loose[]): Promise<CorpoCatalogue> {
  stubTemplates(corpos, brands);
  const cat = makeStuff(() => new CorpoCatalogue());
  await cat.onCreate();
  return cat;
}

const CORPOS: Loose[] = [
  { key: "veshko", label: "Veshko", sector: "industry", rivals: ["aevex"] },
  { key: "goodkin", label: "Goodkin", rivals: [] },
  { key: "vionne", label: "Vionne", rivals: ["hollis"] },
  { key: "hollis", label: "Hollis", rivals: ["vionne"] },
  { key: "aevex", label: "Aevex", rivals: ["veshko"] },
];

const BRANDS: Loose[] = [
  { path: "/corpo/veshko/brands/volk", name: "Volk", category: "vodka" },
  { path: "/corpo/vionne/brands/vionne-noir", name: "Vionne Noir", category: "gin" },
  { path: "/test/yard/idea/crowsfoot-gin", name: "Crowsfoot Gin", category: "gin" },
];

describe("CorpoCatalogue", () => {
  beforeEach(() => {
    StuffApi.clearAll();
    ShadowApi._clearAllForTesting();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("warms both rosters — corpos by `key`, marks by path", async () => {
    const cat = await warm(CORPOS, BRANDS);
    expect(cat.getCorpo("veshko")?.label).toBe("Veshko");
    expect(cat.getBrand("/corpo/veshko/brands/volk")?.name).toBe("Volk");
    expect(cat.allCorpos()).toHaveLength(5);
    expect(cat.allBrands()).toHaveLength(3);
  });

  it("⭐ only the row in a firm's own folder speaks for it: one saved in a person's home is no firm", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    stubTemplates([], BRANDS);
    const row = (path: string, label: string): Loose => ({ path, class: Corpo.CLASS_PATH, data: { key: "hollis", label } });
    vi.spyOn(Template, "findByClass").mockImplementation(
      async (classPath: string) =>
        (classPath === Corpo.CLASS_PATH
          ? [row("/corpo/hollis/idea/hollis", "Hollis"), row("/home/ada/hollis", "Ada's Hollis"), row("/corpo/vionne/idea/hollis", "Vionne's Hollis")]
          : []) as unknown as Template[],
    );
    const cat = makeStuff(() => new CorpoCatalogue());
    await cat.onCreate();
    expect(cat.allCorpos().map((c) => c.label)).toEqual(["Hollis"]);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it("⭐ a mark is named by path, or by its word while the word names one mark (paths W5)", async () => {
    const cat = await warm(CORPOS, BRANDS);
    expect(cat.getBrand("volk")?.path).toBe("/corpo/veshko/brands/volk");
    expect(cat.getBrand("volk")?.key).toBe("volk");
    expect(cat.getBrand("brands/volk")?.name).toBe("Volk");
    expect(cat.getBrand("crowsfoot-gin")?.path).toBe("/test/yard/idea/crowsfoot-gin");
    expect(cat.getBrand("nope")).toBeNull();
    // Two marks one word: the word names neither — give the path.
    const twin = await warm(CORPOS, [...BRANDS, { path: "/corpo/aevex/brands/volk", name: "Aevex Volk" }]);
    expect(twin.getBrand("volk")).toBeNull();
    expect(twin.getBrand("aevex/brands/volk")?.name).toBe("Aevex Volk");
    expect(twin.getBrand("/corpo/veshko/brands/volk")?.name).toBe("Volk");
  });

  it("⭐ a firm's folder says whose the mark is; elsewhere the row's `owner` does", async () => {
    const cat = await warm(CORPOS, [
      ...BRANDS,
      { path: "/test/line/idea/greywater", name: "Greywater", owner: "greywater" },
    ]);
    expect(cat.getBrand("volk")?.owner).toBe("veshko");
    expect(cat.getBrand("crowsfoot-gin")?.owner).toBe("");
    expect(cat.getBrand("greywater")?.owner).toBe("greywater");
  });

  it("defaults a missing label to the key and a missing owner to ''", async () => {
    const cat = await warm([{ key: "veshko" }], [{ path: "/stuff/idea/volk" }]);
    expect(cat.getCorpo("veshko")?.label).toBe("veshko");
    expect(cat.getBrand("volk")?.owner).toBe("");
    expect(cat.getBrand("volk")?.name).toBe("volk");
  });

  it("builds the portfolio forward edge, excluding independents", async () => {
    const cat = await warm(CORPOS, BRANDS);
    expect(cat.portfolioOf("veshko")).toEqual(["/corpo/veshko/brands/volk"]);
    expect(cat.portfolioOf("vionne")).toEqual(["/corpo/vionne/brands/vionne-noir"]);
    // Crowsfoot is independent (empty owner) — in no corpo's portfolio.
    expect(cat.portfolioOf("goodkin")).toEqual([]);
  });

  it("exposes the rivalry edges", async () => {
    const cat = await warm(CORPOS, BRANDS);
    expect(cat.rivalsOf("vionne")).toEqual(["hollis"]);
    expect(cat.rivalsOf("veshko")).toEqual(["aevex"]);
    expect(cat.rivalsOf("goodkin")).toEqual([]);
  });

  it("a firm is keyed by its folder, whatever its row says its key is", async () => {
    stubTemplates([], BRANDS);
    vi.spyOn(Template, "findByClass").mockImplementation(
      async (classPath: string) =>
        (classPath === Corpo.CLASS_PATH
          ? [{ path: "/corpo/veshko/idea/veshko", class: Corpo.CLASS_PATH, data: { key: "hollis", label: "Veshko" } }]
          : []) as unknown as Template[],
    );
    const cat = makeStuff(() => new CorpoCatalogue());
    await cat.onCreate();
    expect(cat.hasCorpo("hollis")).toBe(false);
    expect(cat.getCorpo("veshko")?.label).toBe("Veshko");
  });

  it("⚠ a cold (un-warmed) read throws — never reads as empty (documents D7)", () => {
    const cat = makeStuff(() => new CorpoCatalogue());
    expect(() => cat.getCorpo("veshko")).toThrow(/not resident/);
  });

  it("returns defensive copies callers can't mutate", async () => {
    const cat = await warm(CORPOS, BRANDS);
    const rivals = cat.rivalsOf("veshko");
    rivals.push("hollis");
    expect(cat.rivalsOf("veshko")).toEqual(["aevex"]);
    const portfolio = cat.portfolioOf("veshko");
    portfolio.push("xxx");
    expect(cat.portfolioOf("veshko")).toEqual(["/corpo/veshko/brands/volk"]);
  });

  it("refuses to be destructed", async () => {
    const cat = await warm(CORPOS, BRANDS);
    expect(cat.canDestruct().ok).toBe(false);
  });
});
