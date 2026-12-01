/**
 * A retracted line (moderation-go-live D13): the buffer — which the
 * terminal and the phone view both read — replaces every copy of the
 * line, live from the `line-retracted` envelope and after a reconnect
 * from the record's backfill. Replaced, never dropped.
 */

import { beforeEach, describe, expect, it } from "vitest";
import type { StoredFrameRecord } from "@saxonberg/types";
import { useStore, type Frame } from "../index";

const REMOVED = "<em>removed by a moderator</em>";

function frame(overrides: Partial<Frame>): Frame {
  return { id: "f", topic: "speech.vocal", body: "Iffy says, 'zorp'", timestamp: 1, ...overrides };
}

function reconnect(backfill: StoredFrameRecord[]): void {
  useStore.getState().setConnected({
    userId: "u",
    socketId: "s",
    sessionId: "sess",
    interactiveStuffId: "i",
    avatarStuffId: "a",
    player: { _id: "p", name: "Bea", pronouns: "they" as never, portraitUrl: "" },
    topicCatalogue: [],
    reactableTopics: [],
    releaseWindow: [],
    clientState: {},
    frameBackfill: backfill,
  });
}

describe("line-retracted", () => {
  beforeEach(() => {
    useStore.setState({ frames: [], connectionPhase: "in-world" } as never);
  });

  it("replaces every frame the command composed, and no other", () => {
    useStore.getState().appendFrame(frame({ id: "a", commandId: "c1" }));
    useStore.getState().appendFrame(frame({ id: "b", commandId: "c2", body: "Cal says, 'hi'" }));
    useStore.getState().retractLine({ commandId: "c1" }, REMOVED);
    const [a, b] = useStore.getState().frames;
    expect(a?.body).toBe(REMOVED);
    expect(b?.body).toBe("Cal says, 'hi'");
    expect(useStore.getState().frames).toHaveLength(2);
  });

  it("drops the relay text a relayed line would render from", () => {
    useStore.getState().appendFrame(
      frame({
        id: "r",
        topic: "speech.relay",
        relayId: "m1",
        relay: { service: "twitch", channelHandle: "x", speaker: "v", text: "zorp" },
      }),
    );
    useStore.getState().retractLine({ relayId: "m1" }, REMOVED);
    const [r] = useStore.getState().frames;
    expect(r?.body).toBe(REMOVED);
    expect(r?.relay).toBeUndefined();
  });

  it("leaves the buffer untouched when nothing matches", () => {
    useStore.getState().appendFrame(frame({ id: "a", commandId: "c1" }));
    const before = useStore.getState().frames;
    useStore.getState().retractLine({ commandId: "nope" }, REMOVED);
    expect(useStore.getState().frames).toBe(before);
  });

  it("takes the record's replacement for a held line on reconnect", () => {
    useStore.getState().appendFrame(frame({ id: "a", commandId: "c1" }));
    reconnect([
      { id: "a", topic: "speech.vocal", body: REMOVED, at: 1, seq: 1, commandId: "c1" },
      { id: "n", topic: "speech.vocal", body: "new", at: 2, seq: 2 },
    ]);
    const frames = useStore.getState().frames;
    expect(frames.map((f) => f.id)).toEqual(["a", "n"]);
    expect(frames[0]?.body).toBe(REMOVED);
  });
});
