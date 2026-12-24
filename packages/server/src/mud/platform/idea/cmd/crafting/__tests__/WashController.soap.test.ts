/**
 * ⭐ A bare `wash` uses soap in reach and says so (sanitation ruling 22, W8,
 * D56): the shipped hand-wash line gains *, with soap*, its words otherwise
 * unchanged; with no soap it reads as it shipped.
 */

import "../../../../../../test-bootstrap";
import { describe, it, expect } from "vitest";
import WashController, { type WashWater } from "../WashController";
import type { WashCleanser } from "../../../../../lib/cleanliness/Soilable";
import type { Stuff } from "../../../../../lib/stuff/Stuff";
import { makeStuff } from "../../../../../lib/security/__tests__/test-setup";
import Thing from "../../../../../lib/stuff/Thing";

/** The words, read through the class's own seam. */
class Words extends WashController {
  static handsLine(cleansers: WashCleanser[]): string {
    const source = makeStuff(() => new Thing()) as unknown as Stuff;
    const water: WashWater = { source, waterK: 293, hardnessDgh: 8 };
    const words = WashController.washWords(source, water, cleansers, false, false);
    return JSON.stringify(words.beginSelf!({ kind: "hands", gloved: false } as never));
  }
}

const SOAP = { row: { key: "soap" }, materialPath: null, source: null } as unknown as WashCleanser;

describe("bare wash and soap (W8)", () => {
  it("with soap: *, with soap* on the shipped line", () => {
    expect(Words.handsLine([SOAP])).toContain("to wash your hands, with soap.");
  });
  it("without: the shipped line", () => {
    expect(Words.handsLine([])).toContain("to wash your hands.");
  });
});
