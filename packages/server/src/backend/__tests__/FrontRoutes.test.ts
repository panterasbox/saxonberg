/**
 * FrontRoutes — the front page's anonymous read (stream arrival D14,
 * front-page-sources D28–D30), by supertest against a bare Express app with
 * `FrontRoutes.setup`.
 *
 * Proves the transport contract: anonymous 200 with no `set-cookie`; the
 * query forwarded as a name (by pattern) and a carrier (by list); any
 * other key or carrier a 400; a malformed name is a link naming nothing;
 * ⭐ every slice absent ALONE — a read that throws or overruns its budget
 * drops only its own slice; every row projected onto its frozen key set;
 * footer links only for `https:` values. The named-else-featured rule and
 * the host line themselves are `StreamLogic.program.test.ts`'s.
 */

import "../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import express, { type Express } from "express";
import request from "supertest";
import type { FrontEvent, FrontShow } from "@saxonberg/types";
import { FrontRoutes } from "../FrontRoutes";
import { StreamApi } from "../../mud/api/stream";
import { PressApi } from "../../mud/api/press";
import { CompactApi } from "../../mud/api/compact";
import { AppApi } from "../../mud/api/app";

const SHOW: FrontShow = {
  name: "cafe-hour",
  title: "The Cafe Hour",
  live: true,
  feeds: { twitch: "adaplays" },
  nextShowAt: Date.UTC(2026, 11, 5, 18, 0),
  host: { name: "Ada Lovelace" },
};
const EVENT: FrontEvent = { headline: "Town meeting", date: "2026-12-04", atMs: Date.UTC(2026, 11, 4, 19, 0) };

let app: Express;
let calls: Array<[string | undefined, string | undefined]>;
let settings: Record<string, string>;
/** Each case runs on its own minute so the 15 s memo never carries over. */
let clock = Date.UTC(2026, 11, 1);

beforeEach(() => {
  calls = [];
  settings = {};
  clock += 60_000;
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(clock);
  vi.spyOn(StreamApi, "frontListing").mockImplementation(async (w, c) => {
    calls.push([w, c]);
    return SHOW;
  });
  vi.spyOn(CompactApi, "publicFaceOfOffice").mockResolvedValue(null);
  vi.spyOn(PressApi, "comingUp").mockResolvedValue([EVENT]);
  vi.spyOn(StreamApi, "comingUp").mockResolvedValue([]);
  vi.spyOn(AppApi, "setting").mockImplementation(((k: string) => settings[k] ?? "") as never);
  app = express();
  FrontRoutes.setup(app);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const quiet = () => vi.spyOn(console, "warn").mockImplementation(() => {});

describe("GET /api/front — the query", () => {
  it("answers anonymously, sets no cookie", async () => {
    const res = await request(app).get("/api/front");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ show: SHOW, events: [EVENT] });
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect(calls).toEqual([[undefined, undefined]]);
  });

  it("forwards a well-formed name and a carrier", async () => {
    await request(app).get("/api/front?watch=Other-Show&carrier=kick");
    expect(calls).toEqual([["other-show", "kick"]]);
  });

  it("a malformed name is a link naming nothing — the featured program answers", async () => {
    await request(app).get("/api/front?watch=not%20a%20name&carrier=twitch");
    expect(calls).toEqual([[undefined, "twitch"]]);
  });

  it("refuses an unknown key or carrier", async () => {
    expect((await request(app).get("/api/front?channel=someone")).status).toBe(400);
    expect((await request(app).get("/api/front?watch=x1&carrier=vimeo")).status).toBe(400);
    expect((await request(app).get("/api/front?now=1")).status).toBe(400);
    expect(calls).toEqual([]);
  });
});

describe("GET /api/front — every slice absent alone (D28)", () => {
  it("no featured program → no show band; the rest still answer", async () => {
    vi.spyOn(StreamApi, "frontListing").mockResolvedValue(null);
    const body = (await request(app).get("/api/front")).body;
    expect(body.show).toBeUndefined();
    expect(body.events).toEqual([EVENT]);
  });

  it.each([
    ["show", () => vi.spyOn(StreamApi, "frontListing").mockRejectedValue(new Error("down"))],
    ["events", () => vi.spyOn(PressApi, "comingUp").mockRejectedValue(new Error("down"))],
  ] as const)("the %s read throws → only that slice is absent, and it is logged", async (slice, breakIt) => {
    breakIt();
    const warn = quiet();
    const res = await request(app).get("/api/front");
    expect(res.status).toBe(200);
    expect(res.body[slice]).toBeUndefined();
    expect(Object.keys(res.body).length).toBe(1);
    expect(warn).toHaveBeenCalled();
  });

  it("every read throws → {} with a 200, never a 500", async () => {
    quiet();
    for (const api of [
      [StreamApi, "frontListing"],
      [PressApi, "comingUp"],
      [StreamApi, "comingUp"],
    ] as const) {
      vi.spyOn(api[0] as never, api[1] as never).mockRejectedValue(new Error("down") as never);
    }
    const res = await request(app).get("/api/front");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({});
  });

  it("an empty slice is not sent", async () => {
    vi.spyOn(PressApi, "comingUp").mockResolvedValue([]);
    expect((await request(app).get("/api/front")).body).toEqual({ show: SHOW });
  });

  it("⭐ a slow read inside its 4000 ms budget still answers (D28b)", async () => {
    vi.useRealTimers();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    vi.setSystemTime((clock += 60_000));
    vi.spyOn(PressApi, "comingUp").mockImplementation(
      () => new Promise((resolve) => setTimeout(() => resolve([EVENT]), 3000)),
    );
    const pending = FrontRoutes.answer({}, { nowMs: clock, memo: false });
    await vi.advanceTimersByTimeAsync(3100);
    const body = await pending;
    expect(body.events).toHaveLength(1);
  });

  it("a read over its budget is absent; the others answer", async () => {
    vi.useRealTimers();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    vi.setSystemTime((clock += 60_000));
    const warn = quiet();
    vi.spyOn(PressApi, "comingUp").mockImplementation(() => new Promise(() => {}));
    const pending = FrontRoutes.answer({}, { nowMs: clock, memo: false });
    await vi.advanceTimersByTimeAsync(4100);
    const body = await pending;
    expect(body.events).toBeUndefined();
    expect(body.show).toEqual(SHOW);
    expect(warn).toHaveBeenCalled();
  });

  it("the non-show reads are reused for a few seconds; the show is read every time", async () => {
    const events = vi.spyOn(PressApi, "comingUp");
    await request(app).get("/api/front");
    vi.setSystemTime(clock + 5_000);
    await request(app).get("/api/front");
    expect(events).toHaveBeenCalledTimes(1);
    expect(calls).toHaveLength(2);
    vi.setSystemTime(clock + 20_000);
    await request(app).get("/api/front");
    expect(events).toHaveBeenCalledTimes(2);
  });

  it("the staged read is never memoized and passes its own instant", async () => {
    const events = vi.spyOn(PressApi, "comingUp");
    await FrontRoutes.answer({}, { nowMs: 111, memo: false });
    await FrontRoutes.answer({}, { nowMs: 222, memo: false });
    expect(events.mock.calls.map((c) => c[0])).toEqual([111, 222]);
  });
});

describe("GET /api/front — Coming up merges two calendars (W8 C5)", () => {
  it("⭐ the publishers' and the featured program's rows, soonest first, four", async () => {
    vi.spyOn(PressApi, "comingUp").mockResolvedValue([
      EVENT,
      { headline: "Books open", date: "2026-12-02" },
      { headline: "Late", date: "2026-12-20" },
    ]);
    vi.spyOn(StreamApi, "comingUp").mockResolvedValue([
      { headline: "The Cafe Hour", date: "2026-12-05", atMs: Date.UTC(2026, 11, 5, 18, 0) },
      { headline: "The Cafe Hour (special)", date: "2026-12-03", atMs: Date.UTC(2026, 11, 3, 18, 0) },
    ]);
    const body = (await request(app).get("/api/front")).body;
    expect(body.events.map((e: FrontEvent) => e.headline)).toEqual([
      "Books open",
      "The Cafe Hour (special)",
      "Town meeting",
      "The Cafe Hour",
    ]);
  });

  it("one calendar's read throws → the other's rows still come", async () => {
    quiet();
    vi.spyOn(PressApi, "comingUp").mockRejectedValue(new Error("down"));
    vi.spyOn(StreamApi, "comingUp").mockResolvedValue([{ headline: "The Cafe Hour", date: "2026-12-05" }]);
    const body = (await request(app).get("/api/front")).body;
    expect(body.events).toEqual([{ headline: "The Cafe Hour", date: "2026-12-05" }]);
  });
});

describe("GET /api/front — the masthead", () => {
  it("names the Prime Minister's seat holder, Acting on the founder default, and the show's host carries no seat", async () => {
    const face = vi.spyOn(CompactApi, "publicFaceOfOffice").mockResolvedValue({
      name: "Bobalu Smallberries",
      seat: "Prime Minister",
      acting: true,
      avatar: "avatar/bobalu-smallberries.png",
      email: "founder@e2e.local",
    } as never);
    const body = (await request(app).get("/api/front")).body;
    expect(face).toHaveBeenCalledWith("prime-minister");
    expect(body.masthead).toEqual({
      name: "Bobalu Smallberries",
      seat: "Prime Minister",
      acting: true,
      avatar: "avatar/bobalu-smallberries.png",
    });
    expect(body.show.host).toEqual({ name: "Ada Lovelace" });
  });

  it("no holder to name → no masthead; a failed read → absent alone", async () => {
    expect((await request(app).get("/api/front")).body.masthead).toBeUndefined();
    vi.setSystemTime((clock += 60_000));
    quiet();
    vi.spyOn(CompactApi, "publicFaceOfOffice").mockRejectedValue(new Error("down"));
    const body = (await request(app).get("/api/front")).body;
    expect(body.masthead).toBeUndefined();
    expect(body.show).toEqual(SHOW);
  });
});

describe("GET /api/front — frozen rows, no credential (D11, D27, D29)", () => {
  it("every row carries exactly its frozen key set, whatever an Api adds", async () => {
    vi.spyOn(StreamApi, "frontListing").mockResolvedValue({
      ...SHOW,
      host: { ...SHOW.host!, email: "founder@e2e.local" } as never,
      runner: "p-123",
    } as never);
    vi.spyOn(PressApi, "comingUp").mockResolvedValue([{ ...EVENT, author: "x" } as never]);
    const body = (await request(app).get("/api/front")).body;
    expect(Object.keys(body.show).sort()).toEqual(["feeds", "host", "live", "name", "nextShowAt", "title"]);
    expect(Object.keys(body.show.host).sort()).toEqual(["name"]);
    expect(Object.keys(body.events[0]).sort()).toEqual(["atMs", "date", "headline"]);
    expect(JSON.stringify(body)).not.toContain("founder@e2e.local");
  });

  it("the body never carries the founder's configured credential", async () => {
    const was = process.env.FOUNDER_GOOGLE_EMAIL;
    process.env.FOUNDER_GOOGLE_EMAIL = "founder@e2e.local";
    try {
      const text = (await request(app).get("/api/front")).text;
      expect(text).not.toContain("founder@e2e.local");
    } finally {
      if (was === undefined) delete process.env.FOUNDER_GOOGLE_EMAIL;
      else process.env.FOUNDER_GOOGLE_EMAIL = was;
    }
  });

  it("footer links: only set keys, only https:", async () => {
    expect((await request(app).get("/api/front")).body.links).toBeUndefined();
    vi.setSystemTime((clock += 60_000));
    const warn = quiet();
    settings = {
      "front.discordUrl": "https://discord.gg/abc",
      "front.publicRecordUrl": "http://record.example",
      "front.privacyUrl": "not a url",
    };
    expect((await request(app).get("/api/front")).body.links).toEqual({ discord: "https://discord.gg/abc" });
    expect(warn).toHaveBeenCalledTimes(2);
    vi.setSystemTime((clock += 60_000));
    settings["front.privacyUrl"] = "https://example.org/privacy";
    expect((await request(app).get("/api/front")).body.links).toEqual({
      discord: "https://discord.gg/abc",
      privacy: "https://example.org/privacy",
    });
  });
});
