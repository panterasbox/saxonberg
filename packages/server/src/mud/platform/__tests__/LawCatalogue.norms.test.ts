/**
 * A norm is a typed clause of a house-rule provision (sanitation R1, D143,
 * D144): the lounge's house rules and the Sump's parse with their norms;
 * every refusal D143 names; `normAt` walks the parcels up from a place —
 * the longest `at` wins, the nearer parcel before the farther, a tie is said
 * once and the first stands — and nothing anywhere expects nothing.
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi, type MockInstance } from "vitest";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import YAML from "yaml";
import LawCatalogue from "../idea/catalogue/LawCatalogue";
import { makeStuff } from "../../lib/security/__tests__/test-setup";
import { DocumentApi } from "../../api/document";
import { DiagnosticApi } from "../../api/diagnostics";
import { ParcelApi } from "../../api/parcel";
import { StuffApi } from "../../api/stuff";
import type { StoredDocument } from "../../lib/document/StoredDocument";
import type { ParcelRecord } from "../../lib/parcel/ParcelRecord";

const CONTENT = fileURLToPath(new URL("../../../../../content/", import.meta.url));
const LOUNGE_RULES = "/world/lounge/law/house-rules";
const SUMP_RULES = "/world/terminus/law/sump-house-rules";

function shipped(file: string): Record<string, unknown> {
  return YAML.parse(readFileSync(CONTENT + file, "utf8")) as Record<string, unknown>;
}

function doc(path: string, data: Record<string, unknown>, kind = "law"): StoredDocument {
  return { getPath: () => path, getKind: () => kind, getData: () => data } as unknown as StoredDocument;
}

/** A proprietary instrument with one article of provisions. */
function rules(provisions: unknown[], process = "proprietary"): Record<string, unknown> {
  return {
    title: "House Rules of the Test",
    instrument: "prohibition",
    status: "draft",
    version: "v0",
    enactment: { process, body: "the holder" },
    articles: [{ id: "1", provisions }],
  };
}

function norm(n: Record<string, unknown>, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { id: "1.1", text: "Keep it tidy.", enforcement: "norm", norm: n, ...extra };
}

describe("the norm clause (D143)", () => {
  const cat = (): LawCatalogue => makeStuff(() => new LawCatalogue());

  it("⭐ the lounge's house rules parse with two norms, the Sump's with one", () => {
    const lounge = cat().parse(shipped("panterasbox-lounge/content/law/house-rules.yaml"), LOUNGE_RULES);
    expect(lounge.getNorms().map((n) => [n.getCitation(), n.getAt(), n.getUpkeep(), n.getStaffWash()])).toEqual([
      ["house-rules/2.4", "/world/lounge/place/bar", null, true],
      ["house-rules/3.1", "/world/lounge/place/restroom", "clean", null],
    ]);
    expect(lounge.getNorms()[0]?.getRef().text).toBe("Staff wash their hands before they serve.");
    expect(lounge.getNorms()[1]?.getRef().text).toBe("Leave the restroom as clean as you found it.");
    const sump = cat().parse(shipped("test-fixtures/content/law/sump-house-rules.yaml"), SUMP_RULES);
    expect(sump.getTitle()).toBe("House Rules of the Sump");
    expect(sump.getNorms().map((n) => [n.getAt(), n.getUpkeep()])).toEqual([["/world/terminus/city/market/dive-bar", "soiled"]]);
    expect(sump.getNorms()[0]?.getRef().text).toBe("Nobody here minds the state of the restroom.");
  });

  it("`at` omitted is the holder's whole extent", () => {
    const [n] = cat().parse(rules([norm({ upkeep: "marked" })]), "/world/x/law/r").getNorms();
    expect(n?.getAt()).toBe("/world/x");
  });

  it("a repealed provision states nothing", () => {
    expect(cat().parse(rules([norm({ upkeep: "marked" }, { repealed: "v1" })]), "/world/x/law/r").getNorms()).toEqual([]);
  });

  for (const [why, provision, process, path, message] of [
    ["an unknown key", norm({ upkeep: "clean", dress: "formal" }), "proprietary", "/world/x/law/r", /'dress' is not a dimension/],
    ["a band outside the soil bands", norm({ upkeep: "spotless" }), "proprietary", "/world/x/law/r", /upkeep is one of clean · marked · soiled · filthy/],
    ["a staffWash that is not a boolean", norm({ staffWash: "yes" }), "proprietary", "/world/x/law/r", /staffWash is true or false/],
    ["an `at` past the holder's extent", norm({ upkeep: "clean", at: "/world/y/room" }), "proprietary", "/world/x/law/r", /reaches past the holder's extent \/world\/x/],
    ["an `at` that only shares a prefix", norm({ upkeep: "clean", at: "/world/xy" }), "proprietary", "/world/x/law/r", /reaches past/],
    ["a relative `at`", norm({ upkeep: "clean", at: "room" }), "proprietary", "/world/x/law/r", /absolute path/],
    ["a norm on a wall", norm({ upkeep: "clean" }, { enforcement: "wall" }), "proprietary", "/world/x/law/r", /enforcement: norm/],
    ["a norm in the Compact's own law", norm({ upkeep: "clean" }), "founding", "/compact/law/test-act", /must be proprietary/],
    ["a norm that states nothing", norm({ at: "/world/x" }), "proprietary", "/world/x/law/r", /neither upkeep nor staffWash/],
  ] as const) {
    it(`refuses ${why}, by its citation`, () => {
      expect(() => cat().parse(rules([provision], process), path)).toThrow(message);
      expect(() => cat().parse(rules([provision], process), path)).toThrow(/law r\/1\.1|law test-act\/1\.1/);
    });
  }
});

/** The parcels a place's walk passes: extent → parent. */
const PARCELS: Record<string, string | null> = {
  "/world/lounge": null,
  "/world/terminus": null,
  "/world/terminus/city/market": "/world/terminus",
  "/world/terminus/city/market/bathhouse": "/world/terminus/city/market",
};

function record(extent: string): ParcelRecord {
  return { getExtent: () => extent, getParentParcel: () => PARCELS[extent] ?? null } as unknown as ParcelRecord;
}

describe("normAt — the house rules over a place (D144)", () => {
  let stored: StoredDocument[];
  let list: MockInstance<(prefix: string) => Promise<StoredDocument[]>>;
  let diagnosed: string[];

  const cat = (): LawCatalogue => StuffApi.singletonSync("/platform/idea/catalogue/LawCatalogue", () => new LawCatalogue());

  beforeEach(() => {
    vi.restoreAllMocks();
    stored = [
      doc(LOUNGE_RULES, shipped("panterasbox-lounge/content/law/house-rules.yaml")),
      doc(SUMP_RULES, shipped("test-fixtures/content/law/sump-house-rules.yaml")),
    ];
    list = vi.spyOn(DocumentApi, "list").mockImplementation(async (prefix: string) =>
      stored.filter((d) => d.getPath().startsWith(`${prefix}/`)),
    );
    vi.spyOn(ParcelApi, "coveringParcelOfSync").mockImplementation((path: string) => {
      const extent = Object.keys(PARCELS)
        .filter((e) => path === e || path.startsWith(`${e}/`))
        .sort((a, b) => b.length - a.length)[0];
      return extent === undefined ? null : record(extent);
    });
    diagnosed = [];
    vi.spyOn(DiagnosticApi, "record").mockImplementation((async (d: { message: string }) => {
      diagnosed.push(d.message);
    }) as never);
    cat().forget();
  });
  afterEach(() => {
    cat().forget();
    vi.restoreAllMocks();
  });

  it("⭐ the lounge: clean at the restroom, staff wash at the bar, nothing in the lounge room", async () => {
    expect(await cat().normAt(["/world/lounge/place/restroom"])).toEqual({ upkeep: "clean", staffWash: false });
    expect(await cat().normAt(["/world/lounge/place/bar"])).toEqual({ upkeep: null, staffWash: true });
    expect(await cat().normAt(["/world/lounge/place/lounge"])).toEqual({ upkeep: null, staffWash: false });
  });

  it("⭐ the Sump: soiled at both its rooms, through the market's parcel to the realm's; nothing in the square", async () => {
    for (const room of ["bar", "restroom"]) {
      expect(await cat().normAt([`/world/terminus/city/market/dive-bar/${room}`])).toEqual({ upkeep: "soiled", staffWash: false });
    }
    expect(await cat().normAt(["/world/terminus/city/market/square"])).toEqual({ upkeep: null, staffWash: false });
  });

  it("a keyed room answers by its second path (its template path) when its key does not match", async () => {
    expect(await cat().normAt(["/world/lounge/keyed/abc", "/world/lounge/place/restroom"])).toEqual({ upkeep: "clean", staffWash: false });
  });

  it("an unclaimed place, and an empty ask, expect nothing", async () => {
    expect(await cat().normAt(["/world/nowhere/room"])).toEqual({ upkeep: null, staffWash: false });
    expect(await cat().normAt([])).toEqual({ upkeep: null, staffWash: false });
  });

  it("the longest `at` wins within one holder's rules", async () => {
    stored = [doc("/world/terminus/law/r", rules([
      norm({ upkeep: "soiled" }),
      norm({ upkeep: "clean", at: "/world/terminus/city/market/cafe" }, { id: "1.2" }),
    ]))];
    expect((await cat().normAt(["/world/terminus/city/market/cafe/kitchen"])).upkeep).toBe("clean");
    expect((await cat().normAt(["/world/terminus/city/market/stall"])).upkeep).toBe("soiled");
  });

  it("the nearer parcel's rules stand before the farther's, dimension by dimension", async () => {
    stored = [
      doc("/world/terminus/law/r", rules([norm({ upkeep: "soiled", staffWash: true, at: "/world/terminus/city/market/bathhouse/hall" })])),
      doc("/world/terminus/city/market/bathhouse/law/r", rules([norm({ upkeep: "clean" })])),
    ];
    expect(await cat().normAt(["/world/terminus/city/market/bathhouse/hall"])).toEqual({ upkeep: "clean", staffWash: true });
  });

  it("two clauses at one place on one dimension: said once, the first in path order stands", async () => {
    stored = [
      doc("/world/terminus/law/b", rules([norm({ upkeep: "filthy", at: "/world/terminus/x" })])),
      doc("/world/terminus/law/a", rules([norm({ upkeep: "marked", at: "/world/terminus/x" })])),
    ];
    expect((await cat().normAt(["/world/terminus/x"])).upkeep).toBe("marked");
    expect((await cat().normAt(["/world/terminus/x/y"])).upkeep).toBe("marked");
    expect(diagnosed).toHaveLength(1);
    expect(diagnosed[0]).toMatch(/upkeep at \/world\/terminus\/x is stated by a\/1\.1 and again by b\/1\.1; a\/1\.1 stands/);
  });

  it("a malformed house rule is said once and expects nothing; its neighbours still read", async () => {
    stored = [
      doc("/world/terminus/law/bad", rules([norm({ upkeep: "spotless" })])),
      doc(SUMP_RULES, shipped("test-fixtures/content/law/sump-house-rules.yaml")),
    ];
    expect((await cat().normAt(["/world/terminus/city/market/dive-bar"])).upkeep).toBe("soiled");
    await cat().normAt(["/world/terminus/city/market/dive-bar"]);
    expect(diagnosed.filter((m) => m.includes("bad/1.1"))).toHaveLength(1);
  });

  it("each holder's rules are read once, and read again once forgotten", async () => {
    await cat().normAt(["/world/lounge/place/bar"]);
    await cat().normAt(["/world/lounge/place/restroom"]);
    expect(list.mock.calls.filter(([p]) => p === "/world/lounge/law")).toHaveLength(1);
    stored = [doc(LOUNGE_RULES, rules([norm({ upkeep: "marked", at: "/world/lounge/place/restroom" })]))];
    cat().forget([LOUNGE_RULES]);
    expect((await cat().normAt(["/world/lounge/place/restroom"])).upkeep).toBe("marked");
  });

  it("P29: a norm sets no setting, pays nothing, schedules nothing", () => {
    const law = makeStuff(() => new LawCatalogue()).parse(shipped("panterasbox-lounge/content/law/house-rules.yaml"), LOUNGE_RULES);
    expect([law.getParameters(), law.getAwards(), law.getSchedule()]).toEqual([[], [], []]);
  });
});
