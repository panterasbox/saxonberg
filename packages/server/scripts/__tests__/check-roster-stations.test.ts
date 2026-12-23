/**
 * `lint:roster-stations` seen to FAIL on the Terminus clerk's shape (#280):
 * a rostered slot whose seat fulfills, with no station — and to pass a
 * stationed slot and a seat that fulfills nothing.
 */

import { describe, expect, it } from "vitest";
import { collectLiveFindings, UNSTATIONED_SLOTS_CEILING, unstationedSlots } from "../check-roster-stations";

const positions = [
  { key: "clerk", fulfills: ["ticketing"] },
  { key: "bookkeeper" },
  { key: "porter", fulfills: [] },
];

describe("the classifier", () => {
  it("FINDS a fulfilling seat's slot with no station (Tootie's shape)", () => {
    const data = { positions, rosterSlots: [{ positionKey: "clerk", assignee: "/w/agent/tootie" }] };
    expect(unstationedSlots("/w/idea/business", data)).toEqual([
      { row: "/w/idea/business", positionKey: "clerk", assignee: "/w/agent/tootie" },
    ]);
  });

  it("passes a stationed slot, a seat that fulfills nothing, and a row with no roster", () => {
    const data = {
      positions,
      rosterSlots: [
        { positionKey: "clerk", assignee: "/a", station: "/w/place/office" },
        { positionKey: "bookkeeper", assignee: "/b" },
        { positionKey: "porter", assignee: "/c" },
      ],
    };
    expect(unstationedSlots("/r", data)).toEqual([]);
    expect(unstationedSlots("/r", { positions })).toEqual([]);
  });
});

describe("⭐ the live tree", () => {
  it("holds at or below the ceiling", () => {
    expect(collectLiveFindings().length).toBeLessThanOrEqual(UNSTATIONED_SLOTS_CEILING);
  });
});
