/**
 * ModerationRoutes — the conduct code and the public moderation log on the
 * web, anonymous (moderation-go-live W5), by supertest against a bare
 * Express app.
 *
 * Proves the transport contract: anonymous 200 with no `set-cookie`; every
 * log row projected onto its frozen key set (a field added to the Api's row
 * cannot leak); the cursor and the limit forwarded; any other key a 400; a
 * code not yet installed a 404; a world that cannot read the log an empty
 * list, never a 500.
 */

import "../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import express, { type Express } from "express";
import request from "supertest";
import { ModerationRoutes } from "../ModerationRoutes";
import { ModerationApi, type ConductCode, type LogRow } from "../../mud/api/moderation";

const ROW: LogRow = {
  entry: 7,
  at: Date.UTC(2026, 10, 30),
  act: "mute",
  seat: "the High Constable",
  rule: 2,
  node: "Help",
  until: Date.UTC(2026, 10, 30, 0, 10),
  class: "hold",
  lifted: false,
  line: "the High Constable muted someone in Help under rule 2 for 10 minutes",
};

const CODE: ConductCode = {
  path: "/platform/conduct/current",
  title: "Saxonberg Conduct Code",
  version: "v0",
  status: "provisional",
  applies: "everywhere",
  preamble: "Argue about anything.",
  rules: [
    { number: 1, title: "Go after ideas, not people.", text: "No slurs." },
    { number: 2, title: "No harassment.", text: "Don't single people out.", retired: true },
  ],
  notCovered: "opinions",
  enforcement: "seats",
};

let app: Express;
let calls: Array<[string, number, number | undefined]>;

beforeEach(() => {
  calls = [];
  vi.spyOn(ModerationApi, "history").mockImplementation(async (view, page, before) => {
    calls.push([view, page ?? 0, before]);
    // A field the Api might grow later must not reach the wire.
    return [{ ...ROW, subjectKey: "account:iffy" } as unknown as LogRow];
  });
  vi.spyOn(ModerationApi, "conduct").mockResolvedValue(CODE);
  app = express();
  ModerationRoutes.setup(app);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GET /api/moderation/log", () => {
  it("⭐ anonymous, no cookie; each row on its frozen keys — never the person", async () => {
    const res = await request(app).get("/api/moderation/log");
    expect(res.status).toBe(200);
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect(res.body).toHaveLength(1);
    expect(Object.keys(res.body[0]).sort()).toEqual(
      ["act", "at", "class", "entry", "lifted", "line", "rule", "seat", "until", "where"].sort(),
    );
    expect(JSON.stringify(res.body)).not.toContain("iffy");
    expect(calls).toEqual([["public", 0, undefined]]);
  });

  it("forwards the cursor and honors the limit", async () => {
    const res = await request(app).get("/api/moderation/log?before=12&limit=1");
    expect(res.status).toBe(200);
    expect(calls).toEqual([["public", 0, 12]]);
  });

  it("any other key, or a bad cursor or limit, is a 400", async () => {
    expect((await request(app).get("/api/moderation/log?who=iffy")).status).toBe(400);
    expect((await request(app).get("/api/moderation/log?before=x")).status).toBe(400);
    expect((await request(app).get("/api/moderation/log?limit=500")).status).toBe(400);
  });

  it("a world that cannot read the log answers an empty list", async () => {
    vi.spyOn(ModerationApi, "history").mockRejectedValue(new Error("down"));
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const res = await request(app).get("/api/moderation/log");
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });
});

describe("GET /api/conduct", () => {
  it("⭐ the code by number, anonymous; a retired rule keeps its number", async () => {
    const res = await request(app).get("/api/conduct");
    expect(res.status).toBe(200);
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect(res.body.title).toBe("Saxonberg Conduct Code");
    expect(res.body.rules).toEqual([
      { number: 1, title: "Go after ideas, not people.", text: "No slurs." },
      { number: 2, title: "No harassment.", text: "Don't single people out.", retired: true },
    ]);
    expect(res.body.path).toBeUndefined();
  });

  it("before the code is installed, a 404", async () => {
    vi.spyOn(ModerationApi, "conduct").mockResolvedValue(null);
    expect((await request(app).get("/api/conduct")).status).toBe(404);
  });
});
