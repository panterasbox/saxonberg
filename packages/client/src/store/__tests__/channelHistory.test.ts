/**
 * A channel's recent lines (forums W12b): Chat mode opens a channel on its
 * history ring, merged under what the session already holds — a line you
 * were sent keeps your copy, and a ring line takes its place by time.
 */

import { describe, it, expect } from "vitest";
import { mergeHistory, type Frame } from "../index";

const frame = (id: string, at: number, extra: Partial<Frame> = {}): Frame => ({
  id,
  topic: "speech.channel",
  body: `<msg>${id}</msg>`,
  timestamp: at,
  ...extra,
});

describe("mergeHistory", () => {
  it("places the ring's lines among the held frames by their time", () => {
    const held = [frame("a", 10), frame("c", 30)];
    const out = mergeHistory(held, [
      { id: "b", topic: "speech.channel", body: "<msg>b</msg>", at: 20, tags: ["channel:/forum/x"] },
    ]);
    expect(out.map((f) => f.id)).toEqual(["a", "b", "c"]);
    expect(out[1]!.tags).toEqual(["channel:/forum/x"]);
  });

  it("keeps the copy you were sent: a ring line of the same act is skipped", () => {
    const held = [frame("mine", 10, { commandId: "cmd-1", body: "You: hi" })];
    const out = mergeHistory(held, [
      { id: "ring-1", topic: "speech.channel", body: "Remy Calder: hi", at: 10, commandId: "cmd-1" },
    ]);
    expect(out).toBe(held);
  });

  it("a ring line already held by id is skipped; nothing new returns the buffer itself", () => {
    const held = [frame("a", 10)];
    expect(mergeHistory(held, [{ id: "a", topic: "speech.channel", body: "x", at: 10 }])).toBe(held);
  });
});
