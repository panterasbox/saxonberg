/**
 * `lint:kernel-content` (G5) seen to FAIL: a material tag in a tag read, a
 * trade pack's name and a content path in the kernel's lib/ ARE found; the
 * same word used as something else, and a module path, are not. Asserts
 * the invariant, never today's count.
 */

import { describe, expect, it } from "vitest";
import { scanFile, readVocabulary } from "../check-kernel-content";
import { judge } from "../check-logic-state";

const VOCAB = { tags: new Set(["wax", "water"]), trades: new Set(["trade-glass"]) };

const SRC = `
import { Thing } from '/stuff/thing/Thing';
declare module '../bulk/Bulkable' { interface BulkPayload { x?: number } }
export class Mould {
  set(m: { hasTag(t: string): boolean; tags: string[] }) {
    const channel = 'water';
    if (m.hasTag('wax')) return channel;
    if (m.tags.includes('water')) return 'trade-glass';
    return \`/trade/glass/thing/\${channel}\`;
  }
  where() { return '/world/testbed/place/market'; }
}
`;

describe("check-kernel-content — the classifier", () => {
  const whats = scanFile("lib/mould/Mould.ts", SRC, VOCAB).map((s) => s.what);

  it("finds a tag in a tag read, a trade's name and a content path (a template head too)", () => {
    expect(whats).toEqual(
      expect.arrayContaining([
        "'wax' — a material tag a row states",
        "'water' — a material tag a row states",
        "'trade-glass' — a trade pack's name",
        "'/trade/glass/thing/' — a content path",
        "'/world/testbed/place/market' — a content path",
      ]),
    );
  });

  it("leaves the same word used as something else, and module paths, alone", () => {
    expect(whats.filter((w) => w.startsWith("'water'"))).toHaveLength(1);
    expect(whats.some((w) => w.includes("/stuff/thing/Thing"))).toBe(false);
    expect(whats.some((w) => w.includes("Bulkable"))).toBe(false);
  });

  it("reads its vocabulary from the shipped rows", () => {
    const v = readVocabulary();
    expect(v.tags.size).toBeGreaterThan(0);
    expect([...v.trades].every((t) => t.startsWith("trade-"))).toBe(true);
  });

  it("a file over its line fails", () => {
    const sites = scanFile("lib/mould/Mould.ts", SRC, VOCAB);
    expect(judge(sites, new Map([["lib/mould/Mould.ts", 1]])).over).toHaveLength(1);
  });
});

describe("check-kernel-content — the ways past it (sweep-2 W11)", () => {
  const TAGS = { ...VOCAB, tags: new Set(["silk"]) };
  const found = (src: string): number => scanFile("lib/x/A.ts", src, TAGS).length;

  it.each([
    ["a path put together", "const P = '/tr' + 'ade/mining/x';"],
    ["a path from a root held in a const", "const R = 'trade'; const P = `/${R}/mining`;"],
    ["a tag compared inside a tag list", "export const f = (m) => m.getTags().some((t) => t === 'silk');"],
    ["a tag held in a const, where it is read", "const SILK_TAG = 'silk'; export const f = (m) => m.hasTag(SILK_TAG);"],
    ["a tag as a case", "export function f(m) { switch (m.tag) { case 'silk': return 1; } }"],
  ])("%s is found", (_n, src) => {
    expect(found(src)).toBe(1);
  });

  it("a const that is no tag, or a tag's const read as something else, is not", () => {
    expect(found("const KEY = 'silk'; export const f = (m) => m.setColor(KEY);")).toBe(0);
    expect(found("const OTHER = 'velvet'; export const f = (m) => m.hasTag(OTHER);")).toBe(0);
  });

  it("a path held in a const is counted once, where it is held", () => {
    expect(found("const P = '/trade/mining/'; export const f = (w) => `${P}${w}`;")).toBe(1);
  });
});
