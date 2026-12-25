/**
 * `lint:payload-folds` (G9) seen to COUNT: a field declared onto the bulk
 * payload that the pour never reaches is found; one the pour names, or
 * whose declaring subsystem the pour calls, is not. Count only until
 * sweep-4. Asserts the invariant, never today's count.
 */

import { describe, expect, it } from "vitest";
import { payloadFieldsIn, pourArms, unfolded } from "../check-payload-folds";

const DECL = `
export class Moisture { state() { return null; } }
declare module '../bulk/Bulkable' {
  interface BulkPayload {
    water?: number;
    waterStamp?: number;
  }
}
`;

const OTHER = `
declare module '../bulk/Bulkable' {
  interface BulkPayload {
    maturedDays?: number;
    paint?: string;
  }
}
`;

const POUR = `
export class BulkableLogic {
  blendPayloads(from, to) { const base = {}; base.maturedDays = 1; return base; }
  transfer(from, to) { new Moisture(to).state(); }
  unrelated() { return { paint: 1 }; }
}
`;

describe("check-payload-folds — the classifier", () => {
  const fields = [...payloadFieldsIn("lib/material/Moisture.ts", DECL), ...payloadFieldsIn("lib/x/Other.ts", OTHER)];

  it("reads every field of every BulkPayload augmentation", () => {
    expect(fields.map((f) => f.name).sort()).toEqual(["maturedDays", "paint", "water", "waterStamp"]);
  });

  it("finds the field the pour never reaches — a mention outside the pour's methods is not an arm", () => {
    const missing = unfolded(fields, pourArms(POUR)).map((f) => f.name);
    expect(missing).toEqual(["paint"]);
  });
});
