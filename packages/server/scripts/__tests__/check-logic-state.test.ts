/**
 * `lint:logic-state` (G8) seen to FAIL: state on a logic singleton and on an
 * Api IS found, data is not, and the ratchet only falls. Asserts the
 * invariant, never today's count.
 */

import { describe, expect, it } from "vitest";
import { judge, parseBaseline, scanFile } from "../check-logic-state";

const LOGIC = `
import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { SerialQueue } from '../../../lib/SerialQueue';
let registryRef = null;
const rowWrites = new SerialQueue();
const pending = new Map<string, string>();
const VOCAB = new Set(['a', 'b']);
const FALLBACK = { a: 1 } as const;
const claim = { running: null as Promise<void> | null };
const LOGIC_FILE = 'x';
function note(k: string) { pending.set(k, k); claim.running = null; }
export class FooLogic extends ApiLogic {
  private cache = new Map<string, number>();
  static readonly DECL = { name: 'x' };
  static readonly MEMO = new Map<string, number>();
  static hits = 0;
  run() { FooLogic.MEMO.set('a', 1); }
}
`;

const API = `
export class FooApi {
  static #staged = new Map<string, number>();
  static readonly needs = ['/x'];
  public static go() { FooApi.#staged.set('a', 1); }
}
let warmed = false;
`;

const PLAIN = `
let counter = 0;
export class Helper { static count = 0; }
`;

describe("check-logic-state — the classifier", () => {
  const logic = scanFile("src/mud/platform/idea/api/FooLogic.ts", LOGIC, false);
  const whats = logic.map((s) => s.what.split(" — ")[0]);

  it("finds every kind of state on a logic singleton's file", () => {
    expect(whats).toEqual(
      expect.arrayContaining(["registryRef", "rowWrites", "pending", "claim", "FooLogic.cache", "FooLogic.MEMO", "FooLogic.hits"]),
    );
  });

  it("leaves data alone: a vocabulary nobody writes, a frozen table, a string, a declaration", () => {
    for (const name of ["VOCAB", "FALLBACK", "LOGIC_FILE", "FooLogic.DECL"]) expect(whats).not.toContain(name);
  });

  it("finds a mutable static and a module binding in an Api file", () => {
    const api = scanFile("src/mud/api/foo.ts", API, true).map((s) => s.what.split(" — ")[0]);
    expect(api).toEqual(expect.arrayContaining(["FooApi.#staged", "warmed"]));
    expect(api).not.toContain("FooApi.needs");
  });

  it("reads nothing in a file that is neither a logic singleton nor an Api", () => {
    expect(scanFile("src/mud/lib/x/Helper.ts", PLAIN, false)).toEqual([]);
  });
});

describe("check-logic-state — the ratchet", () => {
  const site = (file: string) => ({ file, line: 1, what: "x" });

  it("refuses a rise and an unlisted file", () => {
    const base = parseBaseline("# c\na.ts 1\n");
    const { over } = judge([site("a.ts"), site("a.ts"), site("b.ts")], base);
    expect(over.map((o) => o.file).sort()).toEqual(["a.ts", "b.ts"]);
  });

  it("asks a fallen line to be lowered", () => {
    const { over, fallen } = judge([site("a.ts")], parseBaseline("a.ts 3\n"));
    expect(over).toEqual([]);
    expect(fallen).toEqual([{ file: "a.ts", count: 1, allowed: 3 }]);
  });
});

describe("check-logic-state — the ways past it (sweep-2 W11)", () => {
  const found = (body: string, head = ""): number =>
    scanFile("FooLogic.ts", `${head}\nexport class FooLogic extends ApiLogic { run() { ${body} } }`, false).length;

  it.each([
    ["a counter bumped inside a const", "tally.n++;", "const tally = { n: 0 };"],
    ["Object.assign into a const", "Object.assign(tally, { a: 1 });", "const tally: any = {};"],
    ["a write through a local name", "const m = held; m.set(1, 2);", "const held = new Map();"],
    ["a write through a function that hands it out", "box().set(1, 2);", "const held = new Map(); const box = () => held;"],
    ["state closed over", "return next();", "const next = (() => { let n = 0; return () => ++n; })();"],
    ["a field nobody declared", "(this as any).cache = 1;", ""],
    ["the global object", "(globalThis as any).cache = 1;", ""],
  ])("%s is state", (_n, body, head) => {
    expect(found(body, head)).toBe(1);
  });

  it("a vocabulary read through a local name is still data", () => {
    expect(found("const v = VOCAB; return v.has('a');", "const VOCAB = new Set(['a']);")).toBe(0);
  });
});
