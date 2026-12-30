/**
 * NotifyPolicyMixin tests — the dumb per-character rule store: upsert
 * (replace-in-place vs append), remove, and the --above/--below reorder
 * primitive. Pure storage; resolution lives in SocialLogic.
 */

import "../../../../test-bootstrap";
import { describe, it, expect } from "vitest";
import { NotifyPolicyMixin } from "../NotifyPolicy";
import type { NotifyRule } from "../NotifyRule";
import { Idea } from "../../stuff/Idea";
import { makeStuff } from "../../security/__tests__/test-setup";

class NotifyOwner extends NotifyPolicyMixin(Idea) {}

function rule(groupRef: string, over: Partial<NotifyRule> = {}): NotifyRule {
  return {
    groupRef,
    nameRendering: "name",
    boostInDense: false,
    onConnect: "silent",
    onDisconnect: "silent",
    onMessage: "silent",
    color: "neutral",
    ...over,
  };
}

describe("NotifyPolicyMixin", () => {
  it("upsert appends a new rule and replaces in place by groupRef", () => {
    const o = makeStuff(() => new NotifyOwner());
    o.upsertNotifyRule(rule("/test/groups/a"));
    o.upsertNotifyRule(rule("/test/groups/b"));
    expect(o.notifyRules().map((r) => r.groupRef)).toEqual([
      "/test/groups/a",
      "/test/groups/b",
    ]);
    // Replace-in-place keeps position, swaps fields.
    o.upsertNotifyRule(rule("/test/groups/a", { color: "teal" }));
    expect(o.notifyRules()).toHaveLength(2);
    expect(o.notifyRules()[0]).toMatchObject({
      groupRef: "/test/groups/a",
      color: "teal",
    });
  });

  it("upsertNotifyRuleAt inserts a new rule at the position and clamps bounds", () => {
    const o = makeStuff(() => new NotifyOwner());
    o.upsertNotifyRule(rule("a"));
    o.upsertNotifyRule(rule("b"));
    // Insert at the head.
    o.upsertNotifyRuleAt(rule("head"), 0);
    expect(o.notifyRules().map((r) => r.groupRef)).toEqual(["head", "a", "b"]);
    // A position past the end clamps to the tail.
    o.upsertNotifyRuleAt(rule("tail"), 99);
    expect(o.notifyRules().map((r) => r.groupRef)).toEqual([
      "head",
      "a",
      "b",
      "tail",
    ]);
  });

  it("upsertNotifyRuleAt replaces an existing rule in place (never moves it)", () => {
    const o = makeStuff(() => new NotifyOwner());
    o.upsertNotifyRule(rule("a"));
    o.upsertNotifyRule(rule("b"));
    // Same groupRef → in-place replace, position argument ignored.
    o.upsertNotifyRuleAt(rule("b", { color: "rose" }), 0);
    expect(o.notifyRules().map((r) => r.groupRef)).toEqual(["a", "b"]);
    expect(o.notifyRules()[1]).toMatchObject({ groupRef: "b", color: "rose" });
  });

  it("remove drops a rule and reports whether anything changed", () => {
    const o = makeStuff(() => new NotifyOwner());
    o.upsertNotifyRule(rule("/test/groups/a"));
    expect(o.removeNotifyRule("/test/groups/a")).toBe(true);
    expect(o.notifyRules()).toHaveLength(0);
    expect(o.removeNotifyRule("/test/groups/a")).toBe(false);
  });

  it("reorder moves a rule above an anchor", () => {
    const o = makeStuff(() => new NotifyOwner());
    o.upsertNotifyRule(rule("a"));
    o.upsertNotifyRule(rule("b"));
    o.upsertNotifyRule(rule("c"));
    expect(o.reorderNotifyRule("c", "a", "above")).toBe(true);
    expect(o.notifyRules().map((r) => r.groupRef)).toEqual(["c", "a", "b"]);
  });

  it("reorder moves a rule below an anchor", () => {
    const o = makeStuff(() => new NotifyOwner());
    o.upsertNotifyRule(rule("a"));
    o.upsertNotifyRule(rule("b"));
    o.upsertNotifyRule(rule("c"));
    expect(o.reorderNotifyRule("a", "b", "below")).toBe(true);
    expect(o.notifyRules().map((r) => r.groupRef)).toEqual(["b", "a", "c"]);
  });

  it("reorder fails when the rule or anchor is missing or self-referential", () => {
    const o = makeStuff(() => new NotifyOwner());
    o.upsertNotifyRule(rule("a"));
    o.upsertNotifyRule(rule("b"));
    expect(o.reorderNotifyRule("a", "a", "above")).toBe(false); // self
    expect(o.reorderNotifyRule("z", "a", "above")).toBe(false); // no rule
    expect(o.reorderNotifyRule("a", "z", "above")).toBe(false); // no anchor
  });
});

describe('notify rules are bounded', () => {
  it('⭐ in the group a rule names, and in number', () => {
    const o = makeStuff(() => new NotifyOwner());
    expect(() => o.setNotifyRule(`mql:${'x'.repeat(600)}`, {})).toThrow('kept-too-long');
    for (let i = o.notifyRules().length; i < 200; i++) o.setNotifyRule(`contacts:l${i}`, {});
    expect(() => o.setNotifyRule('contacts:one-more', {})).toThrow('kept-full');
    // Ordering one nobody has set stores it too.
    expect(() => o.moveNotifyRule('contacts:one-more', 'contacts:l1', 'above')).toThrow('kept-full');
    expect(o.notifyRules()).toHaveLength(200);
  });
});
