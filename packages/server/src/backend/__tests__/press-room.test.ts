/**
 * ⭐ The anonymous press room — the one surface on this build that an
 * unauthenticated stranger can read, which is exactly why it gets its own
 * suite rather than a case in the archive's.
 *
 * What is asserted, and why each one is the thing that breaks:
 *
 *   - **AC 21** — a GET with **no session cookie at all** returns 200 and
 *     the window.
 *   - **AC 22** — the two filters are *independent*. Placement (is this
 *     publisher on the front page?) and permission (is this release
 *     publicly visible?) are different questions, and a release excluded
 *     by one is still present in the authenticated archive. Collapsing
 *     them makes placement imply permission.
 *   - **AC 23** — `before` → 400. A silently-ignored cursor is the shape
 *     of a future accidental widening.
 *   - **AC 24** — the row's key set is **frozen**, and carries no `author`
 *     and no `expiresAt`.
 *   - An unresolvable front-page entry is skipped **and logged** — a typo
 *     must not empty the page in silence.
 */

import "../../test-bootstrap";
import { spySaveMany } from '../../mud/lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import express, { type Express } from "express";
import request from "supertest";
import { PressRoutes } from "../PressRoutes";
import { PressApi, Release } from "../../mud/api/press";
import { AppApi } from "../../mud/api/app";
import { StuffApi } from "../../mud/api/stuff";
import { ExecutionContextApi } from "../../mud/api/execution-context";
import OrganizationEntity from "../../mud/platform/idea/Organization";
import PressBoard from "../../mud/platform/idea/PressBoard";
import { Idea } from "../../mud/lib/stuff/Idea";
import { AppSettingKeys } from "../../mud/lib/config/AppSettings";
import { PersistenceManager } from "../PersistenceManager";
import { makeStuffAtPath } from "../../mud/lib/security/__tests__/test-setup";
import { findDocuments } from '../../mud/lib/document/__tests__/document-query';

class TestAuthor extends Idea {
  static _mixinName = "TestAuthor";
}

const PRESS = "/compact/executive/organization/press";
const PRESS_FEED = "/compact/executive/organization/press/feed";
const EXEC = "/compact/executive/organization/prime-minister";
const EXEC_FEED = "/compact/executive/feed";
const DIRECTOR = "communications-director";
const STAFFER = "/platform/agent/Avatar/staffer";

/** The exact key set an anonymous visitor may ever see. */
const FROZEN_KEYS = [
  "releaseId",
  "publisher",
  "publisherLabel",
  "realm",
  "kind",
  "headline",
  "body",
  "publishedAt",
  // ⭐ The publish instant in WALL time (front-page-sources D14b) — the page
  // is outside the fiction, so the game calendar (`publishedOn`) is not
  // here; a release published through the transport always carries it.
  "publishedAtMs",
  "pinned",
].sort();

let store: Map<string, Record<string, unknown>>;
let idCounter = 0;
let frontPage: string;

function installStore(): void {
  store = new Map();
  idCounter = 0;
  const pm = PersistenceManager.get();
  vi.spyOn(pm, "isConnected").mockReturnValue(true);
  vi.spyOn(pm, "find").mockImplementation(
    async (col: string, query: Record<string, unknown>, options?: { sort?: Record<string, 1 | -1>; limit?: number }) => {
      if (col === "app_settings") return [] as never;
      return findDocuments(store.values(), query, options) as never;
    },
  );
  vi.spyOn(pm, "save").mockImplementation(
    async (_col: string, doc: Record<string, unknown>) => {
      const id = (doc._id as string | undefined) ?? `id-${idCounter++}`;
      store.set(id, { ...doc, _id: id });
      return id;
    },
  );
  spySaveMany(pm);
}

function publisher(
  path: string,
  feed: string,
  realm: "ooc" | "world",
  visibility: "public" | "members",
  label: string,
): OrganizationEntity {
  const org = makeStuffAtPath(() => new OrganizationEntity(), path);
  org.name = label;
  org.realm = realm;
  org.visibility = visibility;
  org.feedPath = feed;
  org.positions = [
    { key: DIRECTOR, label: "speaking", wageRate: 0 },
  ];
  org.publishingPositions = [DIRECTOR];
  org.rosterSlots = [
    { positionKey: DIRECTOR, assignee: STAFFER, schedule: [] },
  ];
  return org;
}

async function publish(
  publisherPath: string,
  headline: string,
  opts: { visibility?: "public" | "members"; pinned?: boolean } = {},
): Promise<string> {
  const acting =
    StuffApi.findByTemplatePath<TestAuthor>(STAFFER) ??
    makeStuffAtPath(() => new TestAuthor(), STAFFER);
  const release = await (ExecutionContextApi.runRoot(null, "test", () => {
    ExecutionContextApi.tagActingAuthor(acting);
    return PressApi.publish({
      publisher: publisherPath,
      headline,
      ...(opts.visibility ? { visibility: opts.visibility } : {}),
      ...(opts.pinned ? { pinned: true } : {}),
    });
  }, { acting: { boundary: 'test' } }) as ReturnType<typeof PressApi.publish>);
  return release.getReleaseId();
}

function makeApp(): Express {
  const app = express();
  PressRoutes.setup(app);
  return app;
}

beforeEach(() => {
  StuffApi.clearAll();
  installStore();
  frontPage = PRESS;
  vi.spyOn(AppApi, "setting").mockImplementation((key: string) => {
    if (key === AppSettingKeys.pressFrontPage) return frontPage;
    return "";
  });
  void makeStuffAtPath(() => new PressBoard(), "/platform/idea/PressBoard");
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe("GET /api/press/releases — the anonymous press room", () => {
  it("⭐ AC 21 — returns 200 and the window with NO session cookie", async () => {
    publisher(PRESS, PRESS_FEED, "ooc", "public", "the Compact");
    await publish(PRESS, "Hello, world");

    const res = await request(makeApp()).get("/api/press/releases");
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].headline).toBe("Hello, world");
    expect(res.body[0].publisherLabel).toBe("the Compact");
    // Nothing was set on the way out — no session, no cookie.
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("⭐ AC 24 — the row's key set is FROZEN, with no author and no expiry", async () => {
    publisher(PRESS, PRESS_FEED, "ooc", "public", "the Compact");
    await publish(PRESS, "Hello");

    const res = await request(makeApp()).get("/api/press/releases");
    expect(Object.keys(res.body[0]).sort()).toEqual(FROZEN_KEYS);
    expect(res.body[0].author).toBeUndefined();
    expect(res.body[0].expiresAt).toBeUndefined();
  });

  it("carries a repost's source", async () => {
    publisher(PRESS, PRESS_FEED, "ooc", "public", "the Compact");
    const acting = makeStuffAtPath(() => new TestAuthor(), STAFFER);
    await (ExecutionContextApi.runRoot(null, "test", () => {
      ExecutionContextApi.tagActingAuthor(acting);
      return PressApi.publish({
        publisher: PRESS,
        headline: "What they said",
        kind: "repost",
        source: EXEC,
      });
    }, { acting: { boundary: 'test' } }) as Promise<unknown>);

    const res = await request(makeApp()).get("/api/press/releases");
    expect(res.body[0].source).toBe(EXEC);
    expect(res.body[0].kind).toBe("repost");
  });

  it("⭐ AC 22a — PLACEMENT: an unlisted publisher is absent here, present in the archive", async () => {
    publisher(PRESS, PRESS_FEED, "ooc", "public", "the Compact");
    publisher(EXEC, EXEC_FEED, "world", "public", "the PMO");
    await publish(PRESS, "listed");
    await publish(EXEC, "unlisted");

    const res = await request(makeApp()).get("/api/press/releases");
    expect(res.body.map((r: { headline: string }) => r.headline)).toEqual([
      "listed",
    ]);
    // ...and it is not hidden, merely not on the front page.
    const archive = await PressApi.archive({});
    expect(archive.map((r) => r.getHeadline()).sort()).toEqual([
      "listed",
      "unlisted",
    ]);
  });

  it("⭐ AC 22b — PERMISSION: a members-only release from a LISTED publisher is absent here, present in the archive", async () => {
    publisher(PRESS, PRESS_FEED, "ooc", "public", "the Compact");
    await publish(PRESS, "open");
    await publish(PRESS, "internal", { visibility: "members" });

    const res = await request(makeApp()).get("/api/press/releases");
    expect(res.body.map((r: { headline: string }) => r.headline)).toEqual([
      "open",
    ]);
    const archive = await PressApi.archive({});
    expect(archive.map((r) => r.getHeadline()).sort()).toEqual([
      "internal",
      "open",
    ]);
  });

  it("the two filters are independent — a listed but members-only PUBLISHER shows nothing", async () => {
    // Placement says yes; permission says no. Neither implies the other.
    frontPage = EXEC;
    publisher(EXEC, EXEC_FEED, "world", "members", "the PMO");
    await publish(EXEC, "internal");
    const res = await request(makeApp()).get("/api/press/releases");
    expect(res.body).toEqual([]);
  });

  it("⚠ AC 23 — rejects paging with 400 rather than ignoring it", async () => {
    publisher(PRESS, PRESS_FEED, "ooc", "public", "the Compact");
    await publish(PRESS, "x");
    const res = await request(makeApp()).get(
      "/api/press/releases?before=12345",
    );
    expect(res.status).toBe(400);
  });

  it("clamps limit and honours a bounded one", async () => {
    publisher(PRESS, PRESS_FEED, "ooc", "public", "the Compact");
    for (let i = 0; i < 4; i++) await publish(PRESS, `n${i}`);
    const one = await request(makeApp()).get("/api/press/releases?limit=1");
    expect(one.body).toHaveLength(1);
    // A malformed / oversized limit cannot pull more than the cap.
    const huge = await request(makeApp()).get(
      "/api/press/releases?limit=99999",
    );
    expect(huge.body.length).toBeLessThanOrEqual(50);
  });

  it("⚠ skips an unresolvable front-page entry AND logs it", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    frontPage = `/compact/typo, ${PRESS}`;
    publisher(PRESS, PRESS_FEED, "ooc", "public", "the Compact");
    await publish(PRESS, "still here");

    const res = await request(makeApp()).get("/api/press/releases");
    // The typo does not empty the page...
    expect(res.body).toHaveLength(1);
    // ...and it does not pass in silence either.
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("/compact/typo"),
    );
  });

  it("serves an empty list — honestly — when nothing is listed", async () => {
    frontPage = "";
    publisher(PRESS, PRESS_FEED, "ooc", "public", "the Compact");
    await publish(PRESS, "nobody asked for this");
    const res = await request(makeApp()).get("/api/press/releases");
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });
});

describe("GET /api/press/public — the anonymous archive (front-page-sources D15)", () => {
  it("⭐ answers with NO session cookie, the frozen row, and never a members-only release", async () => {
    publisher(PRESS, PRESS_FEED, "ooc", "public", "the Office");
    await publish(PRESS, "Open to all");
    await publish(PRESS, "Members only", { visibility: "members" });

    const res = await request(makeApp()).get("/api/press/public");
    expect(res.status).toBe(200);
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect(res.body.map((r: { headline: string }) => r.headline)).toEqual(["Open to all"]);
    expect(Object.keys(res.body[0]).sort()).toEqual(FROZEN_KEYS);
  });

  it("forwards before and limit as numbers, and the cursor's beforeId as a string", async () => {
    const spy = vi.spyOn(PressApi, "publicArchive").mockResolvedValue([]);
    await request(makeApp()).get("/api/press/public?before=120&limit=5").expect(200);
    expect(spy).toHaveBeenCalledWith({ before: 120, limit: 5 });
    await request(makeApp()).get("/api/press/public?before=120&beforeId=r-7&limit=5").expect(200);
    expect(spy).toHaveBeenLastCalledWith({ before: 120, beforeId: "r-7", limit: 5 });
  });

  it("⚠ 400s an unknown key or a non-number, rather than ignoring it", async () => {
    const spy = vi.spyOn(PressApi, "publicArchive").mockResolvedValue([]);
    for (const q of ["kind=event", "realm=ooc", "publisher=/compact/executive/organization/press", "before=soon", "beforeId=a&beforeId=b"]) {
      const res = await request(makeApp()).get(`/api/press/public?${q}`);
      expect(res.status).toBe(400);
    }
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("GET /api/press/release/:id — one notice's own page (front-page D26, B6)", () => {
  it("⭐ answers a listed publisher's public release by id, anonymously, as the frozen row", async () => {
    publisher(PRESS, PRESS_FEED, "ooc", "public", "the Compact");
    const id = await publish(PRESS, "The week's notes");
    const res = await request(makeApp()).get(`/api/press/release/${id}`);
    expect(res.status).toBe(200);
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect(res.body.headline).toBe("The week's notes");
    expect(Object.keys(res.body).sort()).toEqual(FROZEN_KEYS);
    expect(res.body.author).toBeUndefined();
  });

  it("⚠ a members-only release, an unlisted publisher's and a retracted one are the same 404 as no release", async () => {
    publisher(PRESS, PRESS_FEED, "ooc", "public", "the Compact");
    publisher(EXEC, EXEC_FEED, "world", "public", "the PMO");
    const internal = await publish(PRESS, "internal", { visibility: "members" });
    const unlisted = await publish(EXEC, "unlisted");
    const gone = await publish(PRESS, "gone");
    vi.spyOn(Release.prototype, "isRetracted").mockImplementation(function (this: Release) {
      return this.getReleaseId() === gone;
    });
    const app = makeApp();
    const nothing = await request(app).get("/api/press/release/no-such-id");
    expect(nothing.status).toBe(404);
    for (const id of [internal, unlisted, gone]) {
      const res = await request(app).get(`/api/press/release/${id}`);
      expect(res.status).toBe(404);
      expect(res.body).toEqual(nothing.body);
    }
  });

  it("⚠ 400s any query rather than ignoring it", async () => {
    publisher(PRESS, PRESS_FEED, "ooc", "public", "the Compact");
    const id = await publish(PRESS, "x");
    expect((await request(makeApp()).get(`/api/press/release/${id}?realm=world`)).status).toBe(400);
  });
});
