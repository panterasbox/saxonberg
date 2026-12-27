/**
 * The front door's age question and popup, the server half (front-page
 * D13, D14, D16): the start keeps `?over13=1` / `?popup=1` on the session;
 * a sign-in that would mint an account with no answer comes back
 * `?auth=age`; a popup's flag rides every answer; `POST /auth/age` marks
 * the session's own account, or closes it and ends the session.
 */

import "../../../test-bootstrap";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import passport from "passport";
import { AuthRoutes } from "../AuthRoutes";
import { PassportConfig } from "../PassportConfig";
import { Backend } from "../../../backend/Backend";

type Mw = (req: unknown, res: unknown, next: (e?: unknown) => void) => void;
const begin = (AuthRoutes as unknown as { beginSignIn: Mw }).beginSignIn;
const callback = (p: string): Mw => (AuthRoutes as unknown as { callback(p: string): Mw }).callback(p);

let prev: string | undefined;
beforeEach(() => {
  prev = process.env.CLIENT_URL;
  process.env.CLIENT_URL = "http://client.test";
});
afterEach(() => {
  process.env.CLIENT_URL = prev;
  vi.restoreAllMocks();
});

/** A request with a session; `logIn` succeeds. */
function req(query: Record<string, string> = {}, session: Record<string, unknown> = {}) {
  return { query, session, logIn: (_u: unknown, cb: (e?: unknown) => void) => cb() } as Record<string, unknown> & {
    session: Record<string, unknown>;
  };
}

/** Stub the strategy: it answers `(err, user, info)` as the verify would. */
function strategyAnswers(user: unknown, info?: { message: string }) {
  vi.spyOn(passport, "authenticate").mockImplementation(((_p: string, cb: (e: unknown, u: unknown, i?: unknown) => void) =>
    () => cb(null, user, info)) as never);
}

describe("the sign-in's start keeps the answer and the popup", () => {
  it("?over13=1&popup=1 — both on the session; nothing else about the age", () => {
    const r = req({ over13: "1", popup: "1" });
    let nexted = false;
    begin(r, {}, () => (nexted = true));
    expect(nexted).toBe(true);
    expect(r.session.signIn).toEqual({ over13: true, popup: true });
    expect(PassportConfig.over13Of(r as never)).toBe(true);
  });

  it("no flag — not answered", () => {
    const r = req();
    begin(r, {}, () => undefined);
    expect(r.session.signIn).toEqual({ over13: false, popup: false });
    expect(PassportConfig.over13Of(r as never)).toBe(false);
  });
});

describe("the callback", () => {
  for (const p of ["google", "twitch", "kick"]) {
    it(`${p}: no account and no answer → ?auth=age (and the popup's flag)`, () => {
      strategyAnswers(false, { message: Backend.AGE_UNASKED });
      let to = "";
      const r = req({}, { signIn: { over13: false, popup: true } });
      callback(p)(r, { redirect: (u: string) => (to = u) }, () => undefined);
      expect(to).toBe("http://client.test/?auth=age&popup=1");
      expect(r.session.signIn).toBeUndefined();
    });
  }

  it("any other failure → ?auth=failure", () => {
    strategyAnswers(false);
    let to = "";
    callback("google")(req(), { redirect: (u: string) => (to = u) }, () => undefined);
    expect(to).toBe("http://client.test/?auth=failure");
  });

  it("success → the shared end, with the popup's flag when it was one", () => {
    strategyAnswers({ id: "u1" });
    let to = "";
    callback("twitch")(req({}, { signIn: { over13: true, popup: true } }), { redirect: (u: string) => (to = u) }, () => undefined);
    expect(to).toBe("http://client.test/?auth=success&via=twitch&popup=1");
    strategyAnswers({ id: "u1" });
    callback("kick")(req(), { redirect: (u: string) => (to = u) }, () => undefined);
    expect(to).toBe("http://client.test/?auth=success&via=kick");
  });
});

describe("POST /auth/age and /auth/status's ageAsked (D14)", () => {
  async function appAs(userId: string | null) {
    const express = (await import("express")).default;
    const request = (await import("supertest")).default;
    const app = express();
    app.use(express.json());
    const state = { destroyed: false, loggedOut: false };
    app.use((r, _res, next) => {
      const q = r as unknown as Record<string, unknown>;
      q.isAuthenticated = () => userId !== null;
      q.user = userId === null ? undefined : { id: userId };
      q.logout = (cb: (e?: unknown) => void) => {
        state.loggedOut = true;
        cb();
      };
      q.session = { destroy: (cb: () => void) => { state.destroyed = true; cb(); } };
      next();
    });
    AuthRoutes.setup(app);
    return { http: request(app), state };
  }

  it("13 or older marks the session's own account", async () => {
    const answer = vi.spyOn(Backend.prototype, "answerAge").mockResolvedValue("marked");
    vi.spyOn(Backend, "get").mockReturnValue(Backend.prototype as never);
    const { http, state } = await appAs("u1");
    const res = await http.post("/auth/age").send({});
    expect(res.body).toEqual({ ageAsked: true });
    expect(answer).toHaveBeenCalledWith("u1", false);
    expect(state.destroyed).toBe(false);
  });

  it("⭐ under 13 closes the account and ends the session — the answer echoes nothing", async () => {
    const answer = vi.spyOn(Backend.prototype, "answerAge").mockResolvedValue("closed");
    vi.spyOn(Backend, "get").mockReturnValue(Backend.prototype as never);
    const { http, state } = await appAs("u1");
    const res = await http.post("/auth/age").send({ under: true });
    expect(res.body).toEqual({ closed: true });
    expect(answer).toHaveBeenCalledWith("u1", true);
    expect(state.loggedOut && state.destroyed).toBe(true);
  });

  it("signed out is a 401; a guest has no account to mark", async () => {
    expect((await (await appAs(null)).http.post("/auth/age").send({})).status).toBe(401);
    expect((await (await appAs("anon:abc")).http.post("/auth/age").send({})).status).toBe(400);
  });

  it("/auth/status says whether the account answered — never for a guest", async () => {
    vi.spyOn(Backend.prototype, "ageAskedOf").mockResolvedValue(false);
    vi.spyOn(Backend.prototype, "accountLinksOf").mockResolvedValue([]);
    vi.spyOn(Backend, "get").mockReturnValue(Backend.prototype as never);
    expect((await (await appAs("u1")).http.get("/auth/status")).body.ageAsked).toBe(false);
    expect((await (await appAs("anon:abc")).http.get("/auth/status")).body.ageAsked).toBeUndefined();
  });
});
