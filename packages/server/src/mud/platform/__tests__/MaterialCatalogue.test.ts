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
      { path: "/nature/idea/material/wood", class: "/platform/idea/zone/FolderZone" },
      { path: "/nature/idea/material/wood/oak", class: "/platform/idea/material/Wood" },
      { path: "/nature/idea/material/element/uranium", class: "/platform/idea/material/RadioactiveMetal" },
      // ⭐ A `Muscle` row warms for the same reason uranium does: the
      // filter is "its class extends `Material`", never a list of classes
      // or of roots. ⚠ Asserted because the reference-Idea roster has gone
      // inert THREE times in this repo — a muscle nothing warms is a cut
      // with no texture, silently.
      { path: "/nature/idea/material/tissue/muscles/loin", class: "/platform/idea/material/Muscle" },
    ] as unknown as Template[]);
    const stood: string[] = [];
    vi.spyOn(StuffApi, "singleton").mockImplementation(async (path: string) => {
      stood.push(path);
      return makeStuff(() => new Material()) as never;
    });

    const catalogue = makeStuff(() => new MaterialCatalogue());
    await catalogue.warm();
    expect(stood).toEqual([
      "/nature/idea/material/wood/oak",
      "/nature/idea/material/element/uranium",
      "/nature/idea/material/tissue/muscles/loin",
    ]);
    expect(Template.findByPathInfix).toHaveBeenCalledWith("/idea/material/");
  });

  it("tolerates a single failed standup and continues (the preloadAnatomy shape)", async () => {
    vi.spyOn(Template, "findByPathInfix").mockResolvedValue([
      { path: "/nature/idea/material/bad", class: "/platform/idea/material/Residue" },
      { path: "/nature/idea/material/good", class: "/platform/idea/material/Residue" },
    ] as unknown as Template[]);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(StuffApi, "singleton").mockImplementation(async (path: string) => {
      if (path.endsWith("bad")) throw new Error("boom");
      return makeStuff(() => new Material()) as never;
    });
    const catalogue = makeStuff(() => new MaterialCatalogue());
    expect(await catalogue.warm()).toBe(1);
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
    expect(() => catalogue.need("/nature/idea/material/nowhere")).toThrow(
      /material '\/nature\/idea\/material\/nowhere' was read but is not resident/,
    );
    expect(catalogue.peek("/nature/idea/material/nowhere")).toBeNull();
    expect(catalogue.peek("")).toBeNull();
    const oak = makeStuff(() => new Material());
    stampTemplatePathForTest(oak, "/nature/idea/material/oak");
    expect(catalogue.need("/nature/idea/material/oak")).toBe(oak);
  });

  it("ensure stands the row up when cold and answers the live row", async () => {
    const catalogue = makeStuff(() => new MaterialCatalogue());
    vi.spyOn(StuffApi, "ensureConstituent").mockImplementation(async (path: string) => {
      const m = makeStuff(() => new Material());
      stampTemplatePathForTest(m, path);
      return true;
    });
    const got = await catalogue.ensure("/nature/idea/material/ash");
    expect(got).toBe(StuffApi.findByTemplatePath("/nature/idea/material/ash"));
    expect(await catalogue.ensure("/nature/idea/material/ash")).toBe(got);
    expect(StuffApi.ensureConstituent).toHaveBeenCalledTimes(1);
  });

  it("the restore door loads only what is cold, and never rejects", async () => {
    const catalogue = makeStuff(() => new MaterialCatalogue());
    const live = makeStuff(() => new Material());
    stampTemplatePathForTest(live, "/nature/idea/material/live");
    expect(catalogue.ensureCited(["/nature/idea/material/live", "", null])).toBeUndefined();
    vi.spyOn(StuffApi, "ensureConstituent").mockResolvedValue(true);
    await expect(catalogue.ensureCited(["/nature/idea/material/cold"])).resolves.toBeUndefined();
    expect(StuffApi.ensureConstituent).toHaveBeenCalledWith("/nature/idea/material/cold");
  });

  it("ensureCitedIn follows a paint makeup's binder and thinner, not only its pigments (soak lane, 2026-12-06)", async () => {
    // ⚠ Without the keys, a restored coat's binder read cold and its color
    // fell back to undyed.
    const catalogue = makeStuff(() => new MaterialCatalogue());
    vi.spyOn(StuffApi, "ensureConstituent").mockResolvedValue(true);
    await catalogue.ensureCitedIn({
      paint: {
        binder: "/nature/idea/material/linseed-oil",
        pigments: [{ material: "/nature/idea/material/ochre", share: 1 }],
        solidsFraction: 0.6,
        thinner: "/nature/idea/material/turpentine",
      },
    });
    for (const p of ["linseed-oil", "ochre", "turpentine"]) {
      expect(StuffApi.ensureConstituent).toHaveBeenCalledWith(`/nature/idea/material/${p}`);
    }
  });

});
