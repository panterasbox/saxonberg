/**
 * What a terminal shows (client-surface D6): one filter over the one
 * frame store — a view's facets and mutes, a channel by its TAG (so a
 * backfilled line with no payload still finds its terminal), and the
 * shared display rules.
 */

import { describe, expect, it } from "vitest";
import { framesFor, type FrameFilterContext } from "../frameFilter";
import type { Frame } from "../index";

const ctx = (over: Partial<FrameFilterContext> = {}): FrameFilterContext => ({
  tabs: [{ name: "Chat", muted: [], facets: { topics: ["speech.channel"] } }],
  describe: () => ({ address: "you", actor: "other", weight: "normal" }) as never,
  resultDisplay: "card",
  cards: {},
  kinds: null,
  alwaysAggregate: false,
  ...over,
});

let n = 0;
const frame = (topic: string, extra: Partial<Frame> = {}): Frame => ({
  id: `f${++n}`,
  topic,
  body: topic,
  timestamp: n,
  ...extra,
});

describe("framesFor", () => {
  const say = frame("speech.vocal");
  // ⭐ A channel is named by its subject's PATH (the floor build, D21); its
  // title is only what the line shows.
  const help = frame("speech.channel", { channelId: "/test/help", channelName: "Help", tags: ["channel:/test/help"] });
  const floor = frame("speech.channel", { channelId: "/compact/legislature/floor", channelName: "The Floor", tags: ["channel:/compact/legislature/floor"] });
  // ⭐ A backfilled chat line: the record layer kept its tags and nothing else.
  const backfilled = frame("speech.channel", { tags: ["channel:/test/help"] });
  // A live line whose tags were lost still matches by its payload's path.
  const untagged = frame("speech.channel", { channelId: "/test/help", channelName: "Help" });
  const all = [say, help, floor, backfilled];

  it("⭐ a feed kept quiet is only in its channel (the inbox build)", () => {
    const quiet = frame("speech.channel", { channelId: "/test/help", tags: ["channel:/test/help", "attention:quiet"] });
    expect(framesFor([say, quiet], { view: "All" }, ctx()).map((f) => f.id)).toEqual([say.id]);
    expect(framesFor([say, quiet], { channel: "/test/help" }, ctx()).map((f) => f.id)).toEqual([quiet.id]);
  });

  it("⭐ a log line under their level prints nowhere, though they typed the command it is about", () => {
    const quiet = frame("shell.diagnostic", { commandId: "c1", typed: true, tags: ["level:info", "log:line", "attention:quiet"] });
    expect(framesFor([say, quiet], { view: "All" }, ctx()).map((f) => f.id)).toEqual([say.id]);
    expect(framesFor([quiet], { channel: "/test/help" }, ctx())).toEqual([]);
  });

  it("`All` is no filter", () => {
    expect(framesFor(all, { view: "All" }, ctx())).toHaveLength(4);
  });

  it("a view applies its saved facets", () => {
    expect(framesFor(all, { view: "Chat" }, ctx()).map((f) => f.id)).toEqual([
      help.id,
      floor.id,
      backfilled.id,
    ]);
  });

  it("⭐ a channel filters by its TAG — a backfilled line with no payload is kept", () => {
    expect(framesFor(all, { channel: "/test/help" }, ctx()).map((f) => f.id)).toEqual([
      help.id,
      backfilled.id,
    ]);
  });

  it("a channel matches a live line by its subject path, never its title", () => {
    expect(framesFor([untagged], { channel: "/test/help" }, ctx())).toEqual([untagged]);
    expect(framesFor([untagged], { channel: "Help" }, ctx())).toEqual([]);
  });

  it("⭐ a command the player typed answers in every view — the Chat view shows `inbox`'s answer", () => {
    const answer = frame("shell.result", { commandId: "c1", typed: true });
    const clicked = frame("shell.result", { commandId: "c2" });
    expect(framesFor([say, help, answer, clicked], { view: "Chat" }, ctx()).map((f) => f.id)).toEqual([help.id, answer.id]);
  });

  it("extra mutes drop a topic", () => {
    expect(framesFor(all, { muted: ["speech.vocal"] }, ctx())).toHaveLength(3);
  });

  it("⭐⭐ the transcript is never rewritten: a carded line shows while its card is on screen", () => {
    const carded = frame("sense.survey", { carded: "card-1" });
    const out = framesFor([carded], {}, ctx({
      cards: { "card-1": { instanceId: "card-1", cardId: "subject", key: "look", live: false, pinned: false, records: [], openedAt: 1 } },
    }));
    expect(out).toEqual([carded]);
  });
});
