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
import { EmploymentApi } from "../../mud/api/employment";
import { FloorApi } from "../../mud/api/floor";
import { ContractApi } from "../../mud/api/contract";
import { ConnectionApi } from "../../mud/api/connection";
import { StandingApi } from "../../mud/api/standing";
import { Refusal } from "../../mud/lib/errors";
import { StuffApi } from "../../mud/api/stuff";
import { DocumentApi } from "../../mud/api/document";
import { PlayerApi } from "../../mud/api/player";
import { MessageApi } from "../../mud/api/message";
import { ExecutionContextApi } from "../../mud/api/execution-context";
import { Idea } from "../../mud/lib/stuff/Idea";
import { EmployedMixin } from "../../mud/lib/employment/Employed";
import { NamedMixin } from "../../mud/lib/description/Named";
import { ContainableMixin } from "../../mud/lib/spatial/Containable";
import OrganizationRow from "../../mud/platform/idea/Organization";
import BusinessEntity from "../../mud/platform/idea/Business";
import { PersistenceManager } from "../PersistenceManager";
import { withSaveMany } from "../../mud/lib/persistence/__tests__/pm-fake";
import { Document } from "../../mud/lib/persistence/Document";
import { makeStuffAtPath } from "../../mud/lib/security/__tests__/test-setup";
import type { StoredDocument } from "../../mud/lib/document/StoredDocument";
import { installKeptFake, type KeptFake } from "../../mud/lib/document/__tests__/kept-fake";
import type { Stuff } from "../../mud/lib/stuff/Stuff";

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
  vi.spyOn(EmploymentApi, "frontHiring").mockResolvedValue(null);
  // The default body keeps no open election, nobody is inside, the board is
  // unset, the books hold nothing and nothing is unclaimed: Fund still sends
  // its 0 (the owner wants it seen), and nobody inside is a 0, not an absence.
  vi.spyOn(FloorApi, "calendarOf").mockResolvedValue({ path: "/compact/legislature", name: "the Compact", rows: [] });
  vi.spyOn(ConnectionApi, "getConnectionCount").mockReturnValue(0);
  vi.spyOn(ContractApi, "frontGoods").mockResolvedValue({ rows: [], total: 0 });
  vi.spyOn(EmploymentApi, "frontGigs").mockResolvedValue({ rows: [], total: 0 });
  vi.spyOn(ContractApi, "frontCouriers").mockResolvedValue({ rows: [], total: 0 });
  vi.spyOn(AppApi, "books").mockReturnValue(null);
  vi.spyOn(StandingApi, "unclaimedFund").mockReturnValue(0);
  app = express();
  FrontRoutes.setup(app);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const quiet = () => vi.spyOn(console, "warn").mockImplementation(() => {});

/** The slices every answer carries in the quiet world above: nobody inside, Fund's 0. */
const BASE = { inside: 0, fund: { unclaimed: 0 } };

describe("GET /api/front — the query", () => {
  it("answers anonymously, sets no cookie", async () => {
    const res = await request(app).get("/api/front");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...BASE, show: SHOW, events: [EVENT] });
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
    expect(Object.keys(res.body).length).toBe(3);
    expect(warn).toHaveBeenCalled();
  });

  it("every read throws → {} with a 200, never a 500", async () => {
    quiet();
    for (const api of [
      [StreamApi, "frontListing"],
      [PressApi, "comingUp"],
      [StreamApi, "comingUp"],
      [EmploymentApi, "frontHiring"],
      [FloorApi, "calendarOf"],
      [ContractApi, "frontGoods"],
      [ContractApi, "frontCouriers"],
      [EmploymentApi, "frontGigs"],
    ] as const) {
      vi.spyOn(api[0] as never, api[1] as never).mockRejectedValue(new Error("down") as never);
    }
    // The two synchronous reads throw rather than reject.
    for (const api of [
      [ConnectionApi, "getConnectionCount"],
      [StandingApi, "unclaimedFund"],
    ] as const) {
      vi.spyOn(api[0] as never, api[1] as never).mockImplementation((() => {
        throw new Error("down");
      }) as never);
    }
    const res = await request(app).get("/api/front");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({});
  });

  it("the hiring read throws → only the hiring block is absent, and it is logged", async () => {
    vi.spyOn(EmploymentApi, "frontHiring").mockRejectedValue(new Error("down"));
    const warn = quiet();
    const res = await request(app).get("/api/front");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...BASE, show: SHOW, events: [EVENT] });
    expect(warn).toHaveBeenCalled();
  });

  it("the Capital House's figures are gone from the page (front-page W4: `capitalHouse` retired)", async () => {
    const body = (await request(app).get("/api/front")).body;
    expect(body.capitalHouse).toBeUndefined();
  });

  it("an empty slice is not sent", async () => {
    vi.spyOn(PressApi, "comingUp").mockResolvedValue([]);
    expect((await request(app).get("/api/front")).body).toEqual({ ...BASE, show: SHOW });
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
  it("⭐ the publishers' and the featured program's rows, soonest first", async () => {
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
      "Late",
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
  it("names the Prime Minister's seat holder, *acting* on the founder default, and the show's host carries no seat", async () => {
    const face = vi.spyOn(CompactApi, "publicFaceOfOffice").mockResolvedValue({
      name: "Bobalu Smallberries",
      seat: "Prime Minister",
      acting: true,
      avatar: "avatar/bobalu-smallberries.png",
      email: "founder@e2e.local",
    } as never);
    const body = (await request(app).get("/api/front")).body;
    expect(face).toHaveBeenCalledWith("prime-minister");
    // A stray field from upstream never reaches the wire (the frozen row).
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
      // Retired (front-page D27): a value left on a box is never read.
      "front.privacyUrl": "https://example.org/privacy",
    };
    expect((await request(app).get("/api/front")).body.links).toEqual({ discord: "https://discord.gg/abc" });
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

/* ─────────── ⭐⭐ the hiring block (hiring W6 — D15, the property test) ─────────── */

class Person extends EmployedMixin(ContainableMixin(NamedMixin(Idea))) {
  static _mixinName = "FrontHiringPerson";
}

const GUILD = "/stuff/idea/Organization/test-guild";
const CONSTABULARY = "/compact/test-constabulary";
const COMPANY = "/stuff/idea/Business/test-newsroom";
const SHOP = "/stuff/idea/Business/test-chandlery";
const GUILD_AD = "/test/ads/guild";
const SHOP_AD = "/test/ads/shop-hands";

/** Every distinctive word a participant wrote or was given — none may reach the page. */
const PRIVATE = [
  "Quillon", "Marisol", "Thaddeus", "Ondine",
  "ZEPHYR-FORUM-ANSWER", "OBSIDIAN-ANSWER", "TANGERINE-ANSWER", "VERMILION-ANSWER",
  "NOTE-CORAL-DECLINE", "handle-quillon",
];

describe("GET /api/front — Make's hiring block (hiring D15)", () => {
  type Doc = Record<string, unknown> & { _id?: string };
  let store: Map<string, Doc[]>;
  let ads: Record<string, Record<string, unknown>>;
  let founder: Person;
  let kept: KeptFake;

  const col = (c: string): Doc[] => {
    if (!store.has(c)) store.set(c, []);
    return store.get(c)!;
  };
  const matches = (doc: Doc, query: Record<string, unknown>): boolean =>
    Object.entries(query).every(([k, v]) => (v === null ? doc[k] == null : doc[k] === v));
  const as = <T>(actor: Stuff, fn: () => Promise<T>): Promise<T> =>
    ExecutionContextApi.runRoot(actor, "test", fn, { acting: { actor } });
  const person = (name: string): Person => {
    const p = makeStuffAtPath(() => new Person(), `/platform/agent/Avatar/${name.toLowerCase()}`);
    p.setName(name);
    return p;
  };
  const doc = (path: string): StoredDocument =>
    ({ getKind: () => "ad", getData: () => ads[path], getPath: () => path }) as unknown as StoredDocument;

  /** Every key at every depth, as `a.b.c` (array indices folded). */
  const keyPaths = (value: unknown, at = ""): string[] => {
    if (Array.isArray(value)) return [...new Set(value.flatMap((v) => keyPaths(v, at)))];
    if (value === null || typeof value !== "object") return [];
    return Object.entries(value).flatMap(([k, v]) => {
      const here = at ? `${at}.${k}` : k;
      return [here, ...keyPaths(v, here)];
    });
  };

  beforeEach(() => {
    vi.mocked(EmploymentApi.frontHiring).mockRestore();
    StuffApi.clearAll();
    store = new Map();
    let ids = 0;
    const save = vi.fn(async (collection: string, d: Doc) => {
      const arr = col(collection);
      const id = d._id ?? String(++ids);
      const idx = arr.findIndex((x) => x._id === id);
      if (idx >= 0) arr[idx] = { ...d, _id: id };
      else arr.push({ ...d, _id: id });
      return id;
    });
    const find = vi.fn(
      async (collection: string, query: Record<string, unknown>, options?: { sort?: Record<string, 1 | -1>; limit?: number }) => {
        let rows = col(collection).filter((d) => matches(d, query));
        const sort = options?.sort;
        if (sort) {
          const [[key, dir]] = Object.entries(sort) as [[string, 1 | -1]];
          rows = rows.slice().sort((a, b) => (Number(a[key]) - Number(b[key])) * dir);
        }
        if (options?.limit !== undefined) rows = rows.slice(0, options.limit);
        return rows.map((r) => ({ ...r }));
      },
    );
    const findById = vi.fn(async (collection: string, id: string) => col(collection).find((d) => d._id === id) ?? null);
    vi.spyOn(PersistenceManager, "get").mockReturnValue(
      withSaveMany({ save, find, findById, delete: vi.fn(), isConnected: () => true }) as unknown as PersistenceManager,
    );
    Document.setMarshallerResolver(() => undefined, async () => undefined);
    kept = installKeptFake();

    ads = {
      [GUILD_AD]: {
        title: "Moderators' Guild",
        postedBy: GUILD,
        realm: "ooc",
        jobs: [{ organization: GUILD, position: "member" }],
        questions: [
          { ask: "What would you like to do?", kind: "any-of", choices: ["constable", "crier"] },
          { ask: "Why do you want to?" },
          { ask: "Off-platform handles", optional: true },
        ],
      },
      [SHOP_AD]: {
        title: "Shop hands",
        postedBy: SHOP,
        jobs: [{ organization: SHOP, position: "hand" }],
      },
    };
    vi.spyOn(DocumentApi, "read").mockImplementation(async (path: string) => (ads[path] ? doc(path) : null));
    vi.spyOn(DocumentApi, "listOfKind").mockImplementation(async (kind: string) =>
      kind === "ad" ? Object.keys(ads).map(doc) : [],
    );
    vi.spyOn(DocumentApi, "findByKey").mockResolvedValue([]);
    vi.spyOn(PlayerApi, "isAvatarStuff").mockImplementation(((x: unknown) => x instanceof Person) as never);
    vi.spyOn(PlayerApi, "connectedAvatars").mockReturnValue([]);
    vi.spyOn(MessageApi, "scene").mockImplementation(() => {
      const b: Record<string, unknown> = {};
      for (const m of ["topic", "toSelf", "toPeers"]) b[m] = () => b;
      b.send = () => {};
      return b as never;
    });

    const guild = makeStuffAtPath(() => new OrganizationRow(), GUILD);
    guild.name = "the Moderators' Guild";
    guild.setDescription("a private guild");
    guild.appointingAuthority = { kind: "office", office: "clerk-of-the-courts" } as never;
    guild.positions = [
      {
        key: "member",
        noun: "member",
        label: "a member of the guild",
        wageRate: 0,
        membership: true,
        hiring: "reviewed",
        ads: [GUILD_AD],
        hiredBy: [
          { organization: CONSTABULARY, position: "constable" },
          { organization: COMPANY, position: "crier" },
        ],
      },
    ] as never;
    const constabulary = makeStuffAtPath(() => new OrganizationRow(), CONSTABULARY);
    constabulary.name = "the Constabulary";
    constabulary.appointingAuthority = { kind: "office", office: "high-constable" } as never;
    constabulary.positions = [
      {
        key: "constable",
        noun: "constable",
        label: "keeping the peace as a constable",
        summary: "keeps the peace",
        wageRate: 0,
        headcount: 5,
        hiring: "members",
        requires: { member: GUILD },
      },
    ] as never;
    const company = makeStuffAtPath(() => new BusinessEntity(), COMPANY);
    company.name = "the testbed newsroom";
    company.appointingAuthority = { kind: "office", office: "minister-of-trade" } as never;
    company.positions = [
      { key: "crier", noun: "crier", label: "", wageRate: 1, headcount: 3, hiring: "members", requires: { member: GUILD } },
    ] as never;
    const shop = makeStuffAtPath(() => new BusinessEntity(), SHOP);
    shop.setName("the testbed chandlery");
    shop.appointingAuthority = { kind: "office", office: "minister-of-trade" } as never;
    shop.positions = [
      { key: "hand", noun: "hand", label: "minding the counter", wageRate: 4, headcount: 1, hiring: "reviewed", ads: [SHOP_AD] },
    ] as never;
    founder = person("Bobalu");
    // The founder holds every office by default; nothing asks who IS the founder.
    vi.spyOn(CompactApi, "holdsOffice").mockImplementation(async (x) => x === founder);
  });

  afterEach(() => {
    StuffApi.clearAll();
  });

  /** The four people of D15's property test, each with distinctive words, then every one signed out. */
  async function peopleThenSignOut(): Promise<void> {
    const quillon = person("Quillon");
    const marisol = person("Marisol");
    const thaddeus = person("Thaddeus");
    const ondine = person("Ondine");
    const file = (who: Person, answers: string[]) =>
      as(who, () => EmploymentApi.fileApplication({ ad: GUILD_AD, jobs: [], answers }));
    await file(quillon, ["constable", "ZEPHYR-FORUM-ANSWER", "handle-quillon"]); // waiting
    await file(marisol, ["crier", "OBSIDIAN-ANSWER", ""]);
    await file(thaddeus, ["constable", "TANGERINE-ANSWER", ""]);
    await file(ondine, ["constable", "VERMILION-ANSWER", ""]);
    const n = (who: string): string => String(kept.rows().find((r) => r.applicantName === who)!.n);
    expect(await as(founder, () => EmploymentApi.decline(n("Marisol"), { note: "NOTE-CORAL-DECLINE" }))).toMatchObject({ ok: true });
    const guild = StuffApi.findByTemplatePath(GUILD) as unknown as OrganizationRow;
    const constabulary = StuffApi.findByTemplatePath(CONSTABULARY) as unknown as OrganizationRow;
    expect((await as(founder, () => guild.appoint(thaddeus as never, "member"))).ok).toBe(true);
    expect((await as(founder, () => guild.appoint(ondine as never, "member"))).ok).toBe(true);
    expect((await as(founder, () => constabulary.appoint(ondine as never, "constable"))).ok).toBe(true);
    // ⭐ Every one of them signed out: the counts are the durable record's.
    for (const p of [quillon, marisol, thaddeus, ondine]) await StuffApi.destruct(p);
    expect(StuffApi.findByTemplatePath("/platform/agent/Avatar/ondine")).toBeFalsy();
  }

  it("⭐⭐ exactly the frozen keys at every depth; no name, answer, note or number; counts right signed out", async () => {
    await peopleThenSignOut();
    const res = await request(app).get("/api/front");
    expect(res.status).toBe(200);
    const hiring = res.body.hiring;
    expect(keyPaths(hiring).sort()).toEqual(
      [
        "guilds", "guilds.name", "guilds.description", "guilds.members", "guilds.paid", "guilds.ad",
        "guilds.employers", "guilds.employers.name", "guilds.employers.seat", "guilds.employers.filled",
        "guilds.employers.of", "guilds.employers.line", "guilds.employers.paid",
        "also", "also.title", "also.where", "also.path",
      ].sort(),
    );
    expect(hiring).toEqual({
      guilds: [
        {
          name: "the Moderators' Guild",
          description: "a private guild",
          members: 2,
          paid: false,
          ad: GUILD_AD,
          employers: [
            { name: "the Constabulary", seat: "constable", filled: 1, of: 5, line: "keeps the peace", paid: false },
            { name: "the testbed newsroom", seat: "crier", filled: 0, of: 3, paid: true },
          ],
        },
      ],
      also: [{ title: "Shop hands", where: "the testbed chandlery", path: SHOP_AD }],
    });
    const text = res.text;
    for (const word of PRIVATE) expect(text).not.toContain(word);
    // No application number rides anywhere: no key could carry one.
    expect(text).not.toMatch(/"n"\s*:/);
  });

  it("a frozen row drops whatever the Api's row grows (a person, an answer)", async () => {
    vi.spyOn(EmploymentApi, "frontHiring").mockResolvedValue({
      guilds: [
        {
          name: "g", members: 1, paid: false, ad: GUILD_AD, applicants: ["Quillon"],
          employers: [{ name: "e", seat: "s", filled: 0, paid: true, holders: ["Ondine"] }],
        },
      ],
      also: [{ title: "t", path: SHOP_AD, poster: "Marisol" }],
    } as never);
    const text = (await request(app).get("/api/front")).text;
    for (const word of PRIVATE) expect(text).not.toContain(word);
  });

  it("no guild ad, nothing else open → no `hiring` key", async () => {
    delete ads[GUILD_AD];
    delete ads[SHOP_AD];
    const body = (await request(app).get("/api/front")).body;
    expect(body.hiring).toBeUndefined();
    expect(body.show).toEqual(SHOW);
  });

  it("no guild ad → no box; the other ads still list", async () => {
    delete ads[GUILD_AD];
    const body = (await request(app).get("/api/front")).body;
    expect(body.hiring).toEqual({ guilds: [], also: [{ title: "Shop hands", where: "the testbed chandlery", path: SHOP_AD }] });
  });

  it("a guild whose membership seat is full has no box (G14); ALSO HIRING stops at three, by title", async () => {
    const guild = StuffApi.findByTemplatePath(GUILD) as unknown as OrganizationRow;
    guild.positions = [{ ...(guild.positions[0] as object), headcount: 1 }] as never;
    guild.rosterSlots = [{ positionKey: "member", assignee: "/test/agent/somebody", schedule: [] }] as never;
    for (const t of ["Zeta", "Alpha", "Mid"]) {
      ads[`/test/ads/${t}`] = { title: t, postedBy: GUILD, realm: "ooc", jobs: [{ organization: SHOP, position: "hand" }] };
    }
    const shop = StuffApi.findByTemplatePath(SHOP) as unknown as BusinessEntity;
    shop.positions = [{ ...(shop.positions[0] as object), ads: [SHOP_AD, "/test/ads/Zeta", "/test/ads/Alpha", "/test/ads/Mid"] }] as never;
    const body = (await request(app).get("/api/front")).body;
    expect(body.hiring.guilds).toEqual([]);
    // Posted by a guild that is out of the fiction: no *where* (the page reads *out of the fiction*).
    expect(body.hiring.also).toEqual([
      { title: "Alpha", path: "/test/ads/Alpha" },
      { title: "Mid", path: "/test/ads/Mid" },
      { title: "Shop hands", where: "the testbed chandlery", path: SHOP_AD },
    ]);
  });
});

/* ─────────── front-page W4 — the page's reads (D18–D21, D26, D27) ─────────── */

const GOODS = [
  { words: "Ale, a keg", buyer: "Dave's Bar", pay: 33 },
  { words: "Gin, eight bottles", buyer: "Dave's Bar", pay: 23 },
  { words: "Soda water, two bottles", buyer: "the Cafe", pay: 7 },
];
const GIGS = [{ words: "Rope hand", house: "the Wharfside ropewalk", pay: "1 zorkmid a game-hour" }];

describe("GET /api/front — people inside (D21)", () => {
  it("present: the live count, read every time (never memoized)", async () => {
    const count = vi.spyOn(ConnectionApi, "getConnectionCount").mockReturnValue(2);
    expect((await request(app).get("/api/front")).body.inside).toBe(2);
    vi.setSystemTime(clock + 5_000);
    count.mockReturnValue(3);
    expect((await request(app).get("/api/front")).body.inside).toBe(3);
  });

  it("zero is sent as 0 (the page names the next broadcast); a failed read is absent alone", async () => {
    expect((await request(app).get("/api/front")).body.inside).toBe(0);
    quiet();
    vi.spyOn(ConnectionApi, "getConnectionCount").mockImplementation(() => {
      throw new Error("down");
    });
    const body = (await request(app).get("/api/front")).body;
    expect(body.inside).toBeUndefined();
    expect(body.show).toEqual(SHOW);
  });
});

describe("GET /api/front — Play (D81: goods and gigs, any house)", () => {
  it("present: every house's goods and gigs, three of each asked for, projected onto its frozen keys", async () => {
    const goods = vi.spyOn(ContractApi, "frontGoods").mockResolvedValue({
      rows: GOODS.map((g) => ({ ...g, contractId: "c-1", claimant: "Quillon", boardPath: "/test/board" }) as never),
      total: 4,
    });
    const gigs = vi.spyOn(EmploymentApi, "frontGigs").mockResolvedValue({
      rows: GIGS.map((g) => ({ ...g, holder: "/platform/agent/Avatar/p1" }) as never),
      total: 1,
    });
    const body = (await request(app).get("/api/front")).body;
    expect(goods).toHaveBeenCalledWith(3);
    expect(gigs).toHaveBeenCalledWith(3);
    expect(body.play).toEqual({ goods: GOODS, gigs: GIGS, total: 5 });
    expect(Object.keys(body.play).sort()).toEqual(["gigs", "goods", "total"]);
    expect(Object.keys(body.play.goods[0]).sort()).toEqual(["buyer", "pay", "words"]);
    expect(Object.keys(body.play.gigs[0]).sort()).toEqual(["house", "pay", "words"]);
    expect(JSON.stringify(body)).not.toMatch(/Quillon|c-1|Avatar|\/test\//);
  });

  it("one list alone: goods only, or gigs only, sends the other empty", async () => {
    vi.spyOn(ContractApi, "frontGoods").mockResolvedValue({ rows: GOODS, total: 3 });
    expect((await request(app).get("/api/front")).body.play).toEqual({ goods: GOODS, gigs: [], total: 3 });
    vi.setSystemTime((clock += 60_000));
    vi.spyOn(ContractApi, "frontGoods").mockResolvedValue({ rows: [], total: 0 });
    vi.spyOn(EmploymentApi, "frontGigs").mockResolvedValue({ rows: GIGS, total: 1 });
    expect((await request(app).get("/api/front")).body.play).toEqual({ goods: [], gigs: GIGS, total: 1 });
  });

  it("⭐ D83: the courier runs lead the gigs, as posted, then the seats — three in all; total counts every one", async () => {
    const RUN = { words: "Courier: whatever Dave's Bar needs stocked, from Market Street", house: "Dave's Bar", pay: "3z" };
    const runs = vi.spyOn(ContractApi, "frontCouriers").mockResolvedValue({ rows: [{ ...RUN, contractId: "r-1" } as never], total: 1 });
    const seats = [GIGS[0]!, { ...GIGS[0]!, words: "Net hand" }, { ...GIGS[0]!, words: "Tar hand" }];
    vi.spyOn(EmploymentApi, "frontGigs").mockResolvedValue({ rows: seats, total: 4 });
    const body = (await request(app).get("/api/front")).body;
    expect(runs).toHaveBeenCalledWith(3);
    expect(body.play).toEqual({ goods: [], gigs: [RUN, seats[0], seats[1]], total: 5 });
    expect(JSON.stringify(body)).not.toMatch(/r-1/);
  });

  it("absent alone: nothing open anywhere, or a failed read", async () => {
    expect((await request(app).get("/api/front")).body.play).toBeUndefined();
    vi.setSystemTime((clock += 60_000));
    quiet();
    vi.spyOn(ContractApi, "frontGoods").mockRejectedValue(new Error("down"));
    const body = (await request(app).get("/api/front")).body;
    expect(body.play).toBeUndefined();
    expect(body).toEqual({ ...BASE, show: SHOW, events: [EVENT] });
  });
});

describe("GET /api/front — Fund (D20, D24)", () => {
  it("present: the books' month and the unclaimed total, frozen — dollars and one number, never who paid", async () => {
    vi.spyOn(AppApi, "books").mockReturnValue({
      month: "2026-12",
      costsCents: 24400,
      supportCents: 500,
      estimated: true,
      payee: "Twitch",
      lines: [{ who: "Quillon" }],
    } as never);
    vi.spyOn(StandingApi, "unclaimedFund").mockReturnValue(12);
    const body = (await request(app).get("/api/front")).body;
    expect(body.fund).toEqual({
      costs: { month: "2026-12", costsCents: 24400, supportCents: 500, estimated: true },
      unclaimed: 12,
    });
    expect(JSON.stringify(body)).not.toMatch(/Quillon|payee/);
  });

  it("no books: the costs are absent and the unclaimed 0 still shows; a failed read is absent alone", async () => {
    expect((await request(app).get("/api/front")).body.fund).toEqual({ unclaimed: 0 });
    vi.setSystemTime((clock += 60_000));
    quiet();
    vi.spyOn(StandingApi, "unclaimedFund").mockImplementation(() => {
      throw new Error("down");
    });
    const body = (await request(app).get("/api/front")).body;
    expect(body.fund).toBeUndefined();
    expect(body.inside).toBe(0);
  });

  it("the books are read at the answer's own instant", async () => {
    const books = vi.spyOn(AppApi, "books");
    await FrontRoutes.answer({}, { nowMs: 333, memo: false });
    expect(books).toHaveBeenCalledWith(333);
  });
});

describe("GET /api/front — Coming up with the Compact's elections (D26, G5)", () => {
  const CLOSES = Date.UTC(2026, 11, 4, 2, 0); // Dec 3, 6:00 PM Pacific
  it("⭐ a dated vote among the calendars, soonest first; the undated row last; six at most", async () => {
    vi.spyOn(PressApi, "comingUp").mockResolvedValue([
      EVENT,
      { headline: "Books open", date: "2026-12-02" },
      { headline: "Later 1", date: "2026-12-20" },
      { headline: "Later 2", date: "2026-12-21" },
    ]);
    vi.spyOn(StreamApi, "comingUp").mockResolvedValue([
      { headline: "The weekly broadcast from the Acting PM", date: "2026-12-05", atMs: Date.UTC(2026, 11, 5, 18, 0) },
    ]);
    vi.spyOn(FloorApi, "calendarOf").mockResolvedValue({
      path: "/compact/legislature",
      name: "the Compact",
      rows: [
        {
          house: "capital",
          label: "Speaker of the Capital House",
          phase: "vote",
          openedAtMs: CLOSES - 7 * 86_400_000,
          closesAtMs: CLOSES,
          entry: "Speaker of the Capital House — the vote closes",
        },
        { house: "labor", label: "Speaker of the Labor House", phase: "nominations" },
      ],
      undated: "Elections for the Speakers of the Labor and Consumer Houses.",
    });
    const events = (await request(app).get("/api/front")).body.events as FrontEvent[];
    expect(events.map((e) => e.headline)).toEqual([
      "Books open",
      "Speaker of the Capital House — the vote closes",
      "Town meeting",
      "The weekly broadcast from the Acting PM",
      "Later 1",
      "Later 2",
    ]);
    expect(events[1]).toEqual({ headline: "Speaker of the Capital House — the vote closes", date: "2026-12-03", atMs: CLOSES });
  });

  it("the undated row comes after every dated one, marked undated, with no date", async () => {
    vi.spyOn(FloorApi, "calendarOf").mockResolvedValue({
      path: "/compact/legislature",
      name: "the Compact",
      rows: [{ house: "capital", label: "Speaker of the Capital House", phase: "nominations" }],
      undated: "Elections for the Speakers of all three houses. Every seat is vacant.",
    });
    const events = (await request(app).get("/api/front")).body.events as FrontEvent[];
    expect(events).toEqual([
      EVENT,
      { headline: "Elections for the Speakers of all three houses. Every seat is vacant.", date: "", undated: true },
    ]);
  });

  it("the default body is read (no path) and is absent alone — a refusal or a throw drops only its rows", async () => {
    const read = vi.spyOn(FloorApi, "calendarOf").mockResolvedValue(new Refusal("floor-no-such-body", { word: "x" }));
    expect((await request(app).get("/api/front")).body.events).toEqual([EVENT]);
    expect(read).toHaveBeenCalledWith();
    vi.setSystemTime((clock += 60_000));
    quiet();
    read.mockRejectedValue(new Error("down"));
    expect((await request(app).get("/api/front")).body.events).toEqual([EVENT]);
  });

  it("a body row carries no candidate, count or member — only its frozen event keys", async () => {
    vi.spyOn(FloorApi, "calendarOf").mockResolvedValue({
      path: "/compact/legislature",
      name: "the Compact",
      rows: [
        {
          house: "capital",
          label: "Speaker of the Capital House",
          phase: "vote",
          closesAtMs: CLOSES,
          entry: "Speaker of the Capital House — the vote closes",
          candidates: ["Quillon"],
        } as never,
      ],
    });
    const body = (await request(app).get("/api/front")).body;
    expect(Object.keys(body.events[0]).sort()).toEqual(["atMs", "date", "headline"]);
    expect(JSON.stringify(body)).not.toContain("Quillon");
  });
});

describe("GET /api/front/policy/:name — the policy pages (D27)", () => {
  it("terms and privacy render as MML, anonymously, with no cookie — the terms with the alpha sentence", async () => {
    const terms = await request(app).get("/api/front/policy/terms");
    expect(terms.status).toBe(200);
    expect(terms.headers["set-cookie"]).toBeUndefined();
    expect(terms.body.name).toBe("terms");
    expect(terms.body.body).toContain("Nothing in alpha is promised to carry over to beta.");
    const privacy = await request(app).get("/api/front/policy/privacy");
    expect(privacy.status).toBe(200);
    expect(privacy.body.name).toBe("privacy");
    expect(Object.keys(privacy.body).sort()).toEqual(["body", "name"]);
  });

  it("any other word is a 404 — never a path into docs/", async () => {
    for (const name of ["running-your-own", "..%2F..%2FCLAUDE", "constructor", "toString"]) {
      expect((await request(app).get(`/api/front/policy/${name}`)).status).toBe(404);
    }
  });
});
