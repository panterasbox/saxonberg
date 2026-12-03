/**
 * ModerationRoutes — the conduct code and the public moderation log, read
 * by anyone on the web (moderation-go-live W5, N18).
 *
 *   GET /api/conduct                                  (⭐ ANONYMOUS)
 *     → PublicConductCode  (404 before the code is installed)
 *   GET /api/moderation/log[?before=<entry>&limit=<n>] (⭐ ANONYMOUS)
 *     → PublicModerationRow[]   newest first, at most 50
 *   GET /api/moderation/rates                        (⭐ ANONYMOUS)
 *     → PublicSeatRate[]   each seat's reversal rate (court D12)
 *
 * ⭐ **Anonymous by construction, as the front page is** (`FrontRoutes`):
 * no session is read, no cookie is set, and `req.user` is never touched.
 * Requirements § The record: *anyone can read the conduct code and the
 * public log — in the game and on the web, signed in or not.*
 *
 * ⭐ **Every row is projected onto its frozen wire shape here.** The log is
 * `ModerationApi.history('public')`, whose rows already carry no person;
 * this file copies the named keys and nothing else, so a field added to the
 * Api's row later cannot reach the open internet by accident. The code is
 * the document read by path, its rules by number.
 *
 * Any other query key is a 400 (the press room's rule: a silently ignored
 * parameter is the shape of a future widening). A world that cannot answer
 * is a logged reason and an empty answer — never a 500.
 */

import type { Express, Response } from "express";
import type { PublicConductCode, PublicModerationRow, PublicSeatRate } from "@saxonberg/types";
import { ModerationApi, type ConductCode, type LogRow } from "../mud/api/moderation";
import { CourtApi, type SeatRate } from "../mud/api/court";

const LOG_KEYS: ReadonlySet<string> = new Set(["before", "limit"]);
/** The log's page: `history` reads fifty. */
const MAX_LIMIT = 50;

function sendError(res: Response, status: number, message: string): void {
  res.status(status).json({ error: "invalid", message });
}

export class ModerationRoutes {
  /** Mount both routes. Call from `Server.setupRoutes()` before the SPA catch-all. */
  public static setup(app: Express): void {
    // ⭐ NO `requireAuth` — deliberately.
    app.get("/api/conduct", async (_req, res) => {
      try {
        const code = await ModerationApi.conduct();
        if (code === null) {
          sendError(res, 404, "the conduct code is not installed");
          return;
        }
        res.json(ModerationRoutes.projectCode(code));
      } catch (err) {
        console.warn("ModerationRoutes: the conduct code could not be read:", err);
        sendError(res, 503, "the conduct code could not be read");
      }
    });

    app.get("/api/moderation/log", async (req, res) => {
      const query = ModerationRoutes.parseLogQuery(req.query as Record<string, unknown>, res);
      if (!query) return;
      try {
        const rows = await ModerationApi.history("public", 0, query.before);
        res.json(rows.slice(0, query.limit).map(ModerationRoutes.projectRow));
      } catch (err) {
        console.warn("ModerationRoutes: the public log could not be read:", err);
        res.json([]);
      }
    });

    // ⭐ The court's check on each seat (court D12): a second anonymous
    // read, so the log's frozen row array keeps its shape. It takes no
    // query at all.
    app.get("/api/moderation/rates", async (req, res) => {
      const keys = Object.keys(req.query as Record<string, unknown>);
      if (keys.length > 0) {
        sendError(res, 400, `unknown query key: ${keys[0]}`);
        return;
      }
      try {
        const rates = await CourtApi.reversalRates();
        res.json(rates.map(ModerationRoutes.projectRate));
      } catch (err) {
        console.warn("ModerationRoutes: the reversal rates could not be read:", err);
        res.json([]);
      }
    });

    console.info("ModerationRoutes: Routes configured");
  }

  /** `?before=<entry>&limit=<n>`; answers the 400 itself and returns null on anything else. */
  public static parseLogQuery(
    raw: Record<string, unknown>,
    res: Response,
  ): { before?: number; limit: number } | null {
    for (const key of Object.keys(raw)) {
      if (!LOG_KEYS.has(key)) {
        sendError(res, 400, `unknown query key: ${key}`);
        return null;
      }
    }
    const out: { before?: number; limit: number } = { limit: MAX_LIMIT };
    if (raw.before !== undefined) {
      const before = Number(raw.before);
      if (!Number.isInteger(before) || before < 1) {
        sendError(res, 400, "before must be an entry number");
        return null;
      }
      out.before = before;
    }
    if (raw.limit !== undefined) {
      const limit = Number(raw.limit);
      if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
        sendError(res, 400, `limit must be 1–${MAX_LIMIT}`);
        return null;
      }
      out.limit = limit;
    }
    return out;
  }

  /** ⭐ The frozen key set — and nothing about a person. */
  public static projectRow(row: LogRow): PublicModerationRow {
    return {
      entry: row.entry,
      at: row.at,
      act: row.act,
      seat: row.seat,
      rule: row.rule,
      where: row.node,
      until: row.until,
      class: row.class,
      lifted: row.lifted,
      line: row.line,
      court: row.court === null ? null : { case: row.court.case, outcome: row.court.outcome },
    };
  }

  /** ⭐ The frozen key set of a seat's rate — the seat's words and two counts. */
  public static projectRate(rate: SeatRate): PublicSeatRate {
    return { seat: rate.seat, taken: rate.taken, reversed: rate.reversed };
  }

  public static projectCode(code: ConductCode): PublicConductCode {
    return {
      title: code.title,
      version: code.version,
      status: code.status,
      applies: code.applies,
      preamble: code.preamble,
      rules: code.rules.map((r) => ({
        number: r.number,
        title: r.title,
        text: r.text,
        ...(r.retired ? { retired: true as const } : {}),
      })),
      notCovered: code.notCovered,
      enforcement: code.enforcement,
    };
  }
}
