/**
 * StreamRoutes — `GET /api/stream/log` (broadcast D11), by supertest against
 * a bare Express app: the control token's own streamer's log and nobody
 * else's; no token, an unknown one and an OVERLAY token are 401; a streamer
 * who never broadcast is 404.
 */

import "../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import express, { type Express } from "express";
import request from "supertest";
import { StreamRoutes } from "../StreamRoutes";
import { StreamApi } from "../../mud/api/stream";
import { BroadcastLog } from "../../mud/lib/livestream/BroadcastLog";

const LOG = BroadcastLog.open({
  title: "The Bobalu Show",
  at: 1_000,
  rec: 205_000,
  window: { backMs: 60_000, forwardMs: 15_000 },
  chapter: "Starting Soon",
});

let app: Express;
let asked: string[];

beforeEach(() => {
  asked = [];
  vi.spyOn(StreamApi, "resolveToken").mockImplementation(async (raw) => {
    if (raw === "control-token-ann") return { playerId: "ann", scope: "control" };
    if (raw === "overlay-token-ann") return { playerId: "ann", scope: "overlay" };
    if (raw === "control-token-bea") return { playerId: "bea", scope: "control" };
    return null;
  });
  vi.spyOn(StreamApi, "broadcastLog").mockImplementation(async (playerId) => {
    asked.push(playerId);
    return playerId === "ann" ? LOG : null;
  });
  app = express();
  StreamRoutes.setup(app);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GET /api/stream/log", () => {
  it("answers the control token's own streamer's log", async () => {
    const res = await request(app).get("/api/stream/log").set("Authorization", "Bearer control-token-ann");
    expect(res.status).toBe(200);
    expect(res.body).toEqual(LOG.toData());
    expect(asked).toEqual(["ann"]);
  });

  it("is 401 with no token, a malformed header or an unknown token — and reads no log", async () => {
    for (const header of [undefined, "control-token-ann", "Bearer", "Bearer nope"]) {
      const req = request(app).get("/api/stream/log");
      const res = await (header === undefined ? req : req.set("Authorization", header));
      expect(res.status).toBe(401);
    }
    expect(asked).toEqual([]);
  });

  it("⚠ refuses an overlay token — a push target is never a reader", async () => {
    const res = await request(app).get("/api/stream/log").set("Authorization", "Bearer overlay-token-ann");
    expect(res.status).toBe(401);
    expect(asked).toEqual([]);
  });

  it("is 404 for a streamer who never broadcast", async () => {
    const res = await request(app).get("/api/stream/log").set("Authorization", "Bearer control-token-bea");
    expect(res.status).toBe(404);
    expect(asked).toEqual(["bea"]);
  });
});
