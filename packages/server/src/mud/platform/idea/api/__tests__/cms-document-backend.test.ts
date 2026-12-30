/**
 * CMS third backend ('document') — the path-addressed document store as a
 * browsable/editable backend alongside content + source. Scripts are one
 * `kind` of stored document (kind='msh', data={source}).
 *
 * Exercises the CmsApi surface for the document backend: write (create a
 * script) → read (the source as plain text, kind-driven) → stat
 * (exists/leaf) → listTree (immediate children), plus the go-live on save.
 * Author-tier read gate; a script-kind write funnels through
 * ScriptApi.saveScript (the script chokepoint over DocumentApi.save). Runs
 * inside the runRoot + tagActingAuthor attribution bridge the REST CMS uses.
 */

import "../../../../../test-bootstrap";
import { withSaveMany } from '../../../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { CmsApi } from "../../../../api/cms";
import { DocumentApi } from "../../../../api/document";
import { WikiApi } from "../../../../api/wiki";
import { CMS_ABSENT_VERSION } from "@saxonberg/types";
import { AccessApi } from "../../../../api/access";
import { ExecutionContextApi } from "../../../../api/execution-context";
import { WorldClockApi } from "../../../../api/worldclock";
import { PersistenceManager } from "../../../../../backend/PersistenceManager";
import { Idea } from "../../../../lib/stuff/Idea";
import { Stuff } from "../../../../lib/stuff/Stuff";
import { makeStuffAtPath } from "../../../../lib/security/__tests__/test-setup";
import { matchesDocumentQuery } from '../../../../lib/document/__tests__/document-query';

// The member of `/home/test` — a player identity (privacy-holes D19: a home reads for its member alone).
const OWNER = "/platform/agent/Avatar/test";
const SCRIPT_PATH = "/home/test/scripts/greet";

let scripts: Record<string, unknown>[];
let actor: Stuff;

function runAs<T>(fn: () => T | Promise<T>): Promise<T> {
  return ExecutionContextApi.runRoot(Stuff, "test", () => {
    ExecutionContextApi.tagActingAuthor(actor);
    return fn();
  }, { acting: { boundary: 'test' } }) as Promise<T>;
}

beforeEach(() => {
  scripts = [];
  WorldClockApi._setNowProviderForTesting(() => 1000);

  const find = vi.fn(async (col: string, query: Record<string, unknown>) => {
    if (col === "documents") {
      return scripts.filter((d) => matchesDocumentQuery(d, query));
    }
    return [];
  });
  const save = vi.fn(async (col: string, doc: Record<string, unknown>) => {
    if (col === "documents") {
      const i = scripts.findIndex((d) => d.path === doc.path);
      if (i >= 0) scripts[i] = { ...doc };
      else scripts.push({ ...doc, _id: String(scripts.length + 1) });
    }
    return (doc._id as string) ?? "id";
  });
  vi.spyOn(PersistenceManager, "get").mockReturnValue(withSaveMany({
    isConnected: () => true,
    save,
    find,
    findById: vi.fn(),
    delete: vi.fn(),
  }) as unknown as PersistenceManager);

  vi.spyOn(AccessApi, "can").mockResolvedValue(true);
  vi.spyOn(AccessApi, "canAtPath").mockResolvedValue(true);

  actor = makeStuffAtPath(() => new Idea(), OWNER) as unknown as Stuff;
});

afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
});

describe("CMS document backend (scripts as kind=msh)", () => {
  it("write creates a script and reports go-live", async () => {
    const result = await runAs(() =>
      CmsApi.write("document", SCRIPT_PATH, "ping; stir", CMS_ABSENT_VERSION),
    );
    expect(result.backend).toBe("document");
    expect(result.reloaded).toBe(true);
    expect(scripts).toHaveLength(1);
    expect(scripts[0]!.kind).toBe("msh");
    expect((scripts[0]!.data as { source: string }).source).toBe("ping; stir");
  });

  it("read returns the stored source as plain-text leaf", async () => {
    await runAs(() => CmsApi.write("document", SCRIPT_PATH, "ping; stir", CMS_ABSENT_VERSION));
    const read = await runAs(() => CmsApi.read("document", SCRIPT_PATH));
    expect(read.kind).toBe("leaf");
    expect(read.body).toBe("ping; stir");
    expect(read.language).toBe("plaintext");
  });

  it("stat reflects existence", async () => {
    await runAs(() => CmsApi.write("document", SCRIPT_PATH, "ping", CMS_ABSENT_VERSION));
    const exists = await runAs(() => CmsApi.stat("document", SCRIPT_PATH));
    expect(exists).toMatchObject({ exists: true, kind: "leaf" });
    const missing = await runAs(() =>
      CmsApi.stat("document", "/home/test/scripts/none"),
    );
    expect(missing.exists).toBe(false);
  });

  it("read of a missing script throws not-found", async () => {
    await expect(
      runAs(() => CmsApi.read("document", "/home/test/scripts/none")),
    ).rejects.toThrow();
  });

  it("listTree lists immediate children of a prefix", async () => {
    await runAs(() => CmsApi.write("document", "/home/test/scripts/greet", "ping", CMS_ABSENT_VERSION));
    await runAs(() => CmsApi.write("document", "/home/test/scripts/wave", "ping", CMS_ABSENT_VERSION));
    const listing = await runAs(() =>
      CmsApi.listTree("document", "/home/test/scripts"),
    );
    const names = listing.entries.map((e) => e.name).sort();
    expect(names).toEqual(["greet", "wave"]);
    expect(listing.entries.every((e) => e.kind === "leaf")).toBe(true);
  });

  it("⭐ a home with nothing in it is still listed, to its own member, and says they may save there", async () => {
    const list = (path: string): Promise<{ entries: string[]; writable?: boolean }> =>
      runAs(async () => {
        const { entries, writable } = await CmsApi.listTree("document", path);
        return { entries: entries.map((e) => e.path), writable };
      });
    expect((await list("/")).entries).toContain("/home");
    expect((await list("/home")).entries).toEqual(["/home/test"]);
    expect(await list("/home/test")).toEqual({ entries: [], writable: true });
    vi.spyOn(DocumentApi, "mayWrite").mockResolvedValue(false);
    expect(await list("/home/test")).toEqual({ entries: [], writable: false });
    // Once there is something in it, it is one folder and not two.
    await runAs(() => CmsApi.write("document", "/home/test/scripts/greet", "ping", CMS_ABSENT_VERSION));
    expect((await list("/home")).entries).toEqual(["/home/test"]);
  });
});

describe("⭐ a new document is of the kind its folder makes", () => {
  const TEXT = "/home/test/texts/quietword";
  const body = (data: unknown): string => JSON.stringify(data);
  const write = (path: string, what: string): Promise<unknown> =>
    runAs(() => CmsApi.write("document", path, what, CMS_ABSENT_VERSION));

  it("one saved in a folder of texts is a text, and so is a part of it", async () => {
    await write(TEXT, body({ title: "A Quiet Word", divisions: ["chapter"], parts: [{ id: 1 }] }));
    await write(`${TEXT}/1`, body({ lines: ["the heron knows"] }));
    expect(scripts.map((d) => [d.path, d.kind])).toEqual([[TEXT, "text"], [`${TEXT}/1`, "text"]]);
    const head = await runAs(() => CmsApi.read("document", TEXT));
    expect(head.body).toContain("A Quiet Word");
    // ⭐ Its head is a folder of its parts, and says it is a document too; the folder above is only a folder.
    const at = async (path: string) => (await runAs(() => CmsApi.listTree("document", path))).entries;
    expect(await at("/home/test/texts")).toEqual([expect.objectContaining({ path: TEXT, kind: "folder", version: head.version })]);
    expect((await at("/home/test"))[0]).not.toHaveProperty("version");
  });

  it("one that does not read is refused, saying why, and nothing is saved", async () => {
    await expect(write(TEXT, body({ title: "Bad", parts: [{ id: 2 }, { id: 1 }] }))).rejects.toMatchObject({
      code: "invalid", message: expect.stringMatching(/numbers run upward/),
    });
    await expect(write(TEXT, body({ title: "Bad", colour: "red" }))).rejects.toMatchObject({ code: "invalid", message: expect.stringMatching(/unknown key 'colour'/) });
    await expect(write(TEXT, "title: A Quiet Word")).rejects.toMatchObject({ code: "invalid", message: expect.stringMatching(/a text is saved as JSON/) });
    expect(scripts).toEqual([]);
  });

  it("⛔ everything else is a script, as it was: a law, a reason or an emote is not made by naming its folder", async () => {
    const { DocumentApi: Docs } = await import("../../../../api/document");
    const made = Docs.kinds().declared().filter((k) => k.shipped()?.authored === true).map((k) => k.getName());
    // ⚠ Another name here is a decision: read `ShippedTrait.authored` before adding it.
    expect(made).toEqual(["text"]);
    const dirs = Docs.kinds().declared().flatMap((k) => (k.shipped()?.dir !== undefined && k.getName() !== "text" ? [k.shipped()!.dir!] : []));
    expect(dirs).toEqual(expect.arrayContaining(["law", "kinds", "reasons", "emotes", "tropes", "apps", "scripts"]));
    for (const dir of dirs) await write(`/home/test/${dir}/thing`, "ping");
    expect(new Set(scripts.map((d) => d.kind))).toEqual(new Set(["msh"]));
    expect(scripts).toHaveLength(dirs.length);
  });

  it("⛔ nobody makes one where they may not write, however it reads", async () => {
    vi.mocked(AccessApi.canAtPath).mockResolvedValue(false);
    const other = makeStuffAtPath(() => new Idea(), "/platform/agent/Avatar/other") as unknown as Stuff;
    actor = other;
    for (const data of [{ title: "Mine Now" }, { parts: "no" }]) {
      await expect(write(TEXT, body(data))).rejects.toThrow(/permission|not public|may not/i);
    }
    // …nor on open land somebody else holds the title to.
    await expect(write("/studio/texts/mine", body({ title: "Mine Now" }))).rejects.toMatchObject({ code: "denied" });
    expect(scripts).toEqual([]);
  });
});

describe("⭐ versions on the document backend (mcp D8)", () => {
  it("read → write passes with a new version; the old one is stale", async () => {
    await runAs(() => CmsApi.write("document", SCRIPT_PATH, "ping", CMS_ABSENT_VERSION));
    const { version: v1 } = await runAs(() => CmsApi.read("document", SCRIPT_PATH));
    expect(v1).toMatch(/^[0-9a-f]{12}$/);
    const listed = await runAs(() => CmsApi.listTree("document", "/home/test/scripts"));
    expect(listed.entries[0]?.version).toBe(v1);
    const out = await runAs(() => CmsApi.write("document", SCRIPT_PATH, "stir", v1));
    expect(out.version).not.toBe(v1);
    expect((await runAs(() => CmsApi.stat("document", SCRIPT_PATH))).version).toBe(out.version);
    await expect(
      runAs(() => CmsApi.write("document", SCRIPT_PATH, "again", v1)),
    ).rejects.toMatchObject({ reason: "stale-version", facts: { version: out.version } });
    expect((scripts[0]!.data as { source: string }).source).toBe("stir");
  });

  it("a write by another door between read and write is stale", async () => {
    await runAs(() => CmsApi.write("document", SCRIPT_PATH, "ping", CMS_ABSENT_VERSION));
    const { version } = await runAs(() => CmsApi.read("document", SCRIPT_PATH));
    await runAs(() => DocumentApi.save(SCRIPT_PATH, "msh", { source: "by another door" }));
    await expect(
      runAs(() => CmsApi.write("document", SCRIPT_PATH, "mine", version)),
    ).rejects.toMatchObject({ reason: "stale-version" });
    expect((scripts[0]!.data as { source: string }).source).toBe("by another door");
  });

  it("two concurrent writes naming one version — exactly one lands", async () => {
    await runAs(() => CmsApi.write("document", SCRIPT_PATH, "ping", CMS_ABSENT_VERSION));
    const { version } = await runAs(() => CmsApi.read("document", SCRIPT_PATH));
    const settled = await Promise.allSettled([
      runAs(() => CmsApi.write("document", SCRIPT_PATH, "left", version)),
      runAs(() => CmsApi.write("document", SCRIPT_PATH, "right", version)),
    ]);
    expect(settled.filter((s) => s.status === "fulfilled")).toHaveLength(1);
  });

  it("a new path: the absent version creates; any other is stale", async () => {
    await expect(
      runAs(() => CmsApi.write("document", SCRIPT_PATH, "ping", "abcdefabcdef")),
    ).rejects.toMatchObject({ reason: "stale-version", facts: { version: CMS_ABSENT_VERSION } });
    expect(scripts).toHaveLength(0);
    await runAs(() => CmsApi.write("document", SCRIPT_PATH, "ping", CMS_ABSENT_VERSION));
    expect(scripts).toHaveLength(1);
  });
});

describe("⭐ the wiki in the document tree — read-only (paths D14, G8)", () => {
  it("lists /wiki by namespace and a namespace by page, reads a page's source, and refuses a write", async () => {
    vi.spyOn(AccessApi, "mayRead").mockResolvedValue(true);
    vi.spyOn(WikiApi, "listingAt").mockImplementation(async (path: string) =>
      path === "/wiki"
        ? { folders: ["/wiki/main", "/wiki/moderators-guild"], pages: [] }
        : path === "/wiki/moderators-guild"
          ? { folders: [], pages: ["/wiki/moderators-guild/handbook"] }
          : null,
    );
    vi.spyOn(WikiApi, "sourceAt").mockImplementation(async (path: string) =>
      path === "/wiki/moderators-guild/handbook" ? { body: "# The Moderators' Handbook", rev: 2, ref: "moderators-guild:handbook" } : null,
    );
    const root = await runAs(() => CmsApi.listTree("document", "/wiki"));
    expect(root.entries.map((e) => [e.path, e.kind])).toEqual([
      ["/wiki/main", "folder"],
      ["/wiki/moderators-guild", "folder"],
    ]);
    const ns = await runAs(() => CmsApi.listTree("document", "/wiki/moderators-guild"));
    expect(ns.entries.map((e) => [e.path, e.name, e.kind])).toEqual([
      ["/wiki/moderators-guild/handbook", "handbook", "leaf"],
    ]);
    const read = await runAs(() => CmsApi.read("document", "/wiki/moderators-guild/handbook"));
    expect(read).toMatchObject({ kind: "leaf", body: "# The Moderators' Handbook", language: "markdown" });
    expect(await runAs(() => CmsApi.stat("document", "/wiki/moderators-guild"))).toMatchObject({ exists: true, kind: "folder" });
    await expect(
      runAs(() => CmsApi.write("document", "/wiki/moderators-guild/handbook", "vandal", read.version ?? CMS_ABSENT_VERSION)),
    ).rejects.toThrow(/read-only here: `wiki edit` writes it/);
  });
});
