/**
 * FrontRoutes — the front page's anonymous read (stream arrival D14,
 * front-page-sources D28–D30).
 *
 *   GET /api/front[?watch=<program>&carrier=<twitch|youtube|kick>]   (⭐ ANONYMOUS)
 *     → { masthead?, show?, events?, links?, hiring?, capitalHouse? }   (FrontResponse)
 *
 * ⭐ **Anonymous by construction, as the press room is** (`PressRoutes`): it
 * reads no session, sets no cookie, and touches neither `req.user` nor any
 * cookie header. A route whose entire contract is *public, no credentials*
 * is harder to widen by accident than a flag on an authenticated one.
 *
 * ⭐ **A link can only ever select among programs' PROVEN feeds.** `watch`
 * is a program's short name (by pattern) and `carrier` one of three words;
 * the answer is that program when it has a feed on that carrier, else the
 * featured one (`stream.featuredProgram`), else no `show` at all — the page
 * then has no show band. Nothing a link supplies is ever a channel.
 *
 * ⭐⭐ **A fan-out with no rule in it (D28).** Reads run concurrently —
 * the masthead (the Prime Minister's seat holder), the show (with its host's name), the calendar's events and the footer's
 * links and Make's hiring block (hiring D15) — each in its own `try` with its own
 * budget. A read that throws or overruns is ABSENT and logged; the others
 * still answer. Every ordering, filter and limit is the Api's: this file
 * only projects each row onto its frozen wire shape (so a field added to an
 * Api's row later cannot reach the open internet), drops an empty slice,
 * and memoizes the non-show reads for a few seconds (a visitor polls every
 * minute; the index reads should not run per visitor).
 *
 * ⚠ Its own route rather than a field on `/auth/status`, which sign-in
 * awaits (a slow world must never hold up a login). Any other query key is
 * a 400, as the press room refuses paging: a silently-ignored parameter is
 * the shape of a future accidental widening. A world that cannot answer is
 * `{}` and a logged reason — never a 500 the page would have to explain.
 *
 * The staged clock (D30) is `GET /auth/test-front?now=<epoch ms>`
 * (`TestAuthRoutes`, test mode only): the same body via {@link FrontRoutes.answer},
 * computed at `now`, with no memo.
 */

import type { Express, Response } from "express";
import type {
  FrontAd,
  FrontEmployer,
  FrontEvent,
  FrontGuild,
  FrontHiring,
  FrontHost,
  FrontLinks,
  FrontResponse,
  FrontShow,
} from "@saxonberg/types";
import { PROGRAM_CARRIERS, type ProgramCarrier, type PublicCapitalTerms } from "@saxonberg/types";
import { StandingApi } from "../mud/api/standing";
import { StreamApi } from "../mud/api/stream";
import { PressApi } from "../mud/api/press";
import { CompactApi } from "../mud/api/compact";
import { EmploymentApi } from "../mud/api/employment";
import { FloorApi } from "../mud/api/floor";
import { AppApi } from "../mud/api/app";
import { AppSettingKeys } from "../mud/lib/config/AppSettings";
import { PROGRAM_NAME_RE } from "../mud/lib/livestream/Program";

const ALLOWED_KEYS: ReadonlySet<string> = new Set(["watch", "carrier"]);
const CARRIERS: ReadonlySet<string> = new Set(PROGRAM_CARRIERS);

/**
 * Each read's own budget (D28): past it, the slice is absent. ⚠ 4000 ms,
 * not the first cut's 1500 (D28b): nothing waits on this read — sign-in
 * paints without it — and on a loaded box against Atlas 1500 ms dropped a
 * slice thirteen times in one session, so blocks blinked out.
 */
const SLICE_BUDGET_MS = 4000;
/** How long a non-show read's answer is reused across visitors (D28). */
const MEMO_MS = 15_000;
/** *Coming up*'s length — the two calendars' reads merged, soonest first, four. */
const EVENTS_LIMIT = 4;
/** The seat the front page's masthead names. */
const MASTHEAD_OFFICE = "prime-minister";

/** The parsed query: what a link may say. */
interface FrontQuery {
  watch?: string;
  carrier?: ProgramCarrier;
}

/** One memoized non-show read. */
interface MemoEntry<T> {
  at: number;
  value: T;
}

/** The non-show reads, by slice name — what is memoized. */
interface MemoSlices {
  masthead: FrontHost | null;
  events: FrontEvent[];
  showEvents: FrontEvent[];
  links: FrontLinks;
  hiring: FrontHiring | null;
  capitalHouse: { total: number; members: number };
}

/** Emit a uniform error body (the PressRoutes precedent). */
function sendError(res: Response, status: number, message: string): void {
  res.status(status).json({ error: "invalid", message });
}

/** A slice that loses its race against the budget rejects with this. */
class SliceOverBudget extends Error {}

export class FrontRoutes {
  /** Non-show reads, reused for {@link MEMO_MS} (success only: a failure is retried). */
  static #memo: { [K in keyof MemoSlices]?: MemoEntry<MemoSlices[K]> } = {};

  /**
   * Mount the front-page route. Call from `Server.setupRoutes()` before the
   * SPA catch-all so `/api/front` matches first.
   */
  public static setup(app: Express): void {
    // ⭐ NO `requireAuth` — deliberately.
    app.get("/api/front", async (req, res) => {
      const query = FrontRoutes.parseQuery(req.query, res);
      if (!query) return;
      res.json(await FrontRoutes.answer(query, { nowMs: Date.now(), memo: true }));
    });

    // ⭐ The alpha capital terms (capital-faucet D16): the same page as the
    // game's `standing terms`, anonymous, projected onto its wire shape here
    // so nothing added to the Api's answer reaches the web by accident.
    app.get("/api/front/terms", async (_req, res) => {
      try {
        const page = await StandingApi.terms('fund');
        if (!page.ok) throw new Error(`the Fund terms answered ${page.reason}`);
        if (page.state === 'law') throw new Error('the Fund terms answered as law');
        const body: PublicCapitalTerms = {
          state: page.state,
          heading: page.heading,
          ...(page.version !== undefined ? { version: page.version } : {}),
          pages: [...page.pages],
        };
        res.json(body);
      } catch (err) {
        console.warn("FrontRoutes: the capital terms could not be read:", err);
        res.status(503).json({ error: "unavailable", message: "the terms could not be read" });
      }
    });

    console.info("FrontRoutes: Routes configured");
  }

  /**
   * Validate the query a link supplies; answers the 400 itself and returns
   * `null` on a key or carrier it does not know. Shared with the staged
   * route, which strips its own `now` first.
   */
  public static parseQuery(raw: Record<string, unknown>, res: Response): FrontQuery | null {
    for (const key of Object.keys(raw)) {
      if (!ALLOWED_KEYS.has(key)) {
        sendError(res, 400, `unknown query key: ${key}`);
        return null;
      }
    }
    const rawWatch = typeof raw.watch === "string" ? raw.watch.trim().toLowerCase() : "";
    const rawCarrier = typeof raw.carrier === "string" ? raw.carrier.trim().toLowerCase() : "";
    if (rawCarrier !== "" && !CARRIERS.has(rawCarrier)) {
      sendError(res, 400, `unknown carrier: ${rawCarrier}`);
      return null;
    }
    // A malformed name is not an error — it is a link naming nothing, so
    // the featured program answers.
    const query: FrontQuery = {};
    if (PROGRAM_NAME_RE.test(rawWatch)) query.watch = rawWatch;
    if (rawCarrier !== "") query.carrier = rawCarrier as ProgramCarrier;
    return query;
  }

  /**
   * ⭐ The body (D28): three concurrent reads, each absent alone. Never
   * throws — every read is caught in its own slice.
   */
  public static async answer(
    query: FrontQuery,
    opts: { nowMs: number; memo: boolean },
  ): Promise<FrontResponse> {
    const { nowMs, memo } = opts;
    const [masthead, show, events, showEvents, links, hiring, capitalHouse] = await Promise.all([
      FrontRoutes.memoSlice("masthead", memo, () => CompactApi.publicFaceOfOffice(MASTHEAD_OFFICE)),
      FrontRoutes.slice("show", () => StreamApi.frontListing(query.watch, query.carrier, nowMs)),
      // ⭐ W8 C5 — *Coming up* is two calendars' reads, each absent alone:
      // the front page's publishers' and the featured program's.
      FrontRoutes.memoSlice("events", memo, () => PressApi.comingUp(nowMs, EVENTS_LIMIT)),
      FrontRoutes.memoSlice("showEvents", memo, () => StreamApi.comingUp(nowMs, EVENTS_LIMIT)),
      FrontRoutes.memoSlice("links", memo, async () => FrontRoutes.readLinks()),
      // ⭐ Make's hiring block (hiring D15): counts and authored words.
      FrontRoutes.memoSlice("hiring", memo, () => EmploymentApi.frontHiring()),
      // ⭐ Fund's row (floor G20, D34): the capital house's total and its
      // members — the default body's house keyed `capital` (bodies D142).
      FrontRoutes.memoSlice("capitalHouse", memo, () => FloorApi.houseFigures("capital")),
    ]);
    const body: FrontResponse = {};
    if (masthead) body.masthead = FrontRoutes.faceRow(masthead);
    if (show) body.show = FrontRoutes.showRow(show);
    const coming = FrontRoutes.soonestFirst([...(events ?? []), ...(showEvents ?? [])]);
    if (coming.length > 0) body.events = coming.slice(0, EVENTS_LIMIT).map(FrontRoutes.eventRow);
    if (links && Object.keys(links).length > 0) body.links = links;
    if (hiring) {
      const row = FrontRoutes.hiringRow(hiring);
      if (row.guilds.length > 0 || row.also.length > 0) body.hiring = row;
    }
    // An empty house — no member holds capital — is an empty slice: not sent.
    if (capitalHouse && capitalHouse.members > 0) {
      body.capitalHouse = { capital: capitalHouse.total, members: capitalHouse.members };
    }
    return body;
  }

  /** One read under its budget: its answer, or `undefined` (logged) when it throws or overruns. */
  private static async slice<T>(name: string, read: () => Promise<T>): Promise<T | undefined> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const overBudget = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new SliceOverBudget(`over its ${SLICE_BUDGET_MS} ms budget`)), SLICE_BUDGET_MS);
    });
    try {
      return await Promise.race([read(), overBudget]);
    } catch (err) {
      console.warn(`FrontRoutes: the front page's ${name} could not be read; it is absent:`, err);
      return undefined;
    } finally {
      clearTimeout(timer);
    }
  }

  /** A non-show read, reused across visitors for {@link MEMO_MS} when `memo` (success only). */
  private static async memoSlice<K extends keyof MemoSlices>(
    name: K,
    memo: boolean,
    read: () => Promise<MemoSlices[K]>,
  ): Promise<MemoSlices[K] | undefined> {
    const now = Date.now();
    const held = FrontRoutes.#memo[name] as MemoEntry<MemoSlices[K]> | undefined;
    if (memo && held && now - held.at < MEMO_MS) return held.value;
    const value = await FrontRoutes.slice(name, read);
    if (memo && value !== undefined) {
      (FrontRoutes.#memo as Record<K, MemoEntry<MemoSlices[K]>>)[name] = { at: now, value };
    }
    return value;
  }

  /**
   * The footer's links (D29): each `front.*` setting that parses as an
   * `https:` URL. A set value that does not is logged and left off.
   */
  private static readLinks(): FrontLinks {
    const links: FrontLinks = {};
    const keys = [
      ["discord", AppSettingKeys.frontDiscordUrl],
      ["publicRecord", AppSettingKeys.frontPublicRecordUrl],
      ["privacy", AppSettingKeys.frontPrivacyUrl],
    ] as const;
    for (const [field, key] of keys) {
      const raw = AppApi.setting(key).trim();
      if (raw === "") continue;
      const url = URL.canParse(raw) ? new URL(raw) : null;
      if (url?.protocol !== "https:") {
        console.warn(`FrontRoutes: ${key} is set but is not an https: URL; the footer leaves it off:`, raw);
        continue;
      }
      links[field] = url.href;
    }
    return links;
  }

  /** The show, projected onto its frozen wire shape. */
  private static showRow(show: FrontShow): FrontShow {
    const out: FrontShow = {
      name: show.name,
      title: show.title,
      live: show.live,
      feeds: { ...show.feeds },
    };
    if (show.ownerName) out.ownerName = show.ownerName;
    if (show.schedule) out.schedule = show.schedule;
    if (show.nextShowAt !== undefined) out.nextShowAt = show.nextShowAt;
    // The seat is the masthead's, never a caption under the show.
    if (show.host) out.host = { name: show.host.name };
    return out;
  }

  /** A seat holder's face, projected onto its frozen wire shape. */
  private static faceRow(face: FrontHost): FrontHost {
    const out: FrontHost = { name: face.name };
    if (face.seat) out.seat = face.seat;
    if (face.avatar) out.avatar = face.avatar;
    return out;
  }

  /**
   * ⭐ The hiring block, projected onto its frozen wire shape (hiring D15):
   * counts, authored labels, titles and document paths — every field
   * copied by name, so nothing an Api adds to its row later (a person's
   * name, an answer, an application number) can reach the open internet.
   */
  private static hiringRow(hiring: FrontHiring): FrontHiring {
    const employer = (e: FrontEmployer): FrontEmployer => {
      const out: FrontEmployer = { name: e.name, seat: e.seat, filled: e.filled, paid: e.paid };
      if (e.of !== undefined) out.of = e.of;
      if (e.line) out.line = e.line;
      return out;
    };
    const guild = (g: FrontGuild): FrontGuild => {
      const out: FrontGuild = {
        name: g.name,
        members: g.members,
        paid: g.paid,
        ad: g.ad,
        employers: g.employers.map(employer),
      };
      if (g.description) out.description = g.description;
      return out;
    };
    const ad = (a: FrontAd): FrontAd => {
      const out: FrontAd = { title: a.title, path: a.path };
      if (a.where) out.where = a.where;
      return out;
    };
    return { guilds: hiring.guilds.map(guild), also: hiring.also.slice(0, 3).map(ad) };
  }

  /** One calendar row, projected onto its frozen wire shape. */
  private static eventRow(event: FrontEvent): FrontEvent {
    const out: FrontEvent = { headline: event.headline, date: event.date };
    if (event.atMs !== undefined) out.atMs = event.atMs;
    return out;
  }

  /**
   * Rows from several calendars in one order: by instant, a date-only row
   * at 00:00 UTC of its date (the order each calendar's own read uses).
   */
  private static soonestFirst(rows: FrontEvent[]): FrontEvent[] {
    const key = (row: FrontEvent): number => row.atMs ?? Date.parse(`${row.date}T00:00:00Z`);
    return [...rows].sort((a, b) => key(a) - key(b));
  }
}
