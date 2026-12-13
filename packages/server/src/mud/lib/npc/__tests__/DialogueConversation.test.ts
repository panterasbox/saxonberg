/**
 * DialogueConversation — the branching-tree responder loop, driven via
 * the `tree-dialogue` brain's `open` seam.
 *
 * The interior/exterior contract is asserted structurally: the NPC's
 * beats and the player's picked lines go through `say` (spied), while the
 * choice wheel goes through the driver interactive's `promptChoice` to the driver's
 * Interactive (mocked + captured). Guard/effect reads (`RegardApi` /
 * traits) are neutral by construction — their persistence is covered
 * by their own suites; here we test the dialogue wiring. Slots are held
 * via the real `SchedulerApi`, so the both-sides-free assertions are real.
 */

import "../../../../test-bootstrap";
import {
  describe,
  it,
  expect,
  vi,
  beforeAll,
  beforeEach,
  afterEach,
} from "vitest";
import { makeStuff, makeStuffAtPath } from "../../security/__tests__/test-setup";
import { Idea } from "../../stuff/Idea";
import { ContainerMixin } from "../../spatial/Container";
import { ContainableMixin } from "../../spatial/Containable";
import { SensorMixin } from "../../message/Sensor";
import { VocalMixin } from "../../message/Vocal";
import { BeliefStoreMixin } from "../../belief/BeliefStore";
import { SoulMixin } from "../../social/Soul";
import { EngagedMixin } from "../../activity/Engaged";
import { ContainmentApi } from "../../../api/containment";
import { StuffApi } from "../../../api/stuff";
import { SchedulerApi } from "../../../api/scheduler";
import { PromptCancelledError } from "../../../api/prompt";
import { EventApi } from "../../../api/event";
import EventRegistry from "../../../platform/idea/registry/EventRegistry";
import { Stuff } from "../../stuff/Stuff";
import type Interactive from "../../../platform/idea/Interactive";
import type { PromptChoice } from "@saxonberg/types";
import { brain as treeDialogue } from "../../behavior/tree-dialogue";
import {
  DIALOGUE_CONVERSATION_TYPE,
  DIALOGUE_PARTNER_TYPE,
} from "../DialogueConversation";
import type { DialogueTree } from "../tree";
import { DialogueEffectRegistry } from "../DialogueEffects";
import { TestHarnessApi } from "../../../api/test-harness";
import { ExecutionContextApi } from "../../../api/execution-context";
import { ProxyApi } from "../../../api/proxy";
import { DocumentApi } from "../../../api/document";
import { MixinApi } from "../../../api/mixin";
import { CommandApi } from "../../../api/command";
import { EmploymentApi } from "../../../api/employment";
import { FrameKind } from "../../../api/execution-context";
import { PersistenceManager } from "../../../../backend/PersistenceManager";
import { spySaveMany } from "../../persistence/__tests__/pm-fake";
import { matchesDocumentQuery } from "../../document/__tests__/document-query";
import BusinessEntity from "../../../platform/idea/Business";
import { VENUE_LIST_EFFECT } from "../../employment/VenueEffects";

class TestRoom extends ContainerMixin(Idea) {}
class TestNPC extends BeliefStoreMixin(
  EngagedMixin(SoulMixin(VocalMixin(SensorMixin(ContainableMixin(Idea))))),
) {}
class TestPlayer extends EngagedMixin(
  VocalMixin(SensorMixin(ContainableMixin(Idea))),
) {}

async function bootRegistry(): Promise<void> {
  const reg = await StuffApi.create(() => {
    const r = new EventRegistry();
    Stuff._stampTemplatePath(r, "/platform/idea/registry/EventRegistry");
    return r;
  });
  StuffApi.unregister(reg);
  StuffApi.register(reg);
  EventApi._setRegistryForTesting(reg);
}

/** A pending mocked choice the test resolves to drive the loop. */
interface PendingChoice {
  interactive: unknown;
  choices: PromptChoice[];
  resolve: (response: string) => void;
  reject: (err: unknown) => void;
}

interface World {
  room: TestRoom;
  npc: TestNPC;
  player: TestPlayer;
  interactive: Interactive;
  sayNpc: { mock: { calls: unknown[][] }; mockClear(): void };
  sayPlayer: { mock: { calls: unknown[][] }; mockClear(): void };
  pending: PendingChoice[];
  /** Resolve the latest pending choice with the choice at `index`. */
  pick(index: number): Promise<void>;
  /** Simulate disconnect / cancellation of the latest pending choice. */
  cancelPrompt(): Promise<void>;
}

/**
 * Settle pending work: the loop is launched via `ScheduleApi.schedule(0)`
 * (a macrotask) and advances across `await` chains, so flush several
 * timer+microtask rounds.
 */
const flush = async (): Promise<void> => {
  for (let i = 0; i < 6; i++) {
    await new Promise<void>((r) => setTimeout(r, 0));
  }
};

let worldSeq = 0;
function makeWorld(): World {
  const room = makeStuff(() => new TestRoom());
  const npc = makeStuff(() => new TestNPC());
  // The player needs a durable identity: regard records key on the
  // subject's identityPath (a keyless subject is a no-op write).
  const player = makeStuffAtPath(
    () => new TestPlayer(),
    `/platform/agent/Avatar/dlg-player-${worldSeq++}`,
  );
  ContainmentApi.move(npc as never, room as never);
  ContainmentApi.move(player as never, room as never);

  const sayNpc = vi.spyOn(npc, "say").mockImplementation(() => ({ ok: true }));
  const sayPlayer = vi.spyOn(player, "say").mockImplementation(() => ({ ok: true }));

  const pending: PendingChoice[] = [];
  const interactive = {
    id: "iact-1",
    promptChoice: (_label: unknown, choices: unknown) =>
      new Promise<string>((resolve, reject) => {
        pending.push({ interactive, choices, resolve, reject } as never);
      }),
    cancelPrompts: () => 0,
  } as unknown as Interactive;

  return {
    room,
    npc,
    player,
    interactive,
    sayNpc,
    sayPlayer,
    pending,
    async pick(index: number): Promise<void> {
      const p = pending.shift();
      if (!p) throw new Error("no pending choice to pick");
      p.resolve(String(index));
      await flush();
      await flush();
    },
    async cancelPrompt(): Promise<void> {
      const p = pending.shift();
      if (!p) throw new Error("no pending choice to cancel");
      p.reject(new PromptCancelledError("host-disconnected"));
      await flush();
      await flush();
    },
  };
}

async function openWith(
  w: World,
  tree: DialogueTree,
): Promise<{ ok: boolean; reason?: string }> {
  const result = (await treeDialogue.open({
    player: w.player as never,
    npc: w.npc as never,
    config: tree as unknown as Record<string, unknown>,
    interactive: w.interactive,
  })) as { ok: boolean; reason?: string };
  // The choice loop is detached; let it advance to its first await (the
  // root beat is emitted synchronously before that, during launch).
  await flush();
  return result;
}

beforeAll(async () => {
  await bootRegistry();
});

beforeEach(async () => {
  StuffApi.clearAll();
  SchedulerApi._clearAllForTesting();
  await bootRegistry();
  // Regard reads/writes run REAL against the npc's own belief store
  // since the OO sweep (regardFor/adjustRegard are mixin methods); a
  // fresh TestNPC holds no records, so the neutral default is genuine.
  // Trait reads run real via the npc's own traitPosition since the OO
  // sweep; the TestNPC composes no DispositionedMixin, so guard reads
  // resolve to the neutral floor — the same 0 the old stub returned.
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** A simple greeting tree: root beat → one choice → terminal reply. */
function greetingTree(): DialogueTree {
  return {
    entry: [{ node: "root" }],
    nodes: {
      root: {
        beat: "Welcome to the bar.",
        choices: [{ line: "Thanks.", to: "bye" }],
      },
      bye: { beat: "Come again.", terminal: true },
    },
  };
}

describe("DialogueConversation — open + loop", () => {
  it("opens with the NPC's root beat and emits no player line (AC#1)", async () => {
    const w = makeWorld();
    const res = await openWith(w, greetingTree());
    expect(res.ok).toBe(true);

    expect(w.sayNpc).toHaveBeenCalledTimes(1);
    expect(w.sayNpc).toHaveBeenCalledWith("Welcome to the bar.", w.player);
    expect(w.sayPlayer).not.toHaveBeenCalled();

    // The choice wheel is private — pushed to the driver's Interactive,
    // never spoken into the room.
    expect(w.pending).toHaveLength(1);
    expect(w.pending[0]!.interactive).toBe(w.interactive);
    expect(w.pending[0]!.choices.map((c) => c.label)).toEqual(["Thanks."]);
  });

  it("a pick speaks the player's line, then the NPC replies (AC#4)", async () => {
    const w = makeWorld();
    await openWith(w, greetingTree());

    await w.pick(0);

    // Exterior: the player's character speaks the authored line aloud.
    expect(w.sayPlayer).toHaveBeenCalledWith("Thanks.", w.npc);
    // The NPC's terminal reply is heard too.
    expect(w.sayNpc).toHaveBeenCalledWith("Come again.", w.player);
  });

  it("holds voice+attention on both participants, freed at the terminal (AC#8)", async () => {
    const w = makeWorld();
    await openWith(w, greetingTree());

    expect(w.npc.getEngagementBySlot("voice")?.type).toBe(
      DIALOGUE_CONVERSATION_TYPE,
    );
    expect(w.npc.getEngagementBySlot("attention")?.type).toBe(
      DIALOGUE_CONVERSATION_TYPE,
    );
    expect(w.player.getEngagementBySlot("voice")?.type).toBe(
      DIALOGUE_PARTNER_TYPE,
    );
    expect(w.player.getEngagementBySlot("attention")?.type).toBe(
      DIALOGUE_PARTNER_TYPE,
    );

    await w.pick(0); // → terminal → end

    expect(w.npc.getEngagementBySlot("voice")).toBeUndefined();
    expect(w.npc.getEngagementBySlot("attention")).toBeUndefined();
    expect(w.player.getEngagementBySlot("voice")).toBeUndefined();
    expect(w.player.getEngagementBySlot("attention")).toBeUndefined();
  });

  it("declines a second driver on a busy NPC (1:1) (AC#3)", async () => {
    const w = makeWorld();
    await openWith(w, greetingTree());
    const second = await openWith(w, greetingTree());
    expect(second.ok).toBe(false);
    expect(second.reason).toBe("busy");
  });

  it("disconnect cancels the prompt and frees both sides (AC#8)", async () => {
    const w = makeWorld();
    await openWith(w, greetingTree());
    expect(w.npc.getEngagementBySlot("voice")).toBeDefined();

    await w.cancelPrompt();

    expect(w.npc.getEngagementBySlot("voice")).toBeUndefined();
    expect(w.player.getEngagementBySlot("attention")).toBeUndefined();
  });
});

describe("DialogueConversation — guards", () => {
  /** Two entries: a warm one gated on high regard, a neutral fallback. */
  function regardEntryTree(): DialogueTree {
    return {
      entry: [
        { node: "warm", guard: [{ fact: "regard", op: "gte", value: 20 }] },
        { node: "neutral" },
      ],
      nodes: {
        warm: { beat: "Good to see you again!", terminal: true },
        neutral: { beat: "What'll it be?", terminal: true },
      },
    };
  }

  it("selects a warmer entry node at high regard (AC#6)", async () => {
    const w = makeWorld();
    vi.spyOn(w.npc, "regardFor").mockReturnValue(50);
    await openWith(w, regardEntryTree());
    expect(w.sayNpc).toHaveBeenCalledWith("Good to see you again!", w.player);
  });

  it("falls back to the neutral entry at low regard (AC#6)", async () => {
    const w = makeWorld();
    await openWith(w, regardEntryTree());
    expect(w.sayNpc).toHaveBeenCalledWith("What'll it be?", w.player);
  });

  it("hides a choice whose guard fails (AC#6)", async () => {
    const w = makeWorld();
    const tree: DialogueTree = {
      entry: [{ node: "root" }],
      nodes: {
        root: {
          beat: "Hi.",
          choices: [
            { line: "Public option.", to: "root" },
            {
              line: "Trusted option.",
              guard: [{ fact: "regard", op: "gte", value: 50 }],
              to: "root",
            },
          ],
        },
      },
    };
    await openWith(w, tree);
    expect(w.pending[0]!.choices.map((c) => c.label)).toEqual([
      "Public option.",
    ]);
  });
});

describe("DialogueConversation — effects", () => {
  it("applies a regard delta toward the speaker (AC#7)", async () => {
    const w = makeWorld();
    const tree: DialogueTree = {
      entry: [{ node: "root" }],
      nodes: {
        root: {
          beat: "Hi.",
          choices: [
            { line: "You're alright.", to: "bye", effects: [{ verb: "regard", delta: 5 }] },
          ],
        },
        bye: { beat: "Cheers.", terminal: true },
      },
    };
    await openWith(w, tree);
    await w.pick(0);
    // The effect wrote through the npc's own sealed regard face.
    expect(w.npc.regardFor(w.player)).toBe(5);
  });

  it("ephemeral scratch is gone on re-open (AC#7)", async () => {
    const w = makeWorld();
    // A choice sets state; a follow-up choice is gated on that state.
    const tree: DialogueTree = {
      entry: [{ node: "root" }],
      nodes: {
        root: {
          beat: "Hi.",
          choices: [
            {
              line: "Set it.",
              to: "second",
              effects: [{ verb: "set-state", key: "told", value: true }],
            },
          ],
        },
        second: {
          beat: "And?",
          choices: [
            {
              line: "Secret unlocked.",
              guard: [{ fact: "state:told", op: "eq", value: true }],
              to: "bye",
            },
          ],
        },
        bye: { beat: "Bye.", terminal: true },
      },
    };

    await openWith(w, tree);
    await w.pick(0); // sets state → second node
    // Within the SAME conversation the state guard passes.
    expect(w.pending[0]!.choices.map((c) => c.label)).toEqual([
      "Secret unlocked.",
    ]);
    await w.pick(0); // → terminal, conversation ends

    // Re-open: fresh scratch. The first node has no state-gated choice,
    // and reaching `second` without setting state hides the gated choice.
    w.sayNpc.mockClear();
    const reopen: DialogueTree = {
      entry: [{ node: "second" }],
      nodes: tree.nodes,
    };
    await openWith(w, reopen);
    // Fresh scratch: the state-gated choice is hidden, so no wheel is
    // pushed and the conversation ends right after the beat.
    expect(w.sayNpc).toHaveBeenCalledWith("And?", w.player);
    expect(w.pending).toHaveLength(0);
    expect(w.npc.getEngagementBySlot("voice")).toBeUndefined();
  });
});

describe("DialogueConversation — who acts (eternal-city W5's first check)", () => {
  /*
   * ⚠ Rewritten in the fix round. The first version probed `getActor()`
   * with no player command frame around the pick, so it proved the actor
   * was the NPC and missed that the ACTING AUTHOR — what a document gate
   * asks — is still the player (`runAsSelf` sets only the actor). The live
   * walk found it: Dave's runners' list was refused (*you don't have
   * permission to write that document*) and no ticket came. So the pick
   * runs inside the player's command frame here, the list is filed for
   * real (the store faked at the persistence layer only), and the effect
   * after it — the ticket's stand-in — must still reach the player.
   */
  const HOUSE = "/test/venue/idea/business";
  const LIST = `${HOUSE}/records/runners`;
  let store: Map<string, Record<string, unknown>>;

  function installStore(): void {
    store = new Map();
    let n = 0;
    const pm = PersistenceManager.get();
    vi.spyOn(pm, "isConnected").mockReturnValue(true);
    vi.spyOn(pm, "find").mockImplementation(async (col: string, query: Record<string, unknown>) => {
      if (col !== "documents") return [] as never;
      return [...store.values()].filter((d) => matchesDocumentQuery(d, query)) as never;
    });
    vi.spyOn(pm, "save").mockImplementation(async (col: string, doc: Record<string, unknown>) => {
      const id = (doc._id as string | undefined) ?? `id-${n++}`;
      if (col === "documents") store.set(id, { ...doc, _id: id });
      return id;
    });
    spySaveMany(pm);
  }

  /** Run `fn` inside a command frame the player gave, as dispatch does. */
  function asPlayersCommand<T>(w: World, fn: () => T): T {
    const ctx = CommandApi.createCommandContext({
      commandGiver: w.player as never,
      location: w.room as never,
      commandText: "1",
      executionId: "exec-w5",
      commandId: "cmd-w5",
      verb: "talk",
      command: {} as never,
    });
    return ExecutionContextApi.runRoot(w.player, "test", () => {
      ExecutionContextApi.tagCurrentFrame(FrameKind.Command);
      ExecutionContextApi.updateCurrentFrameMetadata({ commandContext: ctx, causingCommandId: "cmd-w5", forced: false });
      return fn();
    }, { acting: { actor: w.player } });
  }

  it("the house files its runners' list though the player is the acting author, and the ticket still reaches the player", async () => {
    installStore();
    const w = makeWorld();
    const house =
      StuffApi.findByTemplatePath<BusinessEntity>(HOUSE) ?? makeStuffAtPath(() => new BusinessEntity(), HOUSE);
    // The house operates the bar Dave stands in.
    const bar = makeStuffAtPath(() => new TestRoom(), "/test/venue/place/bar");
    ContainmentApi.move(w.npc as never, bar as never);
    ContainmentApi.move(w.player as never, bar as never);
    const businessAt = vi.spyOn(EmploymentApi, "businessAt").mockReturnValue(house as never);
    DialogueEffectRegistry.register("venue-list", VENUE_LIST_EFFECT);
    let author: unknown = "unset";
    let ticketFor: unknown = null;
    DialogueEffectRegistry.register("probe-ticket", {
      apply({ player }) {
        author = ExecutionContextApi.getActingAuthor();
        ticketFor = player;
      },
    });
    const tree: DialogueTree = {
      entry: [{ node: "root" }],
      nodes: {
        root: {
          beat: "Hi.",
          choices: [
            {
              line: "Looking for work?",
              effects: [
                { verb: "venue-list", path: LIST } as never,
                { verb: "probe-ticket" } as never,
                { verb: "end" },
              ],
            },
          ],
        },
      },
    };
    // `Behaved.converse` opens as the NPC (runAsSelf) inside the player's `talk`.
    await asPlayersCommand(w, () => ExecutionContextApi.run(w.player, w.npc, "converse", undefined, () => ExecutionContextApi.runAsSelf(() => openWith(w, tree), { act: true })));
    await asPlayersCommand(w, () => w.pick(0));
    // The author a document gate would have asked is NOT the NPC (it is the
    // player's command, or unattributable once the loop runs detached) …
    expect(author).not.toBe("unset");
    expect(author === null ? null : ProxyApi.identityOf(author)).not.toBe(ProxyApi.identityOf(w.npc));
    // … and yet the list is filed, by the house …
    const doc = await DocumentApi.read(LIST);
    expect(doc?.getData().subjects).toEqual([w.player.getIdentityPath()]);
    // … and the effect after it (the ticket) reached the player.
    expect(ProxyApi.identityOf(ticketFor)).toBe(ProxyApi.identityOf(w.player));
    expect(businessAt).toHaveBeenCalledWith("/test/venue/place/bar");
  });
});

describe("DialogueConversation — the house's facts (eternal-city D16, D17)", () => {
  function factTree(fact: string): DialogueTree {
    return {
      entry: [{ node: "root" }],
      nodes: {
        root: {
          beat: "Hi.",
          choices: [
            { line: "Yes.", guard: [{ fact: fact as never, op: "eq", value: true }], to: "root" },
            { line: "No.", guard: [{ fact: fact as never, op: "eq", value: false }], to: "root" },
          ],
        },
      },
    };
  }

  it("listed: reads the house's list for the interlocutor", async () => {
    const w = makeWorld();
    const read = vi.spyOn(DocumentApi, "read").mockResolvedValue({
      getData: () => ({ subjects: [w.player.getIdentityPath()] }),
    } as never);
    await openWith(w, factTree("listed:/test/venue/place/bar/records/runners"));
    expect(read).toHaveBeenCalledWith("/test/venue/place/bar/records/runners");
    expect(w.pending[0]!.choices.map((c) => c.label)).toEqual(["Yes."]);
  });

  it("listed: is false for a name not on the list, and for no list at all", async () => {
    const w = makeWorld();
    const read = vi
      .spyOn(DocumentApi, "read")
      .mockResolvedValue({ getData: () => ({ subjects: ["/platform/agent/Avatar/someone-else"] }) } as never);
    await openWith(w, factTree("listed:/x/records/runners"));
    expect(w.pending[0]!.choices.map((c) => c.label)).toEqual(["No."]);
    read.mockResolvedValue(null);
    await w.pick(0);
    expect(w.pending[0]!.choices.map((c) => c.label)).toEqual(["No."]);
  });

  it("shift: is whether that person is on shift, and false when nobody stands up there", async () => {
    const w = makeWorld();
    const dave = "/test/venue/agent/owner";
    let standing = true;
    const onShift = { isOnShift: () => true };
    const real = StuffApi.findByTemplatePath.bind(StuffApi);
    const find = vi
      .spyOn(StuffApi, "findByTemplatePath")
      .mockImplementation(((p: string) => (p === dave ? (standing ? onShift : undefined) : real(p))) as never);
    const isEmployed = MixinApi.isEmployed.bind(MixinApi);
    vi.spyOn(MixinApi, "isEmployed").mockImplementation(((o: unknown) => o === onShift || isEmployed(o as never)) as never);
    await openWith(w, factTree(`shift:${dave}`));
    expect(find).toHaveBeenCalledWith(dave);
    expect(w.pending[0]!.choices.map((c) => c.label)).toEqual(["Yes."]);
    standing = false;
    await w.pick(0);
    expect(w.pending[0]!.choices.map((c) => c.label)).toEqual(["No."]);
  });
});
