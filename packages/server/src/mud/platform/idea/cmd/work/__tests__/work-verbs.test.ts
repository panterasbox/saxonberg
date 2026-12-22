/**
 * The `job` noun — one controller per subcommand over `JobControllerBase`
 * (controllers-are-io W7): bare `job` browses, `post` / `claim` /
 * `complete` / `abandon` work the board the view binds, `fulfill` logs a
 * delivery at the drop, driven as the dispatcher would (actor from
 * context, the board bound as the view's `board` default binds it) over
 * the real ContractApi/BankingApi and the shared in-memory harness. Also
 * pins the affordance (every character is offered `job`; the board and
 * the wallet offer nothing of it) and the help text on the view.
 */

import "../../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import JobBrowseController from "../JobBrowseController";
import JobPostController from "../JobPostController";
import JobClaimController from "../JobClaimController";
import JobCompleteController from "../JobCompleteController";
import JobAbandonController from "../JobAbandonController";
import JobFulfillController from "../JobFulfillController";
import { PersonaMixin } from "../../../../../lib/character/Persona";
import JobBoard from "../../../../thing/JobBoard";
import WalletApp from "../../../WalletApp";
import { Currency, BankingApi } from "../../../../../api/banking";
import { ContractApi } from "../../../../../api/contract";
import { CommandDefinition } from "../../../../../lib/command/CommandDefinition";
import { MessageApi } from "../../../../../api/message";
import { ContainmentApi } from "../../../../../api/containment";
import { ExecutionContextApi } from "../../../../../api/execution-context";
import { Idea } from "../../../../../lib/stuff/Idea";
import { ContainerMixin } from "../../../../../lib/spatial/Container";
import { ContainableMixin } from "../../../../../lib/spatial/Containable";
import { PerceptibleMixin } from "../../../../../lib/description/Perceptible";
import { ChattelMixin } from "../../../../../lib/chattel/Chattel";
import { Template } from "../../../../../lib/stuff/Template";
import { BulkableMixin } from "../../../../../lib/bulk/Bulkable";
import { Quantity } from "../../../../../lib/quantity";
import Spirit from "../../../material/Spirit";
import ChattelRegistry from "../../../registry/ChattelRegistry";
import { CommandGiverMixin } from "../../../../../lib/command/CommandGiver";
import { SensorMixin } from "../../../../../lib/message/Sensor";
import type { CommandContext } from "../../../../../api/command";
import type { Stuff } from "../../../../../lib/stuff/Stuff";
import {
  makeStuff,
  makeStuffAtPath,
  withRootContext,
  asSystem,
  asModule,
} from "../../../../../lib/security/__tests__/test-setup";

/** A board's rule, staged as the harness stages one (finalize #10: the setters admit the clone pipeline and the harness). */
const staged = (fn: () => void): void => asModule("/platform/idea/api/TestHarnessLogic#TestHarnessLogic", fn);
import { installV1QuantityMarshallers } from "../../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers";
import { MqlApi } from "../../../../../api/mql";
import {
  installBankingHarness,
  teardownBankingHarness,
} from "../../../../../lib/banking/__tests__/banking-test-harness";
import { TestHarnessApi } from "../../../../../api/test-harness";
import { GroupApi } from "../../../../../api/group";
import { StuffApi } from "../../../../../api/stuff";
import { ContractRecord } from "../../../../../lib/employment/ContractRecord";
import { installKeptFake } from "../../../../../lib/document/__tests__/kept-fake";
import { ParcelApi } from "../../../../../api/parcel";

class Person extends SensorMixin(
  CommandGiverMixin(ContainerMixin(ContainableMixin(Idea))),
) {
  static _mixinName = "Person";
}
class TestRoom extends ContainerMixin(Idea) {
  static _mixinName = "TestRoom";
}
// ⚠ Perceptible and keyworded, because `job post` resolves its item the
// way `destination` always has — reachable-first by name, falling back to
// reading the string as a KIND's path. A fixture whose crate cannot be
// SEEN would only ever exercise the fallback.
class TestCrate extends ContainableMixin(PerceptibleMixin(Idea)) {
  static _mixinName = "TestCrate";
}
/** A crate somebody OWNS — the `--kind` case turns on the mark. */
class MarkedCrate extends ChattelMixin(ContainableMixin(PerceptibleMixin(Idea))) {
  static _mixinName = "MarkedCrate";
}
/** A vessel that can hold gin — any shape, which is the point. */
class TestVessel extends BulkableMixin(ContainableMixin(PerceptibleMixin(Idea))) {
  static _mixinName = "TestVessel";
}

const BOARD = "/world/terminus/city/terminal/thing/job-board";
const HERE = "/world/test/bar-room";
const DEST = "/world/test/bar";
const CRATE = "/obj/test/crate";
const POSTER = "/platform/agent/Avatar/poster";
const COURIER = "/platform/agent/Avatar/courier";
const MARKED_CRATE = "/obj/test/marked-crate";

let sent: string[];

function muteScenes(): void {
  sent = [];
  vi.spyOn(MessageApi, "scene").mockImplementation(() => {
    const b: Record<string, unknown> = {};
    b.topic = () => b;
    b.toSelf = (body: unknown) => {
      sent.push(String(body));
      return b;
    };
    b.toPeers = () => b;
    b.send = () => {};
    return b as never;
  });
}

function ctx(
  giver: Stuff,
  extra: Record<string, unknown> = {},
): CommandContext & { note: ReturnType<typeof vi.fn> } {
  return {
    commandGiver: giver,
    note: vi.fn(),
    ...extra,
  } as unknown as CommandContext & { note: ReturnType<typeof vi.fn> };
}

async function asGiver<T>(giver: Stuff, fn: () => Promise<T>): Promise<T> {
  return withRootContext(null, "work.test", () => {
    ExecutionContextApi.tagActingAuthor(giver);
    return fn();
  });
}

describe("work verbs", () => {
  let room: TestRoom;
  let dest: TestRoom;
  let board: JobBoard;
  let poster: Person;
  let courier: Person;
  let crate: TestCrate;
  let ginMaterial: Spirit;

  beforeEach(async () => {
    installV1QuantityMarshallers();
    installBankingHarness();
    // The gig's paper rides the kept transport (paths D11) — in memory here.
    installKeptFake();
    muteScenes();
    // A mark needs the registry that keeps the chain of title.
    await makeStuffAtPath(
      () => new ChattelRegistry(),
      "/platform/idea/registry/ChattelRegistry",
    ).onCreate();
    room = makeStuffAtPath(() => new TestRoom(), HERE);
    dest = makeStuffAtPath(() => new TestRoom(), DEST);
    board = makeStuffAtPath(() => new JobBoard(), BOARD);
    poster = makeStuffAtPath(() => new Person(), POSTER);
    courier = makeStuffAtPath(() => new Person(), COURIER);
    ginMaterial = makeStuffAtPath(() => {
      const m = new Spirit();
      m.setName("gin");
      m.setTags(["spirit", "gin"]);
      m.setDensity(Quantity.of(940, "kg/m³"));
      return m;
    }, "/stuff/idea/material/spirit/gin") as unknown as Spirit;
    crate = makeStuffAtPath(() => new TestCrate(), CRATE);
    crate.setKeywords(["crate"]);
    ContainmentApi.move(board as never, room);
    ContainmentApi.move(poster, room);
    ContainmentApi.move(courier, room);
    ContainmentApi.move(crate, room);
    const acct = await asGiver(poster, () =>
      BankingApi.ensureVenueAccount(
        POSTER,
        BankingApi.defaultCustodianBank(),
        "", BankingApi.compactCurrency()),
    );
    await BankingApi.mint(acct, BankingApi.money(100));
    // The courier is a player (the /platform/agent/Avatar/ namespace): players hold
    // their own accounts (never silently signed up at settle).
    await BankingApi.ensureVenueAccount(
      COURIER,
      BankingApi.defaultCustodianBank(),
      "", BankingApi.compactCurrency());
  });
  afterEach(() => {
    vi.restoreAllMocks();
    teardownBankingHarness();
  });

  /**
   * The `job` subcommand's own controller, with `board` bound as the
   * view's default binds it (`~reachable:[class.JobBoard]` from the giver)
   * — a controller test skips the binder, so it does the binder's one job.
   */
  const JOB = {
    browse: JobBrowseController,
    post: JobPostController,
    claim: JobClaimController,
    complete: JobCompleteController,
    abandon: JobAbandonController,
  } as const;
  function job(): { execute(model: Record<string, unknown>, c: CommandContext): Promise<void> } {
    return {
      execute(model, c) {
        const sub = (model.subcommand as keyof typeof JOB | undefined) ?? "browse";
        const stuff = MqlApi.resolveOne("~reachable:[class.JobBoard]", {
          commandGiver: c.commandGiver as never,
          scope: "~reachable",
        }).stuff;
        const bound = stuff ? { raw: "board", stuff } : undefined;
        return TestHarnessApi.actAs(c.commandGiver, () => makeStuff(() => new JOB[sub]()).execute({ board: bound, ...model } as never, c));
      },
    };
  }
  function fulfill(): JobFulfillController {
    return makeStuff(() => new JobFulfillController());
  }

  /** A gig's number on its board (paths D11), by its contract id — what `claim`/`complete` take. */
  const numbers = new Map<string, number>();
  function gigNo(id: string): string {
    return String(numbers.get(id) ?? "?");
  }

  async function postGig(
    extra: Record<string, unknown> = {},
  ): Promise<string> {
    const c = ctx(poster);
    await asGiver(poster, () =>
      TestHarnessApi.actAs(c.commandGiver, () => job().execute(
        {
          subcommand: "post",
          condition: `deliver crate to ${DEST}`,
          reward: 25,
          ...extra,
        } as never,
        c,
      )),
    );
    const gigs = await ContractApi.openGigsOn(BOARD);
    const last = gigs[gigs.length - 1];
    if (last) numbers.set(last.contractId, last.n ?? 0);
    return last?.contractId ?? "";
  }

  it("post → browse: the gig lists on THIS board, not another", async () => {
    const id = await postGig();
    expect(id).not.toBe("");
    sent = [];
    await asGiver(courier, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => job().execute({ subcommand: undefined } as never, ctx$)))(ctx(courier)),
    );
    expect(sent.join("\n")).toContain("deliver crate to bar");
    expect(sent.join("\n")).toContain("25 zorkmids");
    // A second board elsewhere shows nothing.
    expect(await ContractApi.openGigsOn("/world/other/board")).toHaveLength(
      0,
    );
  });

  it("post builds a template-bound condition from a plain exemplar", async () => {
    const id = await postGig();
    const record = await asSystem(() => ContractApi.contractById(id));
    expect(record?.clause?.condition.item).toEqual({
      kind: "template",
      path: CRATE,
    });
    expect(record?.clause?.condition.destinationPath).toBe(DEST);
    // Exclusive by default: funds checked, not yet escrowed.
    expect(BankingApi.escrowBalanceOf(id).minor).toBe(0);
  });

  it("⭐ a MARKED exemplar binds the gig to that instance — deliver THIS crate", async () => {
    const marked = makeStuffAtPath(() => new MarkedCrate(), MARKED_CRATE);
    marked.setKeywords(["marked"]);
    ContainmentApi.move(marked as never, room);
    await asGiver(poster, () => marked.stampChattel(poster));
    const id = await postGig({ condition: `deliver marked to ${DEST}` });
    const record = await asSystem(() => ContractApi.contractById(id));
    expect(record?.clause?.condition.item.kind).toBe("chattel");
    // ⭐ D26c: its KIND is stamped at post, so the gig can be named by it.
    expect(record?.clause?.condition.item).toMatchObject({ templatePath: MARKED_CRATE });
  });

  it("⭐ D26c: the board says the rows' own names", async () => {
    const rows: Record<string, Record<string, unknown>> = {
      [CRATE]: { shortDescription: "tea crate", register: "indefinite" },
      [DEST]: { shortDescription: "taproom", register: "definite" },
    };
    vi.spyOn(Template, "findByPath").mockImplementation((async (path: string) =>
      path in rows ? ({ path, data: rows[path] } as unknown as Template) : null) as typeof Template.findByPath);
    await postGig();
    sent = [];
    await asGiver(courier, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => job().execute({ subcommand: undefined } as never, ctx$)))(ctx(courier)),
    );
    expect(sent.join("\n")).toContain("deliver a tea crate to the taproom");
  });

  it("⭐⭐ ONE of a kind is `supply 1` — `deliver` always means THAT one", async () => {
    /*
     * ⭐ This is what retired `--kind`. One grammar was doing two jobs,
     * so a flag had to say which; now the two readings have two
     * sentences. `deliver` points — and a marked thing is somebody's, so
     * pointing at it means THAT one. `supply n` counts a kind, and one
     * of a kind is just `supply 1`.
     */
    const marked = makeStuffAtPath(() => new MarkedCrate(), MARKED_CRATE);
    ContainmentApi.move(marked as never, room);
    await asGiver(poster, () => marked.stampChattel(poster));

    const kindBound = await postGig({
      condition: `supply 1 ${MARKED_CRATE} to ${DEST}`,
    });
    const record = await asSystem(() => ContractApi.contractById(kindBound));
    expect(record?.clause?.condition.item).toEqual({
      kind: "template",
      path: MARKED_CRATE,
    });
    expect(record?.clause?.condition.template).toBe("supply");
  });

  it("⭐⭐⭐ `supply n` counts — n must ARRIVE before it settles", async () => {
    const id = await postGig({
      condition: `supply 3 ${CRATE} to ${DEST}`,
      bounty: true,
    });
    const record = await asSystem(() => ContractApi.contractById(id));
    expect(record?.clause?.condition.count).toBe(3);

    // Two is not three: the turn-in is refused while the tally is short.
    for (let i = 0; i < 2; i++) {
      const c = makeStuffAtPath(() => new TestCrate(), CRATE);
      c.setKeywords(["crate"]);
      ContainmentApi.move(c as never, dest);
    }
    const short = ctx(courier);
    await asGiver(courier, () =>
      TestHarnessApi.actAs(short.commandGiver, () => job().execute({ subcommand: "complete", id: gigNo(id) } as never, short)),
    );
    expect(short.note).toHaveBeenCalledWith(
      expect.objectContaining({ reason: "contract-refused" }),
    );

    // The third arrives and it settles.
    const third = makeStuffAtPath(() => new TestCrate(), CRATE);
    third.setKeywords(["crate"]);
    ContainmentApi.move(third as never, dest);
    const done = ctx(courier);
    await asGiver(courier, () =>
      TestHarnessApi.actAs(done.commandGiver, () => job().execute({ subcommand: "complete", id: gigNo(id) } as never, done)),
    );
    expect(done.note).not.toHaveBeenCalled();
  });

  it("⭐⭐ a KIND'S PATH orders what you have none of to point at", async () => {
    /*
     * The case that matters: a venue orders precisely what it has run
     * out of, so there is nothing on its shelf to name. Without this a
     * bar that ships with an empty rail can never order anything and
     * never opens at all.
     */
    const c = ctx(poster);
    await asGiver(poster, () =>
      TestHarnessApi.actAs(c.commandGiver, () => job().execute(
        {
          subcommand: "post",
          condition: `deliver ${CRATE} to ${DEST}`,
          reward: 25,
          bounty: true,
        } as never,
        c,
      )),
    );
    expect(c.note).not.toHaveBeenCalled();
    const gigs = await ContractApi.openGigsOn(BOARD);
    expect(gigs[gigs.length - 1]?.clause?.condition.item).toEqual({
      kind: "template",
      path: CRATE,
    });
  });

  it("⭐⭐⭐ a kind with MANY live instances posts — the common case", async () => {
    /*
     * ⚠⚠ The whole point of a kind-bound gig is a kind, and a kind you
     * order is one there are lots of. `ContractApi.post` used
     * `StuffApi.findByTemplatePath` for its Stackable check, and that
     * form THROWS on more than one live instance — so ordering anything
     * ordinary threw `expected singleton, found N` from inside a forced
     * NPC command, where nothing surfaces it.
     *
     * A live drive is what caught it: the bar keeper issued twelve
     * postings for twelve short lines and filed NOTHING, silently,
     * because twelve bottles of gin exist in the world.
     */
    for (let i = 0; i < 12; i++) {
      const dup = makeStuffAtPath(() => new TestCrate(), CRATE);
      dup.setKeywords(["crate"]);
      ContainmentApi.move(dup as never, room);
    }
    const c = ctx(poster);
    await asGiver(poster, () =>
      TestHarnessApi.actAs(c.commandGiver, () => job().execute(
        {
          subcommand: "post",
          condition: `deliver ${CRATE} to ${DEST}`,
          reward: 25,
          bounty: true,
        } as never,
        c,
      )),
    );
    expect(c.note).not.toHaveBeenCalled();
    const gigs = await ContractApi.openGigsOn(BOARD);
    expect(gigs[gigs.length - 1]?.clause?.condition.item).toEqual({
      kind: "template",
      path: CRATE,
    });
  });

  it("⚠ a kind that is nothing is refused — the escrow would sit forever", async () => {
    const c = ctx(poster);
    await asGiver(poster, () =>
      TestHarnessApi.actAs(c.commandGiver, () => job().execute(
        {
          subcommand: "post",
          condition: `deliver /obj/test/no-such-thing to ${DEST}`,
          reward: 25,
          bounty: true,
        } as never,
        c,
      )),
    );
    expect(c.note).toHaveBeenCalledWith(
      expect.objectContaining({ reason: "contract-refused" }),
    );
    expect(await ContractApi.openGigsOn(BOARD)).toHaveLength(0);
  });

  it("post --bounty escrows immediately", async () => {
    const id = await postGig({ bounty: true });
    expect(BankingApi.escrowBalanceOf(id).minor).toBe(2500);
  });

  it("claim → deliver → complete pays out through the verb path", async () => {
    const id = await postGig();
    const claimCtx = ctx(courier);
    await asGiver(courier, () =>
      TestHarnessApi.actAs(claimCtx.commandGiver, () => job().execute({ subcommand: "claim", id: gigNo(id) } as never, claimCtx)),
    );
    expect(claimCtx.note).not.toHaveBeenCalled();
    expect(BankingApi.escrowBalanceOf(id).minor).toBe(2500);

    // Before delivery: complete refuses with the not-done prose.
    const early = ctx(courier);
    await asGiver(courier, () =>
      TestHarnessApi.actAs(early.commandGiver, () => job().execute({ subcommand: "complete" } as never, early)),
    );
    expect(early.note).toHaveBeenCalledWith(
      expect.objectContaining({ reason: "contract-refused" }),
    );

    ContainmentApi.move(crate, dest);
    const done = ctx(courier);
    await asGiver(courier, () =>
      TestHarnessApi.actAs(done.commandGiver, () => job().execute({ subcommand: "complete" } as never, done)),
    );
    expect(done.note).not.toHaveBeenCalled();
    const acct = await BankingApi.primaryAccountIdOf(COURIER);
    expect(acct && asSystem(() => BankingApi.balanceOf(acct)).minor).toBe(2500);
    expect((await asSystem(() => ContractApi.contractById(id)))?.state).toBe("settled");
  });

  it("a second claim is refused through the verb path", async () => {
    const id = await postGig();
    await asGiver(courier, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => job().execute({ subcommand: "claim", id: gigNo(id) } as never, ctx$)))(ctx(courier)),
    );
    const rivalCtx = ctx(poster);
    // ⭐ A claimed job refuses the second claimant with its own row
    // (money-sweep D3: the state flips under the per-contract queue, and the
    // lost claim throws `Refusal`, which the dispatcher words).
    await expect(
      asGiver(poster, () =>
        TestHarnessApi.actAs(rivalCtx.commandGiver, () => job().execute({ subcommand: "claim", id: gigNo(id) } as never, rivalCtx)),
      ),
    ).rejects.toMatchObject({ reason: "job-already-claimed" });
  });

  it("fulfill at the destination seals; abandon reverts + reopens", async () => {
    const id = await postGig();
    await asGiver(courier, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => job().execute({ subcommand: "claim", id: gigNo(id) } as never, ctx$)))(ctx(courier)),
    );
    ContainmentApi.move(crate, dest);
    ContainmentApi.move(courier, dest);
    const seal = ctx(courier);
    await asGiver(courier, () => TestHarnessApi.actAs(seal.commandGiver, () => fulfill().execute({} as never, seal)));
    expect(seal.note).not.toHaveBeenCalled();
    expect(
      (await asSystem(() => ContractApi.eventsFor(id))).map((e) => e.event),
    ).toContain("fulfilled");

    // Abandon (bare — single active claim resolves board-side).
    ContainmentApi.move(courier, room);
    const quit = ctx(courier);
    await asGiver(courier, () =>
      TestHarnessApi.actAs(quit.commandGiver, () => job().execute({ subcommand: "abandon" } as never, quit)),
    );
    expect(quit.note).not.toHaveBeenCalled();
    expect((await asSystem(() => ContractApi.contractById(id)))?.state).toBe("open");
    expect(BankingApi.escrowBalanceOf(id).minor).toBe(0);
  });

  it("job away from any board refuses", async () => {
    const nowhere = makeStuffAtPath(() => new TestRoom(), "/world/test/void");
    ContainmentApi.move(courier, nowhere);
    const lost = ctx(courier);
    await asGiver(courier, () =>
      TestHarnessApi.actAs(lost.commandGiver, () => job().execute({ subcommand: undefined } as never, lost)),
    );
    expect(lost.note).toHaveBeenCalledWith(
      expect.objectContaining({ reason: "no-board" }),
    );
    // (An unknown subcommand never reaches a controller: `CommandApi.assemble`
    // refuses it, and every `job` subcommand has its own.)
  });

  it("bare fulfill refuses with no claim, and with several claims", async () => {
    const none = ctx(courier);
    await asGiver(courier, () => TestHarnessApi.actAs(none.commandGiver, () => fulfill().execute({} as never, none)));
    expect(none.note).toHaveBeenCalledWith(
      expect.objectContaining({ reason: "no-claim" }),
    );
    const idA = await postGig();
    const idB = await postGig();
    for (const id of [idA, idB]) {
      await asGiver(courier, () =>
        ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => job().execute({ subcommand: "claim", id: gigNo(id) } as never, ctx$)))(ctx(courier)),
      );
    }
    const many = ctx(courier);
    await asGiver(courier, () => TestHarnessApi.actAs(many.commandGiver, () => fulfill().execute({} as never, many)));
    expect(many.note).toHaveBeenCalledWith(
      expect.objectContaining({ reason: "ambiguous-claim" }),
    );
  });

  it("affordance: every character is offered `job`; the board and the wallet offer none of it", () => {
    // ⭐ One source for one view (controllers-are-io W7): `job apply` /
    // `quit` / `fulfill` bind no board, so the noun is a person's, and the
    // board is the ARGUMENT the board subcommands bind.
    const persona = (PersonaMixin as unknown as (b: new () => object) => { commandContributions: { self: string[] } })(class {});
    expect(persona.commandContributions.self).toContain("platform/cmd/work/job.yaml");
    expect(JobBoard.commandContributions.peers).not.toContain("platform/cmd/work/job.yaml");
    expect(WalletApp.commandContributions.self).not.toContain(
      "platform/cmd/work/fulfill.yaml",
    );
    // ⭐ The board is what `job.yaml`'s `board` arg DEFAULTS to — the
    // query the view declares, asked here directly.
    const found = MqlApi.resolveOne('~reachable:[class.JobBoard]', {
      commandGiver: courier as never,
      scope: '~reachable',
    }).stuff;
    expect(found).toBe(board);
  });

  it("the view parses and carries help text (the help criterion)", () => {
    for (const name of ["job"] as const) {
      const raw = readFileSync(
        fileURLToPath(new URL(`../../../../../../../../content/platform/content/platform/cmd/work/${name}.yaml`, import.meta.url)),
        "utf8",
      );
      const def = CommandDefinition.fromYaml(raw, `${name}.yaml`);
      expect(def.getHelpText().length).toBeGreaterThan(40);
    }
  });


/**
 * ⭐⭐⭐ **A contract says what the business WANTS.**
 *
 * The agency test. A `supply` gig bound to a template path is an opinion
 * about packaging dressed as a requirement: it means *eight of that
 * exact row*, so somebody who solves the problem their own way — one big
 * vessel instead of eight small ones — has done the job and gets
 * nothing. A business wants six litres of gin; how it arrives is the
 * hauler's business.
 */

  /** A vessel holding `litres` of a material tagged `gin`. */
  function vesselOf(litres: number): Stuff {
    const v = makeStuff(() => new TestVessel());
    v.interiorBulk = true;
    v.setInteriorCapacity(Quantity.of(Math.max(litres, 1), "L"));
    v.setBulkMaterial("interior", ginMaterial);
    v.setBulkAmount("interior", Quantity.of(litres, "L"));
    return v as unknown as Stuff;
  }

  it("⭐ `supply 4 pieces of gin` posts a COUNTED category (a stack may fill it)", async () => {
    const c = ctx(poster);
    await asGiver(poster, () =>
      TestHarnessApi.actAs(c.commandGiver, () => job().execute(
        {
          subcommand: "post",
          condition: `supply 4 pieces of gin to ${DEST}`,
          reward: 40,
          bounty: true,
        } as never,
        c,
      )),
    );
    expect(c.note).not.toHaveBeenCalled();
    const gigs = await ContractApi.openGigsOn(BOARD);
    expect(gigs[gigs.length - 1]!.clause?.condition.item).toEqual({
      kind: "category",
      category: "gin",
      unit: "count",
    });
  });

  it("⭐ ONE demijohn of six litres satisfies `supply 6 litres of gin`", async () => {
    const c = ctx(poster);
    await asGiver(poster, () =>
      TestHarnessApi.actAs(c.commandGiver, () => job().execute(
        {
          subcommand: "post",
          condition: `supply 6 litres of gin to ${DEST}`,
          reward: 40,
          bounty: true,
        } as never,
        c,
      )),
    );
    expect(c.note).not.toHaveBeenCalled();
    const gigs = await ContractApi.openGigsOn(BOARD);
    const id = gigs[gigs.length - 1]!.contractId;
    numbers.set(id, gigs[gigs.length - 1]!.n ?? 0);
    expect(gigs[gigs.length - 1]!.clause?.condition.item).toEqual({
      kind: "category",
      category: "gin",
      unit: "L",
    });

    // ⭐ One vessel, six litres. Nothing about the packaging matched a
    // template path, and it is still exactly what was ordered.
    ContainmentApi.move(vesselOf(6) as never, dest);
    const done = ctx(courier);
    await asGiver(courier, () =>
      TestHarnessApi.actAs(done.commandGiver, () => job().execute({ subcommand: "complete", id: gigNo(id) } as never, done)),
    );
    expect(done.note).not.toHaveBeenCalled();
  });

  it("⚠ four litres is not six — the tally is a measure, not a count", async () => {
    const c = ctx(poster);
    await asGiver(poster, () =>
      TestHarnessApi.actAs(c.commandGiver, () => job().execute(
        {
          subcommand: "post",
          condition: `supply 6 litres of gin to ${DEST}`,
          reward: 40,
          bounty: true,
        } as never,
        c,
      )),
    );
    const gigs = await ContractApi.openGigsOn(BOARD);
    const id = gigs[gigs.length - 1]!.contractId;
    numbers.set(id, gigs[gigs.length - 1]!.n ?? 0);

    // Two vessels, two litres each — four. Short is short.
    ContainmentApi.move(vesselOf(2) as never, dest);
    ContainmentApi.move(vesselOf(2) as never, dest);
    const short = ctx(courier);
    await asGiver(courier, () =>
      TestHarnessApi.actAs(short.commandGiver, () => job().execute({ subcommand: "complete", id: gigNo(id) } as never, short)),
    );
    expect(short.note).toHaveBeenCalledWith(
      expect.objectContaining({ reason: "contract-refused" }),
    );

    // A third vessel tips it over six, across THREE containers.
    ContainmentApi.move(vesselOf(2) as never, dest);
    const done = ctx(courier);
    await asGiver(courier, () =>
      TestHarnessApi.actAs(done.commandGiver, () => job().execute({ subcommand: "complete", id: gigNo(id) } as never, done)),
    );
    expect(done.note).not.toHaveBeenCalled();
  });

  // ── paths W8 — gigs under their board; a board's rules; #221 ──────────

  it("⭐ D11: each board numbers its own gigs — 1, then 2 — and `claim <#>` takes the board's number", async () => {
    const first = await postGig();
    const second = await postGig();
    expect(gigNo(first)).toBe("1");
    expect(gigNo(second)).toBe("2");
    expect(sent.join("\n")).toContain("Posted gig 2 on");
    const c = ctx(courier, { refuse: vi.fn() });
    await asGiver(courier, () =>
      TestHarnessApi.actAs(c.commandGiver, () => job().execute({ subcommand: "claim", id: "2" } as never, c)),
    );
    expect(c.note).not.toHaveBeenCalled();
    expect((await asSystem(() => ContractApi.contractById(second)))?.claimant).toBe(COURIER);
    const none = ctx(courier, { refuse: vi.fn() });
    await asGiver(courier, () =>
      TestHarnessApi.actAs(none.commandGiver, () => job().execute({ subcommand: "claim", id: "9" } as never, none)),
    );
    expect(none.refuse).toHaveBeenCalledWith(expect.objectContaining({ reason: "job-no-such-gig" }));
  });

  it("⭐ #221: `watch <place> for 2 hours for 10` binds — the reward is the phrase after the LAST `for`", async () => {
    const c = ctx(poster);
    await asGiver(poster, () =>
      TestHarnessApi.actAs(c.commandGiver, () => job().execute(
        // As the binder hands it over: the condition stops at the first `for`.
        { subcommand: "post", condition: `watch ${DEST}`, reward: "2 hours for 10" } as never,
        c,
      )),
    );
    expect(c.note).not.toHaveBeenCalled();
    const gigs = await ContractApi.openGigsOn(BOARD);
    const gig = gigs[gigs.length - 1]!;
    expect(gig.clause?.condition.template).toBe("watch");
    expect(gig.clause?.condition.gameHours).toBe(2);
    expect(gig.rewardMinor).toBe(BankingApi.money(10).minor);
    expect(sent.join("\n")).toContain(`watch ${DEST} for 2 hours, for 10 zorkmids (held in escrow once it is claimed)`);
  });

  it("⭐ D12: a board kept for one group — a stranger sees what it is for, never its gigs, and may not post or claim; a member may", async () => {
    const id = await postGig();
    staged(() => board.setAudience("/guild/test/members"));
    const members = new Set([POSTER]);
    vi.spyOn(GroupApi, "isMember").mockImplementation(async (key) => members.has(key));
    vi.spyOn(GroupApi, "nameOf").mockResolvedValue("the Test Guild");
    for (const model of [
      { subcommand: undefined },
      { subcommand: "claim", id: gigNo(id) },
      { subcommand: "post", condition: `deliver crate to ${DEST}`, reward: 5 },
    ]) {
      const c = ctx(courier, { refuse: vi.fn() });
      sent = [];
      await asGiver(courier, () =>
        TestHarnessApi.actAs(c.commandGiver, () => job().execute(model as never, c)),
      );
      expect(c.refuse).toHaveBeenCalledWith(
        expect.objectContaining({ reason: "job-board-members-only", facts: expect.objectContaining({ group: "the Test Guild" }) }),
      );
      expect(sent.join("\n")).not.toContain("deliver crate");
    }
    // The logic holds the rule too — a claim that never passed the controller.
    await expect(asGiver(courier, () => ContractApi.claim(id))).rejects.toMatchObject({ reason: "job-board-members-only" });
    members.add(COURIER);
    const ok = ctx(courier, { refuse: vi.fn() });
    await asGiver(courier, () =>
      TestHarnessApi.actAs(ok.commandGiver, () => job().execute({ subcommand: "claim", id: gigNo(id) } as never, ok)),
    );
    expect(ok.refuse).not.toHaveBeenCalled();
    expect((await asSystem(() => ContractApi.contractById(id)))?.state).toBe("claimed");
  });

  it("⭐ finalize #4: a board nobody has loaded keeps its rules — read from its row, never open because it is not resident", async () => {
    const id = await postGig();
    // The board leaves the world; its row says it is the test guild's.
    StuffApi.unregister(board);
    const findByPath = Template.findByPath.bind(Template);
    vi.spyOn(Template, "findByPath").mockImplementation((async (path: string) =>
      path === BOARD ? { path: BOARD, data: { audience: "/guild/test/members" } } : findByPath(path)) as never);
    const members = new Set([POSTER]);
    vi.spyOn(GroupApi, "isMember").mockImplementation(async (key) => members.has(key));
    vi.spyOn(GroupApi, "nameOf").mockResolvedValue("the Test Guild");
    // A stranger lists nothing on it, from it or from where its gigs start, and may not claim.
    expect(await asGiver(courier, () => ContractApi.openGigsOn(BOARD))).toEqual([]);
    expect(await asGiver(courier, () => ContractApi.openGigsFrom(HERE))).toEqual([]);
    await expect(asGiver(courier, () => ContractApi.claim(id))).rejects.toMatchObject({
      reason: "job-board-members-only",
      facts: expect.objectContaining({ group: "the Test Guild" }),
    });
    // A member sees it.
    expect((await asGiver(poster, () => ContractApi.openGigsOn(BOARD))).map((g) => g.contractId)).toContain(id);
  });

  it("⭐ D12: a posting fee goes to the board's holder — the title over the place it stands in; a holder with no account refuses the post", async () => {
    staged(() => board.setPostingFee(5));
    const holderAcct = await asSystem(() => BankingApi.primaryAccountIdOf(COURIER));
    vi.spyOn(ParcelApi, "ownerOf").mockResolvedValue({ kind: "player", templatePath: COURIER });
    const posterAcct = (await asSystem(() => BankingApi.primaryAccountIdOf(POSTER)))!;
    const balance = (acct: string): Promise<number> => asSystem(async () => BankingApi.balanceOf(acct).minor);
    const before = await balance(posterAcct);
    await postGig();
    expect(await balance(holderAcct!)).toBe(BankingApi.money(5).minor);
    expect(await balance(posterAcct)).toBe(before - BankingApi.money(5).minor);
    expect(sent.join("\n")).toContain("The board took its posting fee");
    vi.spyOn(ParcelApi, "ownerOf").mockResolvedValue({ kind: "group", path: "/world/test/groups/keepers" });
    await expect(asGiver(poster, () => ContractApi.post({
      boardPath: BOARD,
      condition: { template: "delivery", item: { kind: "template", path: CRATE }, destinationPath: DEST },
      rewardMinor: BankingApi.money(5).minor,
      claimMode: "exclusive",
    }))).rejects.toMatchObject({ reason: "job-fee-no-payee" });
  });

  it("⭐ finalize #11: nothing is paid until the gig exists — a posting whose record cannot be written takes no fee", async () => {
    staged(() => board.setPostingFee(5));
    const holderAcct = await asSystem(() => BankingApi.primaryAccountIdOf(COURIER));
    vi.spyOn(ParcelApi, "ownerOf").mockResolvedValue({ kind: "player", templatePath: COURIER });
    const posterAcct = (await asSystem(() => BankingApi.primaryAccountIdOf(POSTER)))!;
    const balance = (acct: string): Promise<number> => asSystem(async () => BankingApi.balanceOf(acct).minor);
    const before = await balance(posterAcct);
    const holderBefore = await balance(holderAcct!);
    vi.spyOn(ContractRecord.prototype, "save").mockRejectedValueOnce(new Error("the store is down"));
    await expect(asGiver(poster, () => ContractApi.post({
      boardPath: BOARD,
      condition: { template: "delivery", item: { kind: "template", path: CRATE }, destinationPath: DEST },
      rewardMinor: BankingApi.money(5).minor,
      claimMode: "exclusive",
    }))).rejects.toThrow(/the store is down/);
    expect(await balance(holderAcct!)).toBe(holderBefore);
    expect(await balance(posterAcct)).toBe(before);
  });
});
