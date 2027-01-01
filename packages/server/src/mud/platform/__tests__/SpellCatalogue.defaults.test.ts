/**
 * SpellCatalogue reads spell rows RAW (off the template table), so it
 * never sees a class initializer: it must apply each default itself, or a
 * row whose line the row-repeats gate cut as "the engine default" reads
 * differently here than on a hydrated spell (idea-rows D2.2 — the shape
 * !782 gave the discipline catalogue). And it never reads a KIND (an
 * abstract row) as a spell (D2.1).
 *
 * `lint:row-repeats`' RAW_READERS lists the fields this file pins.
 */

import "../../../test-bootstrap";
import { describe, it, expect, vi, afterEach } from "vitest";
import SpellCatalogue from "../idea/catalogue/SpellCatalogue";
import Spell from "../idea/magic/Spell";
import { Template } from "../../lib/stuff/Template";
import { ProxyApi } from "../../api/proxy";
import { makeStuff } from "../../lib/security/__tests__/test-setup";

type Loose = Record<string, unknown>;

/** A row that states only what makes it a spell — no defaulted field. */
const BARE: Loose = {
  spellId: "bare-bolt",
  verb: "create",
  noun: "fire",
  effects: [{ kind: "inject-channel", channel: "heat", energy: 2 }],
};

async function warm(rows: { path: string; data: Loose; abstract?: boolean }[]): Promise<SpellCatalogue> {
  vi.spyOn(Template, "findByClass").mockImplementation(
    async (): Promise<Template[]> =>
      rows.map((r) => ({ path: r.path, data: r.data, abstract: r.abstract === true })) as unknown as Template[],
  );
  const cat = makeStuff(() => new SpellCatalogue());
  await cat.onCreate();
  return cat;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("SpellCatalogue — a row that states less", () => {
  it("applies the class's own defaults to an unstated field", async () => {
    const cat = await warm([{ path: "/system/arcana/idea/magic/Spell/bare-bolt", data: BARE }]);
    const d = cat.getSpellAt("/system/arcana/idea/magic/Spell/bare-bolt")!;
    expect(d).toBeDefined();
    // The hydrated class's initializer — read off the raw target, since
    // `targeting` is a row field with no getter of its own.
    const spell = makeStuff(() => new Spell());
    const raw = (spell as unknown as Record<symbol, Spell>)[ProxyApi.RAW_TARGET]!;
    expect(d.targeting).toBe(raw.targeting);
    expect(d.keywords).toEqual([]);
    expect(d.description).toBe("");
    expect(d.name).toBe("bare-bolt");
  });

  it("never reads a kind (an abstract row) as a spell", async () => {
    const cat = await warm([
      { path: "/system/arcana/idea/magic/Spell/kind/bolt", data: BARE, abstract: true },
      { path: "/system/arcana/idea/magic/Spell/bare-bolt", data: BARE },
    ]);
    expect(cat.getSpellAt("/system/arcana/idea/magic/Spell/kind/bolt")).toBeNull();
    expect(cat.getSpellAt("/system/arcana/idea/magic/Spell/bare-bolt")).not.toBeNull();
  });
});
