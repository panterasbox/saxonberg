/**
 * FrontRoutes — the front page's anonymous read (stream arrival D14,
 * front-page-sources D28–D30).
 *
 *   GET /api/front[?watch=<program>&carrier=<twitch|youtube|kick>]   (⭐ ANONYMOUS)
 *     → { masthead?, show?, events?, links?, hiring?, inside?, play?, fund? }   (FrontResponse)
 *   GET /api/front/policy/<terms|privacy>                              (⭐ ANONYMOUS)
 *     → { name, body }   (FrontPolicy — `docs/policies/<file>.md` as MML, front-page D27)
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
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import path from "path";
import type {
  FrontEmployer,
  FrontEvent,
  FrontFund,
  FrontGuild,
  FrontHiring,
  FrontHost,
  FrontLinks,
  FrontPlay,
  FrontPolicy,
  FrontResponse,
  FrontShow,
} from "@saxonberg/types";
import { PROGRAM_CARRIERS, type ProgramCarrier, type PublicCapitalTerms } from "@saxonberg/types";
import { StandingApi } from "../mud/api/standing";
import { StreamApi } from "../mud/api/stream";
import { PressApi } from "../mud/api/press";
import { CompactApi } from "../mud/api/compact";
import { EmploymentApi } from "../mud/api/employment";
import { FloorApi, type BodyCalendar } from "../mud/api/floor";
import { ContractApi } from "../mud/api/contract";
import { ConnectionApi } from "../mud/api/connection";
import { Mml } from "../mud/api/mml";
import { Refusal } from "../mud/lib/errors";
import { PACIFIC_ZONE } from "../mud/lib/update/BuildVersion";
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
/** A running read older than this is given up on, and the next visitor starts another. */
const JOIN_MS = 60_000;
/** How long a non-show read's answer is reused across visitors (D28). */
const MEMO_MS = 15_000;
/**
 * *Coming up*'s length (front-page D26): the page shows five, so six are
 * sent — a sixth only proves *The full calendar*.
 */
const EVENTS_LIMIT = 6;
/** Play's goods and gigs shown (front-page D81): up to three of each, highest pay first. */
const PLAY_LIMIT = 3;
/** How long a policy page's conversion is reused (front-page D27). */
const POLICY_MEMO_MS = 60_000;
/** The policy pages, by the route's word → their file under `docs/policies/` (D27). */
const POLICY_FILES: Readonly<Record<FrontPolicy["name"], string>> = {
  terms: "terms-of-use.md",
  privacy: "privacy-policy.md",
};
/**
 * The checkout's `docs/policies/` — four levels up from this file, from `src`
 * or `dist` alike. ⚠ Not `$SAXONBERG_ROOT`: that names where the runtime keeps
 * its state (`var/`), which a test world puts outside the checkout.
 */
function policiesDir(): string {
  return path.join(fileURLToPath(new URL("../../../../", import.meta.url)), "docs", "policies");
}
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
  body: BodyCalendar | Refusal;
  play: FrontPlay | null;
  fund: FrontFund;
}

/** Emit a uniform error body (the PressRoutes precedent). */
function sendError(res: Response, status: number, message: string): void {
  res.status(status).json({ error: "invalid", message });
}

/** A slice that loses its race against the budget rejects with this. */
class SliceOverBudget extends Error {}

export class FrontRoutes {
  /** Non-show reads, reused for {@link MEMO_MS} (success only: a failure is retried). */
  /** The memoized reads running now, by slice — joined, never repeated. */
  static #pending = new Map<keyof MemoSlices, { at: number; read: Promise<unknown> }>();
  static #memo: { [K in keyof MemoSlices]?: MemoEntry<MemoSlices[K]> } = {};
  /** A policy page's conversion, reused for {@link POLICY_MEMO_MS}. */
  static #policies = new Map<FrontPolicy["name"], MemoEntry<FrontPolicy>>();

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

    // ⭐ The policy pages (front-page D27): `docs/policies/<file>.md`, the
    // long-form markdown converted to MML, anonymous. The name is one of two
    // words — never a path — so nothing else under docs/ can be asked for.
    app.get("/api/front/policy/:name", (req, res) => {
      const name = String(req.params.name ?? "");
      if (!Object.hasOwn(POLICY_FILES, name)) {
        sendError(res, 404, `no such policy: ${name}`);
        return;
      }
      try {
        res.json(FrontRoutes.policy(name as FrontPolicy["name"], Date.now()));
      } catch (err) {
        console.warn(`FrontRoutes: the ${name} policy could not be read:`, err);
        res.status(503).json({ error: "unavailable", message: "the page could not be read" });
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
   * ⭐ The body (D28): the slices, read at once and each absent alone. Never
   * throws — every read is caught in its own slice.
   */
  public static async answer(
    query: FrontQuery,
    opts: { nowMs: number; memo: boolean },
  ): Promise<FrontResponse> {
    const { nowMs, memo } = opts;
    const [masthead, show, events, showEvents, links, hiring, body, inside, play, fund] = await Promise.all([
      FrontRoutes.memoSlice("masthead", memo, () => CompactApi.publicFaceOfOffice(MASTHEAD_OFFICE)),
      FrontRoutes.slice("show", () => StreamApi.frontListing(query.watch, query.carrier, nowMs)),
      // ⭐ W8 C5 — *Coming up* is two calendars' reads, each absent alone:
      // the front page's publishers' and the featured program's.
      FrontRoutes.memoSlice("events", memo, () => PressApi.comingUp(nowMs, EVENTS_LIMIT)),
      FrontRoutes.memoSlice("showEvents", memo, () => StreamApi.comingUp(nowMs, EVENTS_LIMIT)),
      FrontRoutes.memoSlice("links", memo, async () => FrontRoutes.readLinks()),
      // ⭐ Make's hiring block (hiring D15): counts and authored words.
      FrontRoutes.memoSlice("hiring", memo, () => EmploymentApi.frontHiring()),
      // ⭐ Coming up's third calendar (front-page D26): the default body's —
      // its open votes dated, its open nominations one undated row.
      FrontRoutes.memoSlice("body", memo, () => FloorApi.calendarOf()),
      // ⭐ People inside (D21): every live connection, read every time.
      FrontRoutes.slice("inside", async () => ConnectionApi.getConnectionCount()),
      // ⭐ Play (D81): what every house has posted, goods and gigs.
      FrontRoutes.memoSlice("play", memo, () => FrontRoutes.readPlay()),
      // ⭐ Fund (D20, D24): the books' month and the unclaimed total.
      FrontRoutes.memoSlice("fund", memo, async () => FrontRoutes.readFund(nowMs)),
    ]);
    const out: FrontResponse = {};
    if (masthead) out.masthead = FrontRoutes.faceRow(masthead);
    if (show) out.show = FrontRoutes.showRow(show);
    const coming = FrontRoutes.comingUp(events ?? [], showEvents ?? [], body);
    if (coming.length > 0) out.events = coming.slice(0, EVENTS_LIMIT).map(FrontRoutes.eventRow);
    if (links && Object.keys(links).length > 0) out.links = links;
    if (hiring) {
      const row = FrontRoutes.hiringRow(hiring);
      if (row.guilds.length > 0) out.hiring = row;
    }
    if (typeof inside === "number") out.inside = inside;
    if (play) out.play = FrontRoutes.playRow(play);
    if (fund) out.fund = FrontRoutes.fundRow(fund);
    return out;
  }

  /**
   * Play's read (front-page D81 — *goods and gigs, any house*): every
   * house's open orders, and as gigs every house's open courier run (D83)
   * and open paid seats; nothing when both are empty.
   */
  private static async readPlay(): Promise<FrontPlay | null> {
    const [goods, runs, seats] = await Promise.all([
      ContractApi.frontGoods(PLAY_LIMIT),
      ContractApi.frontCouriers(PLAY_LIMIT),
      EmploymentApi.frontGigs(PLAY_LIMIT),
    ]);
    // ⭐ Gigs (D83): the courier runs first — a fixed sum for work open now —
    // then the seats, each list in its own order; a run's sum and a seat's
    // rate are not one figure, so they are never interleaved.
    const gigs = [...runs.rows, ...seats.rows].slice(0, PLAY_LIMIT);
    if (goods.rows.length === 0 && gigs.length === 0) return null;
    return { goods: goods.rows, gigs, total: goods.total + runs.total + seats.total };
  }

  /** Fund's read: the books' month (absent until the books hold it) and the unclaimed total (0 shows; absent while the ledger is not read). */
  private static readFund(nowMs: number): FrontFund {
    const costs = AppApi.books(nowMs);
    const unclaimed = StandingApi.unclaimedFund();
    return { ...(costs ? { costs } : {}), ...(unclaimed !== null ? { unclaimed } : {}) };
  }

  /** A policy page as MML, converted once a minute at most (D27). */
  private static policy(name: FrontPolicy["name"], nowMs: number): FrontPolicy {
    const held = FrontRoutes.#policies.get(name);
    if (held && nowMs - held.at < POLICY_MEMO_MS) return held.value;
    const text = readFileSync(path.join(policiesDir(), POLICY_FILES[name]), "utf8");
    const value: FrontPolicy = { name, body: Mml.markdownToMml(text, undefined, { longForm: true }).toString() };
    FrontRoutes.#policies.set(name, { at: nowMs, value });
    return value;
  }

  /**
   * ⭐ *Coming up* (front-page D26): the publishers', the featured program's
   * and the default body's dated rows merged soonest first, then the body's
   * one undated row last — at most {@link EVENTS_LIMIT}.
   */
  private static comingUp(press: FrontEvent[], program: FrontEvent[], body: BodyCalendar | Refusal | undefined): FrontEvent[] {
    const dated = [...press, ...program];
    const calendar = body && !(body instanceof Refusal) ? body : null;
    for (const row of calendar?.rows ?? []) {
      if (row.closesAtMs === undefined || row.entry === undefined) continue;
      dated.push({ headline: row.entry, date: FrontRoutes.pacificDate(row.closesAtMs), atMs: row.closesAtMs });
    }
    const out = FrontRoutes.soonestFirst(dated);
    if (calendar?.undated) out.push({ headline: calendar.undated, date: "", undated: true });
    return out;
  }

  /** An instant's civil date in the fallback zone (D4) — the date a reader with no zone sees. */
  private static pacificDate(atMs: number): string {
    return new Intl.DateTimeFormat("en-CA", { timeZone: PACIFIC_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(atMs);
  }

  /** Play, projected onto its frozen wire shape: words, a house's public name and pay only. */
  private static playRow(play: FrontPlay): FrontPlay {
    return {
      goods: play.goods.map((g) => ({ words: g.words, buyer: g.buyer, pay: g.pay })),
      gigs: play.gigs.map((g) => ({ words: g.words, house: g.house, pay: g.pay })),
      total: play.total,
    };
  }

  /** Fund, projected onto its frozen wire shape: dollars in cents and one number — never who paid. */
  private static fundRow(fund: FrontFund): FrontFund {
    const out: FrontFund = {};
    if (fund.unclaimed !== undefined) out.unclaimed = fund.unclaimed;
    if (fund.costs) {
      const c = fund.costs;
      out.costs = { month: c.month, costsCents: c.costsCents, supportCents: c.supportCents, estimated: c.estimated };
    }
    return out;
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
    if (!memo) return FrontRoutes.slice(name, read);
    // ⭐ One read in flight for however many visitors ask (P36): a read that
    // overruns its budget is still running, and is joined, never repeated.
    const running = FrontRoutes.#pending.get(name);
    let pending = running && now - running.at < JOIN_MS ? (running.read as Promise<MemoSlices[K]>) : undefined;
    if (pending === undefined) {
      const mine = read()
        .then((value) => {
          (FrontRoutes.#memo as Record<K, MemoEntry<MemoSlices[K]>>)[name] = { at: Date.now(), value };
          return value;
        })
        .finally(() => {
          if (FrontRoutes.#pending.get(name)?.read === mine) FrontRoutes.#pending.delete(name);
        });
      FrontRoutes.#pending.set(name, { at: now, read: mine });
      pending = mine;
    }
    const joined = pending;
    return FrontRoutes.slice(name, () => joined);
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
    if (face.acting) out.acting = true;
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
    return { guilds: hiring.guilds.map(guild) };
  }

  /** One calendar row, projected onto its frozen wire shape. */
  private static eventRow(event: FrontEvent): FrontEvent {
    const out: FrontEvent = { headline: event.headline, date: event.date };
    if (event.atMs !== undefined) out.atMs = event.atMs;
    if (event.undated) out.undated = true;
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
