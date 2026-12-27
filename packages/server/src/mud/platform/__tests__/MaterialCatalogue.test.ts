/**
 * MaterialCatalogue — the self-warming material roster (the boot()-
 * retirement shape, MaturationProfileCatalogue precedent): onCreate
 * stands up every `Material` row and skips the FolderZone folders, and
 * the platform pack's boot manifest is what makes it EAGER (asserted
 * on the pack.yaml — the wiring is the part that silently rots).
 * Plus the residency veto: a culled material would be a null read
 * until the next process, so it is never culled.
 */

import "../../../test-bootstrap";
import { describe, it, expect, afterEach, vi } from "vitest";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import MaterialCatalogue from "../idea/catalogue/MaterialCatalogue";
import { StuffApi } from "../../api/stuff";
import { Template } from "../../lib/stuff/Template";
import Material from "../../lib/material/Material";
import { makeStuff, stampTemplatePathForTest } from "../../lib/security/__tests__/test-setup";

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe("the roster warm", () => {
  it("the warm stands up Material rows and skips the FolderZone folders", async () => {
    vi.spyOn(Template, "findByPathInfix").mockResolvedValue([
      { path: "/stuff/idea/material/wood", class: "/platform/idea/zone/FolderZone" },
      { path: "/stuff/idea/material/wood/oak", class: "/platform/idea/material/Wood" },
      { path: "/stuff/idea/material/element/uranium", class: "/platform/idea/material/RadioactiveMetal" },
      // ⭐ A `Muscle` row warms for the same reason uranium does: the
      // filter is "its class extends `Material`", never a list of classes
      // or of roots. ⚠ Asserted because the reference-Idea roster has gone
      // inert THREE times in this repo — a muscle nothing warms is a cut
      // with no texture, silently.
      { path: "/stuff/idea/material/tissue/muscles/loin", class: "/platform/idea/material/Muscle" },
    ] as unknown as Template[]);
    const stood: string[] = [];
    vi.spyOn(StuffApi, "singleton").mockImplementation(async (path: string) => {
      stood.push(path);
      return makeStuff(() => new Material()) as never;
    });

    const catalogue = makeStuff(() => new MaterialCatalogue());
    await catalogue.warm();
    expect(stood).toEqual([
      "/stuff/idea/material/wood/oak",
      "/stuff/idea/material/element/uranium",
      "/stuff/idea/material/tissue/muscles/loin",
    ]);
    expect(Template.findByPathInfix).toHaveBeenCalledWith("/idea/material/");
  });

  it("tolerates a single failed standup and continues (the preloadAnatomy shape)", async () => {
    vi.spyOn(Template, "findByPathInfix").mockResolvedValue([
      { path: "/stuff/idea/material/bad", class: "/platform/idea/material/Residue" },
      { path: "/stuff/idea/material/good", class: "/platform/idea/material/Residue" },
    ] as unknown as Template[]);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(StuffApi, "singleton").mockImplementation(async (path: string) => {
      if (path.endsWith("bad")) throw new Error("boom");
      return makeStuff(() => new Material()) as never;
    });
    const catalogue = makeStuff(() => new MaterialCatalogue());
    expect(await catalogue.warm()).toBe(1);
  });

  it("⭐ a word asks the store for the word, one or several of it, and stands only what answers", async () => {
    const find = vi.spyOn(Template, "findByPathInfix").mockResolvedValue([
      { path: "/stuff/idea/material/kind/fruit", class: "/platform/idea/material/SolidFood", abstract: true },
      { path: "/stuff/idea/material/food/cherry", class: "/platform/idea/material/SolidFood" },
    ] as unknown as Template[]);
    const stand = vi.spyOn(StuffApi, "singleton").mockImplementation(async () => makeStuff(() => new Material()) as never);
    const catalogue = makeStuff(() => new MaterialCatalogue());
    expect(await catalogue.called(" Cherries ")).toHaveLength(1);
    expect(stand.mock.calls.map(([path]) => path)).toEqual(["/stuff/idea/material/food/cherry"]);
    expect(find.mock.calls[0]![1]!.called).toEqual(expect.arrayContaining(["cherries", "cherry"]));
    for (const [many, one] of [["loaves", "loaf"], ["knives", "knife"], ["olives", "olive"], ["radishes", "radish"], ["rice", "rice"]]) {
      await catalogue.called(many!);
      expect(find.mock.lastCall![1]!.called, many).toContain(one);
    }
  });

  it("nothing boots it — a material loads with what reaches it (load-on-use W8)", () => {
    const src = readFileSync(
      fileURLToPath(
        new URL("../../../../../content/platform/pack.yaml", import.meta.url),
      ),
      "utf-8",
    );
    expect(src).not.toMatch(/MaterialCatalogue/);
  });

});

describe("Material residency veto", () => {
  it("a material reference singleton is never culled", () => {
    const m = makeStuff(() => new Material());
    const verdict = m.canEvict({} as never);
    expect(verdict.ok).toBe(false);
  });
});

describe("the doors (load-on-use W0)", () => {
  it("need throws cold naming the path; peek answers null; a live row is found", () => {
    const catalogue = makeStuff(() => new MaterialCatalogue());
    expect(() => catalogue.need("/stuff/idea/material/nowhere")).toThrow(
      /material '\/stuff\/idea\/material\/nowhere' was read but is not resident/,
    );
    expect(catalogue.peek("/stuff/idea/material/nowhere")).toBeNull();
    expect(catalogue.peek("")).toBeNull();
    const oak = makeStuff(() => new Material());
    stampTemplatePathForTest(oak, "/stuff/idea/material/oak");
    expect(catalogue.need("/stuff/idea/material/oak")).toBe(oak);
  });

  it("ensure stands the row up when cold and answers the live row", async () => {
    const catalogue = makeStuff(() => new MaterialCatalogue());
    vi.spyOn(StuffApi, "ensureConstituent").mockImplementation(async (path: string) => {
      const m = makeStuff(() => new Material());
      stampTemplatePathForTest(m, path);
      return true;
    });
    const got = await catalogue.ensure("/stuff/idea/material/ash");
    expect(got).toBe(StuffApi.findByTemplatePath("/stuff/idea/material/ash"));
    expect(await catalogue.ensure("/stuff/idea/material/ash")).toBe(got);
    expect(StuffApi.ensureConstituent).toHaveBeenCalledTimes(1);
  });

  it("the restore door loads only what is cold, and never rejects", async () => {
    const catalogue = makeStuff(() => new MaterialCatalogue());
    const live = makeStuff(() => new Material());
    stampTemplatePathForTest(live, "/stuff/idea/material/live");
    expect(catalogue.ensureCited(["/stuff/idea/material/live", "", null])).toBeUndefined();
    vi.spyOn(StuffApi, "ensureConstituent").mockResolvedValue(true);
    await expect(catalogue.ensureCited(["/stuff/idea/material/cold"])).resolves.toBeUndefined();
    expect(StuffApi.ensureConstituent).toHaveBeenCalledWith("/stuff/idea/material/cold");
  });

  it("ensureCitedIn follows a paint makeup's binder and thinner, not only its pigments (soak lane, 2026-12-06)", async () => {
    // ⚠ Without the keys, a restored coat's binder read cold and its color
    // fell back to undyed.
    const catalogue = makeStuff(() => new MaterialCatalogue());
    vi.spyOn(StuffApi, "ensureConstituent").mockResolvedValue(true);
    await catalogue.ensureCitedIn({
      paint: {
        binder: "/stuff/idea/material/linseed-oil",
        pigments: [{ material: "/stuff/idea/material/ochre", share: 1 }],
        solidsFraction: 0.6,
        thinner: "/stuff/idea/material/turpentine",
      },
    });
    for (const p of ["linseed-oil", "ochre", "turpentine"]) {
      expect(StuffApi.ensureConstituent).toHaveBeenCalledWith(`/stuff/idea/material/${p}`);
    }
  });

});
