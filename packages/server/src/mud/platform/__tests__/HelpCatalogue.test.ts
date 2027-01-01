/**
 * HelpCatalogue — the boot-warmed help index, driven through injectable
 * `warm({ commandDefs, surface })` fixtures (no disk, no boot).
 *
 * Covers: both projectors warm; command body == getHelpText(); the
 * COMPLETE mixin roster (every Mixins entry → a topic); the Container
 * mixin's typed relations (confers / composes / consumed-by); a real
 * api-member body (signature + summary); cross-subdivision search +
 * typeahead; and the surface-absent degrade path (one warning).
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import HelpCatalogue, { type AuthorSurface } from "../idea/catalogue/HelpCatalogue";
import { Mixins } from "../../lib/mixin";
import { StuffApi } from "../../api/stuff";
import { makeStuff, makeStuffAtPath } from "../../lib/security/__tests__/test-setup";
import type { CommandDefinition } from "../../lib/command/CommandDefinition";
import { MixinApi } from "../../api/mixin";
import { HelpApi } from "../../api/help";
import { ExecutionContextApi } from "../../api/execution-context";
import { SecurityError } from "../../lib/security/errors";
import { TemplatePaths } from "../../lib/paths";

/** A duck-typed CommandDefinition sufficient for the commands projector. */
function fakeDef(
  verbs: string[],
  description: string,
  helpText: string,
  requires: string[] = []
): CommandDefinition {
  return {
    verbs,
    description,
    defaultAliases: verbs.slice(1).map((name) => ({ name })),
    category: verbs[0] === "look" ? "perception" : "inventory",
    getPrimaryVerb: () => verbs[0] ?? "",
    getHelpText: () => helpText,
    getRequiredMixins: () => requires,
  } as unknown as CommandDefinition;
}

const COMMANDS: CommandDefinition[] = [
  fakeDef(
    ["look", "l"],
    "Look at your surroundings",
    "LOOK: Look at your surroundings\n\nSyntax:\n  look [item]"
  ),
  fakeDef(
    ["move", "go"],
    "Move an item somewhere",
    "MOVE: Move an item somewhere\n\nSyntax:\n  move item"
  ),
];

const SURFACE: AuthorSurface = {
  consumer: [
    // Container mixin (stuff-methods, face === concept).
    {
      kind: "stuff-method",
      module: "lib/spatial/Container",
      face: "Container",
      name: "getContents",
      qualified: "lib/spatial/Container#Container.getContents",
      signature: "getContents(): Stuff[]",
      summary: "The items this container holds.",
      signatureTypes: ["Stuff"],
    },
    {
      kind: "stuff-method",
      module: "lib/spatial/Container",
      face: "Container",
      name: "addContainable",
      qualified: "lib/spatial/Container#Container.addContainable",
      signature: "addContainable(item: Containable): void",
      summary: "Add an item to this container.",
      signatureTypes: ["Containable"],
    },
    // ContainmentApi (api-static).
    {
      kind: "api-static",
      module: "api/containment",
      face: "ContainmentApi",
      name: "move",
      qualified: "api/containment#ContainmentApi.move",
      signature: "move(item: Stuff & Containable, to: Container): void",
      summary: "Move an item into a container.",
      signatureTypes: ["Container", "Containable"],
    },
  ],
  extension: [],
  types: [{ id: 900, name: "Grade", module: "lib/craft/Grade", kind: 128 }],
  mixins: [{ name: "Container", summary: "Holds things; what is inside it is its contents." }],
};

async function warmed(): Promise<HelpCatalogue> {
  const cat = makeStuff(() => new HelpCatalogue());
  // `schema: []` — the collection projector has its own file; this one
  // is about the command and api projectors, and loading 48 docs plus
  // their owner classes here would be cost with no assertion. Empty
  // rather than `null` so the degrade WARNING stays this file's other
  // test's business.
  await cat.warm({ commandDefs: COMMANDS, surface: SURFACE, schema: [] });
  return cat;
}

describe("HelpCatalogue", () => {
  beforeEach(() => {
    StuffApi.clearAll();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it("builds a command topic whose body equals getHelpText()", async () => {
    const cat = await warmed();
    const topic = cat.getTopic("command.look");
    expect(topic).not.toBeNull();
    expect(topic!.body).toBe(COMMANDS[0]!.getHelpText());
    expect(topic!.summary).toBe("Look at your surroundings");
    expect(topic!.keywords).toContain("l"); // alias in the typeahead corpus
  });

  it("⭐ lists who ANSWERS a verb, read lazily on first read (D8b)", async () => {
    const cat = makeStuff(() => new HelpCatalogue());
    await cat.warm({
      commandDefs: [
        fakeDef(["dip"], "Dip a thing in a bath", "DIP: dip it", [
          "DipBathMixin",
          "VisibleMixin",
        ]),
        ...COMMANDS,
      ],
      surface: SURFACE,
      schema: [],
    });
    const dip = cat.findCommandTopic("dip")!;
    // The protocol and the classes composing it; a noun mixin the view
    // also requires is not an answer.
    expect(dip.body).toContain("answers:");
    expect(dip.body).toContain("DipBathMixin");
    expect(dip.body).toContain("GlazeTub");
    expect(dip.body).not.toContain("VisibleMixin");
    // Cached: the same object on the next read, by id or by verb.
    expect(cat.getTopic("command.dip")).toBe(dip);
    // A verb whose slots name no protocol is returned unchanged.
    expect(cat.getTopic("command.look")!.body).toBe(
      COMMANDS[0]!.getHelpText()
    );
  });

  it("emits a topic for EVERY Mixins registry entry (complete roster)", async () => {
    const cat = await warmed();
    for (const value of Object.values(Mixins)) {
      const concept = value.endsWith("Mixin")
        ? value.slice(0, -"Mixin".length)
        : value;
      expect(
        cat.getTopic(`mixin.${concept}`),
        `missing mixin topic for ${concept}`
      ).not.toBeNull();
    }
  });

  it("⭐ a mixin topic's summary is the mixin's OWN, not its first member's (#89)", async () => {
    const cat = await warmed();
    expect(cat.getTopic("mixin.Container")!.summary).toBe(
      "Holds things; what is inside it is its contents.",
    );
  });

  it("degrades an undocumented mixin to a bare topic", async () => {
    const cat = await warmed();
    // Bank has no authored consumer members in the fixture surface.
    const bank = cat.getTopic("mixin.Bank");
    expect(bank).not.toBeNull();
    expect(bank!.body).toContain("(no authored documentation)");
  });

  it("carries confers / composes / consumed-by on the Container mixin", async () => {
    const cat = await warmed();
    const container = cat.getTopic("mixin.Container");
    expect(container).not.toBeNull();
    const kinds = new Set(container!.relations.map((r) => r.kind));
    expect(kinds).toContain("confers");
    expect(kinds).toContain("composes");
    expect(kinds).toContain("consumed-by");
    // composes → Containable; consumed-by → ContainmentApi.
    expect(
      container!.relations.some(
        (r) => r.kind === "composes" && r.targetId === "mixin.Containable"
      )
    ).toBe(true);
    expect(
      container!.relations.some(
        (r) => r.kind === "consumed-by" && r.targetId === "api.ContainmentApi"
      )
    ).toBe(true);
  });

  it("⭐ a mixin names the value classes its methods use, and the type names it back (cms W4)", async () => {
    const cat = makeStuff(() => new HelpCatalogue());
    const graded: AuthorSurface = {
      ...SURFACE,
      consumer: [
        ...SURFACE.consumer,
        {
          kind: "stuff-method",
          module: "lib/spatial/Container",
          face: "Container",
          name: "gradeOf",
          qualified: "lib/spatial/Container#Container.gradeOf",
          signature: "gradeOf(): Grade",
          summary: "",
          signatureTypes: ["Grade"],
        },
      ],
    };
    await cat.warm({ commandDefs: COMMANDS, surface: graded, schema: [] });
    expect(cat.getTopic("mixin.Container")!.relations).toContainEqual({
      kind: "requires",
      targetId: "type.Grade",
      targetTitle: "Grade",
    });
    expect(cat.getTopic("type.Grade")!.relations).toContainEqual({
      kind: "consumed-by",
      targetId: "mixin.Container",
      targetTitle: "Container",
    });
  });

  it("renders a real api-member body (signature + summary)", async () => {
    const cat = await warmed();
    const topic = cat.findApiTopic("ContainmentApi.move");
    expect(topic).not.toBeNull();
    // The body is escaped to valid MML at assembly, so the `&` in the
    // signature is carried as the `&amp;` entity (the client decodes it).
    expect(topic!.body).toContain(
      "move(item: Stuff &amp; Containable, to: Container): void"
    );
    expect(topic!.body).toContain("Move an item into a container.");
    // method-of → the api landing; requires → the mixin/type it names.
    expect(topic!.relations.some((r) => r.kind === "method-of")).toBe(true);
    expect(
      topic!.relations.some(
        (r) => r.kind === "requires" && r.targetId === "mixin.Container"
      )
    ).toBe(true);
  });

  it("searches across summary+body and resolves both subdivisions", async () => {
    const cat = await warmed();
    // 'item' appears in the `move` command body AND the ContainmentApi
    // member summary/body.
    const groups = cat.search("item");
    const kinds = groups.map((g) => g.kind);
    expect(kinds).toContain("command");
    expect(kinds).toContain("api");
  });

  it("typeahead matches across title+keywords+kind", async () => {
    const cat = await warmed();
    // 'contain' is a prefix of the Container mixin title.
    const hits = cat.typeaheadMatch("contain");
    expect(hits.some((h) => h.id === "mixin.Container")).toBe(true);
    // kind token match.
    expect(cat.typeaheadMatch("command").length).toBeGreaterThan(0);
  });

  it("exposes categories with per-kind counts", async () => {
    const cat = await warmed();
    const cats = cat.categories();
    const command = cats.find((c) => c.kind === "command");
    expect(command?.count).toBe(2);
    expect(cats.some((c) => c.kind === "mixin")).toBe(true);
  });

  it("⭐ groups command topics by the view's category (D24)", async () => {
    const cat = await warmed();
    expect(cat.commandCategories()).toEqual([
      { category: "inventory", count: 1 },
      { category: "perception", count: 1 },
    ]);
    expect(cat.listCommandCategory("perception").map((e) => e.title)).toEqual(["look"]);
    expect(cat.listCommandCategory("nope")).toEqual([]);
  });

  it("degrades when author-surface is absent (one warning, no api topics)", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const cat = makeStuff(() => new HelpCatalogue());
    await cat.warm({ commandDefs: COMMANDS, surface: null, schema: [] });

    expect(cat.getTopic("command.look")).not.toBeNull(); // commands unaffected
    expect(cat.listByKind("mixin")).toEqual([]);
    expect(cat.listByKind("api")).toEqual([]);
    expect(cat.listByKind("type")).toEqual([]);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy.mock.calls[0]![0]).toContain("author-surface.json absent");
  });
});

describe("HelpCatalogue — the reference's packs and site (cms W3)", () => {
  beforeEach(() => {
    StuffApi.clearAll();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  const PACK_SURFACE: AuthorSurface = {
    ...SURFACE,
    consumer: [
      ...SURFACE.consumer,
      {
        kind: "stuff-method",
        module: "arcana/source/lib/ManaPowered",
        face: "ManaPowered",
        name: "drawMana",
        qualified: "arcana/source/lib/ManaPowered#ManaPowered.drawMana",
        signature: "drawMana(amount: number): boolean",
        summary: "Draw mana from the wall.",
        signatureTypes: [],
      },
    ],
    mixins: [...(SURFACE.mixins ?? []), { name: "ManaPowered", summary: "Runs on mana from the wall." }],
  };

  it("⭐ a pack's declared mixin has a topic with its own summary and its members (D15)", async () => {
    vi.spyOn(MixinApi, "declaredPackMixins").mockReturnValue(new Map([["ManaPoweredMixin", {}]]));
    const cat = makeStuff(() => new HelpCatalogue());
    await cat.warm({ commandDefs: COMMANDS, surface: PACK_SURFACE, schema: [] });
    const topic = cat.getTopic("mixin.ManaPowered");
    expect(topic).not.toBeNull();
    expect(topic!.summary).toBe("Runs on mana from the wall.");
    expect(topic!.body).toContain("drawMana(amount: number): boolean");
  });

  it("names a topic's full reference from the site and its page (D11)", async () => {
    const cat = makeStuff(() => new HelpCatalogue());
    await cat.warm({
      commandDefs: COMMANDS,
      surface: {
        ...SURFACE,
        site: { base: "https://ref.example/", wiki: null },
        sitePages: { "mixin.Container": "functions/Container.ContainerMixin.html" },
      },
      schema: [],
    });
    expect(cat.referenceUrl("mixin.Container")).toBe("https://ref.example/functions/Container.ContainerMixin.html");
    expect(cat.referenceUrl("mixin.Bank")).toBeNull();
  });

  it("a surface with no site base yields no reference link, and logs nothing", async () => {
    const warn = vi.spyOn(console, "warn");
    const log = vi.spyOn(console, "log");
    const cat = makeStuff(() => new HelpCatalogue());
    await cat.warm({
      commandDefs: COMMANDS,
      surface: { ...SURFACE, site: { base: null, wiki: null }, sitePages: { "mixin.Container": "x.html" } },
      schema: [],
    });
    expect(cat.referenceUrl("mixin.Container")).toBeNull();
    expect(warn).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });

  it("reproject is refused outside the update root, and re-reads the reference under it", async () => {
    const cat = makeStuffAtPath(() => new HelpCatalogue(), TemplatePaths.helpCatalogue);
    await cat.warm({ commandDefs: COMMANDS, surface: SURFACE, schema: [] });
    expect(() => HelpApi.reproject()).toThrow(SecurityError);
    const warm = vi.spyOn(HelpCatalogue.prototype, "warm").mockResolvedValue(undefined);
    await ExecutionContextApi.runRoot(null, "system:update", () => HelpApi.reproject(), { acting: { system: "update" } });
    expect(warm).toHaveBeenCalledTimes(1);
  });
});
