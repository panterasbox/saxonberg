/**
 * A norm is a typed clause of a house-rule provision (sanitation R1, D143,
 * D144), over synthetic house rules shaped as the lounge's and the Sump's
 * (the shipped rows are parsed beside their content, in the test-fixtures
 * pack); every refusal D143 names; `normAt` walks the parcels up from a place —
 * the longest `at` wins, the nearer parcel before the farther, a tie is said
 * once and the first stands — and nothing anywhere expects nothing.
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi, type MockInstance } from "vitest";
import LawCatalogue from "../idea/catalogue/LawCatalogue";
import { UPKEEP } from "../../lib/cleanliness/Soilable";
import { FOOTWEAR, STAFF_WASH } from "../../lib/cleanliness/Hygiene";
import { TABLE_SETTING } from "../../lib/craft/PlaceSetting";
import { installPlaceSettings } from "../../lib/craft/__tests__/place-setting-fixtures";
import { makeStuff } from "../../lib/security/__tests__/test-setup";
import { DocumentApi } from "../../api/document";
import { DiagnosticApi } from "../../api/diagnostics";
import { ParcelApi } from "../../api/parcel";
import { StuffApi } from "../../api/stuff";
import type { StoredDocument } from "../../lib/document/StoredDocument";
import type { ParcelRecord } from "../../lib/parcel/ParcelRecord";

const LOUNGE_RULES = "/test/lounge/law/house-rules";
const SUMP_RULES = "/test/terminus/law/sump-house-rules";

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

/** A lounge's rules: staff wash at the bar (2.4), the restroom kept clean (3.1). */
function loungeRules(): Record<string, unknown> {
  return {
    ...rules([]),
    articles: [
      { id: "2", provisions: [{ id: "2.4", text: "Staff wash their hands before they serve.", enforcement: "norm", norm: { staffWash: true, at: "/test/lounge/place/bar" } }] },
      { id: "3", provisions: [{ id: "3.1", text: "Leave the restroom as clean as you found it.", enforcement: "norm", norm: { upkeep: "clean", at: "/test/lounge/place/restroom" } }] },
    ],
  };
}

/** A dive bar's rules: its restroom tolerates soiled. */
function sumpRules(): Record<string, unknown> {
  return { ...rules([norm({ upkeep: "soiled", at: "/test/terminus/city/market/dive-bar" })]), title: "House Rules of the Sump" };
}

describe("the norm clause (D143)", () => {
  const cat = (): LawCatalogue => makeStuff(() => new LawCatalogue());

  it("⭐ a lounge's house rules parse with two norms, a dive bar's with one", () => {
    const lounge = cat().parse(loungeRules(), LOUNGE_RULES);
    expect(lounge.getNorms().map((n) => [n.getCitation(), n.getAt(), n.getStated("upkeep"), n.getStated("staffWash")])).toEqual([
      ["house-rules/2.4", "/test/lounge/place/bar", undefined, true],
      ["house-rules/3.1", "/test/lounge/place/restroom", "clean", undefined],
    ]);
    expect(lounge.getNorms()[0]?.getRef().text).toBe("Staff wash their hands before they serve.");
    expect(lounge.getNorms()[1]?.getRef().text).toBe("Leave the restroom as clean as you found it.");
    const sump = cat().parse(sumpRules(), SUMP_RULES);
    expect(sump.getTitle()).toBe("House Rules of the Sump");
    expect(sump.getNorms().map((n) => [n.getAt(), n.getStated("upkeep")])).toEqual([["/test/terminus/city/market/dive-bar", "soiled"]]);
  });

  it("`at` omitted is the holder's whole extent", () => {
    const [n] = cat().parse(rules([norm({ upkeep: "marked" })]), "/test/x/law/r").getNorms();
    expect(n?.getAt()).toBe("/test/x");
  });

  it("a repealed provision states nothing", () => {
    expect(cat().parse(rules([norm({ upkeep: "marked" }, { repealed: "v1" })]), "/test/x/law/r").getNorms()).toEqual([]);
  });

  for (const [why, provision, process, path, message] of [
    ["an `at` past the holder's extent", norm({ upkeep: "clean", at: "/test/y/room" }), "proprietary", "/test/x/law/r", /reaches past the holder's extent \/test\/x/],
    ["an `at` that only shares a prefix", norm({ upkeep: "clean", at: "/test/xy" }), "proprietary", "/test/x/law/r", /reaches past/],
    ["a relative `at`", norm({ upkeep: "clean", at: "room" }), "proprietary", "/test/x/law/r", /absolute path/],
    ["a norm on a wall", norm({ upkeep: "clean" }, { enforcement: "wall" }), "proprietary", "/test/x/law/r", /enforcement: norm/],
    ["a norm in the Compact's own law", norm({ upkeep: "clean" }), "founding", "/compact/law/test-act", /must be proprietary/],
  ] as const) {
    it(`refuses ${why}, by its citation`, () => {
      expect(() => cat().parse(rules([provision], process), path)).toThrow(message);
      expect(() => cat().parse(rules([provision], process), path)).toThrow(/law r\/1\.1|law test-act\/1\.1/);
    });
  }
});

/** The parcels a place's walk passes: extent → parent. */
const PARCELS: Record<string, string | null> = {
  "/test/lounge": null,
  "/test/terminus": null,
  "/test/terminus/city/market": "/test/terminus",
  "/test/terminus/city/market/bathhouse": "/test/terminus/city/market",
};

function record(extent: string): ParcelRecord {
  return { getExtent: () => extent, getParentParcel: () => PARCELS[extent] ?? null } as unknown as ParcelRecord;
}

describe("normAt — the house rules over a place (D144)", () => {
  /** What the house rules over a place say, on every subject the kernel's own judges declare. */
  const all = async (paths: string[]): Promise<unknown> => ({
    upkeep: await cat().normAt(UPKEEP, paths),
    staffWash: await cat().normAt(STAFF_WASH, paths),
    footwear: await cat().normAt(FOOTWEAR, paths),
  });
  let stored: StoredDocument[];
  let list: MockInstance<(prefix: string) => Promise<StoredDocument[]>>;
  let diagnosed: string[];

  const cat = (): LawCatalogue => StuffApi.singletonSync("/platform/idea/catalogue/LawCatalogue", () => new LawCatalogue());

  beforeEach(() => {
    vi.restoreAllMocks();
    stored = [
      doc(LOUNGE_RULES, loungeRules()),
      doc(SUMP_RULES, sumpRules()),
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
    expect(await all(["/test/lounge/place/restroom"])).toEqual({ upkeep: "clean", staffWash: false, footwear: null });
    expect(await all(["/test/lounge/place/bar"])).toEqual({ upkeep: null, staffWash: true, footwear: null });
    expect(await all(["/test/lounge/place/lounge"])).toEqual({ upkeep: null, staffWash: false, footwear: null });
  });

  it("⭐ the Sump: soiled at both its rooms, through the market's parcel to the realm's; nothing in the square", async () => {
    for (const room of ["bar", "restroom"]) {
      expect(await all([`/test/terminus/city/market/dive-bar/${room}`])).toEqual({ upkeep: "soiled", staffWash: false, footwear: null });
    }
    expect(await all(["/test/terminus/city/market/square"])).toEqual({ upkeep: null, staffWash: false, footwear: null });
  });

  it("a keyed room answers by its second path (its template path) when its key does not match", async () => {
    expect(await all(["/test/lounge/keyed/abc", "/test/lounge/place/restroom"])).toEqual({ upkeep: "clean", staffWash: false, footwear: null });
  });

  it("an unclaimed place, and an empty ask, expect nothing", async () => {
    expect(await all(["/test/nowhere/room"])).toEqual({ upkeep: null, staffWash: false, footwear: null });
    expect(await all([])).toEqual({ upkeep: null, staffWash: false, footwear: null });
  });

  it("the longest `at` wins within one holder's rules", async () => {
    stored = [doc("/test/terminus/law/r", rules([
      norm({ upkeep: "soiled" }),
      norm({ upkeep: "clean", at: "/test/terminus/city/market/cafe" }, { id: "1.2" }),
    ]))];
    expect(await cat().normAt(UPKEEP, ["/test/terminus/city/market/cafe/kitchen"])).toBe("clean");
    expect(await cat().normAt(UPKEEP, ["/test/terminus/city/market/stall"])).toBe("soiled");
  });

  it("the nearer parcel's rules stand before the farther's, dimension by dimension", async () => {
    stored = [
      doc("/test/terminus/law/r", rules([norm({ upkeep: "soiled", staffWash: true, at: "/test/terminus/city/market/bathhouse/hall" })])),
      doc("/test/terminus/city/market/bathhouse/law/r", rules([norm({ upkeep: "clean" })])),
    ];
    expect(await all(["/test/terminus/city/market/bathhouse/hall"])).toEqual({ upkeep: "clean", staffWash: true, footwear: null });
  });

  it("two clauses at one place on one dimension: said once, the first in path order stands", async () => {
    stored = [
      doc("/test/terminus/law/b", rules([norm({ upkeep: "filthy", at: "/test/terminus/x" })])),
      doc("/test/terminus/law/a", rules([norm({ upkeep: "marked", at: "/test/terminus/x" })])),
    ];
    expect(await cat().normAt(UPKEEP, ["/test/terminus/x"])).toBe("marked");
    expect(await cat().normAt(UPKEEP, ["/test/terminus/x/y"])).toBe("marked");
    expect(diagnosed).toHaveLength(1);
    expect(diagnosed[0]).toMatch(/upkeep at \/test\/terminus\/x is stated by a\/1\.1 and again by b\/1\.1; a\/1\.1 stands/);
  });

  for (const [why, n, message] of [
    ["an unknown subject", { dress: "formal" }, /'dress' is not a dimension a house rule sets \(footwear, setting, staffWash, upkeep, at\)/],
    ["a band outside the soil bands", { upkeep: "spotless" }, /upkeep is one of clean · marked · soiled · filthy/],
    ["a staffWash that is not a boolean", { staffWash: "yes" }, /staffWash is true or false/],
    ["a footwear rule there is none of", { footwear: "polished" }, /footwear is one of off · required/],
    ["a norm that states nothing", { at: "/test/terminus/x" }, /states none of footwear, setting, staffWash, upkeep/],
  ] as const) {
    it(`says ${why} once, by its citation, and the rules beside it stand`, async () => {
      stored = [doc("/test/terminus/law/r", rules([norm(n), norm({ upkeep: "soiled" }, { id: "1.2" })]))];
      expect(await all(["/test/terminus/x"])).toEqual({ upkeep: "soiled", staffWash: false, footwear: null });
      expect(diagnosed).toHaveLength(1);
      expect(diagnosed[0]).toMatch(message);
      expect(diagnosed[0]).toMatch(/law r\/1\.1/);
    });
  }

  it("a malformed house rule is said once and expects nothing; its neighbours still read", async () => {
    stored = [
      doc("/test/terminus/law/bad", rules([norm({ upkeep: "spotless" })])),
      doc(SUMP_RULES, sumpRules()),
    ];
    expect(await cat().normAt(UPKEEP, ["/test/terminus/city/market/dive-bar"])).toBe("soiled");
    await cat().normAt(UPKEEP, ["/test/terminus/city/market/dive-bar"]);
    expect(diagnosed.filter((m) => m.includes("bad/1.1"))).toHaveLength(1);
  });

  it("⭐ shoes off, or on: a dimension of its own, the longest `at` winning, beside the others", async () => {
    stored = [
      doc("/test/terminus/law/a", rules([norm({ footwear: "off", staffWash: true, at: "/test/terminus/city/market" })])),
      doc("/test/terminus/law/b", rules([
        norm({ footwear: "required", at: "/test/terminus/city/market/forge" }),
        norm({ footwear: "required", upkeep: "marked", at: "/test/terminus/city/market" }, { id: "1.2" }),
      ])),
    ];
    expect(await all(["/test/terminus/city/market/tea-room"])).toEqual({ upkeep: "marked", staffWash: true, footwear: "off" });
    expect(await cat().normAt(FOOTWEAR, ["/test/terminus/city/market/forge/floor"])).toBe("required");
    expect(await cat().normAt(FOOTWEAR, ["/test/lounge/place/bar"])).toBeNull();
    expect(diagnosed).toHaveLength(1);
    expect(diagnosed[0]).toMatch(/footwear at \/test\/terminus\/city\/market is stated by a\/1\.1 and again by b\/1\.2; a\/1\.1 stands/);
  });

  it("⭐ how a table is laid: the word of a setting somebody has, and one nobody has is said and lays nothing", async () => {
    installPlaceSettings();
    vi.spyOn(DocumentApi, "findByKey").mockResolvedValue([]);
    stored = [doc("/test/lounge/law/r", rules([
      norm({ setting: "shared", at: "/test/lounge/place/lounge" }),
      norm({ setting: "banquet", staffWash: true, at: "/test/lounge/place/bar" }, { id: "1.2" }),
      norm({ setting: 3, at: "/test/lounge/place/hall" }, { id: "1.3" }),
    ]))];
    expect(await cat().normAt(TABLE_SETTING, ["/test/lounge/place/lounge"])).toBe("shared");
    expect(await cat().normAt(TABLE_SETTING, ["/test/lounge/place/bar"])).toBeNull();
    expect(await cat().normAt(TABLE_SETTING, ["/test/lounge/place/hall"])).toBeNull();
    expect(await cat().normAt(TABLE_SETTING, ["/test/nowhere/room"])).toBeNull();
    // What stands beside it stands.
    expect(await cat().normAt(STAFF_WASH, ["/test/lounge/place/bar"])).toBe(true);
    expect(diagnosed).toEqual(["1.2", "1.3"].map((id) =>
      `LawCatalogue: law r/${id}: norm setting is the word of a place setting — it says nothing of setting until it is fixed`));
  });

  it("each holder's rules are read once, and read again once forgotten", async () => {
    await cat().normAt(UPKEEP, ["/test/lounge/place/bar"]);
    await cat().normAt(UPKEEP, ["/test/lounge/place/restroom"]);
    expect(list.mock.calls.filter(([p]) => p === "/test/lounge/law")).toHaveLength(1);
    stored = [doc(LOUNGE_RULES, rules([norm({ upkeep: "marked", at: "/test/lounge/place/restroom" })]))];
    cat().forget([LOUNGE_RULES]);
    expect(await cat().normAt(UPKEEP, ["/test/lounge/place/restroom"])).toBe("marked");
  });

  it("P29: a norm sets no setting, pays nothing, schedules nothing", () => {
    const law = makeStuff(() => new LawCatalogue()).parse(loungeRules(), LOUNGE_RULES);
    expect([law.getParameters(), law.getAwards(), law.getSchedule()]).toEqual([[], [], []]);
  });
});
