/**
 * Unlinking (standing finalize): `POST /auth/:provider/unlink` serves every
 * provider an account can hold a link to — the bespoke three and every row
 * (gitlab, youtube) — by the link's own name; the last way to sign in is
 * still refused (`Application.unlinkProvider`, Application.providers.test).
 */

import "../../../test-bootstrap";
import { describe, it, expect, vi, afterEach } from "vitest";
import type { Express, Request, Response } from "express";
import { AuthRoutes } from "../AuthRoutes";
import { Backend } from "../../../backend/Backend";

type Handler = (req: Request, res: Response, next?: () => void) => void;

/** The unlink route's handlers, as `setupUnlinkRoute` registers them. */
function route(): { path: string; handler: Handler } {
  let got: { path: string; handler: Handler } | null = null;
  const app = {
    post: (path: string, ...handlers: Handler[]) => {
      got = { path, handler: handlers[handlers.length - 1]! };
    },
  } as unknown as Express;
  AuthRoutes["setupUnlinkRoute"](app);
  return got!;
}

function call(provider: string): { status: number; body: unknown; asked: string | null } {
  let asked: string | null = null;
  vi.spyOn(Backend, "get").mockReturnValue({
    handleProviderUnlink: (p: string, _u: string, done: (e: unknown, r?: unknown) => void) => {
      asked = p;
      done(null, p === "google" ? { status: "only-provider", message: "last" } : { status: "unlinked" });
    },
  } as never);
  const out = { status: 0, body: undefined as unknown };
  const res = {
    status(n: number) {
      out.status = n;
      return this;
    },
    json(b: unknown) {
      out.body = b;
      return this;
    },
  } as unknown as Response;
  route().handler({ params: { provider }, user: { id: "u-1" } } as unknown as Request, res);
  return { ...out, asked };
}

afterEach(() => vi.restoreAllMocks());

describe("POST /auth/:provider/unlink", () => {
  it("is one route for every provider", () => {
    expect(route().path).toBe("/auth/:provider/unlink");
  });

  it("⭐ gitlab and youtube unlink like the bespoke three", () => {
    expect(call("gitlab")).toEqual({ status: 200, body: { status: "unlinked" }, asked: "gitlab" });
    expect(call("youtube")).toEqual({ status: 200, body: { status: "unlinked" }, asked: "youtube" });
    expect(call("twitch").status).toBe(200);
  });

  it("still refuses the account's last way to sign in (409)", () => {
    expect(call("google")).toMatchObject({ status: 409, body: { status: "only-provider" } });
  });

  it("a name no provider could have is refused before the account is asked", () => {
    expect(call("../etc")).toMatchObject({ status: 404, asked: null });
  });
});
