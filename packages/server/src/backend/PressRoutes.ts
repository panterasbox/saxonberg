/**
 * PressRoutes — the read-only REST data surface for the press.
 *
 * **Three routes, and the difference between them is the whole point:**
 *
 *   GET /api/press/archive?before=&limit=&realm=&kind=   (requireAuth)
 *     → PressApi.archive({...}) → ReleaseRow[]
 *
 *   GET /api/press/releases?limit=                       (⭐ ANONYMOUS)
 *     → PressApi.pressRoom(limit) → PublicReleaseRow[]
 *
 *   GET /api/press/public?before=&beforeId=&limit=        (⭐ ANONYMOUS)
 *     → PressApi.publicArchive({...}) → PublicReleaseRow[]
 *   GET /api/press/release/:id                            (⭐ ANONYMOUS)
 *     → PressApi.publicRelease(id) → PublicReleaseRow | 404  (front-page D26)
 *
 * ⭐ The anonymous ARCHIVE (front-page-sources D15) is a third route, not
 * paging bolted onto the press room and not a flag on the signed-in
 * archive — the argument below, once more: each route's contract is one
 * sentence. It pages the front page's publishers' public releases and
 * takes `before` and `limit` only; any other key is a 400, so nothing can
 * ask it for a realm, a kind or a publisher it does not already serve.
 *
 * ⭐ **The public read is its own route rather than a flag on the
 * archive.** A route whose entire contract is *"public, anonymous, no
 * credentials"* is much harder to widen by accident than a boolean on a
 * route that also serves authenticated readers. It reads no session, sets
 * no cookie, and touches neither `req.user` nor any cookie header.
 *
 * ⚠ It **serves the window and rejects paging** (`before` → 400). A
 * silently-ignored cursor is the shape of a future accidental widening —
 * somebody adds paging to the archive-shaped handler and the public one
 * inherits it. A press room is not an archive.
 *
 * ⚠ **`requireAuthApi` is per-route, never app-wide** (verified against
 * `Server.setupRoutes`), so mounting an unauthenticated route here does
 * not need — and must not get — any middleware change.
 *
 * ⚠ **No CORS change is needed and none should be made.** The app-wide
 * policy is single-origin with `credentials: true`, already covering
 * same-origin production and 5173→2010 dev. A single-origin credentialed
 * policy cannot have an origin appended without reasoning about the
 * credentialed routes it also governs.
 *
 * Structural sibling of {@link HelpRoutes}: **read-only** — no CSRF, no
 * attribution bridge (there are no writes). Ordering, filtering and
 * limit-clamping all live in the Api; these handlers only parse and
 * validate query params.
 */

import type { Express, Response } from "express";
import type { ReleaseRow, PublicReleaseRow } from "@saxonberg/types";
import {
  PressApi,
  type ArchiveQuery,
  type PublicArchiveQuery,
} from "../mud/api/press";
import {
  RELEASE_REALMS,
  RELEASE_KINDS,
  type ReleaseRealm,
  type ReleaseKind,
} from "../mud/lib/press/Release";
import { AuthMiddleware } from "../services/auth/AuthMiddleware";

const REALMS: ReadonlySet<string> = new Set(RELEASE_REALMS);
const KINDS: ReadonlySet<string> = new Set(RELEASE_KINDS);
/** The only keys the anonymous archive reads; anything else is a 400. */
const PUBLIC_ARCHIVE_KEYS: ReadonlySet<string> = new Set(["before", "beforeId", "limit"]);

/** Emit a uniform error body (the HelpRoutes precedent). */
function sendError(res: Response, status: number, message: string): void {
  res.status(status).json({ error: "invalid", message });
}

export class PressRoutes {
  /**
   * Mount the release REST routes on the Express app. Call from
   * `Server.setupRoutes()` after session/passport middleware is live and
   * before the SPA catch-all so the `/api/press/*` routes match first.
   */
  public static setup(app: Express): void {
    const requireAuth = AuthMiddleware.requireAuthApi;

    app.get("/api/press/archive", requireAuth, async (req, res) => {
      const query: ArchiveQuery = {};

      const realm = req.query.realm;
      if (realm !== undefined) {
        const value = String(realm);
        if (!REALMS.has(value)) {
          sendError(res, 400, `unknown realm: ${value || "(empty)"}`);
          return;
        }
        query.realm = value as ReleaseRealm;
      }

      const kind = req.query.kind;
      if (kind !== undefined) {
        const value = String(kind);
        if (!KINDS.has(value)) {
          sendError(res, 400, `unknown kind: ${value || "(empty)"}`);
          return;
        }
        query.kind = value as ReleaseKind;
      }

      // `before` (epoch-ms cursor) + `limit` (page size); both forwarded as
      // numbers when present. The archive clamps `limit` to its own bounds.
      const before = Number(req.query.before);
      if (req.query.before !== undefined && Number.isFinite(before)) {
        query.before = before;
      }
      const limit = Number(req.query.limit);
      if (req.query.limit !== undefined && Number.isFinite(limit)) {
        query.limit = limit;
      }

      const releases = await PressApi.archive(query);
      // A body that places an embed is rendered for the signed-in reader (owner, after W8/W9).
      const rows: ReleaseRow[] = await Promise.all(releases.map((b) => PressApi.rowFor(b)));
      res.json(rows);
    });

    // ⭐ The anonymous press room. NO `requireAuth` — deliberately, and
    // the handler below touches no session, no cookie and no `req.user`.
    app.get("/api/press/releases", async (req, res) => {
      // ⚠ Paging is REFUSED rather than ignored. Ignoring it would make a
      // future `before=` on this route silently start working the day
      // somebody wires one up.
      if (req.query.before !== undefined) {
        sendError(
          res,
          400,
          "the press room serves the current window; it does not page",
        );
        return;
      }

      const raw = Number(req.query.limit);
      const limit =
        req.query.limit !== undefined && Number.isFinite(raw)
          ? raw
          : undefined;
      const rows: PublicReleaseRow[] = await PressApi.pressRoom(limit);
      res.json(rows);
    });

    // ⭐ One notice's own page (front-page D26). NO `requireAuth`, no
    // session, no cookie, no `req.user`: the public archive's rule decides,
    // in `PressLogic`, and a release the public may not read is the same
    // 404 as one that does not exist. No query keys at all.
    app.get("/api/press/release/:id", async (req, res) => {
      if (Object.keys(req.query).length > 0) {
        sendError(res, 400, "a release takes no query");
        return;
      }
      const row: PublicReleaseRow | null = await PressApi.publicRelease(String(req.params.id ?? ""));
      if (row === null) {
        res.status(404).json({ error: "not-found", message: "no such notice" });
        return;
      }
      res.json(row);
    });

    // ⭐ The anonymous archive (D15). NO `requireAuth`, no session, no
    // cookie, no `req.user` — the press room's contract, with paging.
    app.get("/api/press/public", async (req, res) => {
      for (const key of Object.keys(req.query)) {
        if (!PUBLIC_ARCHIVE_KEYS.has(key)) {
          sendError(res, 400, `unknown query key: ${key}`);
          return;
        }
      }
      const query: PublicArchiveQuery = {};
      for (const key of ["before", "limit"] as const) {
        if (req.query[key] === undefined) continue;
        const value = Number(req.query[key]);
        if (!Number.isFinite(value)) {
          sendError(res, 400, `${key} must be a number`);
          return;
        }
        query[key] = value;
      }
      const beforeId = req.query.beforeId;
      if (beforeId !== undefined) {
        if (typeof beforeId !== "string") {
          sendError(res, 400, "beforeId must be a single string");
          return;
        }
        query.beforeId = beforeId;
      }
      const rows: PublicReleaseRow[] = await PressApi.publicArchive(query);
      res.json(rows);
    });

    console.info("PressRoutes: Routes configured");
  }
}
