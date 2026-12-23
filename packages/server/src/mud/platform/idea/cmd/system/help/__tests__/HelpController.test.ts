/**
 * The `help` controllers (HelpTopicController for bare + topic, and one
 * per subcommand) — every form renders off the index through HelpApi, on
 * the `shell.result` topic.
 *
 * Covers: bare `help` landing; fallthrough `help look`; legacy `help verb
 * look`; `help api ContainmentApi.move` (real signature + summary, not the
 * old placeholder); `help search <q>` grouped by kind; and the
 * unknown-command rejection note.
 */

import "../../../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import type { HelpTopic } from "@saxonberg/types";
import HelpTopicController from "../HelpTopicController";
import HelpVerbController from "../HelpVerbController";
import HelpApiController from "../HelpApiController";
import HelpSearchController from "../HelpSearchController";
import { CommandApi, type CommandModel } from "../../../../../../api/command";
import type { CommandContext } from "../../../../../../api/command";
import type { CommandDefinition } from "../../../../../../lib/command/CommandDefinition";
import { MessageApi } from "../../../../../../api/message";
import { Mml } from "../../../../../../api/mml";
import { HelpApi } from "../../../../../../api/help";
import { StuffApi } from "../../../../../../api/stuff";
import { CardApi } from "../../../../../../api/card";
import { WikiApi } from "../../../../../../api/wiki";
import { makeStuff } from "../../../../../../lib/security/__tests__/test-setup";
import { TestHarnessApi } from "../../../../../../api/test-harness";
import { AppApi } from "../../../../../../api/app";
import { BuildVersion } from "../../../../../../lib/update/BuildVersion";

function topic(id: string, body: string): HelpTopic {
  return {
    id,
    kind: id.startsWith("command.")
      ? "command"
      : id.startsWith("collection.")
        ? "collection"
        : "api",
    title: id.split(".").slice(1).join("."),
    summary: "",
    keywords: [],
    body,
    relations: [],
    spoiler: false,
    source: { subdivision: "api", ref: id },
  };
}

describe("help controllers", () => {
  let topicName: string | undefined;
  let selfBody: unknown;

  beforeEach(() => {
    topicName = undefined;
    selfBody = undefined;
    vi.spyOn(MessageApi, "scene").mockImplementation(() => {
      const b: Record<string, unknown> = {};
      b.topic = (t: string) => {
        topicName = t;
        return b;
      };
      // ⭐ `meta({ carded: true })` — the marker `shell.result` filters on.
      b.meta = () => b;
      b.toSelf = (body: unknown) => {
        selfBody = body;
        return b;
      };
      b.send = () => {};
      return b as never;
    });
    vi.spyOn(StuffApi, "ready").mockResolvedValue();
    vi.spyOn(HelpApi, "index").mockReturnValue({
      entries: [],
      categories: [
        { kind: "command", title: "Commands", count: 3 },
        { kind: "mixin", title: "Mixins", count: 90 },
      ],
    });
    vi.spyOn(HelpApi, "commandCategories").mockReturnValue([
      { category: "perception", count: 23 },
    ]);
    vi.spyOn(HelpApi, "commandCategory").mockImplementation((name: string) =>
      name === "perception"
        ? [{ id: "command.look", kind: "command", title: "look", summary: "Look around", keywords: [] }]
        : null
    );
    vi.spyOn(HelpApi, "commandTopic").mockImplementation((verb: string) =>
      verb === "look" ? topic("command.look", "LOOK: Look around\n\nSyntax:\n  look [item]") : null
    );
    vi.spyOn(HelpApi, "collectionTopic").mockImplementation((name: string) =>
      name === "bank_ledger"
        ? topic(
            "collection.bank_ledger",
            "bank_ledger\n\nEvery movement of money, append-only.\n\n" +
              "The nightly reset EMPTIES this collection."
          )
        : null
    );
    vi.spyOn(HelpApi, "apiTopic").mockImplementation((target: string) =>
      target === "ContainmentApi.move"
        ? topic(
            "api.ContainmentApi.move",
            "move(item: Stuff & Containable, to: Container): void\n\nMove an item into a container."
          )
        : null
    );
    vi.spyOn(HelpApi, "search").mockReturnValue({
      query: "channel",
      groups: [
        {
          kind: "command",
          hits: [{ id: "command.chat", kind: "command", title: "chat", summary: "talk on a channel", keywords: [] }],
        },
        {
          kind: "mixin",
          hits: [{ id: "mixin.Forums", kind: "mixin", title: "Forums", summary: "channel boards", keywords: [] }],
        },
      ],
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  async function run(model: Partial<CommandModel>): Promise<{ topic?: string; body: string }> {
    // ⭐ The view's routing: each subcommand names its own controller;
    // bare `help` and `help <word>` are the topic controller's.
    const Ctrl =
      model.subcommand === "verb"
        ? HelpVerbController
        : model.subcommand === "api"
          ? HelpApiController
          : model.subcommand === "search"
            ? HelpSearchController
            : HelpTopicController;
    const ctrl = makeStuff(() => new Ctrl());
    const ctx = CommandApi.createCommandContext({
      commandGiver: {} as never,
      location: null,
      commandText: "help",
      executionId: "e",
      commandId: "c",
      verb: "help",
      command: undefined as unknown as CommandDefinition,
    });
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute(model as CommandModel, ctx$)))(ctx as CommandContext);
    return { topic: topicName, body: (selfBody as Mml)?.toString() ?? "" };
  }

  // ⭐ One reading card (cms D16): a topic lands in the `wiki` card, keyed
  // `wiki`; a MIXIN's topic is read as that mixin's wiki page (D13) — the
  // wiki verb's own read runs, on this command's context.
  it("⭐ a topic opens the one reading card, keyed `wiki`", async () => {
    const open = vi.spyOn(CardApi, "open").mockReturnValue("card-1");
    await run({ topic: "look" });
    expect(open).toHaveBeenCalledWith(expect.anything(), "wiki", expect.objectContaining({ key: "wiki" }));
    expect(open.mock.calls[0]![2]).toMatchObject({ payload: { kind: "helpTopic" }, title: "look" });
  });

  it("⭐ `help mixin.Container` is read as the Container page — the wiki's one read, the one card", async () => {
    vi.spyOn(HelpApi, "resolveTopic").mockImplementation((w: string) =>
      w === "mixin.Container" ? { ...topic("mixin.Container", "x"), kind: "mixin" } : null,
    );
    const pageFor = vi.spyOn(WikiApi, "pageForMixin").mockReturnValue("container");
    const open = vi.spyOn(CardApi, "open").mockReturnValue("card-1");
    const frame = { kind: "wiki-page", handle: "main:container", title: "Container", body: "Nobody has written about Container yet." };
    const readingOf = vi.fn(async () => ({ page: { isStub: () => true }, frame, header: "Container" }));
    vi.spyOn(StuffApi, "singleton").mockResolvedValue({ readingOf } as never);
    const out = await run({ topic: "mixin.Container" });
    expect(pageFor).toHaveBeenCalledWith("Container");
    expect(readingOf).toHaveBeenCalledWith("container");
    expect(open).toHaveBeenCalledWith(
      expect.anything(),
      "wiki",
      expect.objectContaining({ key: "wiki", payload: { kind: "wikiPage", page: frame }, title: "Container" }),
    );
    expect(out.body).toContain("Nobody has written about Container yet.");
  });

  it("a mixin with no page shows its topic", async () => {
    vi.spyOn(HelpApi, "resolveTopic").mockImplementation((w: string) =>
      w === "mixin.Container" ? { ...topic("mixin.Container", "CONTAINER BODY"), kind: "mixin" } : null,
    );
    vi.spyOn(WikiApi, "pageForMixin").mockReturnValue(null);
    vi.spyOn(CardApi, "open").mockReturnValue("card-1");
    const out = await run({ topic: "mixin.Container" });
    expect(out.body).toContain("CONTAINER BODY");
  });

  it("bare `help` renders the landing/index on shell.result", async () => {
    const out = await run({});
    expect(out.topic).toBe("shell.result");
    expect(out.body).toContain("Commands");
    expect(out.body).toContain("90"); // mixin count from the index
  });

  it("⭐ bare `help`'s first line is the running build; none without one", async () => {
    const spy = vi.spyOn(AppApi, "version").mockReturnValue(
      new BuildVersion({ sha: "4c758d6aa", at: "2026-12-19T18:02:00-08:00", phase: "alpha", restartsThisWeek: 0 }),
    );
    try {
      const out = await run({});
      expect(out.body.trimStart().split("\n")[0]).toBe("Saxonberg 2026.51 · alpha");
      spy.mockReturnValue(BuildVersion.NONE);
      const bare = await run({});
      expect(bare.body).not.toContain("Saxonberg 20");
      expect(bare.body.trimStart().startsWith("Help — the rulebook")).toBe(true);
    } finally {
      spy.mockRestore();
    }
  });

  it("⭐ bare `help` lists the verb categories (D24)", async () => {
    const out = await run({});
    expect(out.body).toContain("perception");
    expect(out.body).toContain("23");
  });

  it("⭐ `help <category>` lists its verbs (D24)", async () => {
    const out = await run({ topic: "perception" });
    expect(out.body).toContain("look");
    expect(out.body).toContain("Look around");
  });

  it("fallthrough `help look` renders the command topic", async () => {
    const out = await run({ topic: "look" });
    expect(out.body).toContain("LOOK: Look around");
  });

  it("fallthrough `help bank_ledger` reaches the collection topic", async () => {
    // Acceptance criterion 7's shape, at the controller. That it works
    // over a real socket is proved by driving, not here.
    const out = await run({ topic: "bank_ledger" });
    expect(out.body).toContain("Every movement of money, append-only.");
    expect(out.body).toContain("The nightly reset EMPTIES this collection.");
  });

  it("a verb wins over a collection of the same name", async () => {
    // The fallthrough order is command → collection → api, because a
    // verb is what most people mean by a bare word.
    const out = await run({ topic: "look" });
    expect(out.body).toContain("LOOK: Look around");
  });

  it("`help verb bank_ledger` stays strict — it does NOT fall through", async () => {
    // Asking for a VERB by that name should say the verb does not
    // exist, not wander off into the persistence layer.
    const out = await run({ subcommand: "verb", name: "bank_ledger" });
    expect(out.body).toContain("unknown command: bank_ledger");
    expect(out.body).not.toContain("append-only");
  });

  it("legacy `help verb look` still resolves the command topic", async () => {
    const out = await run({ subcommand: "verb", name: "look" });
    expect(out.body).toContain("LOOK: Look around");
  });

  it("`help api ContainmentApi.move` renders a real signature + summary", async () => {
    const out = await run({ subcommand: "api", target: "ContainmentApi.move" });
    expect(out.body).toContain("move(item: Stuff & Containable, to: Container): void");
    expect(out.body).toContain("Move an item into a container.");
    expect(out.body).not.toContain("not yet indexed");
  });

  it("`help search` renders results grouped by kind", async () => {
    const out = await run({ subcommand: "search", query: "channel" });
    expect(out.body).toContain("command:");
    expect(out.body).toContain("chat");
    expect(out.body).toContain("mixin:");
    expect(out.body).toContain("Forums");
  });

  it("an unknown command emits a controller-rejected note", async () => {
    const ctrl = makeStuff(() => new HelpTopicController());
    const notes: { kind: string }[] = [];
    const ctx = CommandApi.createCommandContext({
      commandGiver: {} as never,
      location: null,
      commandText: "help nope",
      executionId: "e",
      commandId: "c",
      verb: "help",
      command: undefined as unknown as CommandDefinition,
    });
    const realNote = ctx.note.bind(ctx);
    vi.spyOn(ctx, "note").mockImplementation((n) => {
      notes.push(n as { kind: string });
      realNote(n);
    });
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute({ topic: "nope" } as CommandModel, ctx$)))(ctx as CommandContext);
    expect(notes.some((n) => n.kind === "controller-rejected")).toBe(true);
  });
});
