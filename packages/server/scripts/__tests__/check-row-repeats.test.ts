/**
 * lint:row-repeats — a row states only what is its own (agent-rows).
 *
 * ⭐ The cases that matter: each of arm D's three reasons fires and a
 * legitimate override does not; arm P counts lines, skips per-individual
 * and `never` fields, and needs three rows; `--fix` cuts whole lines and
 * refuses to change anything it cannot prove it changed correctly.
 */

import "../../src/test-bootstrap";
import { describe, it, expect, vi } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import {
  deadLines,
  pastedClusters,
  pastedLines,
  fixText,
  kindIsFor,
  branchOf,
  main,
  plant,
  PASTED_CEILINGS,
  rawReaderNeeds,
  RAW_READERS,
} from "../check-row-repeats";
import {
  inheritanceIndex,
  fieldMetaEntries,
  fileInitializers,
  fieldRulesWithDefaults,
  packSources,
  type FieldRule,
  type InheritanceIndex,
  type TemplateRow,
} from "../pack-roots";
import { dumpRows } from "../resolved-rows";

const RULES = new Map<string, FieldRule>([
  ["register", { default: "indefinite" }],
  ["name", {}],
  ["exits", { inherit: "never" }],
  ["costume", { inherit: "by-entry" }],
  ["behaviors", { inherit: "by-entry", entryKey: "brain" }],
]);

function index(
  raws: Record<string, Record<string, unknown>>,
): InheritanceIndex {
  const rows = new Map<string, TemplateRow>();
  for (const [path, raw] of Object.entries(raws)) {
    rows.set(path, { file: `${path}.yaml`, path, pack: "fixture", raw });
  }
  return { rows, byFile: new Map(), rules: () => RULES };
}

const person = {
  abstract: true,
  class: "/platform/agent/Extra",
  data: {
    lifecycleState: "alive",
    costume: ["/shirt"],
    exits: { north: "/x" },
  },
};

describe("arm D — dead lines", () => {
  it("finds a restated class, a restated value and a stated default", () => {
    const dead = deadLines(
      index({
        "/platform/agent/person": person,
        "/w/agent/a": {
          extends: "/platform/agent/person",
          class: "/platform/agent/Extra",
          data: { lifecycleState: "alive", register: "indefinite", mass: 70 },
        },
      }),
    );
    const got = dead
      .map((d) => `${d.row} ${d.key} ${d.reason} ${d.detail}`)
      .sort();
    expect(got).toEqual([
      "/w/agent/a class class /platform/agent/Extra",
      "/w/agent/a lifecycleState inherited /platform/agent/person",
      '/w/agent/a register default "indefinite"',
    ]);
  });

  it("does not report an override, a never field, or a by-entry addition", () => {
    const dead = deadLines(
      index({
        "/platform/agent/person": person,
        "/w/agent/b": {
          extends: "/platform/agent/person",
          class: "/platform/agent/Cast",
          data: {
            lifecycleState: "dead",
            register: "definite",
            exits: { north: "/x" },
            costume: ["/coat"],
          },
        },
      }),
    );
    expect(dead).toEqual([]);
  });

  it("reports a by-entry list that restates exactly its parent", () => {
    const dead = deadLines(
      index({
        "/platform/agent/person": person,
        "/w/agent/c": {
          extends: "/platform/agent/person",
          data: { costume: ["/shirt"] },
        },
      }),
    );
    expect(dead.map((d) => d.key)).toEqual(["costume"]);
  });

  it("reports a restated per-individual value: the list does not stop inheritance", () => {
    const dead = deadLines(
      index({
        "/k": { class: "/platform/agent/Extra", data: { name: "Ann" } },
        "/w/agent/d": { extends: "/k", data: { name: "Ann" } },
      }),
    );
    expect(dead.map((d) => `${d.key} ${d.reason}`)).toEqual(["name inherited"]);
  });

  it("does not report the default where an ancestor states another value", () => {
    const dead = deadLines(
      index({
        "/k": {
          class: "/platform/agent/Extra",
          data: { register: "definite" },
        },
        "/w/agent/e": { extends: "/k", data: { register: "indefinite" } },
      }),
    );
    expect(dead).toEqual([]);
  });

  it("skips a row whose chain does not resolve", () => {
    expect(
      deadLines(
        index({
          "/w/agent/f": { extends: "/nope", data: { register: "indefinite" } },
        }),
      ),
    ).toEqual([]);
  });
});

describe("arm P — pasted lines", () => {
  const rowsWith = (n: number, data: Record<string, unknown>) => {
    const out: Record<string, Record<string, unknown>> = {
      "/platform/agent/person": person,
    };
    for (let i = 0; i < n; i++)
      out[`/w/agent/r${i}`] = { extends: "/platform/agent/person", data };
    return index(out);
  };

  it("counts lines: three rows stating one value is a cluster of 3", () => {
    const idx = rowsWith(3, { costume: ["/field-jacket"] });
    expect(
      pastedClusters(idx).map((c) => [c.branch, c.field, c.rows.length]),
    ).toEqual([["agent", "costume", 3]]);
    expect(pastedLines(idx).get("agent")).toBe(3);
  });

  it("a fourth row raises the count", () => {
    expect(
      pastedLines(rowsWith(4, { costume: ["/field-jacket"] })).get("agent"),
    ).toBe(4);
  });

  it("two rows are not a cluster", () => {
    expect(pastedClusters(rowsWith(2, { costume: ["/field-jacket"] }))).toEqual(
      [],
    );
  });

  it("skips a per-individual field repeated on five rows", () => {
    expect(
      pastedClusters(rowsWith(5, { name: "Smith", register: "proper" })),
    ).toEqual([]);
  });

  it("skips a never field", () => {
    expect(pastedClusters(rowsWith(5, { exits: { south: "/y" } }))).toEqual([]);
  });

  it("reads the branch off the effective class", () => {
    expect(branchOf("/trade/fishing/agent/Fish")).toBe("agent");
    expect(branchOf("/platform/place/Location")).toBe("place");
    expect(branchOf("/system/water/idea/Watercourse")).toBe("idea");
    expect(branchOf("/platform/thing/Thing")).toBe("thing");
    expect(branchOf(null)).toBe("other");
  });
});

describe("⭐ the kind rule (place-rows D8)", () => {
  const BRICK = { material: "/m/brick", thicknessM: 0.23 };
  const kind = { abstract: true, class: "/platform/place/Location", data: { enclosure: BRICK } };
  const room = (data: Record<string, unknown>) => ({ class: "/platform/place/Hall", data });

  it("a line a commons kind states is pasted from the SECOND row, and the kind is named", () => {
    const idx = index({ "/stuff/place/brick": kind, "/test/v/place/shop": room({ enclosure: BRICK }) });
    const cs = pastedClusters(idx);
    expect(cs.map((c) => [c.branch, c.field, c.rows.length])).toEqual([["place", "enclosure", 2]]);
    expect(cs[0]!.kinds).toEqual(["/stuff/place/brick"]);
  });

  it("a row that EXTENDS the kind states nothing and counts nothing", () => {
    const idx = index({
      "/stuff/place/brick": kind,
      "/test/v/place/shop": { extends: "/stuff/place/brick", class: "/platform/place/Hall", data: {} },
    });
    expect(pastedClusters(idx)).toEqual([]);
  });

  it("a venue's premises is for that venue's rows only", () => {
    expect(kindIsFor("/test/v/place/premises", "/test/v/place/ground/room")).toBe(true);
    expect(kindIsFor("/test/v/place/premises", "/test/w/place/room")).toBe(false);
    expect(kindIsFor("/stuff/place/brick", "/test/w/place/room")).toBe(true);
    const idx = index({ "/test/v/place/premises": kind, "/test/w/place/room": room({ enclosure: BRICK }) });
    expect(pastedClusters(idx)).toEqual([]);
  });

  it("two KINDS sharing a line are single inheritance, not pasting", () => {
    const idx = index({ "/stuff/place/brick": kind, "/stuff/place/brick-too": kind });
    expect(pastedClusters(idx)).toEqual([]);
  });

  it("names the kind the value comes FROM, not one that inherits it", () => {
    const idx = index({
      "/stuff/place/brick": kind,
      "/stuff/place/brick-hut": { abstract: true, extends: "/stuff/place/brick", data: { extent: 2 } },
      "/test/v/place/shop": room({ enclosure: BRICK }),
    });
    expect(pastedClusters(idx)[0]!.kinds).toEqual(["/stuff/place/brick"]);
  });

  it("⭐ the live tree: a planted room pasting brick and slate fails and names the kind", () => {
    const dir = mkdtempSync(join(tmpdir(), "row-repeats-"));
    mkdirSync(join(dir, "test/planted/place"), { recursive: true });
    writeFileSync(
      join(dir, "test/planted/place/shop.yaml"),
      [
        "class: /platform/place/Hall",
        "data:",
        "  enclosure: { material: /nature/idea/material/ceramic/brick, thicknessM: 0.23 }",
        "  roof: { material: /nature/idea/material/rock/slate, thicknessM: 0.01 }",
        "",
      ].join("\n"),
    );
    const lines: string[] = [];
    const grab = (...a: unknown[]) => void lines.push(a.map(String).join(" "));
    const e = vi.spyOn(console, "error").mockImplementation(grab);
    const l = vi.spyOn(console, "log").mockImplementation(grab);
    try {
      expect(main(["--also", dir])).toBe(1);
    } finally {
      e.mockRestore();
      l.mockRestore();
    }
    const out = lines.join("\n");
    expect(out).toMatch(/\/test\/planted\/place\/shop.*extend `\/platform\/place\/brick-and-slate`/);
  }, 120_000);
});

describe("⭐ thing armed (thing-rows W9)", () => {
  /** A planted garment row under `/test/planted/thing/`, in a fresh dir. */
  function plantGarment(head: string[], ownSlots = true): string {
    const dir = mkdtempSync(join(tmpdir(), "row-repeats-thing-"));
    mkdirSync(join(dir, "test/planted/thing"), { recursive: true });
    writeFileSync(
      join(dir, "test/planted/thing/jerkin.yaml"),
      [
        ...head,
        "data:",
        "  shortDescription: plain jerkin",
        "  mass: 0.6",
        ...(ownSlots
          ? ['  slotClaims: { "/nature/idea/species/BodyPlan/biped": [torso, arms] }']
          : []),
        "",
      ].join("\n"),
    );
    return dir;
  }

  it("a planted garment pasting the top's slots fails and names `/platform/thing/clothes/kind/top`", () => {
    const dir = plantGarment(["class: /platform/thing/equipment/Garment"]);
    const lines: string[] = [];
    const grab = (...a: unknown[]) => void lines.push(a.map(String).join(" "));
    const e = vi.spyOn(console, "error").mockImplementation(grab);
    const l = vi.spyOn(console, "log").mockImplementation(grab);
    try {
      expect(main(["--also", dir])).toBe(1);
    } finally {
      e.mockRestore();
      l.mockRestore();
    }
    const out = lines.join("\n");
    expect(out).toMatch(/thing pasted lines/);
    expect(out).toMatch(/\/test\/planted\/thing\/jerkin.*extend `\/platform\/thing\/clothes\/kind\/top`/);
  }, 120_000);

  it("the same garment extending the kind states nothing and counts nothing", () => {
    const base = pastedLines(inheritanceIndex()).get("thing") ?? 0;
    const idx = inheritanceIndex();
    plant(idx, plantGarment(["extends: /platform/thing/clothes/kind/top"], false));
    const jerkin = "/test/planted/thing/jerkin";
    expect(pastedClusters(idx).some((c) => c.rows.includes(jerkin))).toBe(false);
    expect(pastedLines(idx).get("thing") ?? 0).toBe(base);
  }, 120_000);

  it("the thing fields are global, and move no other branch: agent 65, place 415", () => {
    const counts = pastedLines(inheritanceIndex());
    expect(counts.get("agent")).toBe(65);
    // 429, not 432: the idea pass made `cellSize` individual (D18), and
    // three water patch places state it — a measurement, not a family.
    // 422: open ground states the baseline sky (eternal-city W4; alpha-places' open-air kind, folded into it at the !861 merge).
    // 415: lazy-places W-B1 — open ground, a pinewood and the slate are kinds.
    expect(counts.get("place")).toBe(415);
    expect(counts.get("thing")).toBeLessThanOrEqual(PASTED_CEILINGS.thing!);
  }, 120_000);
});

describe("⭐ idea armed (idea-rows W8)", () => {
  /** Planted rows under `/test/planted/idea/…`, in a fresh dir. */
  function plantRows(files: Record<string, string[]>): string {
    const dir = mkdtempSync(join(tmpdir(), "row-repeats-idea-"));
    for (const [rel, lines] of Object.entries(files)) {
      const file = join(dir, "test/planted/idea", rel);
      mkdirSync(join(file, ".."), { recursive: true });
      writeFileSync(file, [...lines, ""].join("\n"));
    }
    return dir;
  }
  function run(dir: string): { code: number; out: string } {
    const lines: string[] = [];
    const grab = (...a: unknown[]) => void lines.push(a.map(String).join(" "));
    const e = vi.spyOn(console, "error").mockImplementation(grab);
    const l = vi.spyOn(console, "log").mockImplementation(grab);
    try {
      const code = main(["--also", dir]);
      return { code, out: lines.join("\n") };
    } finally {
      e.mockRestore();
      l.mockRestore();
    }
  }
  const timber = (head: string[], figures = true): string[] => [
    ...head,
    "data:",
    "  name: larch",
    "  density: 590",
    ...(figures ? ["  specificHeat: 2000", "  heatOfCombustion: 16"] : []),
  ];

  it("a planted timber pasting the wood kind's figures fails and names the kind", () => {
    const { code, out } = run(
      plantRows({ "material/larch.yaml": timber(["class: /platform/idea/material/Wood"]) }),
    );
    expect(code).toBe(1);
    expect(out).toMatch(/idea pasted lines/);
    expect(out).toMatch(
      /\/test\/planted\/idea\/material\/larch.*extend `\/nature\/idea\/material\/kind\/wood`/,
    );
  }, 120_000);

  it("the same timber extending the kind states nothing and counts nothing", () => {
    const base = pastedLines(inheritanceIndex()).get("idea") ?? 0;
    const idx = inheritanceIndex();
    plant(
      idx,
      plantRows({
        "material/larch.yaml": timber(["extends: /nature/idea/material/kind/wood"], false),
      }),
    );
    const larch = "/test/planted/idea/material/larch";
    expect(pastedClusters(idx).some((c) => c.rows.includes(larch))).toBe(false);
    expect(pastedLines(idx).get("idea") ?? 0).toBe(base);
  }, 120_000);

  it("a planted `requires: []` is a dead line (an empty list is the default)", () => {
    const idx = inheritanceIndex();
    plant(
      idx,
      plantRows({
        "Discipline/whittling.yaml": [
          "class: /platform/idea/Discipline",
          "data:",
          "  key: whittling",
          "  label: Whittling",
          "  requires: []",
        ],
      }),
    );
    const dead = deadLines(idx).filter((d) => d.row === "/test/planted/idea/Discipline/whittling");
    expect(dead.map((d) => [d.key, d.reason])).toEqual([["requires", "default"]]);
  }, 120_000);

  it("a reading's lines are its own definition: arm P skips the class", () => {
    const idx = inheritanceIndex();
    const reading = (n: string): string[] => [
      "class: /platform/idea/reading/HumidityReading",
      "data:",
      `  verb: test-${n}`,
      "  discipline: awareness",
    ];
    plant(
      idx,
      plantRows({
        "reading/a.yaml": reading("a"),
        "reading/b.yaml": reading("b"),
        "reading/c.yaml": reading("c"),
      }),
    );
    expect(pastedClusters(idx).some((c) => c.rows.some((r) => r.includes("/test/planted/")))).toBe(
      false,
    );
  }, 120_000);

  it("the idea fields move no other branch: agent 65, place 415, thing 835", () => {
    const counts = pastedLines(inheritanceIndex());
    expect(counts.get("agent")).toBe(65);
    expect(counts.get("place")).toBe(415);
    expect(counts.get("thing")).toBe(835); // elsewhere emptied: −2;  religion: −3, the `seatIn:` lines of things that are props; front-page W5: −1, the produce bag a Vessel; culture-language W5: −4 (markForm/markScript individual); sanitation W5: +1, the wall light's `on: true`; sanitation W8: −2, a locker and a fitted holder say `fixedInPlace` once; first-hour W5: +4, the testbed's TPA terminals (test-only); alpha-places: −2 net; W10: −1, the electric-light rows retired; the !861 merge: −1 (measured)
    expect(counts.get("idea")).toBeLessThanOrEqual(PASTED_CEILINGS.idea!);
  }, 120_000);
});

describe("the ratchet", () => {
  it("holds the tree at or below its marks, above zero where armed", () => {
    // The invariant, never the number (lint-family.md, lesson 2).
    expect(PASTED_CEILINGS.agent).toBeGreaterThan(0);
    expect(PASTED_CEILINGS.place).toBeGreaterThan(0);
    expect(PASTED_CEILINGS.thing).toBeGreaterThan(0);
    expect(PASTED_CEILINGS.idea).toBeGreaterThan(0);
    expect(main([])).toBe(0);
  }, 120_000);
});

describe("--fix — whole lines, proven by re-parse", () => {
  const cut = (text: string, keys: string[], cls = false) =>
    fixText(text, keys, cls);

  it("a scalar line", () => {
    const r = cut("class: /A\ndata:\n  a: 1\n  register: indefinite\n", [
      "register",
    ]);
    expect(r.text).toBe("class: /A\ndata:\n  a: 1\n");
    expect(r.flagged).toEqual([]);
  });

  it("a line with a trailing comment is cut and reported", () => {
    const r = cut("data:\n  a: 1\n  b: 2 # why\n", ["b"]);
    expect(r.text).toBe("data:\n  a: 1\n");
    expect(r.flagged).toEqual(["data.b: trailing comment cut"]);
  });

  it("a flow list", () => {
    expect(cut("data:\n  a: [x, y]\n  b: 1\n", ["a"]).text).toBe(
      "data:\n  b: 1\n",
    );
  });

  it("a block list", () => {
    expect(cut("data:\n  a:\n    - x\n    - y\n  b: 1\n", ["a"]).text).toBe(
      "data:\n  b: 1\n",
    );
  });

  it("a block scalar", () => {
    expect(cut("data:\n  a: |\n    one\n\n    two\n  b: 1\n", ["a"]).text).toBe(
      "data:\n  b: 1\n",
    );
  });

  it("the last key of data", () => {
    expect(cut("data:\n  a: 1\n  b:\n    - x\nnext: 2\n", ["b"]).text).toBe(
      "data:\n  a: 1\nnext: 2\n",
    );
  });

  it("the only key of data takes the data line with it", () => {
    expect(cut("extends: /p\ndata:\n  a: 1\n", ["a"]).text).toBe(
      "extends: /p\n",
    );
  });

  it("a class line", () => {
    expect(cut("extends: /p\nclass: /A\ndata:\n  a: 1\n", [], true).text).toBe(
      "extends: /p\ndata:\n  a: 1\n",
    );
  });

  it("a comment line directly above is kept and reported", () => {
    const r = cut("data:\n  a: 1\n  # the default\n  b: 2\n", ["b"]);
    expect(r.text).toBe("data:\n  a: 1\n  # the default\n");
    expect(r.flagged).toEqual(["data.b: comment above kept"]);
  });

  it("a second run changes nothing", () => {
    const once = cut("data:\n  a: 1\n  b: 2\n", ["b"]).text;
    expect(cut(once, []).text).toBe(once);
  });
});

describe("the readers", () => {
  it("fieldMetaEntries marks a state-bearing field, under a JSDoc block too", () => {
    const src = `class X {
      static fieldMeta = {
        /** the article */
        register: { persistent: true, authorable: true },
        lit: { persistent: true, runtimeState: true },
        quantity: { persistent: true, birthOnly: true },
      };
    }`;
    const e = fieldMetaEntries(src);
    expect(e.get("register")).toEqual({});
    expect(e.get("lit")).toEqual({ stateBearing: true });
    expect(e.get("quantity")).toEqual({ stateBearing: true });
  });

  it("fileInitializers reads literals and refuses what it cannot know", () => {
    const m = fileInitializers(`class X {
      protected register: string = 'indefinite';
      open = true;
      grade = -1;
      shape = SHAPES[0];
      seen: number = 0;
      constructor() { super(); this.seen = Date.now(); }
    }`);
    expect(m.get("register")).toBe("indefinite");
    expect(m.get("open")).toBe(true);
    expect(m.get("grade")).toBe(-1);
    expect(typeof m.get("shape")).toBe("symbol");
    expect(typeof m.get("seen")).toBe("symbol");
  });

  it("a value set at construction or mint is not the initializer's", () => {
    const m = fileInitializers(`class X {
      closure = 'liquidTight';
      on = false;
      kind = 'fact';
      constructor() { super(); this.setClosure('sealed'); }
      onCreate() { this.setOn(true); }
    }`);
    expect(typeof m.get("closure")).toBe("symbol");
    expect(typeof m.get("on")).toBe("symbol");
    expect(m.get("kind")).toBe("fact");
  });

  it("a template path is a reference the row states, never a dead default", () => {
    const r = fieldRulesWithDefaults("/platform/thing/TrapKit", packSources());
    expect(r.get("trapTemplate")?.default).toBeUndefined();
  });

  it("a non-zero number is a calibration, never a dead default", () => {
    // Deposit's waterTable initializer is -45, Ferrow's authored figure.
    const r = fieldRulesWithDefaults("/system/ground/idea/Deposit", packSources());
    expect(r.get("waterTable")).toBeDefined();
    expect(r.get("waterTable")?.default).toBeUndefined();
  });

  it("the nearest class's initializer wins; a person's register defaults to indefinite", () => {
    const r = fieldRulesWithDefaults("/platform/agent/Extra", packSources());
    expect(r.get("register")?.default).toBe("indefinite");
    // A runtime-state field has no dead default.
    expect(r.get("lifecycleState")?.default).toBeUndefined();
  });
});


describe("⭐ an empty list or map is a default (idea-rows census 2)", () => {
  const LIST_RULES = new Map<string, FieldRule>([
    ["requires", { default: [] as never[] }],
    ["pins", { default: {} }],
  ]);
  function listIndex(raws: Record<string, Record<string, unknown>>): InheritanceIndex {
    const rows = new Map<string, TemplateRow>();
    for (const [path, raw] of Object.entries(raws)) {
      rows.set(path, { file: `${path}.yaml`, path, pack: "fixture", raw });
    }
    return { rows, byFile: new Map(), rules: () => LIST_RULES };
  }

  it("fileInitializers reads `= []` and `= {}` — cast or not — and nothing non-empty", () => {
    const m = fileInitializers(`class X {
      requires: string[] = [];
      typed = [] as string[];
      pins: Record<string, number> = {};
      full = ['a'];
      map = { a: 1 };
    }`);
    expect(m.get("requires")).toEqual([]);
    expect(m.get("typed")).toEqual([]);
    expect(m.get("pins")).toEqual({});
    expect(typeof m.get("full")).toBe("symbol");
    expect(typeof m.get("map")).toBe("symbol");
  });

  it("a row stating `[]` or `{}` is dead; `[x]` never is", () => {
    const dead = deadLines(
      listIndex({
        "/w/idea/a": { class: "/platform/idea/X", data: { requires: [], pins: {} } },
        "/w/idea/b": { class: "/platform/idea/X", data: { requires: ["cooking"] } },
      }),
    );
    expect(dead.map((d) => `${d.row} ${d.key} ${d.reason}`).sort()).toEqual([
      "/w/idea/a pins default",
      "/w/idea/a requires default",
    ]);
  });

  it("a child clearing its parent's list is kept (absent would inherit)", () => {
    const dead = deadLines(
      listIndex({
        "/w/idea/parent": { abstract: true, class: "/platform/idea/X", data: { requires: ["cooking"] } },
        "/w/idea/child": { extends: "/w/idea/parent", data: { requires: [] } },
      }),
    );
    expect(dead).toEqual([]);
  });

  it("the live tree: a Discipline row's `requires` default is read by a defaults-pinned reader", () => {
    const r = fieldRulesWithDefaults("/platform/idea/Discipline", packSources());
    expect(r.get("requires")?.default).toEqual([]);
  });
});

describe("⭐⭐ raw readers (idea-rows D2.3, the !782 lesson)", () => {
  it("a default a raw catalogue does NOT apply is not dead on its rows", () => {
    // The lane catalogue keeps an empty `name` as '' where an absent one
    // is the key, so `name: ''` on a lane is the row's, not dead.
    expect(rawReaderNeeds("/system/transport/idea/Lane", "name")?.reader).toMatch(/LaneCatalogue/);
    // …and a field it is pinned to apply is cuttable.
    expect(rawReaderNeeds("/system/transport/idea/Lane", "stops")).toBeNull();
  });

  it("Discipline: `channel` is applied (!782); a field nobody listed is not dead", () => {
    expect(rawReaderNeeds("/platform/idea/Discipline", "channel")).toBeNull();
    expect(rawReaderNeeds("/platform/idea/Discipline", "plantedField")?.reader).toMatch(/DisciplineCatalogue/);
  });

  it("a class no raw reader reads is untouched", () => {
    expect(rawReaderNeeds("/platform/idea/species/BodyPlan", "slots")).toBeNull();
  });

  it("arm D leaves a planted default-equal line the reader would read differently", () => {
    const rules = new Map<string, FieldRule>([["plantedField", { default: "" }], ["channel", { default: "skill" }]]);
    const rows = new Map<string, TemplateRow>([
      ["/w/idea/d", { file: "/w/idea/d.yaml", path: "/w/idea/d", pack: "fixture", raw: { class: "/platform/idea/Discipline", data: { plantedField: "", channel: "skill" } } }],
    ]);
    const dead = deadLines({ rows, byFile: new Map(), rules: () => rules });
    expect(dead.map((d) => d.key)).toEqual(["channel"]);
  });

  it("every raw reader names its classes, and applies only what it reads", () => {
    for (const r of RAW_READERS) {
      expect(r.classes.length, r.reader).toBeGreaterThan(0);
      for (const f of r.applies) if (r.reads !== "all") expect(r.reads).toContain(f);
    }
  });
});

describe("rows:dump --fold-defaults", () => {
  it("a row stating the default and one omitting it dump equal", () => {
    const idx = index({
      "/w/thing/a": {
        class: "/platform/thing/Thing",
        data: { register: "indefinite" },
      },
      "/w/thing/b": { class: "/platform/thing/Thing", data: {} },
    });
    const d = dumpRows(idx, { foldDefaults: true });
    expect(d["/w/thing/a"]!.data).toEqual(d["/w/thing/b"]!.data);
    const plain = dumpRows(idx);
    expect(plain["/w/thing/b"]!.data).toEqual({});
  });
});
