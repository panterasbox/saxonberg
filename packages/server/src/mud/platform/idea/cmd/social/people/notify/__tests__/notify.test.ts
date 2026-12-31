/**
 * The `notify` controllers (one per subcommand over NotifyControllerBase):
 * bare-name contacts normalization, `set`'s typed field-option parsing +
 * validation, `move --above/--below` reorder, `remove`, and the 50-rule
 * soft-cap rejection.
 *
 * The store lives in the in-memory NotifyPolicyMixin giver; the emitted
 * scene body is captured by stubbing `MessageApi.scene` (the
 * StandingController precedent); `ctx.note` is a spy.
 */

import "../../../../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import NotifyListController from "../NotifyListController";
import NotifyShowController from "../NotifyShowController";
import NotifySetController from "../NotifySetController";
import NotifyMoveController from "../NotifyMoveController";
import NotifyRemoveController from "../NotifyRemoveController";
import type { NotifyControllerBase } from "../NotifyControllerBase";
import { SocialApi } from "../../../../../../../api/social";
import { PlayerApi } from "../../../../../../../api/player";
import { MessageApi } from "../../../../../../../api/message";
import { Mml } from "../../../../../../../api/mml";
import { Idea } from "../../../../../../../lib/stuff/Idea";
import { StuffApi } from "../../../../../../../api/stuff";
import { DocumentApi } from "../../../../../../../api/document";
import { NotifyPolicyMixin } from "../../../../../../../lib/social/NotifyPolicy";
import { ContactsMixin } from "../../../../../../../lib/social/Contacts";
import { SensorMixin } from "../../../../../../../lib/message/Sensor";
import { HasInteractiveMixin } from "../../../../../../../lib/connection/HasInteractive";
import { ClientStateMixin } from "../../../../../../../lib/connection/ClientState";
import { makeStuff } from "../../../../../../../lib/security/__tests__/test-setup";
import type { CommandContext, CommandModel } from "../../../../../../../api/command";
import type { SocialRulesState } from "@saxonberg/types";
import { TestHarnessApi } from "../../../../../../../api/test-harness";

class NotifyHost extends ContactsMixin(NotifyPolicyMixin(SensorMixin(Idea))) {
  getPlayerId(): string {
    return "me";
  }
}

/**
 * A connected host — composes the client-state mechanism so the controller's
 * `social.rules` projection push fires (the `MixinApi.isHasInteractive`
 * gate). `pushClientStateUpdate` is stubbed via a spy so no backend wire
 * is needed (the `StyleController` precedent).
 */
class ConnectedNotifyHost extends ClientStateMixin(
  HasInteractiveMixin(ContactsMixin(NotifyPolicyMixin(SensorMixin(Idea)))),
) {
  getPlayerId(): string {
    return "me";
  }
}

interface NotifyModel extends CommandModel {
  ref?: string;
  login?: string;
  disconnect?: string;
  message?: string;
  render?: string;
  color?: string;
  boost?: boolean;
  noBoost?: boolean;
  above?: string;
  below?: string;
}

const FRIENDS_REF = "contacts:me:friends";

let captured: Mml | null;
let note: ReturnType<typeof vi.fn>;

function captureBody(): void {
  captured = null;
  vi.spyOn(MessageApi, "scene").mockImplementation(() => {
    const b: Record<string, unknown> = {};
    b.topic = () => b;
    b.toSelf = (body: Mml) => {
      captured = body;
      return b;
    };
    b.send = () => {};
    return b as never;
  });
}

function ctxFor(giver: Idea): CommandContext {
  note = vi.fn();
  return { commandGiver: giver as never, note } as unknown as CommandContext;
}

function makeGiver(): NotifyHost {
  const g = makeStuff(() => new NotifyHost());
  vi.spyOn(PlayerApi, "isAvatarStuff").mockImplementation((o: unknown) => o === g);
  return g;
}

/** The controller `notify.yaml` routes to: a subcommand's own, else the list. */
const CONTROLLERS: Record<string, () => NotifyControllerBase> = {
  show: () => new NotifyShowController(),
  set: () => new NotifySetController(),
  move: () => new NotifyMoveController(),
  remove: () => new NotifyRemoveController(),
};

function controllerFor(model: NotifyModel): () => NotifyControllerBase {
  return CONTROLLERS[model.subcommand ?? ""] ?? (() => new NotifyListController());
}

async function run(giver: NotifyHost, model: NotifyModel): Promise<void> {
  const ctrl = makeStuff(controllerFor(model));
  await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute(model as CommandModel, ctx$)))(ctxFor(giver));
}

beforeEach(() => {
  captureBody();
  // The kinds of news are `SocialLogic.reach.test`'s: this suite is the people rules'.
  vi.spyOn(DocumentApi, "shippedOfKind").mockResolvedValue([]);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe("the notify controllers", () => {
  it("bare `notify` lists the effective rules (the baseline)", async () => {
    const g = makeGiver();
    await run(g, {});
    const body = captured!.toString();
    expect(body).toContain("friends");
    expect(body).toContain("everyone-else");
  });

  it("`notify show <ref>` shows a single rule", async () => {
    const g = makeGiver();
    await run(g, { subcommand: "show", ref: "~friends" });
    const body = captured!.toString();
    expect(body).toContain("~friends");
    expect(body).not.toContain(FRIENDS_REF);
    // A pure show must not materialize a stored row.
    expect(
      g.notifyRules().some((r) => r.groupRef === FRIENDS_REF),
    ).toBe(false);
  });

  it("sets multiple fields via typed options and resolves ~friends to the contacts list", async () => {
    const g = makeGiver();
    await run(g, {
      subcommand: "set",
      ref: "~friends",
      color: "amber",
      boost: true,
      message: "full",
    });

    const stored = g.effectiveNotifyRules().find((r) => r.groupRef === FRIENDS_REF);
    expect(stored).toMatchObject({
      groupRef: FRIENDS_REF,
      color: "amber",
      boostInDense: true,
      onMessage: "full",
    });
    expect(captured!.toString()).toContain("~friends");
  });

  it("sets boostInDense=false via --no-boost", async () => {
    const g = makeGiver();
    await run(g, { subcommand: "set", ref: "~friends", noBoost: true });
    const stored = g.effectiveNotifyRules().find((r) => r.groupRef === FRIENDS_REF);
    expect(stored?.boostInDense).toBe(false);
  });

  it("rejects an invalid field-option value with a friendly note", async () => {
    const g = makeGiver();
    await run(g, { subcommand: "set", ref: "~friends", color: "fuchsia" });
    expect(note).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "controller-rejected", reason: "bad-option" }),
    );
    // Nothing materialized.
    expect(
      g.effectiveNotifyRules().filter((r) => r.groupRef === FRIENDS_REF),
    ).toHaveLength(1); // only the virtual baseline, not a stored row
  });

  it("`notify set <ref>` with no field asks which, and writes nothing", async () => {
    const g = makeGiver();
    await run(g, { subcommand: "set", ref: "~friends" });
    expect(note).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "controller-rejected", reason: "field-required" }),
    );
    expect(g.notifyRules().some((r) => r.groupRef === FRIENDS_REF)).toBe(false);
  });

  it("`notify move` reorders with --above", async () => {
    const g = makeGiver();
    g.addContact({ kind: "avatar", playerId: "p-a", label: "a", source: "self", addedAt: 0 });
    g.addContact({ kind: "avatar", playerId: "p-b", label: "b", source: "self", addedAt: 0 });
    g.setNotifyRule("contacts:me:a", {});
    g.setNotifyRule("contacts:me:b", {});
    await run(g, { subcommand: "move", ref: "~b", above: "~a" });
    const stored = g.notifyRules().map((r) => r.groupRef);
    expect(stored).toEqual(["contacts:me:b", "contacts:me:a"]);
  });

  it("`notify remove <ref>` drops a rule", async () => {
    const g = makeGiver();
    g.addContact({ kind: "avatar", playerId: "p-c", label: "c", source: "self", addedAt: 0 });
    g.setNotifyRule("contacts:me:c", {});
    await run(g, { subcommand: "remove", ref: "~c" });
    expect(g.notifyRules().some((r) => r.groupRef === "contacts:me:c")).toBe(false);
  });

  it("pushes the social.rules projection on a mutation", async () => {
    const g = makeStuff(() => new ConnectedNotifyHost());
    vi.spyOn(PlayerApi, "isAvatarStuff").mockImplementation((o: unknown) => o === g);
    const pushSpy = vi
      .spyOn(g, "pushClientStateUpdate")
      .mockImplementation(() => {});

    const ctrl = makeStuff(() => new NotifySetController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute({ subcommand: "set", ref: "~friends", color: "teal", boost: true } as CommandModel, ctx$)))(ctxFor(g));

    expect(pushSpy).toHaveBeenCalledWith("social.rules", expect.any(Object));
    const [, state] = pushSpy.mock.calls.at(-1)!;
    const rules = (state as SocialRulesState).rules;
    const friends = rules.find((r) => r.groupRef === FRIENDS_REF);
    expect(friends).toMatchObject({
      groupRef: FRIENDS_REF,
      label: "friends",
      color: "teal",
      boostInDense: true,
      reserved: false,
    });
    // The virtual baseline tail rides along, flagged reserved.
    expect(rules.some((r) => r.groupRef === "everyone-else" && r.reserved)).toBe(
      true,
    );
  });

  it("does not push when the giver has no connected Interactive", async () => {
    const g = makeGiver(); // plain NotifyHost — no HasInteractive
    // No push method exists to spy on; the mutation must still succeed.
    await run(g, { subcommand: "set", ref: "~friends", color: "amber" });
    expect(
      g.effectiveNotifyRules().find((r) => r.groupRef === FRIENDS_REF)?.color,
    ).toBe("amber");
  });

  it("enforces the 50-rule soft cap with a rejection", async () => {
    const g = makeGiver();
    for (let i = 0; i < 50; i++) g.setNotifyRule(`/test/groups/g${i}`, {});
    g.addContact({ kind: "avatar", playerId: "p-o", label: "over", source: "self", addedAt: 0 });
    expect(g.notifyRules()).toHaveLength(50);

    await run(g, { subcommand: "set", ref: "~over", color: "teal" });
    expect(note).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "controller-rejected", reason: "rule-cap" }),
    );
    // The 51st new rule was not stored.
    expect(g.notifyRules()).toHaveLength(50);
    expect(captured!.toString()).toContain("50 notify rules");
  });

  it("⭐ a typed private ref is refused with the relation spelling (D-B9)", async () => {
    const g = makeGiver();
    for (const raw of ["contacts:me:friends", "/test/groups/guild", "mql:x", "party:p"]) {
      await run(g, { subcommand: "set", ref: raw, color: "teal" });
      expect(note).toHaveBeenCalled();
      expect(captured?.toString() ?? "").not.toContain("Set rule");
    }
    expect(g.notifyRules()).toHaveLength(0);
  });

  it("⭐ a bare word is refused, pointing at ~word", async () => {
    const g = makeGiver();
    await run(g, { subcommand: "set", ref: "friends", color: "teal" });
    expect(g.notifyRules()).toHaveLength(0);
  });

  it("⭐ a relation you do not keep is refused, and stores nothing", async () => {
    const g = makeGiver();
    await run(g, { subcommand: "set", ref: "~bookclub", color: "teal" });
    expect(g.notifyRules()).toHaveLength(0);
  });

  it("⭐ the projection carries the typed subject, and a rule line shows it", async () => {
    const g = makeStuff(() => new ConnectedNotifyHost());
    vi.spyOn(PlayerApi, "isAvatarStuff").mockImplementation((o: unknown) => o === g);
    g.addContact({ kind: "avatar", playerId: "p-k", label: "bookclub", source: "self", addedAt: 0 });
    const pushSpy = vi.spyOn(g, "pushClientStateUpdate").mockImplementation(() => {});
    const ctrl = makeStuff(() => new NotifySetController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute({ subcommand: "set", ref: "~bookclub", color: "teal" } as CommandModel, ctx$)))(ctxFor(g));
    expect(captured!.toString()).toContain("~bookclub");
    expect(captured!.toString()).not.toContain("contacts:me:bookclub");
    const [, state] = pushSpy.mock.calls.at(-1)!;
    const rules = (state as SocialRulesState).rules;
    expect(rules.find((r) => r.groupRef === "contacts:me:bookclub")?.subject).toBe("~bookclub");
    expect(rules.find((r) => r.groupRef === FRIENDS_REF)?.subject).toBe("~friends");
    expect(rules.find((r) => r.groupRef === "everyone-else")?.subject).toBe("everyone-else");
  });
});
