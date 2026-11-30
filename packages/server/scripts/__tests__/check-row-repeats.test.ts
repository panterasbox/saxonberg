/**
 * lint:row-repeats — a row states only what is its own (agent-rows).
 *
 * ⭐ The cases that matter: each of arm D's three reasons fires and a
 * legitimate override does not; arm P counts lines, skips per-individual
 * and `never` fields, and needs three rows; `--fix` cuts whole lines and
 * refuses to change anything it cannot prove it changed correctly.
 */

import "../../src/test-bootstrap";
import { describe, it, expect } from "vitest";
import {
  deadLines,
  pastedClusters,
  pastedLines,
  fixText,
  branchOf,
  main,
  DEAD_CEILING,
  PASTED_CEILINGS,
} from "../check-row-repeats";
import {
  fieldMetaEntries,
  declaredDefaults,
  packSources,
  type FieldRule,
  type InheritanceIndex,
  type TemplateRow,
} from "../pack-roots";
import { dumpRows } from "../resolved-rows";

const RULES = new Map<string, FieldRule>([
  ["register", { individual: true, omitDefault: true, default: "indefinite" }],
  ["name", { individual: true }],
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
        "/stuff/agent/person": person,
        "/w/agent/a": {
          extends: "/stuff/agent/person",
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
      "/w/agent/a lifecycleState inherited /stuff/agent/person",
      '/w/agent/a register default "indefinite"',
    ]);
  });

  it("does not report an override, a never field, or a by-entry addition", () => {
    const dead = deadLines(
      index({
        "/stuff/agent/person": person,
        "/w/agent/b": {
          extends: "/stuff/agent/person",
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
        "/stuff/agent/person": person,
        "/w/agent/c": {
          extends: "/stuff/agent/person",
          data: { costume: ["/shirt"] },
        },
      }),
    );
    expect(dead.map((d) => d.key)).toEqual(["costume"]);
  });

  it("reports a restated per-individual value: individual does not stop inheritance", () => {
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
      "/stuff/agent/person": person,
    };
    for (let i = 0; i < n; i++)
      out[`/w/agent/r${i}`] = { extends: "/stuff/agent/person", data };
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

describe("the ratchet", () => {
  it("holds the tree at or below its marks, above zero where armed", () => {
    // The invariant, never the number (lint-family.md, lesson 2).
    expect(DEAD_CEILING).toBeGreaterThanOrEqual(0);
    expect(PASTED_CEILINGS.agent).toBeGreaterThan(0);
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
  it("fieldMetaEntries reads individual and omitDefault, under a JSDoc block too", () => {
    const src = `class X {
      static fieldMeta = {
        /** the article */
        register: { persistent: true, individual: true, omitDefault: true },
        name: { persistent: true, individual: true },
        mass: { persistent: true },
      };
      protected register: string = 'indefinite';
    }`;
    const e = fieldMetaEntries(src);
    expect(e.get("register")).toEqual({
      individual: true,
      omitDefault: true,
      default: "indefinite",
    });
    expect(e.get("name")).toEqual({ individual: true });
    expect(e.get("mass")).toEqual({});
  });

  it("declaredDefaults reads indefinite off VisibleMixin for a person", () => {
    expect(
      declaredDefaults("/platform/agent/Extra", packSources()).get("register"),
    ).toBe("indefinite");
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
